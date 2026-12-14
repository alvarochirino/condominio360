import { Controller, Get, Inject, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { EnergyLive } from '@condominio360/shared';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { laPazDay } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_SITE, ENERGY_PROVIDER, type EnergyProvider } from './energy.provider';
import { SimulatedEnergyProvider } from './simulated.provider';

/**
 * Energía del condominio (provisorio, fase 1). FV, BESS, red y consumo salen del proveedor configurado
 * (hoy simulado); la carga EV sale de las sesiones y lecturas reales de SMART CHARGE.
 * La fase 4 agrega EnergySite, reglas de despacho y el proveedor Huawei.
 */
@ApiTags('energy')
@ApiBearerAuth()
@Controller('energy')
export class EnergyController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENERGY_PROVIDER) private readonly provider: EnergyProvider,
  ) {}

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO')
  @Get('live')
  async live(@Ctx() ctx: RequestContext): Promise<EnergyLive> {
    const condominiumId = ctx.condominiumId;
    const { date, minuteOfDay, start } = laPazDay();
    const hasEvModule = ctx.modules.includes('SMART_CHARGE');

    const [chargers, active, readings] = hasEvModule
      ? await Promise.all([
          this.prisma.charger.count({ where: { condominiumId } }),
          this.prisma.chargeSession.findMany({ where: { condominiumId, status: 'ACTIVE' }, select: { powerW: true } }),
          this.prisma.meterValue.findMany({
            where: { timestamp: { gte: start }, powerW: { not: null }, session: { condominiumId } },
            select: { sessionId: true, timestamp: true, powerW: true },
          }),
        ])
      : [0, [], []];

    return this.provider.live({
      condominiumId,
      date,
      minuteOfDay,
      hasSolar: ctx.modules.includes('SMART_ENERGY'),
      hasEv: hasEvModule && chargers > 0,
      site: DEFAULT_SITE,
      evSlotsW: evSlots(readings, start),
      evNowW: active.reduce((s, x) => s + (x.powerW ?? 0), 0),
      evSessions: active.length,
    });
  }
}

/** Potencia EV por franja de 15 min: promedio por sesión dentro de la franja, sumado entre sesiones. */
export function evSlots(readings: { sessionId: string; timestamp: Date; powerW: number | null }[], dayStart: Date): number[] {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const r of readings) {
    const slot = Math.floor((r.timestamp.getTime() - dayStart.getTime()) / 900_000);
    if (slot < 0 || slot > 95) continue;
    const k = `${slot}|${r.sessionId}`;
    const a = acc.get(k) ?? { sum: 0, n: 0 };
    a.sum += r.powerW ?? 0;
    a.n++;
    acc.set(k, a);
  }
  const out = new Array<number>(96).fill(0);
  for (const [k, a] of acc) out[Number(k.split('|')[0])] += a.sum / a.n;
  return out.map(Math.round);
}

@Module({
  controllers: [EnergyController],
  providers: [{ provide: ENERGY_PROVIDER, useClass: SimulatedEnergyProvider }],
})
export class EnergyModule {}
