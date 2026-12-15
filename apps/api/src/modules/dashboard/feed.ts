import { ALL_MODULES, formatBs, type FeedItem, type FeedType } from '@condominio360/shared';
import { periodLabel } from '../../common/time';

/**
 * "Novedades del día" del Control Room (prototipo admin: `ev(t,type,msg)` + `#cFeed`).
 * Se arma con tres fuentes reales: auditoría, notificaciones al personal del condominio y sesiones de carga.
 * Funciones puras: el controlador junta los datos y acá sólo se redactan los mensajes.
 */

const kwh = (wh: number) => (wh / 1000).toLocaleString('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export interface AuditRow {
  createdAt: Date;
  action: string;
  entityId: string | null;
  data: unknown;
}

/** Datos auxiliares para redactar (códigos de unidad, nombres de cargadores, etc.). */
export interface FeedLookups {
  paymentUnit: Map<string, string>;
  passInfo: Map<string, { visitor: string; unit: string | null }>;
  parcelUnit: Map<string, string>;
  chargerName: Map<string, string>;
}

/** Acciones de auditoría que se muestran y su redacción. Las que no figuran (inicios de sesión, cambios de
 *  publicaciones, etc.) no son novedades operativas, o ya llegan como notificación al personal. */
export function auditToFeed(a: AuditRow, l: FeedLookups): FeedItem | null {
  const d = (a.data ?? {}) as Record<string, unknown>;
  const at = a.createdAt.toISOString();
  const item = (type: FeedType, msg: string): FeedItem => ({ at, type, msg });
  const id = a.entityId ?? '';
  switch (a.action) {
    case 'PAYMENT_CONFIRMED': {
      const u = l.paymentUnit.get(id);
      return item('pay', `Pago confirmado de ${formatBs(Number(d.amountCents ?? 0))}${u ? ` · ${u}` : ''}`);
    }
    case 'PAYMENT_REJECTED':
      return item('fail', `Pago rechazado${l.paymentUnit.get(id) ? ` · ${l.paymentUnit.get(id)}` : ''}`);
    case 'EXPENSAS_EMITTED': {
      const n = Number(d.created ?? 0);
      if (!n) return null; // período ya emitido: no hubo cambios
      return item('pay', `Expensas ${periodLabel(String(d.period ?? ''))} emitidas a ${n} ${n === 1 ? 'unidad' : 'unidades'}`);
    }
    case 'PASS_CREATED': {
      const p = l.passInfo.get(id);
      return item('acc', `QR emitido para ${p?.visitor ?? d.visitor ?? 'visita'}${p?.unit ? ` → ${p.unit}` : ''}`);
    }
    case 'PASS_REVOKED':
      return item('acc', `QR revocado: ${l.passInfo.get(id)?.visitor ?? 'visita'}`);
    case 'PARCEL_RECEIVED':
      return item('acc', `Paquete recibido para ${l.parcelUnit.get(id) ?? 'una unidad'}`);
    case 'PARCEL_DELIVERED':
      return item('acc', `Paquete entregado a ${l.parcelUnit.get(id) ?? 'la unidad'}`);
    case 'CHARGER_RESET':
    case 'CHARGER_DISABLE':
    case 'CHARGER_ENABLE': {
      const verb = { CHARGER_RESET: 'reinicio solicitado', CHARGER_DISABLE: 'deshabilitado por el operador', CHARGER_ENABLE: 'habilitado por el operador' }[a.action];
      return item(a.action === 'CHARGER_DISABLE' ? 'fail' : 'ok', `${l.chargerName.get(id) ?? 'Cargador'}: ${verb}`);
    }
    case 'TARIFF_UPDATED':
      return item('ev', `Tarifa de carga actualizada a ${formatBs(Number(d.centsPerKwh ?? 0))}/kWh`);
    case 'MODULE_ENABLED':
    case 'MODULE_DISABLED':
      return item(d.key === 'SMART_ENERGY' ? 'en' : 'info', `Módulo ${ALL_MODULES.find((m) => m.key === d.key)?.label ?? String(d.key ?? '').replace('_', ' ')} ${a.action === 'MODULE_ENABLED' ? 'activado' : 'desactivado'}`);
    case 'GRID_OUTAGE_SIMULATED':
      return item('fail', 'Corte de red: BESS sostiene cargas críticas');
    case 'GRID_RESTORED':
      return item('ok', 'Red eléctrica restablecida');
    case 'RESERVATION_APPROVED':
      return item('info', 'Reserva aprobada');
    case 'RESERVATION_REJECTED':
      return item('info', 'Reserva rechazada');
    case 'RESERVATION_CANCELLED':
      return item('info', 'Reserva cancelada');
    default:
      return null;
  }
}

export interface StaffNotificationRow {
  createdAt: Date;
  title: string;
  body: string;
}

const NOTIF_TYPE: Record<string, FeedType> = {
  'Falla en cargador': 'fail',
  'Pago por confirmar': 'pay',
  'Nuevo ticket de mantenimiento': 'info',
  'Reserva por aprobar': 'info',
};

/** Notificaciones al personal: la misma se crea una vez por destinatario, así que se agrupan. */
export function notificationsToFeed(rows: StaffNotificationRow[]): FeedItem[] {
  const seen = new Set<string>();
  const out: FeedItem[] = [];
  for (const n of rows) {
    const key = `${n.title}|${n.body}|${Math.floor(n.createdAt.getTime() / 60_000)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const type = NOTIF_TYPE[n.title] ?? 'info';
    const msg = type === 'fail' ? n.body : `${n.title} · ${n.body}`;
    out.push({ at: n.createdAt.toISOString(), type, msg });
  }
  return out;
}

export interface SessionRow {
  startedAt: Date | null;
  endedAt: Date | null;
  status: string;
  energyWh: number;
  costCents: number;
  stopReason: string | null;
  vehicleKind: string;
  charger: string;
  unit: string | null;
}

/** Inicio y fin de cargas del día, con la redacción del prototipo ("EV-04: inicia carga … · C-03"). */
export function sessionsToFeed(rows: SessionRow[], dayStart: Date): FeedItem[] {
  const out: FeedItem[] = [];
  for (const s of rows) {
    const who = s.unit ? ` · ${s.unit}` : '';
    const veh = s.vehicleKind === 'MOTO' ? 'moto' : 'auto';
    if (s.startedAt && s.startedAt >= dayStart) out.push({ at: s.startedAt.toISOString(), type: 'ev', msg: `${s.charger}: inicia carga ${veh}${who}` });
    // Sólo cargas que llegaron a empezar (las canceladas o rechazadas antes de iniciar no son novedad).
    if (s.startedAt && s.endedAt && s.endedAt >= dayStart && (s.status === 'COMPLETED' || s.status === 'FAILED')) {
      const failed = s.status === 'FAILED';
      // OCPP 1.6: Remote/Local = detenida por la app o en el cargador; cualquier otro motivo = terminó sola.
      const stopped = s.stopReason === 'Remote' || s.stopReason === 'Local';
      const what = failed ? 'carga interrumpida por falla' : stopped ? 'carga detenida' : 'carga completa';
      out.push({
        at: s.endedAt.toISOString(),
        type: failed ? 'fail' : 'ev',
        msg: `${s.charger}: ${what} · ${kwh(s.energyWh)} kWh → ${formatBs(s.costCents)}${s.unit ? ` a ${s.unit}` : ''}`,
      });
    }
  }
  return out;
}

export function mergeFeed(...lists: FeedItem[][]): FeedItem[] {
  return lists.flat().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}
