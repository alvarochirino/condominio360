/** Eventos del namespace Socket.IO `/realtime`. */
export const RealtimeEvent = {
  CHARGER_STATUS: 'charger.status',
  SESSION_UPDATED: 'session.updated',
  ACCESS_VALIDATED: 'access.validated',
  PARCEL_RECEIVED: 'parcel.received',
  NOTIFICATION_NEW: 'notification.new',
  PAYMENT_UPDATED: 'payment.updated',
  /** Fase 11: pedido de asistencia inmediata (electricista o plomero). */
  SERVICE_URGENT: 'service.urgent',
} as const;
export type RealtimeEvent = (typeof RealtimeEvent)[keyof typeof RealtimeEvent];

export const REALTIME_NAMESPACE = '/realtime';
