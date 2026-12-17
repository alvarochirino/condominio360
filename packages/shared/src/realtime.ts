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
  /** Fase 14: cambio de estado de una reserva de mascota (a quien la pidió). */
  PET_BOOKING: 'pet.booking',
} as const;
export type RealtimeEvent = (typeof RealtimeEvent)[keyof typeof RealtimeEvent];

export const REALTIME_NAMESPACE = '/realtime';
