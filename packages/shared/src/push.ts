/**
 * Notificaciones push: un solo mapa compartido entre la API y la app.
 *  - `pushChannel(screen)`: canal de Android con el que la API envía el aviso (el usuario puede silenciar
 *    cada categoría en Ajustes → Apps → CONDOMINIO 360 → Notificaciones).
 *  - `pushRoute(screen, perfil)`: pantalla de la app que se abre al tocar el aviso.
 * `screen` es el `data.screen` que ya ponen los módulos de la API al notificar.
 */

export const PUSH_CHANNELS = [
  { id: 'pagos', name: 'Pagos y expensas' },
  { id: 'porteria', name: 'Portería y visitas' },
  { id: 'reservas', name: 'Reservas' },
  { id: 'mantenimiento', name: 'Mantenimiento y servicios' },
  { id: 'carga', name: 'Carga de vehículos' },
  { id: 'comunidad', name: 'Comunidad' },
  { id: 'default', name: 'Avisos del condominio' },
] as const;

export type PushChannelId = (typeof PUSH_CHANNELS)[number]['id'];

const CHANNEL_BY_SCREEN: Record<string, PushChannelId> = {
  payments: 'pagos',
  finance: 'pagos',
  visits: 'porteria',
  parcels: 'porteria',
  security: 'porteria',
  reservations: 'reservas',
  maintenance: 'mantenimiento',
  services: 'mantenimiento',
  charge: 'carga',
  agenda: 'comunidad',
  velatacuses: 'comunidad',
  /** Avisos viejos (antes de la fase 10). */
  changos: 'comunidad',
  eco: 'comunidad',
  mascotas: 'comunidad',
  announcements: 'comunidad',
};

export function pushChannel(screen?: string | null): PushChannelId {
  return (screen && CHANNEL_BY_SCREEN[screen]) || 'default';
}

export type PushProfile = 'resident' | 'guard';

const RESIDENT_ROUTES: Record<string, string> = {
  payments: '/(resident)/payments',
  charge: '/(resident)/charge',
  parcels: '/(resident)/parcels',
  visits: '/(resident)/visits',
  reservations: '/(resident)/reservations',
  maintenance: '/(resident)/maintenance',
  services: '/(resident)/services',
  agenda: '/(resident)/agenda',
  velatacuses: '/(resident)/velatacuses',
  changos: '/(resident)/velatacuses',
  eco: '/(resident)/verde?tab=eco',
  mascotas: '/(resident)/mascotas',
  security: '/(resident)/notifications',
  announcements: '/(resident)',
};

const GUARD_ROUTES: Record<string, string> = {
  visits: '/(guard)/visits',
  security: '/(guard)/visits',
  parcels: '/(guard)/parcels',
};

/** Ruta de Expo Router para el aviso, o `null` si no corresponde navegar (ej. `finance`, que es del panel web). */
export function pushRoute(screen: string | null | undefined, profile: PushProfile | null | undefined): string | null {
  if (!screen || !profile) return null;
  return (profile === 'guard' ? GUARD_ROUTES : RESIDENT_ROUTES)[screen] ?? null;
}
