import type {
  AccessPassKind,
  AccessPassStatus,
  AssetStatus,
  AnnouncementType,
  ChargeBilling,
  ChargeStatus,
  ChargeType,
  ChargerReservationStatus,
  ChargerStatus,
  ConnectorStatus,
  ConnectorType,
  ModuleKey,
  ParcelStatus,
  PowerAllocation,
  TicketKind,
  PaymentMethod,
  PaymentStatus,
  ReservationStatus,
  ResidentType,
  Role,
  SessionStatus,
  TicketPriority,
  TicketStatus,
  VehicleKind,
  WalletTxType,
} from './enums';

/** Fechas viajan como cadenas ISO-8601. Importes en centavos (Bs) y energía en Wh. */
export type ISODate = string;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------- Autenticación ----------

export interface MembershipSummary {
  condominiumId: string;
  condominiumName: string;
  organizationName: string;
  role: Role;
  modules: ModuleKey[];
  units: { id: string; code: string }[];
}

export interface Me {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  memberships: MembershipSummary[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse extends AuthTokens {
  user: Me;
}

// ---------- Condominio ----------

export interface CondominiumSettings {
  currency: 'BOB';
  monthlyBudgetCents: number;
  dueDay: number;
  lateFeePercent: number;
  graceDays: number;
  autoEmitExpensas: boolean;
}

export interface Condominium {
  id: string;
  organizationId: string;
  name: string;
  address: string | null;
  city: string;
  timezone: string;
  logoUrl: string | null;
  settings: CondominiumSettings;
  modules: { key: ModuleKey; enabled: boolean }[];
}

// ---------- Unidades ----------

export interface UnitResident {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  type: ResidentType;
  isPrimary: boolean;
  rfidTag: string | null;
}

export interface Unit {
  id: string;
  code: string;
  block: string | null;
  floor: string | null;
  areaM2: number | null;
  coefficient: number;
  parkingSpots: string[];
  residents: UnitResident[];
  balanceCents?: number;
  /** Debe períodos anteriores al activo (`inMora` del prototipo). Sólo en GET /units. */
  inMora?: boolean;
}

// ---------- Finanzas ----------

export interface Charge {
  id: string;
  unitId: string;
  unitCode?: string;
  type: ChargeType;
  description: string;
  period: string | null;
  amountCents: number;
  paidCents: number;
  dueDate: ISODate;
  status: ChargeStatus;
  createdAt: ISODate;
}

export interface Payment {
  id: string;
  unitId: string;
  unitCode?: string;
  amountCents: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  receiptUrl: string | null;
  paidAt: ISODate;
  confirmedAt: ISODate | null;
  rejectionReason: string | null;
  createdByName?: string;
}

export interface AccountStatement {
  unit: { id: string; code: string };
  balanceCents: number;
  overdueCents: number;
  charges: Charge[];
  payments: Payment[];
}

/** Movimiento del libro: cargo (monto positivo) o pago (negativo). */
export interface LedgerMove {
  id: string;
  kind: 'charge' | 'payment';
  date: ISODate;
  unitCode: string;
  description: string;
  method: PaymentMethod | null;
  amountCents: number;
  /** Pagos: CONFIRMED = conciliado, PENDING = por conciliar. */
  paymentStatus: PaymentStatus | null;
}

/** Agregados de `V.finanzas` para el período activo (último período de expensas emitido). */
export interface FinanceSummary {
  period: string;
  nextPeriod: string;
  budgetCents: number;
  units: number;
  emittedCents: number;
  collectedCents: number;
  receivableCents: number;
  unitsWithBalance: number;
  unitsInMora: number;
  pendingPayments: number;
  byConcept: { expensa: number; extra: number; ev: number; reserva: number };
  movements: LedgerMove[];
}

// ---------- Convivencia ----------

export interface CommonArea {
  id: string;
  name: string;
  description: string | null;
  capacity: number | null;
  priceCents: number;
  requiresApproval: boolean;
  openTime: string;
  closeTime: string;
  photos: string[];
  rules: string | null;
  depositCents: number;
  slots: string[];
  maxPerSlot: number;
  active: boolean;
}

export interface Reservation {
  id: string;
  commonAreaId: string;
  commonAreaName?: string;
  unitId: string;
  unitCode?: string;
  startsAt: ISODate;
  endsAt: ISODate;
  status: ReservationStatus;
  notes: string | null;
  /** Sólo en la respuesta de cancelación: penalización aplicada (cancelación con menos de 24 h). */
  penaltyCents?: number;
}

export interface AccessPass {
  id: string;
  code: string;
  unitId: string;
  unitCode?: string;
  kind: AccessPassKind;
  visitorName: string;
  visitorDocument: string | null;
  vehiclePlate: string | null;
  validFrom: ISODate;
  validUntil: ISODate;
  maxUses: number;
  uses: number;
  status: AccessPassStatus;
}

/** Fila del "Registro de visitas": pase + estado derivado de la bitácora de portería. */
export interface AccessVisit extends AccessPass {
  state: 'autorizada' | 'dentro' | 'salio';
  /** Hora del último movimiento (ingreso o salida) o, si no hubo, inicio de la vigencia. */
  since: ISODate;
}

export interface AccessValidation {
  valid: boolean;
  message: string;
  pass?: AccessPass;
}

export interface AccessLog {
  id: string;
  direction: 'IN' | 'OUT';
  visitorName: string;
  unitCode: string | null;
  vehiclePlate: string | null;
  guardName: string | null;
  createdAt: ISODate;
}

export interface Parcel {
  id: string;
  unitId: string;
  unitCode?: string;
  carrier: string | null;
  description: string;
  recipientName: string | null;
  status: ParcelStatus;
  receivedAt: ISODate;
  deliveredAt: ISODate | null;
  deliveredTo: string | null;
}

export interface MaintenanceTicket {
  id: string;
  title: string;
  description: string;
  location: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  unitCode: string | null;
  reportedByName: string | null;
  assignedToName: string | null;
  source: 'MANUAL' | 'CHARGER_FAULT';
  /** Número de orden por condominio; se muestra como OT-<número>. */
  number: number | null;
  kind: TicketKind;
  provider: string | null;
  assetId: string | null;
  assetName: string | null;
  chargerId: string | null;
  closedAt: ISODate | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

/** Activo del inventario (prototipo admin: «Inventario de activos»). */
export interface Asset {
  id: string;
  code: string;
  name: string;
  category: string;
  location: string;
  status: AssetStatus;
  periodDays: number;
  lastServiceAt: ISODate | null;
  /** Último mantenimiento + frecuencia. */
  nextDueAt: ISODate | null;
  warrantyUntil: ISODate | null;
  chargerId: string | null;
}

/** Tarifas y políticas de uso de la carga EV. */
export interface ChargingPolicy {
  /** Tarifa EV vigente (Tariff activa). */
  centsPerKwh: number;
  evMaxKw: number;
  allocation: PowerAllocation;
  maxSessionMinutes: number | null;
  reservationGraceMinutes: number;
  idleFeeCentsPerHour: number;
  idleGraceMinutes: number;
  maxActiveSessionsPerUnit: number;
}

export interface Announcement {
  id: string;
  type: AnnouncementType;
  title: string;
  body: string;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaAction: string | null;
  progress: number | null;
  startsAt: ISODate | null;
  endsAt: ISODate | null;
  visible: boolean;
  sortOrder: number;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  readAt: ISODate | null;
  createdAt: ISODate;
}

export interface DashboardSummary {
  units: number;
  residents: number;
  monthBilledCents: number;
  monthCollectedCents: number;
  overdueCents: number;
  overdueUnits: number;
  pendingPayments: number;
  openTickets: number;
  upcomingReservations: number;
  parcelsWaiting: number;
  smartCharge?: {
    chargers: number;
    connectorsAvailable: number;
    activeSessions: number;
    monthEnergyWh: number;
    monthRevenueCents: number;
    /** Cargadores en falla o sin conexión. */
    chargersFaulted: number;
  };
}

/** Tipo de novedad: mismo código de color que el prototipo (.d-ev, .d-fail, .d-pay, .d-acc, .d-en). */
export type FeedType = 'ev' | 'fail' | 'pay' | 'acc' | 'en' | 'ok' | 'info';

/** Ítem de "Novedades del día" (Control Room). */
export interface FeedItem {
  at: string;
  type: FeedType;
  msg: string;
}

// ---------- Energía (SMART ENERGY) ----------

export type EnergyMode = 'solar' | 'tarifa' | 'respaldo';

/** Muestra de la curva de potencia (cada 15 min). Potencias en W; h = hora del día (0–24). */
export interface EnergyPoint {
  h: number;
  pvW: number;
  loadW: number;
  evW: number;
  gridW: number;
  /** Estado de carga del BESS 0–100, o null si no hay BESS. */
  socPct: number | null;
}

/**
 * Estado energético del condominio. `source` indica de dónde salen FV, BESS, red y consumo:
 * 'simulado' mientras no estén integrados los equipos (Huawei FusionSolar, fase 4).
 * La carga EV siempre sale de las sesiones reales de SMART CHARGE.
 */
export interface EnergyLive {
  source: 'simulado' | 'huawei';
  date: string;
  hasSolar: boolean;
  hasBess: boolean;
  hasEv: boolean;
  mode: EnergyMode;
  outage: boolean;
  gridLimitW: number;
  now: {
    pvW: number;
    loadW: number;
    evW: number;
    gridW: number;
    exportW: number;
    bessChargeW: number;
    bessDischargeW: number;
    socPct: number | null;
    evSessions: number;
  };
  day: { pvWh: number; loadWh: number; evWh: number; gridWh: number };
  hist: EnergyPoint[];
}

// ---------- SMART CHARGE ----------

export interface Connector {
  id: string;
  connectorNumber: number;
  type: ConnectorType;
  maxPowerKw: number;
  status: ConnectorStatus;
  parkingSpot: string | null;
}

export interface Charger {
  id: string;
  name: string;
  chargePointId: string;
  vendor: string | null;
  model: string | null;
  location: string | null;
  maxPowerKw: number;
  status: ChargerStatus;
  lastHeartbeatAt: ISODate | null;
  /** Cargador privado de una unidad (null = uso compartido). */
  ownerUnitId: string | null;
  ownerUnitCode: string | null;
  connectors: Connector[];
}

export interface Tariff {
  id: string;
  name: string;
  centsPerKwh: number;
  solarCentsPerKwh: number | null;
  solarStartHour: number | null;
  solarEndHour: number | null;
  active: boolean;
}

export interface EnergyPack {
  id: string;
  name: string;
  description: string | null;
  energyWh: number;
  priceCents: number;
  validStartHour: number | null;
  validEndHour: number | null;
  vehicleKind: VehicleKind | null;
  active: boolean;
}

export interface WalletTx {
  id: string;
  type: WalletTxType;
  energyWh: number;
  description: string;
  createdAt: ISODate;
}

export interface Wallet {
  id: string;
  unitId: string;
  balanceWh: number;
  transactions: WalletTx[];
}

export interface ChargerReservation {
  id: string;
  connectorId: string;
  chargerName?: string;
  connectorNumber?: number;
  unitId: string;
  startsAt: ISODate;
  endsAt: ISODate;
  targetSoc: number;
  vehicleKind: VehicleKind;
  status: ChargerReservationStatus;
}

export interface ChargeSession {
  id: string;
  transactionId: number;
  connectorId: string;
  chargerName?: string;
  connectorNumber?: number;
  unitId: string | null;
  unitCode?: string | null;
  userName?: string | null;
  status: SessionStatus;
  billing: ChargeBilling;
  vehicleKind: VehicleKind;
  targetSoc: number;
  startedAt: ISODate | null;
  endedAt: ISODate | null;
  meterStartWh: number | null;
  meterStopWh: number | null;
  energyWh: number;
  powerW: number | null;
  soc: number | null;
  costCents: number;
  centsPerKwh: number;
  stopReason: string | null;
  vehicleLabel: string | null;
  batteryKwh: number | null;
  startSoc: number | null;
  priority: number;
  /** Ocupación después de terminar (minutos) y su cargo, si correspondió. */
  idleMinutes: number | null;
  idleFeeCents: number;
  createdAt: ISODate;
}

export interface EstimateRequest {
  connectorId: string;
  vehicleKind: VehicleKind;
  currentSoc: number;
  targetSoc: number;
  batteryKwh?: number;
}

export interface EstimateResponse {
  energyWh: number;
  minutes: number;
  costCents: number;
  effectiveKw: number;
  centsPerKwh: number;
  tariffName: string;
  walletBalanceWh: number | null;
}
