import type { Prisma } from '@prisma/client';
import type { MaintenanceTicket } from '@condominio360/shared';

type Db = Prisma.TransactionClient;

/** Primera orden de cada condominio: OT-1001 (como en el prototipo admin). */
export const FIRST_TICKET_NUMBER = 1001;

/** Siguiente número de orden del condominio. */
export async function nextTicketNumber(db: Db, condominiumId: string) {
  const last = await db.maintenanceTicket.aggregate({ where: { condominiumId }, _max: { number: true } });
  return Math.max(FIRST_TICKET_NUMBER - 1, last._max.number ?? 0) + 1;
}

export const ticketInclude = {
  unit: { select: { code: true } },
  reportedBy: { select: { fullName: true } },
  assignedTo: { select: { fullName: true } },
  asset: { select: { name: true } },
} satisfies Prisma.MaintenanceTicketInclude;

export function toTicket(t: Prisma.MaintenanceTicketGetPayload<{ include: typeof ticketInclude }>): MaintenanceTicket {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    location: t.location,
    priority: t.priority,
    status: t.status,
    unitCode: t.unit?.code ?? null,
    reportedByName: t.reportedBy?.fullName ?? null,
    assignedToName: t.assignedTo?.fullName ?? null,
    source: t.source,
    number: t.number,
    kind: t.kind,
    provider: t.provider,
    assetId: t.assetId,
    assetName: t.asset?.name ?? null,
    chargerId: t.chargerId,
    closedAt: t.closedAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * Cargador reparado: cierra sus órdenes abiertas y lo deja disponible (prototipo `repair`).
 * Si el equipo sigue con falla, el próximo StatusNotification OCPP lo vuelve a marcar.
 */
export async function markChargerRepaired(db: Db, chargerId: string) {
  const now = new Date();
  const charger = await db.charger.findUnique({ where: { id: chargerId }, select: { enabled: true, lastHeartbeatAt: true } });
  const online = !!charger?.enabled && !!charger.lastHeartbeatAt && now.getTime() - charger.lastHeartbeatAt.getTime() < 15 * 60_000;
  const closed = await db.maintenanceTicket.updateMany({
    where: { chargerId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
    data: { status: 'CLOSED', closedAt: now },
  });
  await db.connector.updateMany({
    where: { chargerId, status: 'FAULTED' },
    data: { status: online ? 'AVAILABLE' : 'UNAVAILABLE', errorCode: null },
  });
  await db.charger.updateMany({
    where: { id: chargerId, status: { in: ['FAULTED', 'UNAVAILABLE'] } },
    data: { status: online ? 'AVAILABLE' : 'OFFLINE' },
  });
  await db.asset.updateMany({
    where: { chargerId },
    data: { status: 'OPERATIONAL', lastServiceAt: now },
  });
  return closed.count;
}
