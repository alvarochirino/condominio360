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
  /** Portería 24 horas (prototipo app «Interno 100»). */
  gateLabel: string;
  gatePhone: string | null;
  /** Fase 9: el guardia tiene que sacar foto del paquete al recibirlo. */
  parcelPhotoRequired: boolean;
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
  concept: string | null;
  createdByName?: string;
}

/**
 * Cobro iniciado desde la hoja de pago de la app (`paySheet`). El pago queda PENDING hasta que la pasarela
 * lo confirma (webhook o consulta de estado). `qrPayload` sólo en QR; `redirectUrl` en tarjeta y billetera;
 * `bank` en transferencia.
 */
export interface PaymentCheckout {
  payment: Payment;
  provider: string;
  /** true mientras la pasarela sea el proveedor simulado (sin banco real detrás). */
  simulated: boolean;
  expiresAt: ISODate | null;
  qrPayload: string | null;
  redirectUrl: string | null;
  bank: { holder: string; bank: string; reference: string } | null;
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
  /** Deuda vencida de las unidades en mora (saldo menos lo cargado en el período activo). */
  moraDebtCents: number;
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
  motive?: string | null;
  guests?: number | null;
  honoree?: string | null;
  /** Código del pase pa’ los invitados. */
  passCode?: string | null;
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
  deliveryMode?: string | null;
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
  pickupCode?: string | null;
  receivedByName?: string | null;
  /** Fase 9: opción de la lista elegida y foto del guardia (URL firmada, vence). */
  optionId?: string | null;
  photoUrl?: string | null;
}

/** Fase 9: opciones de paquetería del condominio. */
export type ParcelOptionKind = 'DESCRIPCION' | 'EMPRESA';
export interface ParcelOption {
  id: string;
  kind: ParcelOptionKind;
  label: string;
  /** «Otro/Otra»: habilita el texto libre. */
  freeText: boolean;
  sortOrder: number;
  active: boolean;
}
export interface ParcelInput {
  unitId: string;
  /** Opción de descripción; si es «Otro», va el texto en `description`. */
  optionId?: string;
  description?: string;
  /** Opción de empresa; si es «Otra», va el texto en `carrier`. */
  carrierOptionId?: string;
  carrier?: string;
  recipientName?: string;
  photoFileId?: string;
}

/** Fase 9: contactos que el residente llama desde Más. */
export type EmergencyKind = 'ADMINISTRACION' | 'BOMBEROS' | 'POLICIA' | 'AMBULANCIA' | 'OTRO';
export interface EmergencyContact {
  id: string;
  kind: EmergencyKind;
  label: string;
  phone: string;
  sortOrder: number;
  active: boolean;
}
/** Portería y administración se atienden por intercomunicador (tono simulado); el resto marca directo. */
export const SIMULATED_CALL_KINDS: readonly EmergencyKind[] = ['ADMINISTRACION'];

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

export interface AnnouncementDate {
  label: string;
  text: string;
  hot?: boolean;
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
  /** Ilustración de ejemplo (`slideArt`) cuando no hay foto. */
  art: string | null;
  /** Fechas destacadas del carrusel (`dates`). */
  dates: AnnouncementDate[];
  /** Etapas de la obra y responsable (hoja de detalle). */
  details: string[];
  responsible: string | null;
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

/** Modo del EMS: autoconsumo solar, ahorro en punta (BESS 18–23 h) o respaldo (BESS ≥ 90 %). */
export type EnergyMode = 'solar' | 'tarifa' | 'respaldo';

/** Muestra de la curva de potencia (cada 5 min). Potencias en W; h = hora del día (0–24). */
export interface EnergyPoint {
  h: number;
  pvW: number;
  loadW: number;
  evW: number;
  gridW: number;
  /** Estado de carga del BESS 0–100, o null si no hay BESS. */
  socPct: number | null;
}

/** Reglas de prioridad y despacho (formulario `fEms`). */
export interface EnergyRules {
  mode: EnergyMode;
  /** Reserva mínima del BESS (%). */
  reservePct: number;
  /** Límite de importación de red (kW). */
  gridKw: number;
  /** Tarifa de red (centavos de Bs por kWh). */
  gridCentsPerKwh: number;
  /** El BESS puede alimentar cargadores EV. */
  evFromBess: boolean;
  /** Inyectar excedentes a la red. */
  exportSurplus: boolean;
}

/** Sitio energético: equipos instalados, reglas y parámetros de ejemplo. */
export interface EnergySiteInfo extends EnergyRules {
  pvKwp: number;
  bessKwh: number;
  bessKw: number;
  /** Factor de emisión de ejemplo (kg CO₂/kWh). */
  emissionFactor: number;
  /** Límite total EV (kW), de las políticas de carga. */
  evMaxKw: number;
}

/**
 * Estado energético del condominio. `source` indica de dónde salen FV, BESS, red y consumo:
 * 'simulado' mientras no estén integrados los equipos Huawei. La carga EV sale de las sesiones reales.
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
  site: EnergySiteInfo;
  now: {
    pvW: number;
    loadW: number;
    evW: number;
    gridW: number;
    exportW: number;
    curtailW: number;
    bessChargeW: number;
    bessDischargeW: number;
    socPct: number | null;
    /** Carga no crítica desconectada durante un corte. */
    shedW: number;
    /** Potencia disponible para cargadores EV según las reglas. */
    evAvailableW: number;
    evSessions: number;
  };
  day: {
    pvWh: number;
    loadWh: number;
    evWh: number;
    gridWh: number;
    exportWh: number;
    curtailWh: number;
    bessInWh: number;
    bessOutWh: number;
    /** Solar autoconsumida: generación − inyección − recorte. */
    selfPvWh: number;
    /** Costo de la energía importada (tarifa de red). */
    gridCostCents: number;
  };
  hist: EnergyPoint[];
}

/** Equipo integrado al EMS (tabla «Integración de equipos»). */
export interface EnergyAssetInfo {
  id: string;
  name: string;
  protocol: string;
  status: 'SIMULATOR' | 'CONNECTED' | 'PENDING';
}

// ---------- Indicadores (W9) ----------

export interface CondominiumAnalytics {
  condominiumId: string;
  name: string;
  shortName: string;
  generatedAt: ISODate;
  admin: {
    period: string;
    emittedCents: number;
    collectedCents: number;
    /** 0–1 */
    collectionRate: number;
    units: number;
    unitsInMora: number;
    moraDebtCents: number;
    budgetCents: number;
  };
  /** null si el condominio no tiene SMART ENERGY. */
  energy: {
    pvWh: number;
    consumedWh: number;
    /** 0–1 */
    selfConsumedRate: number;
    gridWh: number;
    bessInWh: number;
    savingsCents: number;
    avoidedKgCo2: number;
  } | null;
  gridWhToday: number;
  /** Energía propia sobre la demanda del día, 0–1 (`dayCover`). */
  ownEnergyRate: number;
  /** null si el condominio no tiene SMART CHARGE. */
  ev: {
    sessions: number;
    energyWh: number;
    /** Sesiones activas sobre cargadores, 0–1. */
    occupancy: number;
    revenueCents: number;
    activeUsers: number;
    /** Minutos; null sin cargas cerradas hoy. */
    avgChargeMinutes: number | null;
  } | null;
  ops: {
    incidents: number;
    overdueMaintenance: number;
    pendingOrders: number;
    /** 0–1 */
    chargerAvailability: number;
    visits: number;
    pendingParcels: number;
  };
  /** Series pa' los gráficos de Indicadores (sólo lectura). */
  trends: AnalyticsTrends;
}

/** Series de tiempo y distribuciones de Indicadores. Fechas AAAA-MM-DD y períodos AAAA-MM de La Paz. */
export interface AnalyticsTrends {
  /** Últimos 6 períodos con la misma regla de Finanzas: emitido y cobrado de expensas y cuotas extraordinarias. */
  collection: { period: string; emittedCents: number; collectedCents: number }[];
  /** Facturado del período activo por concepto (expensas, extraordinarias, carga EV y reservas). */
  billedByConcept: { concept: 'expensa' | 'extra' | 'ev' | 'reserva'; cents: number }[];
  /** Últimos 7 días; null sin SMART ENERGY. */
  energy: { date: string; pvWh: number; consumedWh: number; gridWh: number; selfPvWh: number }[] | null;
  /** Últimos 14 días; null sin SMART CHARGE. */
  ev: { date: string; sessions: number; energyWh: number; revenueCents: number }[] | null;
  /** Órdenes de trabajo abiertas o en curso por prioridad, y todas por estado. */
  tickets: { byStatus: Record<TicketStatus, number>; openByPriority: Record<TicketPriority, number> };
  /** Últimos 14 días: pases de visita emitidos y paquetes recibidos. */
  access: { date: string; visits: number; parcels: number }[];
}

/** Comparación entre condominios (vista corporativa). */
export interface OrganizationAnalyticsRow {
  condominiumId: string;
  name: string;
  shortName: string;
  collectionRate: number;
  ownEnergyRate: number;
  evWhToday: number;
}

// ---------- Plataforma (W10) ----------

export interface PlatformCondominium {
  id: string;
  name: string;
  shortName: string;
  address: string | null;
  units: number;
  package: string;
  modules: Record<ModuleKey, boolean>;
  /** Infraestructura instalada: sin FV no se activa Energía; sin cargadores, Movilidad EV. */
  infra: { solar: boolean; chargers: boolean };
}

export interface AuditEntry {
  id: string;
  at: ISODate;
  userName: string;
  condominiumName: string;
  action: string;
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
  /** Color del pack en la app (`PACKS[].col`). */
  color: string | null;
  active: boolean;
}

/** Vehículo eléctrico de la unidad (`S.veh`). */
export interface Vehicle {
  id: string;
  unitId: string;
  kind: VehicleKind;
  name: string;
  plate: string;
  batteryKwh: number;
  maxKw: number;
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
  billing: ChargeBilling;
  startSoc: number | null;
  estimatedWh: number | null;
  estimatedMinutes: number | null;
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
  /** Avisos pedidos por el residente: al 80 % y al terminar. */
  notify80: boolean;
  notifyEnd: boolean;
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

// ---------- Fase 6: comunidad (agenda, avisos, servicios, seguridad, cámaras) ----------

export type EventKind = 'ACTIVIDAD' | 'AVISO' | 'ASAMBLEA' | 'VERDE';

export interface CommunityEvent {
  id: string;
  kind: EventKind;
  title: string;
  place: string;
  startsAt: ISODate;
  timeLabel: string;
  agendaItems: string[];
  going: boolean;
  goingCount: number;
}

export type NotificationCategory = 'pagos' | 'paquetes' | 'agenda' | 'ev' | 'verde' | 'seguridad';
export type NotificationPrefs = Record<NotificationCategory, boolean>;

export interface ServiceItem {
  id: string;
  name: string;
  provider: string;
  priceCents: number;
  unitLabel: string;
  icon: string;
  active: boolean;
  /** Fase 11: categoría (`SERVICE_CATEGORIES`). */
  category: ServiceCategoryKey;
}

/** Fase 11: categorías de Servicios pa’ tu casa, en el orden en que se muestran. */
export const SERVICE_CATEGORIES = [
  { key: 'asistencia_inmediata', label: 'Asistencia inmediata de electricista y plomero', urgent: true },
  { key: 'mantenimiento_look', label: 'Mantenimiento y cambio de look', urgent: false },
  { key: 'muebles_equipos', label: 'Mantenimiento de muebles y equipos electrónicos', urgent: false },
  { key: 'hogar', label: 'Servicios del hogar', urgent: false },
] as const;
export type ServiceCategoryKey = (typeof SERVICE_CATEGORIES)[number]['key'];
export const SERVICE_CATEGORY_KEYS = SERVICE_CATEGORIES.map((c) => c.key) as ServiceCategoryKey[];
/** Texto que se guarda como hora en los pedidos urgentes. */
export const URGENT_TIME = 'Lo antes posible';

export type ServiceRequestStatus = 'SOLICITADO' | 'CONFIRMADO' | 'COMPLETADO' | 'CANCELADO';

export interface ServiceRequest {
  id: string;
  serviceId: string;
  serviceName: string;
  provider: string;
  icon: string;
  unitCode: string;
  date: string;
  time: string;
  notes: string | null;
  status: ServiceRequestStatus;
  priceCents: number;
  rating: number | null;
  createdAt: ISODate;
  /** Fase 11. */
  category: ServiceCategoryKey;
  urgent: boolean;
}

export interface SecurityIncident {
  id: string;
  type: string;
  detail: string | null;
  cameraKey: string | null;
  cameraName: string | null;
  unitCode: string | null;
  reportedByName: string;
  status: 'ABIERTO' | 'ATENDIDO';
  createdAt: ISODate;
  attendedAt: ISODate | null;
}

/** Cámara de área común (proveedor simulado detrás de `CameraProvider`). */
export interface Camera {
  key: string;
  name: string;
  zone: string;
  live: boolean;
}

// ---------- Fase 7: Verde Toborochi y Rincón de los velatacuses ----------

export interface TreeSpecies {
  id: string;
  /** Clave de la ilustración (toborochi, tajibo, tajiboa, paquio, ochoo, bibosi, motacu, cupesi). */
  key: string;
  name: string;
  scientific: string;
  /** Factor de captura de ejemplo (kg CO₂/año por árbol adulto). */
  kgPerYear: number;
  color: string;
}

export interface TreeCard {
  id: string;
  code: string;
  speciesKey: string;
  speciesName: string;
  scientific: string;
  area: string;
  planted: string | null;
  heightM: number | null;
  lastWateredAt: string | null;
  kidName: string | null;
  nickname: string | null;
  /** La familia del usuario es la guardiana. */
  mine: boolean;
}

export interface TreeDetail extends TreeCard {
  heights: { at: string; m: number }[];
  log: { id: string; text: string; points: number; at: string }[];
  photoUrl: string | null;
}

export interface GreenSummary {
  /** Captura estimada (kg CO₂/año): adultos × factor + jóvenes × 5. */
  captureKgYear: number;
  treeCount: number;
  speciesCount: number;
  /** Evitado por el techo solar en el año (kg CO₂). */
  solarAvoidedKg: number;
  /** Fase 12: aporte estimado de EcoResidente en el año (kg CO₂e), aparte de árboles y solar. */
  ecoKgYear: number;
  ecoParticipants: number;
  emissionFactor: number;
  year: number;
  byArea: { area: string; kg: number }[];
  /** Mes a mes del año: captura de árboles (1/12) y solar evitado (kg CO₂). */
  monthly: { month: number; treesKg: number; solarKg: number }[];
  species: TreeSpecies[];
  trees: TreeCard[];
}

/** Fila del panel de administración (incluye grupos del inventario). */
export interface TreeAdminRow {
  id: string;
  stage: 'ADULTO' | 'JOVEN';
  code: string | null;
  speciesId: string;
  speciesName: string;
  area: string;
  count: number;
  planted: string | null;
  active: boolean;
  kidName: string | null;
}

export interface KidProfile {
  id: string;
  name: string;
  age: number;
  consentAt: string;
}

/** Grupo de edad. Los valores guardados siguen siendo `changuito`/`joven`; se muestran con AUDIENCE_LABEL (fase 10). */
export type KidsMode = 'changuito' | 'joven';
/** Etiqueta visible de cada grupo de edad (Rincón de los velatacuses). */
export const AUDIENCE_LABEL: Record<KidsMode, string> = { changuito: 'Velatacusitos 6–11', joven: 'Grandes 12–17' };
/** Nombre en singular del grupo (`Velatacusito`, `Velatacú grande`). */
export const AUDIENCE_NAME: Record<KidsMode, string> = { changuito: 'Velatacusito', joven: 'Velatacú grande' };

export interface KidsVideo {
  id: string;
  audience: KidsMode;
  title: string;
  min: string;
  /** [escena de `vidScene`, texto]. */
  scenes: [string, string][];
}

export interface KidsQuizItem {
  id: string;
  audience: KidsMode;
  question: string;
  options: string[];
}

export interface KidsRule {
  id: string;
  title: string;
  scene: string;
}

export interface KidsHome {
  points: number;
  mode: KidsMode;
  badges: string[];
  badgeCatalog: { name: string; minPoints: number }[];
  kids: KidProfile[];
  videos: KidsVideo[];
  quiz: KidsQuizItem[];
  rules: KidsRule[];
  /** Fase 13: estaciones de «Guardianes del monte» (sin la respuesta correcta). */
  principles: KidsPrinciple[];
  /** Fase 13: videos curados de «La tele del velatacú». */
  channel: KidsChannelVideo[];
}

// ---------- Fase 13: Guardianes del monte y La tele del velatacú ----------
export const KIDS_GAME_NAME = 'Guardianes del monte';
export const KIDS_CHANNEL_NAME = 'La tele del velatacú';

export interface KidsPrinciple {
  id: string;
  title: string;
  icon: string;
  color: string;
  intro: string;
  situaciones: { texto: string; escena: string | null; opciones: string[] }[];
  /** Índices de las situaciones ya respondidas bien. */
  done: number[];
}
export interface PrincipleAnswerResult extends PointsResult {
  correct: boolean;
  answer: number;
  explica: string;
  /** true cuando esta respuesta completó la estación. */
  completed: boolean;
}
export type VideoProvider = 'youtube' | 'vimeo' | 'archivo';
export interface KidsChannelVideo {
  id: string;
  audience: KidsMode;
  title: string;
  provider: VideoProvider;
  videoId: string | null;
  /** URL del MP4 propio (provider archivo). */
  fileUrl: string | null;
  thumbUrl: string | null;
  durationSec: number;
}

export interface PointsResult {
  points: number;
  added: number;
  why: string;
  newBadges: string[];
}

export interface QuizAnswerResult extends PointsResult {
  correct: boolean;
  answer: number;
  explain: string;
}

export interface KidsContentRow {
  id: string;
  kind: 'VIDEO' | 'QUIZ' | 'NORMA' | 'PRINCIPIO' | 'CANAL';
  audience: KidsMode | null;
  title: string;
  data: Record<string, unknown>;
  position: number;
  active: boolean;
}

// ---------- Fase 12: EcoResidente ----------

export type EcoCategory = 'RESIDUOS' | 'ENERGIA' | 'EQUIPOS' | 'AGUA' | 'MOVILIDAD';
export type EcoLogStatus = 'VALIDADO' | 'PENDIENTE' | 'RECHAZADO';

/** Las 5 categorías de EcoResidente, en el orden en que se muestran. */
export const ECO_CATEGORIES: { key: EcoCategory; label: string; icon: string }[] = [
  { key: 'RESIDUOS', label: 'Separación de basura', icon: 'box' },
  { key: 'ENERGIA', label: 'Ahorro energético', icon: 'bolt' },
  { key: 'EQUIPOS', label: 'Equipos de menor consumo', icon: 'serv' },
  { key: 'AGUA', label: 'Ahorro de agua', icon: 'drop' },
  { key: 'MOVILIDAD', label: 'Transporte sostenible', icon: 'car' },
];

export interface EcoAction {
  id: string;
  category: EcoCategory;
  key: string;
  label: string;
  unit: string;
  co2eKgPerUnit: number;
  waterLPerUnit: number;
  energyWhPerUnit: number;
  pointsPerUnit: number;
  maxPerDay: number | null;
  requiresProof: boolean;
  active: boolean;
  sortOrder: number;
}

export interface EcoLog {
  id: string;
  actionId: string;
  actionLabel: string;
  category: EcoCategory;
  unit: string;
  unitCode: string;
  userName?: string;
  quantity: number;
  date: string;
  note: string | null;
  photoUrl: string | null;
  status: EcoLogStatus;
  source: 'MANUAL' | 'SMART_CHARGE';
  reviewNote: string | null;
  co2eKg: number;
  waterL: number;
  energyWh: number;
  points: number;
  createdAt: ISODate;
  /** Todavía se puede editar o borrar (48 h, sólo registros manuales). */
  editable: boolean;
}

export interface EcoTotals {
  points: number;
  co2eKg: number;
  waterL: number;
  energyWh: number;
  actions: number;
}

export interface EcoChallenge {
  id: string;
  title: string;
  actionId: string | null;
  category: EcoCategory | null;
  /** Unidad del avance: la de la acción o «acciones». */
  unit: string;
  target: number;
  startDate: string;
  endDate: string;
  active: boolean;
  done: number;
  pct: number;
}

export interface EcoSummary {
  mine: EcoTotals & { streakWeeks: number; pending: number };
  byMonth: { month: string; co2eKg: number; points: number }[];
  byCategory: { category: EcoCategory; co2eKg: number; points: number }[];
  condominium: EcoTotals & { year: number; participants: number };
  challenges: EcoChallenge[];
  /** Ranking voluntario por unidad (sólo las que aceptaron aparecer). */
  ranking: { unitCode: string; points: number; mine: boolean }[];
  rankingOptIn: boolean;
}

export interface EcoLogInput {
  actionId: string;
  quantity: number;
  date: string;
  note?: string;
  photoFileId?: string;
}

// ---------- Fase 14: Mascotas (dominio del dueño portado de KuraVet, ADR 0004) ----------
export type PetSpecies = 'CANINO' | 'FELINO' | 'AVE' | 'CONEJO' | 'OTRO';
export const PET_SPECIES: readonly { key: PetSpecies; label: string }[] = [
  { key: 'CANINO', label: 'Perro' },
  { key: 'FELINO', label: 'Gato' },
  { key: 'AVE', label: 'Ave' },
  { key: 'CONEJO', label: 'Conejo' },
  { key: 'OTRO', label: 'Otra' },
];
export type PetServiceKind = 'PASEO' | 'BANO_CORTE' | 'HOSPEDAJE' | 'TRANSPORTE';
export const PET_SERVICE_KINDS: readonly { key: PetServiceKind; label: string; icon: string }[] = [
  { key: 'PASEO', label: 'Paseo', icon: 'leaf' },
  { key: 'BANO_CORTE', label: 'Baño y corte', icon: 'drop' },
  { key: 'HOSPEDAJE', label: 'Hospedaje', icon: 'home' },
  { key: 'TRANSPORTE', label: 'Transporte', icon: 'car' },
];
export type PetBookingStatus = 'SOLICITADA' | 'CONFIRMADA' | 'EN_CURSO' | 'FINALIZADA' | 'CANCELADA';
export const PET_BOOKING_LABEL: Record<PetBookingStatus, string> = {
  SOLICITADA: 'Solicitada',
  CONFIRMADA: 'Confirmada',
  EN_CURSO: 'En curso',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
};
export type PetBilling = 'EXPENSAS' | 'PAGO_AHORA';
export type PetTipKind = 'ALIMENTACION' | 'CUIDADO' | 'RECREACION' | 'SALUD';
export const PET_TIP_KINDS: Record<PetTipKind, string> = { ALIMENTACION: 'Alimentación', CUIDADO: 'Cuidado', RECREACION: 'Recreación', SALUD: 'Salud' };
export type VaccineStatus = 'al_dia' | 'por_vencer' | 'vencida' | 'sin_refuerzo';
export const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = { al_dia: 'Al día', por_vencer: 'Por vencer', vencida: 'Vencida', sin_refuerzo: 'Sin refuerzo' };

/** Ficha básica: lo que ve portería (sin datos de salud). */
export interface PetBasic {
  id: string;
  unitId: string;
  unitCode: string;
  name: string;
  species: PetSpecies;
  breed: string | null;
  color: string | null;
  photoUrl: string | null;
}
export interface Pet extends PetBasic {
  sex: 'MACHO' | 'HEMBRA' | null;
  sterilized: boolean | null;
  birthDate: string | null;
  microchip: string | null;
  allergies: string | null;
  municipalRegistry: string | null;
  active: boolean;
  ownerName: string;
}
export interface PetInput {
  unitId?: string;
  name: string;
  species: PetSpecies;
  breed?: string | null;
  sex?: 'MACHO' | 'HEMBRA' | null;
  sterilized?: boolean | null;
  birthDate?: string | null;
  microchip?: string | null;
  allergies?: string | null;
  color?: string | null;
  municipalRegistry?: string | null;
  photoFileId?: string | null;
}
export interface PetVaccination {
  id: string;
  vaccine: string;
  appliedAt: string;
  nextAt: string | null;
  remindDaysBefore: number;
  vetName: string | null;
  proofUrl: string | null;
  status: VaccineStatus;
}
export interface PetDose {
  id: string;
  dueAt: string;
  takenAt: string | null;
  /** Se marca desde 2 h antes de la hora prevista. */
  canMark: boolean;
}
export interface PetTreatment {
  id: string;
  name: string;
  dose: string;
  everyHours: number;
  startAt: string;
  days: number;
  notes: string | null;
  closedAt: string | null;
  taken: number;
  total: number;
  doses: PetDose[];
}
export interface PetServiceItem {
  id: string;
  kind: PetServiceKind;
  name: string;
  provider: string;
  priceCents: number;
  period: 'UNICO' | 'NOCHE';
  description: string | null;
  active: boolean;
  sortOrder: number;
}
export interface PetBooking {
  id: string;
  petId: string;
  petName: string;
  unitId: string;
  unitCode: string;
  itemId: string;
  itemName: string;
  kind: PetServiceKind;
  provider: string;
  startAt: string;
  endAt: string | null;
  nights: number | null;
  notes: string | null;
  priceCents: number;
  status: PetBookingStatus;
  billing: PetBilling;
  /** PAGO_AHORA: si el cargo ya se pagó. */
  paid: boolean | null;
  chargeId: string | null;
  assignedTo: string | null;
  report: string | null;
  rating: number | null;
  createdAt: string;
}
export interface PetBookingInput {
  petId: string;
  itemId: string;
  /** AAAA-MM-DD */
  date: string;
  /** HH:MM (no aplica a hospedaje) */
  time?: string;
  /** Hospedaje: fecha de salida. */
  endDate?: string;
  notes?: string;
  billing: PetBilling;
}
export interface PetCard {
  pet: Pet;
  vaccinations: PetVaccination[];
  treatments: PetTreatment[];
  bookings: PetBooking[];
}
export interface PetTip {
  id: string;
  kind: PetTipKind;
  species: PetSpecies | null;
  minMonths: number | null;
  maxMonths: number | null;
  title: string;
  body: string;
  active: boolean;
  read: boolean;
  helpful: boolean | null;
  /** Nombres de tus mascotas a las que aplica. */
  forPets: string[];
}
export interface VetContact {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  is24h: boolean;
  sortOrder: number;
}
export interface PetTodayDose extends PetDose {
  treatmentId: string;
  treatmentName: string;
  dose: string;
  petId: string;
  petName: string;
}
export interface PetsHome {
  pets: Pet[];
  todayDoses: PetTodayDose[];
  vaccinesDue: number;
  bookings: PetBooking[];
  vets: VetContact[];
  rules: string[];
}
export interface PetAdminRow extends Pet {
  vaccinesOverdue: number;
  vaccinesDue: number;
}
