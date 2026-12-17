/**
 * Enumeraciones del dominio. Deben coincidir con los enums de apps/api/prisma/schema.prisma.
 */

export const Role = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ORG_ADMIN: 'ORG_ADMIN',
  ADMINISTRADOR: 'ADMINISTRADOR',
  CONTADOR: 'CONTADOR',
  GUARDIA: 'GUARDIA',
  TECNICO: 'TECNICO',
  RESIDENTE: 'RESIDENTE',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Roles que operan el panel web de administración. */
export const STAFF_ROLES: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO'];
/** Roles con permisos financieros. */
export const FINANCE_ROLES: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR'];
/** Roles de gestión general del condominio. */
export const MANAGER_ROLES: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'ADMINISTRADOR'];

export const ModuleKey = {
  CORE: 'CORE',
  SMART_CHARGE: 'SMART_CHARGE',
  SMART_ENERGY: 'SMART_ENERGY',
  COMMUNITY: 'COMMUNITY',
  PAY: 'PAY',
  ACCESS: 'ACCESS',
  FACILITY: 'FACILITY',
  ANALYTICS: 'ANALYTICS',
  PETS: 'PETS',
} as const;
export type ModuleKey = (typeof ModuleKey)[keyof typeof ModuleKey];

/** Módulos contratables en el orden y con los nombres de `ALLMODS` del prototipo admin. CORE siempre está activo. */
export const ALL_MODULES: readonly { key: ModuleKey; label: string }[] = [
  { key: 'COMMUNITY', label: 'Comunidad' },
  { key: 'PAY', label: 'Pagos' },
  { key: 'ACCESS', label: 'Accesos' },
  { key: 'SMART_CHARGE', label: 'Movilidad EV' },
  { key: 'SMART_ENERGY', label: 'Energía' },
  { key: 'FACILITY', label: 'Mantenimiento' },
  { key: 'ANALYTICS', label: 'Indicadores' },
  { key: 'PETS', label: 'Mascotas' },
];

export const ResidentType = { OWNER: 'OWNER', TENANT: 'TENANT', FAMILY: 'FAMILY' } as const;
export type ResidentType = (typeof ResidentType)[keyof typeof ResidentType];

export const ChargeType = {
  EXPENSA: 'EXPENSA',
  EXTRAORDINARIA: 'EXTRAORDINARIA',
  MULTA: 'MULTA',
  RECARGO_MORA: 'RECARGO_MORA',
  RESERVA: 'RESERVA',
  EV_CHARGING: 'EV_CHARGING',
  ENERGY_PACK: 'ENERGY_PACK',
  SERVICIO: 'SERVICIO',
} as const;
export type ChargeType = (typeof ChargeType)[keyof typeof ChargeType];

export const ChargeStatus = { PENDING: 'PENDING', PARTIAL: 'PARTIAL', PAID: 'PAID', VOID: 'VOID' } as const;
export type ChargeStatus = (typeof ChargeStatus)[keyof typeof ChargeStatus];

export const PaymentMethod = {
  QR: 'QR',
  TRANSFER: 'TRANSFER',
  CASH: 'CASH',
  CARD: 'CARD',
  EWALLET: 'EWALLET',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const ReservationStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type ReservationStatus = (typeof ReservationStatus)[keyof typeof ReservationStatus];

export const AccessPassStatus = { ACTIVE: 'ACTIVE', USED: 'USED', EXPIRED: 'EXPIRED', REVOKED: 'REVOKED' } as const;
export type AccessPassStatus = (typeof AccessPassStatus)[keyof typeof AccessPassStatus];

export const AccessPassKind = { VISIT: 'VISIT', DELIVERY: 'DELIVERY', PROVIDER: 'PROVIDER', MOVING: 'MOVING' } as const;
export type AccessPassKind = (typeof AccessPassKind)[keyof typeof AccessPassKind];

export const AccessDirection = { IN: 'IN', OUT: 'OUT' } as const;
export type AccessDirection = (typeof AccessDirection)[keyof typeof AccessDirection];

export const ParcelStatus = { RECEIVED: 'RECEIVED', DELIVERED: 'DELIVERED' } as const;
export type ParcelStatus = (typeof ParcelStatus)[keyof typeof ParcelStatus];

export const TicketStatus = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

/** Tipo de orden de trabajo (prototipo: preventivo / correctivo). */
export const TicketKind = { PREVENTIVE: 'PREVENTIVE', CORRECTIVE: 'CORRECTIVE' } as const;
export type TicketKind = (typeof TicketKind)[keyof typeof TicketKind];

/** Asignación de potencia EV. */
export const PowerAllocation = { PRIORITY: 'PRIORITY', EQUAL: 'EQUAL' } as const;
export type PowerAllocation = (typeof PowerAllocation)[keyof typeof PowerAllocation];

export const AssetStatus = {
  OPERATIONAL: 'OPERATIONAL',
  MAINTENANCE: 'MAINTENANCE',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
} as const;
export type AssetStatus = (typeof AssetStatus)[keyof typeof AssetStatus];

export const TicketPriority = { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT' } as const;
export type TicketPriority = (typeof TicketPriority)[keyof typeof TicketPriority];

export const AnnouncementType = {
  ALQUILER: 'ALQUILER',
  OBRA: 'OBRA',
  EVENTO: 'EVENTO',
  PAGO: 'PAGO',
  AVISO: 'AVISO',
} as const;
export type AnnouncementType = (typeof AnnouncementType)[keyof typeof AnnouncementType];

// ---------- SMART CHARGE ----------

export const ChargerStatus = {
  OFFLINE: 'OFFLINE',
  AVAILABLE: 'AVAILABLE',
  OCCUPIED: 'OCCUPIED',
  FAULTED: 'FAULTED',
  UNAVAILABLE: 'UNAVAILABLE',
} as const;
export type ChargerStatus = (typeof ChargerStatus)[keyof typeof ChargerStatus];

export const ConnectorStatus = {
  AVAILABLE: 'AVAILABLE',
  PREPARING: 'PREPARING',
  CHARGING: 'CHARGING',
  SUSPENDED: 'SUSPENDED',
  FINISHING: 'FINISHING',
  RESERVED: 'RESERVED',
  UNAVAILABLE: 'UNAVAILABLE',
  FAULTED: 'FAULTED',
} as const;
export type ConnectorStatus = (typeof ConnectorStatus)[keyof typeof ConnectorStatus];

export const ConnectorType = { TYPE2: 'TYPE2', CCS2: 'CCS2', GBT_AC: 'GBT_AC', GBT_DC: 'GBT_DC', SCHUKO: 'SCHUKO' } as const;
export type ConnectorType = (typeof ConnectorType)[keyof typeof ConnectorType];

export const VehicleKind = { AUTO: 'AUTO', MOTO: 'MOTO' } as const;
export type VehicleKind = (typeof VehicleKind)[keyof typeof VehicleKind];

export const SessionStatus = {
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;
export type SessionStatus = (typeof SessionStatus)[keyof typeof SessionStatus];

/** Cómo se cobra una sesión de carga. */
export const ChargeBilling = {
  WALLET: 'WALLET',
  EXPENSAS: 'EXPENSAS',
  QR_AL_TERMINAR: 'QR_AL_TERMINAR',
  TARJETA_AL_TERMINAR: 'TARJETA_AL_TERMINAR',
} as const;
export type ChargeBilling = (typeof ChargeBilling)[keyof typeof ChargeBilling];

export const ChargerReservationStatus = {
  BOOKED: 'BOOKED',
  USED: 'USED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;
export type ChargerReservationStatus = (typeof ChargerReservationStatus)[keyof typeof ChargerReservationStatus];

export const WalletTxType = { PURCHASE: 'PURCHASE', CONSUMPTION: 'CONSUMPTION', ADJUSTMENT: 'ADJUSTMENT' } as const;
export type WalletTxType = (typeof WalletTxType)[keyof typeof WalletTxType];

/** Etiquetas en español para las interfaces. */
export const LABELS = {
  role: {
    SUPER_ADMIN: 'Superadministrador',
    ORG_ADMIN: 'Administrador de organización',
    ADMINISTRADOR: 'Administración',
    CONTADOR: 'Contador',
    GUARDIA: 'Guardia',
    TECNICO: 'Técnico',
    RESIDENTE: 'Residente',
  } satisfies Record<Role, string>,
  chargeType: {
    EXPENSA: 'Expensa',
    EXTRAORDINARIA: 'Cuota extraordinaria',
    MULTA: 'Multa',
    RECARGO_MORA: 'Recargo por mora',
    RESERVA: 'Reserva de área',
    EV_CHARGING: 'Carga de vehículo',
    ENERGY_PACK: 'Pack de energía',
    SERVICIO: 'Servicio',
  } satisfies Record<ChargeType, string>,
  connectorStatus: {
    AVAILABLE: 'Libre',
    PREPARING: 'Preparando',
    CHARGING: 'Cargando',
    SUSPENDED: 'En pausa',
    FINISHING: 'Finalizando',
    RESERVED: 'Reservado',
    UNAVAILABLE: 'No disponible',
    FAULTED: 'Con falla',
  } satisfies Record<ConnectorStatus, string>,
  ticketStatus: {
    OPEN: 'Abierto',
    IN_PROGRESS: 'En curso',
    RESOLVED: 'Resuelto',
    CLOSED: 'Cerrado',
  } satisfies Record<TicketStatus, string>,
  reservationStatus: {
    PENDING: 'Pendiente',
    APPROVED: 'Aprobada',
    REJECTED: 'Rechazada',
    CANCELLED: 'Cancelada',
  } satisfies Record<ReservationStatus, string>,
  paymentStatus: {
    PENDING: 'Por confirmar',
    CONFIRMED: 'Confirmado',
    REJECTED: 'Rechazado',
  } satisfies Record<PaymentStatus, string>,
  /** Nombres de los métodos de pago tal como los muestra el prototipo (METH). */
  paymentMethod: {
    QR: 'QR interoperable',
    TRANSFER: 'Transferencia',
    CARD: 'Tarjeta (proveedor)',
    CASH: 'Efectivo',
    EWALLET: 'Billetera electrónica',
  } satisfies Record<PaymentMethod, string>,
  /** Tipo de OT como lo escribe el prototipo admin (`V.facility`). */
  ticketKind: { PREVENTIVE: 'preventivo', CORRECTIVE: 'correctivo' } satisfies Record<TicketKind, string>,
  /** Opciones de «Asignación de potencia» del prototipo admin. */
  powerAllocation: {
    PRIORITY: 'Por prioridad y orden de llegada',
    EQUAL: 'Reparto equitativo',
  } satisfies Record<PowerAllocation, string>,
  /** Tipos de ingreso del prototipo admin (`TY` en V.accesos). */
  accessPassKind: {
    VISIT: 'Visita',
    DELIVERY: 'Delivery',
    PROVIDER: 'Proveedor',
    MOVING: 'Mudanza',
  } satisfies Record<AccessPassKind, string>,
} as const;
