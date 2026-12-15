import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EnergyMode as DbMode, type EnergyReading, type EnergySite } from '@prisma/client';
import type { EnergyAssetInfo, EnergyLive, EnergyMode, EnergyPoint, EnergyRules } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { laPazDay } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_POLICY } from '../smartcharge/charging-policy';
import { SmartChargeService } from '../smartcharge/smartcharge.service';
import type { EmsSite, EmsState } from './ems-engine';
import { ENERGY_PROVIDER, NO_SITE, type EnergyProvider, type EnergySample } from './energy.provider';

export const INTERVAL_MIN = 5;
const INTERVAL_MS = INTERVAL_MIN * 60_000;
/** Estado inicial del día sin lecturas previas (prototipo: soc .62, nubosidad .9). */
const FIRST_STATE: EmsState = { soc: 0.62, cloud: 0.9 };

const TO_UI: Record<DbMode, EnergyMode> = { SOLAR: 'solar', PEAK_SAVING: 'tarifa', BACKUP: 'respaldo' };
const TO_DB: Record<EnergyMode, DbMode> = { solar: 'SOLAR', tarifa: 'PEAK_SAVING', respaldo: 'BACKUP' };

/** Inicio del intervalo de 5 min que contiene `t`. */
export const floorInterval = (t: Date) => new Date(Math.floor(t.getTime() / INTERVAL_MS) * INTERVAL_MS);
/** Hora local de La Paz (0–24) de un instante, respecto del día que empieza en `dayStart`. */
const hourOf = (t: Date, dayStart: Date) => (t.getTime() - dayStart.getTime()) / 3_600_000;

interface Ctx {
  condominiumId: string;
  site: EmsSite;
  siteRow: EnergySite | null;
  hasSolar: boolean;
  hasEv: boolean;
  evMaxKw: number;
}

/**
 * EMS del condominio. Cada 5 minutos pide al proveedor (hoy simulado) el balance del intervalo, lo guarda como
 * EnergyReading y aplica el margen para EV a los cargadores. La curva, los acumulados y los indicadores salen
 * de esas lecturas.
 */
@Injectable()
export class EnergyService implements OnApplicationBootstrap {
  private readonly logger = new Logger('EMS');
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly smartcharge: SmartChargeService,
    @Inject(ENERGY_PROVIDER) private readonly provider: EnergyProvider,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    // Completa el día al arrancar, sin demorar el inicio de la API.
    setTimeout(() => void this.tick(), 2_000);
  }

  @Cron('*/5 * * * *')
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const condos = await this.prisma.condominium.findMany({ select: { id: true } });
      for (const c of condos) {
        try {
          await this.catchUp(c.id);
          await this.pushEvLimits(c.id);
        } catch (e) {
          this.logger.warn(`EMS ${c.id}: ${(e as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  // ------------------------------------------------------------------
  // Lecturas
  // ------------------------------------------------------------------

  private async context(condominiumId: string): Promise<Ctx> {
    const [siteRow, modules, chargers, policy] = await Promise.all([
      this.prisma.energySite.findUnique({ where: { condominiumId } }),
      this.prisma.condominiumModule.findMany({ where: { condominiumId, enabled: true }, select: { key: true } }),
      this.prisma.charger.count({ where: { condominiumId } }),
      this.prisma.chargingPolicy.findUnique({ where: { condominiumId } }),
    ]);
    const keys = modules.map((m) => m.key);
    const site: EmsSite = siteRow
      ? {
          pvKwp: siteRow.pvKwp,
          bessKwh: siteRow.bessKwh,
          bessKw: siteRow.bessKw,
          gridKw: siteRow.gridKw,
          baseKw: siteRow.baseKw,
          mode: TO_UI[siteRow.mode],
          reserve: siteRow.reservePct / 100,
          evFromBess: siteRow.evFromBess,
          exportSurplus: siteRow.exportSurplus,
        }
      : NO_SITE;
    return {
      condominiumId,
      site,
      siteRow,
      hasSolar: keys.includes('SMART_ENERGY') && site.pvKwp > 0,
      hasEv: keys.includes('SMART_CHARGE') && chargers > 0,
      evMaxKw: (policy ?? DEFAULT_POLICY).evMaxKw,
    };
  }

  /** Genera las lecturas que falten desde la última hasta ahora (al arrancar, desde las 00:00 de hoy). */
  async catchUp(condominiumId: string, now = new Date()) {
    const ctx = await this.context(condominiumId);
    const { start } = laPazDay(now);
    const last = await this.prisma.energyReading.findFirst({ where: { condominiumId, intervalMin: { lte: 60 } }, orderBy: { at: 'desc' } });
    const end = floorInterval(now);
    let from = last && last.at >= start ? last.at : start;
    let state: EmsState = last ? { soc: (last.socPct ?? FIRST_STATE.soc * 100) / 100, cloud: last.cloud ?? FIRST_STATE.cloud } : FIRST_STATE;
    if (from >= end) return 0;
    const ev = await this.evIntervals(condominiumId, from, end);
    const rows: Omit<EnergyReading, 'id'>[] = [];
    while (from < end) {
      const at = new Date(from.getTime() + INTERVAL_MS);
      const dayStart = laPazDay(new Date(at.getTime() - 1)).start;
      const s = await this.provider.sample({
        condominiumId,
        at,
        intervalMin: INTERVAL_MIN,
        hour: hourOf(at, dayStart),
        site: ctx.site,
        hasSolar: ctx.hasSolar,
        hasEv: ctx.hasEv,
        outage: ctx.siteRow?.outage ?? false,
        evMaxKw: ctx.evMaxKw,
        evKw: (ev.get(at.getTime()) ?? 0) / 1000,
        prev: state,
      });
      rows.push(this.toRow(condominiumId, at, s));
      state = s.state;
      from = at;
    }
    await this.prisma.energyReading.createMany({ data: rows, skipDuplicates: true });
    return rows.length;
  }

  private toRow(condominiumId: string, at: Date, s: EnergySample): Omit<EnergyReading, 'id'> {
    return {
      condominiumId,
      at,
      intervalMin: INTERVAL_MIN,
      pvW: s.pvW,
      loadW: s.loadW,
      evW: s.evW,
      gridW: s.gridW,
      exportW: s.exportW,
      curtailW: s.curtailW,
      bessChargeW: s.bessChargeW,
      bessDischargeW: s.bessDischargeW,
      socPct: s.socPct,
      shedW: s.shedW,
      evAvailableW: s.evAvailableW,
      outage: s.shedW > 0,
      cloud: s.state.cloud,
      source: this.provider.source,
    };
  }

  /** Potencia EV medida por intervalo de 5 min (clave: fin del intervalo): promedio por sesión, sumado entre sesiones. */
  private async evIntervals(condominiumId: string, from: Date, to: Date) {
    const readings = await this.prisma.meterValue.findMany({
      where: { timestamp: { gt: from, lte: to }, powerW: { not: null }, session: { condominiumId } },
      select: { sessionId: true, timestamp: true, powerW: true },
    });
    return evBins(readings);
  }

  /** Potencia EV de las sesiones activas ahora (W). */
  private async evNow(condominiumId: string) {
    const active = await this.prisma.chargeSession.findMany({ where: { condominiumId, status: 'ACTIVE' }, select: { powerW: true } });
    return { w: active.reduce((t, s) => t + (s.powerW ?? 0), 0), n: active.length };
  }

  /** Margen para EV según el estado instantáneo, aplicado a los cargadores (SetChargingProfile). */
  async pushEvLimits(condominiumId: string) {
    const live = await this.live(condominiumId);
    if (!live.hasEv) return;
    await this.smartcharge.applyPowerLimits(condominiumId, live.now.evAvailableW / 1000);
  }

  // ------------------------------------------------------------------
  // Consultas
  // ------------------------------------------------------------------

  /** Estado del condominio: lecturas de hoy y balance instantáneo con las reglas vigentes. */
  async live(condominiumId: string, now = new Date()): Promise<EnergyLive> {
    const ctx = await this.context(condominiumId);
    const { date, start } = laPazDay(now);
    const readings = await this.prisma.energyReading.findMany({ where: { condominiumId, intervalMin: { lte: 60 }, at: { gt: start, lte: now } }, orderBy: { at: 'asc' } });
    const last = readings[readings.length - 1];
    const ev = await this.evNow(condominiumId);
    // Intervalo en curso: se recalcula con las reglas y el estado de red actuales (no se guarda).
    const nowSample = await this.provider.sample({
      condominiumId,
      at: now,
      intervalMin: INTERVAL_MIN,
      hour: hourOf(now, start),
      site: ctx.site,
      hasSolar: ctx.hasSolar,
      hasEv: ctx.hasEv,
      outage: ctx.siteRow?.outage ?? false,
      evMaxKw: ctx.evMaxKw,
      evKw: ev.w / 1000,
      prev: last ? { soc: (last.socPct ?? 0) / 100, cloud: last.cloud ?? FIRST_STATE.cloud } : FIRST_STATE,
    });
    const day = totals(readings, ctx.siteRow?.gridCentsPerKwh ?? 80);
    const hasBess = ctx.hasSolar && ctx.site.bessKwh > 0;
    const hist: EnergyPoint[] = readings.map((r) => point(r, start, hasBess));
    hist.push({ h: hourOf(now, start), pvW: nowSample.pvW, loadW: nowSample.loadW, evW: nowSample.evW, gridW: nowSample.gridW, socPct: hasBess ? nowSample.socPct : null });
    return {
      source: this.provider.source,
      date,
      hasSolar: ctx.hasSolar,
      hasBess,
      hasEv: ctx.hasEv,
      mode: ctx.site.mode,
      outage: ctx.siteRow?.outage ?? false,
      gridLimitW: Math.round(ctx.site.gridKw * 1000),
      site: {
        ...this.rulesOf(ctx),
        pvKwp: ctx.site.pvKwp,
        bessKwh: ctx.site.bessKwh,
        bessKw: ctx.site.bessKw,
        emissionFactor: ctx.siteRow?.emissionFactor ?? 0.45,
        evMaxKw: ctx.evMaxKw,
      },
      now: {
        pvW: nowSample.pvW,
        loadW: nowSample.loadW,
        evW: nowSample.evW,
        gridW: nowSample.gridW,
        exportW: nowSample.exportW,
        curtailW: nowSample.curtailW,
        bessChargeW: nowSample.bessChargeW,
        bessDischargeW: nowSample.bessDischargeW,
        socPct: hasBess ? nowSample.socPct : null,
        shedW: nowSample.shedW,
        evAvailableW: nowSample.evAvailableW,
        evSessions: ev.n,
      },
      day,
      hist,
    };
  }

  /** Curva de un día ya registrado (fecha local YYYY-MM-DD). */
  async curve(condominiumId: string, date: string): Promise<EnergyPoint[]> {
    const { start, rows, hasBess } = await this.dayRows(condominiumId, date);
    return rows.map((r) => point(r, start, hasBess));
  }

  async totals(condominiumId: string, date: string) {
    const { rows } = await this.dayRows(condominiumId, date);
    const site = await this.prisma.energySite.findUnique({ where: { condominiumId } });
    return totals(rows, site?.gridCentsPerKwh ?? 80);
  }

  private async dayRows(condominiumId: string, date: string) {
    const start = new Date(`${date}T00:00:00-04:00`);
    const end = new Date(start.getTime() + 86_400_000);
    const [rows, site] = await Promise.all([
      this.prisma.energyReading.findMany({ where: { condominiumId, intervalMin: { lte: 60 }, at: { gt: start, lte: end } }, orderBy: { at: 'asc' } }),
      this.prisma.energySite.findUnique({ where: { condominiumId } }),
    ]);
    return { start, end, rows, hasBess: !!site && site.bessKwh > 0 };
  }

  private rulesOf(ctx: Ctx): EnergyRules {
    return {
      mode: ctx.site.mode,
      reservePct: ctx.siteRow?.reservePct ?? Math.round(ctx.site.reserve * 100),
      gridKw: ctx.site.gridKw,
      gridCentsPerKwh: ctx.siteRow?.gridCentsPerKwh ?? 80,
      evFromBess: ctx.site.evFromBess,
      exportSurplus: ctx.site.exportSurplus,
    };
  }

  async rules(condominiumId: string) {
    return this.rulesOf(await this.context(condominiumId));
  }

  // ------------------------------------------------------------------
  // Acciones
  // ------------------------------------------------------------------

  /** Reglas de prioridad y despacho (`fEms`). Rigen desde el intervalo en curso. */
  async setRules(ctx: RequestContext, dto: Partial<EnergyRules>) {
    const data = {
      ...(dto.mode ? { mode: TO_DB[dto.mode] } : {}),
      ...(dto.reservePct !== undefined ? { reservePct: Math.round(dto.reservePct) } : {}),
      ...(dto.gridKw !== undefined ? { gridKw: dto.gridKw } : {}),
      ...(dto.gridCentsPerKwh !== undefined ? { gridCentsPerKwh: dto.gridCentsPerKwh } : {}),
      ...(dto.evFromBess !== undefined ? { evFromBess: dto.evFromBess } : {}),
      ...(dto.exportSurplus !== undefined ? { exportSurplus: dto.exportSurplus } : {}),
    };
    await this.prisma.energySite.upsert({ where: { condominiumId: ctx.condominiumId }, create: { condominiumId: ctx.condominiumId, ...data }, update: data });
    await this.audit.log(ctx, 'EMS_RULES_UPDATED', 'EnergySite', ctx.condominiumId, { ...dto });
    await this.pushEvLimits(ctx.condominiumId).catch(() => undefined);
    return this.rules(ctx.condominiumId);
  }

  /**
   * Corte de red simulado: el BESS sostiene sólo las cargas críticas y se suspende la carga EV.
   * Abre o cierra un GridEvent y aplica el límite a los cargadores en el momento.
   */
  async setOutage(ctx: RequestContext, active: boolean) {
    const condominiumId = ctx.condominiumId;
    await this.catchUp(condominiumId);
    await this.prisma.$transaction(async (tx) => {
      await tx.energySite.upsert({ where: { condominiumId }, create: { condominiumId, outage: active }, update: { outage: active } });
      const open = await tx.gridEvent.findFirst({ where: { condominiumId, endedAt: null }, orderBy: { startedAt: 'desc' } });
      if (active && !open) await tx.gridEvent.create({ data: { condominiumId, kind: 'OUTAGE', simulated: true, createdById: ctx.userId } });
      if (!active && open) await tx.gridEvent.update({ where: { id: open.id }, data: { endedAt: new Date() } });
    });
    await this.audit.log(ctx, active ? 'GRID_OUTAGE_SIMULATED' : 'GRID_RESTORED', 'EnergySite', condominiumId);
    await this.pushEvLimits(condominiumId).catch(() => undefined);
    return this.live(condominiumId);
  }

  async assets(condominiumId: string): Promise<EnergyAssetInfo[]> {
    const rows = await this.prisma.energyAsset.findMany({ where: { condominiumId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((a) => ({ id: a.id, name: a.name, protocol: a.protocol, status: a.status as EnergyAssetInfo['status'] }));
  }
}

function point(r: EnergyReading, dayStart: Date, hasBess: boolean): EnergyPoint {
  return { h: hourOf(r.at, dayStart), pvW: r.pvW, loadW: r.loadW, evW: r.evW, gridW: r.gridW, socPct: hasBess ? r.socPct : null };
}

/** Acumulados del día a partir de las lecturas (W × minutos → Wh). */
export function totals(rows: Pick<EnergyReading, 'pvW' | 'loadW' | 'evW' | 'gridW' | 'exportW' | 'curtailW' | 'bessChargeW' | 'bessDischargeW' | 'intervalMin'>[], gridCentsPerKwh: number): EnergyLive['day'] {
  const d = { pvWh: 0, loadWh: 0, evWh: 0, gridWh: 0, exportWh: 0, curtailWh: 0, bessInWh: 0, bessOutWh: 0 };
  for (const r of rows) {
    const h = r.intervalMin / 60;
    d.pvWh += r.pvW * h;
    d.loadWh += r.loadW * h;
    d.evWh += r.evW * h;
    d.gridWh += r.gridW * h;
    d.exportWh += r.exportW * h;
    d.curtailWh += r.curtailW * h;
    d.bessInWh += r.bessChargeW * h;
    d.bessOutWh += r.bessDischargeW * h;
  }
  const out = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.round(v)])) as typeof d;
  return {
    ...out,
    selfPvWh: Math.max(0, out.pvWh - out.exportWh - out.curtailWh),
    gridCostCents: Math.round((out.gridWh / 1000) * gridCentsPerKwh),
  };
}

/** Energía propia sobre la demanda del día (`dayCover` del prototipo), 0–1. */
export function ownEnergyRate(day: Pick<EnergyLive['day'], 'loadWh' | 'evWh' | 'gridWh'>) {
  const dem = day.loadWh + day.evWh;
  return dem ? Math.max(0, dem - day.gridWh) / dem : 0;
}

/** Potencia EV por intervalo de 5 min (clave: fin del intervalo en ms). Promedio por sesión, sumado entre sesiones. */
export function evBins(readings: { sessionId: string; timestamp: Date; powerW: number | null }[]) {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const r of readings) {
    const end = Math.ceil(r.timestamp.getTime() / INTERVAL_MS) * INTERVAL_MS;
    const k = `${end}|${r.sessionId}`;
    const a = acc.get(k) ?? { sum: 0, n: 0 };
    a.sum += r.powerW ?? 0;
    a.n++;
    acc.set(k, a);
  }
  const out = new Map<number, number>();
  for (const [k, a] of acc) {
    const end = Number(k.split('|')[0]);
    out.set(end, (out.get(end) ?? 0) + a.sum / a.n);
  }
  for (const [k, v] of out) out.set(k, Math.round(v));
  return out;
}

