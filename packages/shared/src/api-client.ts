import type {
  Pet,
  PetAdminRow,
  PetBasic,
  PetBooking,
  PetBookingInput,
  PetBookingStatus,
  PetCard,
  PetInput,
  PetServiceItem,
  PetsHome,
  PetTip,
  PetTreatment,
  PetVaccination,
  VetContact,
  GreenSummary,
  KidProfile,
  KidsContentRow,
  KidsHome,
  KidsMode,
  PointsResult,
  QuizAnswerResult,
  PrincipleAnswerResult,
  TreeAdminRow,
  TreeDetail,
  TreeSpecies,
  AccessLog,
  AccessPass,
  AccessValidation,
  AccessVisit,
  AccountStatement,
  Announcement,
  AppNotification,
  AuthTokens,
  Charge,
  ChargeSession,
  Asset,
  Charger,
  ChargerReservation,
  ChargingPolicy,
  CommonArea,
  Condominium,
  AuditEntry,
  CondominiumAnalytics,
  DashboardSummary,
  EnergyAssetInfo,
  EnergyLive,
  EnergyRules,
  OrganizationAnalyticsRow,
  PlatformCondominium,
  FeedItem,
  FinanceSummary,
  EnergyPack,
  EstimateRequest,
  EstimateResponse,
  LoginResponse,
  MaintenanceTicket,
  Me,
  Parcel,
  ParcelInput,
  ParcelOption,
  ParcelOptionKind,
  EmergencyContact,
  EmergencyKind,
  EcoAction,
  EcoChallenge,
  EcoLog,
  EcoLogInput,
  EcoSummary,
  Payment,
  Reservation,
  Tariff,
  Unit,
  Wallet,
  PaymentCheckout,
  Vehicle,
  CommunityEvent,
  NotificationPrefs,
  ServiceItem,
  ServiceRequest,
  SecurityIncident,
  Camera,
} from './types';
import type {
  AccessPassInput,
  ChargerReservationInput,
  LoginInput,
  ReservationInput,
  StartSessionInput,
  TicketInput,
} from './schemas';

/**
 * Almacenamiento de sesión inyectable: localStorage en la web, SecureStore en la app móvil.
 */
export interface TokenStore {
  getAccessToken(): Promise<string | null> | string | null;
  getRefreshToken(): Promise<string | null> | string | null;
  setTokens(tokens: AuthTokens): Promise<void> | void;
  clear(): Promise<void> | void;
}

export interface ApiClientOptions {
  /** URL base, por ejemplo https://api.midominio.bo/api/v1 */
  baseUrl: string;
  tokens: TokenStore;
  /** Condominio activo; se envía en la cabecera X-Condominium-Id. */
  getCondominiumId?: () => string | null | undefined;
  /** Se llama cuando la sesión expiró y no pudo renovarse. */
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

function toQuery(q?: Query): string {
  if (!q) return '';
  const parts = Object.entries(q)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function createApiClient(opts: ApiClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  let refreshing: Promise<boolean> | null = null;

  async function refresh(): Promise<boolean> {
    const refreshToken = await opts.tokens.getRefreshToken();
    if (!refreshToken) return false;
    const res = await doFetch(`${opts.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const tokens = (await res.json()) as AuthTokens;
    await opts.tokens.setTokens(tokens);
    return true;
  }

  async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = await opts.tokens.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const condoId = opts.getCondominiumId?.();
    if (condoId) headers['X-Condominium-Id'] = condoId;

    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }

    const res = await doFetch(`${opts.baseUrl}${path}`, { method, headers, body: payload });

    if (res.status === 401 && retry && !path.startsWith('/auth/')) {
      refreshing ??= refresh().finally(() => {
        refreshing = null;
      });
      if (await refreshing) return request<T>(method, path, body, false);
      await opts.tokens.clear();
      opts.onUnauthorized?.();
    }

    if (!res.ok) {
      let message = `Error ${res.status}`;
      let details: unknown;
      try {
        details = await res.json();
        const m = (details as { message?: string | string[] }).message;
        if (m) message = Array.isArray(m) ? m.join(', ') : m;
      } catch {
        /* respuesta sin JSON */
      }
      throw new ApiError(res.status, message, details);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  const get = <T>(p: string, q?: Query) => request<T>('GET', p + toQuery(q));
  const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
  const patch = <T>(p: string, b?: unknown) => request<T>('PATCH', p, b ?? {});
  const put = <T>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {});
  const del = <T>(p: string) => request<T>('DELETE', p);

  return {
    request,
    auth: {
      async login(input: LoginInput) {
        const r = await post<LoginResponse>('/auth/login', input);
        await opts.tokens.setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
        return r;
      },
      me: () => get<Me>('/auth/me'),
      async logout() {
        const refreshToken = await opts.tokens.getRefreshToken();
        try {
          await post('/auth/logout', { refreshToken });
        } finally {
          await opts.tokens.clear();
        }
      },
      changePassword: (currentPassword: string, newPassword: string) =>
        post('/auth/change-password', { currentPassword, newPassword }),
    },
    condominiums: {
      current: () => get<Condominium>('/condominiums/current'),
      /** Contactos de emergencia (fase 9); `all` incluye los pausados (administración). */
      contacts: (all?: boolean) => get<EmergencyContact[]>('/condominiums/current/contacts', all ? { all: true } : undefined),
      createContact: (b: { kind: EmergencyKind; label: string; phone: string; sortOrder?: number }) => post<EmergencyContact>('/condominiums/current/contacts', b),
      updateContact: (id: string, b: Partial<Omit<EmergencyContact, 'id'>>) => patch<EmergencyContact>(`/condominiums/current/contacts/${id}`, b),
      deleteContact: (id: string) => del<void>(`/condominiums/current/contacts/${id}`),
      setModule: (key: string, enabled: boolean) =>
        patch<Condominium>('/condominiums/current/modules', { key, enabled }),
      updateSettings: (settings: Partial<Condominium['settings']>) =>
        patch<Condominium>('/condominiums/current/settings', settings),
    },
    dashboard: {
      summary: () => get<DashboardSummary>('/dashboard/summary'),
      feed: () => get<FeedItem[]>('/dashboard/feed'),
    },
    energy: {
      live: () => get<EnergyLive>('/energy/live'),
      /** Curva de un día (fecha local YYYY-MM-DD); sin fecha, hoy. */
      curve: (date?: string) => get<EnergyLive['hist']>('/energy/curve', { date }),
      totals: (date?: string) => get<EnergyLive['day']>('/energy/totals', { date }),
      rules: () => get<EnergyRules>('/energy/rules'),
      updateRules: (b: Partial<EnergyRules>) => put<EnergyRules>('/energy/rules', b),
      assets: () => get<EnergyAssetInfo[]>('/energy/assets'),
      /** Simular corte de red (true) o restablecerla (false). */
      setOutage: (active: boolean) => post<EnergyLive>('/energy/outage', { active }),
    },
    analytics: {
      condominium: () => get<CondominiumAnalytics>('/analytics/condominium'),
      organization: () => get<OrganizationAnalyticsRow[]>('/analytics/organization'),
    },
    platform: {
      condominiums: () => get<PlatformCondominium[]>('/platform/condominiums'),
      setModule: (condominiumId: string, key: string, enabled: boolean) =>
        put<PlatformCondominium>(`/platform/condominiums/${condominiumId}/modules/${key}`, { enabled }),
      audit: (q?: { limit?: number }) => get<{ total: number; items: AuditEntry[] }>('/platform/audit', q),
    },
    units: {
      list: (search?: string) => get<Unit[]>('/units', { search }),
      mine: () => get<Unit[]>('/units/mine'),
      get: (id: string) => get<Unit>(`/units/${id}`),
      create: (b: Partial<Unit>) => post<Unit>('/units', b),
      addResident: (id: string, b: { email: string; fullName: string; phone?: string; type: string; isPrimary?: boolean; password?: string }) =>
        post<Unit>(`/units/${id}/residents`, b),
    },
    finance: {
      charges: (q?: { unitId?: string; status?: string; period?: string }) => get<Charge[]>('/finance/charges', q),
      createCharge: (b: { unitId: string; type: string; description: string; amountCents: number; dueDate: string }) =>
        post<Charge>('/finance/charges', b),
      emitMonthly: (period: string, budgetCents?: number) =>
        post<{ created: number; skipped: number }>('/finance/charges/emit-monthly', { period, budgetCents }),
      /** Cuota extraordinaria prorrateada por coeficiente entre todas las unidades. */
      extraordinary: (b: { concept: string; totalCents: number }) =>
        post<{ created: number; totalCents: number }>('/finance/charges/extraordinary', b),
      summary: () => get<FinanceSummary>('/finance/summary'),
      /** Concilia (confirma) los pagos pendientes indicados. */
      reconcile: (ids: string[]) => post<{ reconciled: number }>('/finance/payments/reconcile', { ids }),
      statement: (unitId: string) => get<AccountStatement>(`/finance/statement/${unitId}`),
      payments: (q?: { status?: string; unitId?: string }) => get<Payment[]>('/finance/payments', q),
      createPayment: (b: { unitId: string; amountCents: number; method: string; reference?: string; receiptFileId?: string; chargeIds?: string[] }) =>
        post<Payment>('/finance/payments', b),
      confirmPayment: (id: string) => post<Payment>(`/finance/payments/${id}/confirm`),
      rejectPayment: (id: string, reason: string) => post<Payment>(`/finance/payments/${id}/reject`, { reason }),
      /** Hoja de pago de la app (`paySheet`): inicia el cobro en la pasarela (QR, tarjeta, transferencia o billetera). */
      checkout: (b: { unitId?: string; amountCents: number; method: 'QR' | 'CARD' | 'TRANSFER' | 'EWALLET'; concept: string }) =>
        post<PaymentCheckout>('/finance/payments/checkout', b),
      /** «Ya pagué»: consulta a la pasarela y confirma el pago si quedó aprobado. */
      checkoutStatus: (id: string) => post<Payment>(`/finance/payments/${id}/check`),
    },
    reservations: {
      areas: () => get<CommonArea[]>('/common-areas'),
      createArea: (b: Partial<CommonArea>) => post<CommonArea>('/common-areas', b),
      /** Edición parcial de un área (por ejemplo sus `photos`: la primera es la portada en la app). */
      updateArea: (id: string, b: Partial<CommonArea>) => patch<CommonArea>(`/common-areas/${id}`, b),
      list: (q?: { from?: string; to?: string; mine?: boolean; commonAreaId?: string }) => get<Reservation[]>('/reservations', q),
      create: (b: ReservationInput & { unitId?: string }) => post<Reservation>('/reservations', b),
      setStatus: (id: string, status: 'APPROVED' | 'REJECTED') => patch<Reservation>(`/reservations/${id}/status`, { status }),
      cancel: (id: string) => post<Reservation>(`/reservations/${id}/cancel`),
      /** Turnos ocupados de un área por día (calendario libre / un turno / lleno). */
      booked: (commonAreaId: string, month: string) => get<{ date: string; slot: string }[]>(`/common-areas/${commonAreaId}/booked`, { month }),
    },
    access: {
      passes: (q?: { mine?: boolean; status?: string }) => get<AccessPass[]>('/access/passes', q),
      visits: () => get<AccessVisit[]>('/access/visits'),
      createPass: (b: AccessPassInput & { unitId?: string }) => post<AccessPass>('/access/passes', b),
      revokePass: (id: string) => post<AccessPass>(`/access/passes/${id}/revoke`),
      validate: (code: string, direction: 'IN' | 'OUT' = 'IN') => post<AccessValidation>('/access/validate', { code, direction }),
      logs: (q?: { date?: string }) => get<AccessLog[]>('/access/logs', q),
    },
    parcels: {
      list: (q?: { status?: string; mine?: boolean }) => get<Parcel[]>('/parcels', q),
      create: (b: ParcelInput) => post<Parcel>('/parcels', b),
      /** Lista de descripciones y empresas (fase 9); `all` incluye las pausadas (administración). */
      options: (all?: boolean) => get<ParcelOption[]>('/parcels/options', all ? { all: true } : undefined),
      createOption: (b: { kind: ParcelOptionKind; label: string; freeText?: boolean; sortOrder?: number }) => post<ParcelOption>('/parcels/options', b),
      updateOption: (id: string, b: Partial<Pick<ParcelOption, 'label' | 'freeText' | 'sortOrder' | 'active'>>) => patch<ParcelOption>(`/parcels/options/${id}`, b),
      deliver: (id: string, deliveredTo?: string) => post<Parcel>(`/parcels/${id}/deliver`, { deliveredTo }),
      /** Retiro con el código de la app (prototipo «Simular retiro en portería»). */
      pickup: (id: string) => post<Parcel>(`/parcels/${id}/pickup`),
    },
    maintenance: {
      list: (q?: { status?: string; mine?: boolean }) => get<MaintenanceTicket[]>('/maintenance/tickets', q),
      create: (b: TicketInput & { unitId?: string }) => post<MaintenanceTicket>('/maintenance/tickets', b),
      update: (id: string, b: { status?: string; priority?: string; assignedToId?: string | null; provider?: string }) =>
        patch<MaintenanceTicket>(`/maintenance/tickets/${id}`, b),
      /** Orden de trabajo de la administración sobre un activo (`fOT`). */
      createOrder: (b: { assetId: string; title: string; kind: string; priority: string }) =>
        post<MaintenanceTicket>('/maintenance/tickets', { ...b, description: b.title }),
      assets: () => get<Asset[]>('/maintenance/assets'),
    },
    announcements: {
      list: (all = false) => get<Announcement[]>('/announcements', { all }),
      create: (b: Partial<Announcement>) => post<Announcement>('/announcements', b),
      update: (id: string, b: Partial<Announcement>) => patch<Announcement>(`/announcements/${id}`, b),
      remove: (id: string) => del<void>(`/announcements/${id}`),
      interest: (id: string) => post<{ ok: true }>(`/announcements/${id}/interest`),
    },
    agenda: {
      list: (q?: { from?: string; all?: boolean }) => get<CommunityEvent[]>('/agenda', q),
      going: (id: string, going: boolean) => post<CommunityEvent>(`/agenda/${id}/going`, { going }),
      create: (b: Partial<CommunityEvent>) => post<CommunityEvent>('/agenda', b),
      update: (id: string, b: Partial<CommunityEvent>) => patch<CommunityEvent>(`/agenda/${id}`, b),
      remove: (id: string) => del<void>(`/agenda/${id}`),
    },
    services: {
      catalog: (all = false) => get<ServiceItem[]>('/services', { all }),
      createItem: (b: Partial<ServiceItem>) => post<ServiceItem>('/services', b),
      updateItem: (id: string, b: Partial<ServiceItem>) => patch<ServiceItem>(`/services/${id}`, b),
      requests: (q?: { mine?: boolean; status?: string }) => get<ServiceRequest[]>('/services/requests', q),
      /** Pedido con fecha y hora; en la categoría de asistencia inmediata van sin fecha ni hora («Lo antes posible»). */
      request: (b: { serviceId: string; date?: string; time?: string; notes?: string; unitId?: string }) => post<ServiceRequest>('/services/requests', b),
      setStatus: (id: string, status: 'CONFIRMADO' | 'CANCELADO') => patch<ServiceRequest>(`/services/requests/${id}`, { status }),
      rate: (id: string, rating: number) => post<ServiceRequest>(`/services/requests/${id}/rate`, { rating }),
    },
    /** EcoResidente (fase 12). */
    eco: {
      actions: (all?: boolean) => get<EcoAction[]>('/green/eco/actions', all ? { all: true } : undefined),
      createAction: (b: Omit<EcoAction, 'id' | 'active' | 'sortOrder'> & { sortOrder?: number }) => post<EcoAction>('/green/eco/actions', b),
      updateAction: (id: string, b: Partial<Omit<EcoAction, 'id' | 'key' | 'category'>>) => patch<EcoAction>(`/green/eco/actions/${id}`, b),
      summary: () => get<EcoSummary>('/green/eco/summary'),
      logs: (q?: { month?: string; unitId?: string; status?: string; all?: boolean }) => get<EcoLog[]>('/green/eco/logs', q),
      log: (b: EcoLogInput) => post<EcoLog>('/green/eco/logs', b),
      updateLog: (id: string, b: Partial<Pick<EcoLogInput, 'quantity' | 'date' | 'note'>>) => patch<EcoLog>(`/green/eco/logs/${id}`, b),
      deleteLog: (id: string) => del<void>(`/green/eco/logs/${id}`),
      review: (id: string, b: { status: 'VALIDADO' | 'RECHAZADO'; note?: string }) => post<EcoLog>(`/green/eco/logs/${id}/review`, b),
      setRanking: (optIn: boolean) => put<{ rankingOptIn: boolean }>('/green/eco/ranking', { optIn }),
      challenges: () => get<EcoChallenge[]>('/green/eco/challenges'),
      createChallenge: (b: { title: string; actionId?: string; category?: string; target: number; startDate: string; endDate: string }) => post<EcoChallenge>('/green/eco/challenges', b),
      updateChallenge: (id: string, b: { active?: boolean; title?: string; target?: number }) => patch<EcoChallenge>(`/green/eco/challenges/${id}`, b),
    },
    green: {
      summary: () => get<GreenSummary>('/green'),
      tree: (id: string) => get<TreeDetail>(`/green/trees/${id}`),
      adopt: (id: string, b: { kidId: string; nickname?: string }) => post<TreeDetail & { award: PointsResult }>(`/green/trees/${id}/adopt`, b),
      care: (id: string, kind: 'REGAR' | 'HOJAS' | 'PLAGAS') => post<TreeDetail & { award: PointsResult }>(`/green/trees/${id}/care`, { kind }),
      measure: (id: string, heightM: number) => post<TreeDetail & { award: PointsResult }>(`/green/trees/${id}/measure`, { heightM }),
      photo: (id: string, photoUrl: string) => post<TreeDetail & { award: PointsResult }>(`/green/trees/${id}/photo`, { photoUrl }),
      species: () => get<TreeSpecies[]>('/green/species'),
      saveSpecies: (b: Omit<TreeSpecies, 'id'>) => put<TreeSpecies>('/green/species', b),
      adminTrees: () => get<TreeAdminRow[]>('/green/admin/trees'),
      createTree: (b: { stage: 'ADULTO' | 'JOVEN'; code?: string; speciesId: string; area: string; count?: number; planted?: string; heightM?: number }) => post<TreeAdminRow>('/green/admin/trees', b),
      updateTree: (id: string, b: { area?: string; count?: number; active?: boolean }) => patch<TreeAdminRow>(`/green/admin/trees/${id}`, b),
    },
    /** Fase 14: Mascotas (residente, portería y administración). */
    pets: {
      home: () => get<PetsHome>('/pets/home'),
      list: (q?: { unitId?: string }) => get<Pet[]>('/pets', q),
      /** Portería: ficha básica (nombre, especie, color y foto) de las mascotas de una unidad. */
      basic: (unitId: string) => get<PetBasic[]>('/pets/basic', { unitId }),
      create: (b: PetInput) => post<Pet>('/pets', b),
      update: (id: string, b: Partial<PetInput> & { active?: boolean }) => patch<Pet>(`/pets/${id}`, b),
      setPhoto: (id: string, fileId: string) => post<Pet>(`/pets/${id}/photo`, { fileId }),
      card: (id: string) => get<PetCard>(`/pets/${id}/card`),
      addVaccination: (id: string, b: { vaccine: string; appliedAt: string; nextAt?: string | null; remindDaysBefore?: number; vetName?: string; proofFileId?: string }) =>
        post<PetVaccination>(`/pets/${id}/vaccinations`, b),
      deleteVaccination: (id: string) => del(`/pets/vaccinations/${id}`),
      addTreatment: (id: string, b: { name: string; dose: string; everyHours: number; days: number; startDate: string; startTime: string; notes?: string }) =>
        post<PetTreatment>(`/pets/${id}/treatments`, b),
      closeTreatment: (id: string) => post<PetTreatment>(`/pets/treatments/${id}/close`),
      takeDose: (id: string) => post<{ id: string; takenAt: string }>(`/pets/doses/${id}`),
      services: () => get<PetServiceItem[]>('/pets/services'),
      bookings: (q?: { all?: boolean; status?: string }) => get<PetBooking[]>('/pets/bookings', q),
      book: (b: PetBookingInput) => post<PetBooking>('/pets/bookings', b),
      cancelBooking: (id: string) => post<PetBooking>(`/pets/bookings/${id}/cancel`),
      rateBooking: (id: string, rating: number) => post<PetBooking>(`/pets/bookings/${id}/rate`, { rating }),
      tips: () => get<PetTip[]>('/pets/tips'),
      readTip: (id: string, helpful?: boolean) => post<{ ok: true }>(`/pets/tips/${id}/read`, { helpful }),
      vets: () => get<VetContact[]>('/pets/vets'),
      // Administración
      admin: (q?: { unitId?: string; species?: string; overdue?: boolean }) => get<PetAdminRow[]>('/pets/admin', q),
      updateBooking: (id: string, b: { status?: PetBookingStatus; assignedTo?: string; report?: string }) => patch<PetBooking>(`/pets/bookings/${id}`, b),
      adminServices: () => get<PetServiceItem[]>('/pets/admin/services'),
      createService: (b: Omit<PetServiceItem, 'id' | 'active' | 'sortOrder'> & { sortOrder?: number }) => post<PetServiceItem>('/pets/admin/services', b),
      updateService: (id: string, b: Partial<Omit<PetServiceItem, 'id'>>) => patch<PetServiceItem>(`/pets/admin/services/${id}`, b),
      adminTips: () => get<PetTip[]>('/pets/admin/tips'),
      createTip: (b: Pick<PetTip, 'kind' | 'species' | 'minMonths' | 'maxMonths' | 'title' | 'body'>) => post<PetTip>('/pets/admin/tips', b),
      updateTip: (id: string, b: Partial<Pick<PetTip, 'kind' | 'species' | 'minMonths' | 'maxMonths' | 'title' | 'body' | 'active'>>) => patch<PetTip>(`/pets/admin/tips/${id}`, b),
      createVet: (b: Omit<VetContact, 'id' | 'sortOrder'> & { sortOrder?: number }) => post<VetContact>('/pets/admin/vets', b),
      updateVet: (id: string, b: Partial<Omit<VetContact, 'id'>>) => patch<VetContact>(`/pets/admin/vets/${id}`, b),
      deleteVet: (id: string) => del(`/pets/admin/vets/${id}`),
      setRules: (rules: string[]) => put<{ rules: string[] }>('/pets/rules', { rules }),
    },
    kids: {
      profiles: () => get<KidProfile[]>('/kids/profiles'),
      addProfile: (b: { name: string; age: number; consent: true }) => post<KidProfile>('/kids/profiles', b),
      revokeProfile: (id: string) => del(`/kids/profiles/${id}`),
      home: () => get<KidsHome>('/kids'),
      setMode: (mode: KidsMode) => put<{ mode: KidsMode }>('/kids/mode', { mode }),
      answer: (id: string, option: number) => post<QuizAnswerResult>(`/kids/quiz/${id}/answer`, { option }),
      award: (reason: 'video' | 'waste' | 'mem', ref?: string) => post<PointsResult>('/kids/award', { reason, ref }),
      answerPrinciple: (id: string, situacion: number, option: number) => post<PrincipleAnswerResult>(`/kids/principios/${id}/answer`, { situacion, option }),
      content: () => get<KidsContentRow[]>('/kids/content'),
      createContent: (b: Omit<KidsContentRow, 'id' | 'active' | 'position'> & { position?: number }) => post<KidsContentRow>('/kids/content', b),
      updateContent: (id: string, b: Partial<Omit<KidsContentRow, 'id' | 'kind'>>) => patch<KidsContentRow>(`/kids/content/${id}`, b),
    },
    security: {
      incidents: (q?: { status?: string }) => get<SecurityIncident[]>('/security/incidents', q),
      report: (b: { type: string; detail?: string; cameraKey?: string }) => post<SecurityIncident>('/security/incidents', b),
      attend: (id: string) => post<SecurityIncident>(`/security/incidents/${id}/attend`),
      cameras: () => get<Camera[]>('/security/cameras'),
      viewCamera: (key: string) => post<{ ok: true }>(`/security/cameras/${key}/view`),
    },
    notifications: {
      list: () => get<AppNotification[]>('/notifications'),
      prefs: () => get<NotificationPrefs>('/notifications/preferences'),
      setPrefs: (b: Partial<NotificationPrefs>) => put<NotificationPrefs>('/notifications/preferences', b),
      readAll: () => post('/notifications/read-all'),
      markRead: (id: string) => post(`/notifications/${id}/read`),
      registerDevice: (token: string, platform: 'ios' | 'android' | 'web') => post('/notifications/devices', { token, platform }),
      unregisterDevice: (token: string) => del<void>(`/notifications/devices/${encodeURIComponent(token)}`),
      test: () => post<{ devices: number }>('/notifications/test'),
    },
    files: {
      upload: (form: FormData) => request<{ id: string; url: string }>('POST', '/files', form),
    },
    smartcharge: {
      chargers: () => get<Charger[]>('/smartcharge/chargers'),
      createCharger: (b: unknown) => post<Charger>('/smartcharge/chargers', b),
      command: (id: string, action: 'RESET' | 'ENABLE' | 'DISABLE') => post<{ ok: boolean }>(`/smartcharge/chargers/${id}/command`, { action }),
      tariff: () => get<Tariff>('/smartcharge/tariff'),
      updateTariff: (b: Partial<Tariff>) => put<Tariff>('/smartcharge/tariff', b),
      packs: () => get<EnergyPack[]>('/smartcharge/packs'),
      createPack: (b: Partial<EnergyPack>) => post<EnergyPack>('/smartcharge/packs', b),
      buyPack: (id: string, unitId?: string) => post<Wallet>(`/smartcharge/packs/${id}/buy`, { unitId }),
      wallet: (unitId?: string) => get<Wallet>('/smartcharge/wallet', { unitId }),
      estimate: (b: EstimateRequest) => post<EstimateResponse>('/smartcharge/estimate', b),
      reservations: (q?: { mine?: boolean }) => get<ChargerReservation[]>('/smartcharge/reservations', q),
      /** Turnos ocupados de un conector en un día (AAAA-MM-DD, hora de La Paz). */
      booked: (connectorId: string, date: string) => get<{ startsAt: string; endsAt: string }[]>(`/smartcharge/connectors/${connectorId}/booked`, { date }),
      reserve: (b: ChargerReservationInput & { unitId?: string }) => post<ChargerReservation>('/smartcharge/reservations', b),
      cancelReservation: (id: string) => post<ChargerReservation>(`/smartcharge/reservations/${id}/cancel`),
      sessions: (q?: { mine?: boolean; active?: boolean }) => get<ChargeSession[]>('/smartcharge/sessions', q),
      session: (id: string) => get<ChargeSession>(`/smartcharge/sessions/${id}`),
      start: (b: StartSessionInput & { unitId?: string }) => post<ChargeSession>('/smartcharge/sessions/start', b),
      /** Inicio asistido por la administración (`fEvStart`): unidad, vehículo, batería inicial, objetivo y prioridad. */
      startAssisted: (b: {
        connectorId: string;
        unitId?: string;
        vehicleLabel: string;
        batteryKwh: number;
        startSoc: number;
        targetSoc: number;
        priority: number;
      }) => post<ChargeSession>('/smartcharge/sessions/start', { ...b, billing: 'EXPENSAS', vehicleKind: 'AUTO' }),
      policy: () => get<ChargingPolicy>('/smartcharge/policy'),
      updatePolicy: (b: Partial<ChargingPolicy>) => put<ChargingPolicy>('/smartcharge/policy', b),
      reportFault: (chargerId: string, message?: string) => post<Charger>(`/smartcharge/chargers/${chargerId}/fault`, { message }),
      repair: (chargerId: string) => post<Charger>(`/smartcharge/chargers/${chargerId}/repair`),
      stop: (id: string) => post<ChargeSession>(`/smartcharge/sessions/${id}/stop`),
      /** Sesión en curso: «Seguir hasta 100 %» / «Parar en 80 %» y avisos al 80 % y al terminar. */
      updateSession: (id: string, b: { targetSoc?: number; notify80?: boolean; notifyEnd?: boolean }) =>
        patch<ChargeSession>(`/smartcharge/sessions/${id}`, b),
      /** Vehículos de la unidad (`S.veh`). */
      vehicles: () => get<Vehicle[]>('/smartcharge/vehicles'),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
