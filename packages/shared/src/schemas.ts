import { z } from 'zod';

/** Validaciones de formularios compartidas por la web y la app móvil. */

export const loginSchema = z.object({
  email: z.string().email('Correo no válido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const startSessionSchema = z.object({
  connectorId: z.string().min(1),
  targetSoc: z.union([z.literal(80), z.literal(100)]),
  billing: z.enum(['WALLET', 'EXPENSAS', 'QR_AL_TERMINAR', 'TARJETA_AL_TERMINAR']),
  vehicleKind: z.enum(['AUTO', 'MOTO']).default('AUTO'),
  reservationId: z.string().optional(),
  /** Batería actual aproximada (%), datos del vehículo de la unidad. */
  startSoc: z.number().int().min(1).max(95).optional(),
  vehicleLabel: z.string().max(60).optional(),
  batteryKwh: z.number().min(1).max(200).optional(),
});
export type StartSessionInput = z.infer<typeof startSessionSchema>;

export const chargerReservationSchema = z.object({
  connectorId: z.string().min(1),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(480),
  targetSoc: z.union([z.literal(80), z.literal(100)]),
  vehicleKind: z.enum(['AUTO', 'MOTO']),
  billing: z.enum(['WALLET', 'EXPENSAS', 'QR_AL_TERMINAR', 'TARJETA_AL_TERMINAR']).optional(),
  startSoc: z.number().int().min(1).max(95).optional(),
  batteryKwh: z.number().min(1).max(200).optional(),
});
export type ChargerReservationInput = z.infer<typeof chargerReservationSchema>;

export const accessPassSchema = z.object({
  kind: z.enum(['VISIT', 'DELIVERY', 'PROVIDER', 'MOVING']).optional(),
  visitorName: z.string().min(2),
  visitorDocument: z.string().optional(),
  vehiclePlate: z.string().optional(),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime(),
  maxUses: z.number().int().min(1).max(20).default(1),
  deliveryMode: z.enum(['porteria', 'puerta']).optional(),
});
export type AccessPassInput = z.infer<typeof accessPassSchema>;

export const reservationSchema = z.object({
  commonAreaId: z.string().min(1),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  notes: z.string().max(500).optional(),
  motive: z.string().max(40).optional(),
  guests: z.number().int().min(1).max(500).optional(),
  honoree: z.string().max(80).optional(),
});
export type ReservationInput = z.infer<typeof reservationSchema>;

export const ticketSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(3).max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  location: z.string().max(120).optional(),
});
export type TicketInput = z.infer<typeof ticketSchema>;
