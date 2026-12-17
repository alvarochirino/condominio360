/**
 * Mascotas (fase 14, ADR 0004): reglas puras del dominio del dueño portadas de KuraVet 0.3.0 (sin copiar código)
 * y datos de ejemplo. Las fechas de calendario van como AAAA-MM-DD en America/La_Paz.
 */
import type { PetBookingStatus, PetServiceKind, PetServicePeriod, PetSpecies, PetTipKind } from '@prisma/client';

export type VaccineStatus = 'al_dia' | 'por_vencer' | 'vencida' | 'sin_refuerzo';

const DAY = 86_400_000;
const LP_OFFSET = 4 * 3_600_000; // La Paz: UTC−4, sin horario de verano.

/** Fecha de calendario en La Paz (AAAA-MM-DD) de un instante. */
export const lpDate = (d: Date = new Date()) => new Date(d.getTime() - LP_OFFSET).toISOString().slice(0, 10);
/** Instante UTC de una fecha y hora de La Paz. */
export const lpInstant = (date: string, time = '00:00') => new Date(`${date}T${time}:00-04:00`);
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** Estado de una vacuna según su refuerzo (KuraVet: por vencer = dentro de 7 días). */
export function vaccineStatus(nextAt: string | null | undefined, today: string, windowDays = 7): VaccineStatus {
  if (!nextAt) return 'sin_refuerzo';
  if (nextAt < today) return 'vencida';
  if (daysBetween(today, nextAt) <= windowDays) return 'por_vencer';
  return 'al_dia';
}

/** Máquina de estados de una reserva: cualquier otro paso responde 409. */
export const BOOKING_FLOW: Record<PetBookingStatus, PetBookingStatus[]> = {
  SOLICITADA: ['CONFIRMADA', 'CANCELADA'],
  CONFIRMADA: ['EN_CURSO', 'CANCELADA'],
  EN_CURSO: ['FINALIZADA'],
  FINALIZADA: [],
  CANCELADA: [],
};
export const canTransition = (from: PetBookingStatus, to: PetBookingStatus) => BOOKING_FLOW[from].includes(to);
/** El residente sólo cancela antes de que empiece. */
export const residentCanCancel = (s: PetBookingStatus) => s === 'SOLICITADA' || s === 'CONFIRMADA';

export const MAX_NIGHTS = 60;
/** Noches de hospedaje entre dos fechas (mínimo 1, máximo 60). Devuelve null si el rango es inválido. */
export function nightsBetween(start: string, end: string): number | null {
  const n = daysBetween(start, end);
  if (!Number.isFinite(n) || n < 1 || n > MAX_NIGHTS) return null;
  return n;
}

/** El precio lo calcula la API: por noche en hospedaje, único en el resto. */
export const bookingPrice = (item: { priceCents: number; period: PetServicePeriod }, nights: number | null) =>
  item.period === 'NOCHE' ? item.priceCents * Math.max(1, nights ?? 1) : item.priceCents;

export const MAX_DOSES = 300;
/** Calendario de dosis: cada `everyHours` durante `days` días (KuraVet: 4–168 h, 1–90 días, hasta 300 dosis). */
export function doseSchedule(startAt: Date, everyHours: number, days: number): Date[] {
  const total = Math.ceil((days * 24) / everyHours);
  if (total > MAX_DOSES) throw new RangeError(`Son ${total} dosis: el máximo es ${MAX_DOSES}`);
  return Array.from({ length: total }, (_, i) => new Date(startAt.getTime() + i * everyHours * 3_600_000));
}

/** La dosis se marca desde 2 horas antes de la hora prevista. */
export const DOSE_EARLY_MS = 2 * 3_600_000;
export const canMarkDose = (dueAt: Date, now = new Date()) => now.getTime() >= dueAt.getTime() - DOSE_EARLY_MS;

/** Edad en meses a partir de la fecha de nacimiento (AAAA-MM-DD). */
export function ageMonths(birthDate: string | null | undefined, today: string): number | null {
  if (!birthDate) return null;
  const [y1, m1, d1] = birthDate.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  const m = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return m < 0 ? null : m;
}

/** Un consejo aplica si coincide la especie (o es general) y la edad cae en su rango. */
export function tipApplies(t: { species: PetSpecies | null; minMonths: number | null; maxMonths: number | null }, pet: { species: PetSpecies; months: number | null }) {
  if (t.species && t.species !== pet.species) return false;
  if (pet.months === null) return t.minMonths === null && t.maxMonths === null;
  if (t.minMonths !== null && pet.months < t.minMonths) return false;
  if (t.maxMonths !== null && pet.months > t.maxMonths) return false;
  return true;
}

// ---------------------------------------------------------------- Datos de ejemplo

/** Servicios de ejemplo (precios de ejemplo, configurables). */
export const DEFAULT_SERVICES: { kind: PetServiceKind; name: string; provider: string; priceCents: number; period: PetServicePeriod; description: string }[] = [
  { kind: 'PASEO', name: 'Paseo de 45 minutos', provider: 'Patitas Urubó', priceCents: 3500, period: 'UNICO', description: 'Con correa, por los senderos del condominio. Agua incluida.' },
  { kind: 'PASEO', name: 'Paseo largo de 90 minutos', provider: 'Patitas Urubó', priceCents: 6000, period: 'UNICO', description: 'Pa’ perros con mucha energía. Máximo 3 perros por paseador.' },
  { kind: 'BANO_CORTE', name: 'Baño y cepillado', provider: 'Peluquería Canina Toborochi', priceCents: 8000, period: 'UNICO', description: 'Champú neutro, secado y corte de uñas.' },
  { kind: 'BANO_CORTE', name: 'Baño y corte de pelo', provider: 'Peluquería Canina Toborochi', priceCents: 12000, period: 'UNICO', description: 'Corte según la raza. Te avisamos al terminar.' },
  { kind: 'HOSPEDAJE', name: 'Hospedaje por noche', provider: 'Hotelito El Cupesí', priceCents: 9000, period: 'NOCHE', description: 'Con patio, dos paseos al día y foto diaria por la app.' },
  { kind: 'TRANSPORTE', name: 'Traslado a la veterinaria', provider: 'Mascotaxi Santa Cruz', priceCents: 7000, period: 'UNICO', description: 'Ida y vuelta dentro del 4.º anillo, con transportadora.' },
];

/** Veterinarias de ejemplo (datos de demostración: administración carga las reales). */
export const DEFAULT_VETS = [
  { name: 'Veterinaria de ejemplo 24 h', phone: '+59133000001', address: 'Av. Banzer, 4.º anillo (dato de ejemplo)', is24h: true },
  { name: 'Clínica veterinaria de ejemplo', phone: '+59133000002', address: 'Urubó (dato de ejemplo)', is24h: false },
];

type Tip = { kind: PetTipKind; species: PetSpecies | null; minMonths: number | null; maxMonths: number | null; title: string; body: string };
const tip = (kind: PetTipKind, species: PetSpecies | null, title: string, body: string, minMonths: number | null = null, maxMonths: number | null = null): Tip => ({ kind, species, minMonths, maxMonths, title, body });

/** 20 consejos: la biblioteca de KuraVet adaptada a voseo, más consejos pa’ el clima cruceño. */
export const DEFAULT_TIPS: Tip[] = [
  tip('ALIMENTACION', 'CANINO', 'Lo que tu perro nunca debe comer', 'Chocolate, uvas y pasas, cebolla, ajo, xilitol (chicles y dulces sin azúcar), alcohol y huesos cocidos pueden intoxicarlo o lastimarlo. Si come alguno, llamá a tu veterinaria aunque todavía no tenga síntomas.'),
  tip('ALIMENTACION', 'FELINO', 'La leche no es pa’ gatos adultos', 'La mayoría de los gatos adultos no digiere bien la lactosa: la leche de vaca suele darles diarrea. Dale agua fresca todos los días, mejor en un bebedero lejos de su comida y de su arenero.'),
  tip('ALIMENTACION', null, 'Agua fresca, siempre', 'Cambiá el agua al menos dos veces al día y lavá el recipiente. En días de calor poné un segundo bebedero a la sombra y, si salís de paseo o de viaje, llevá agua pa’ tu mascota.'),
  tip('ALIMENTACION', 'CANINO', 'Las comidas del cachorro', 'Los cachorros comen porciones chicas de alimento pa’ cachorros, tres o cuatro veces al día. Cuándo pasar a dos comidas depende del tamaño de la raza: consultalo en su control. Cambiá de alimento de a poco, mezclando durante unos siete días.', 0, 12),
  tip('ALIMENTACION', null, 'Mascotas mayores, dieta a medida', 'Con la edad cambian sus necesidades: suelen moverse menos y subir de peso, o al revés, perder músculo. Pedí en su control el alimento y la porción adecuados, y pesala cada mes.', 84),
  tip('ALIMENTACION', 'CONEJO', 'Heno sin límite pa’ tu conejo', 'El heno de buena calidad es la base de su dieta y tiene que estar siempre disponible: gasta sus dientes, que crecen toda la vida, y cuida su digestión. Sumá hojas verdes y poco alimento balanceado.'),
  tip('SALUD', 'FELINO', 'Lirios y azucenas: peligro pa’ gatos', 'Todas las partes del lirio y la azucena —hasta el polen o el agua del florero— pueden causar una falla renal grave en los gatos. Si tu gato tuvo contacto, llevalo a la veterinaria de inmediato.'),
  tip('SALUD', null, 'Señales de golpe de calor', 'Jadeo intenso, babeo, encías muy rojas, tambaleo o decaimiento. Llevalo a la sombra, mojalo con agua fresca (no helada) y andá a la veterinaria. Nunca lo dejes dentro de un auto cerrado, ni por unos minutos.'),
  tip('CUIDADO', 'CANINO', 'Paseos sin quemarse las patitas', 'Si el asfalto te quema el dorso de la mano en siete segundos, también quema sus almohadillas. Con el calor cruceño paseá temprano o al atardecer, y preferí el pasto o la tierra.'),
  tip('CUIDADO', null, 'Sonrisa sana: cepillado dental', 'Cepillale los dientes varias veces por semana con un cepillo suave y pasta pa’ mascotas (nunca pasta de personas). El sarro causa mal aliento, dolor e infecciones; en cada control pedí que revisen su boca.'),
  tip('CUIDADO', 'FELINO', 'Arenero limpio, gato feliz', 'Sacá los desechos todos los días y lavá el arenero cada semana con agua y jabón suave. Lo ideal es un arenero por gato y uno más, en un lugar tranquilo y lejos de su comida.'),
  tip('CUIDADO', null, 'Antiparasitarios al día', 'Pulgas, garrapatas y parásitos internos le pasan enfermedades a tu mascota y a tu familia. Seguí el calendario de desparasitación de tu veterinaria y anotalo en la app como tratamiento.'),
  tip('CUIDADO', null, 'Placa y microchip pa’ que siempre vuelva', 'Usá un collar con placa y tu número de celular, y pedí en la veterinaria que lean o coloquen un microchip. Si se pierde, quien lo encuentre podrá avisarte.'),
  tip('CUIDADO', null, 'Antes de viajar con tu mascota', 'Llevá su carnet de vacunas, una transportadora ventilada, agua y su alimento de siempre. Revisá antes qué veterinarias atienden emergencias 24 horas en el lugar al que vas.'),
  tip('RECREACION', 'CANINO', 'Juegos de olfato en casa', 'Escondé premios en distintos rincones o usá una alfombra olfativa. Diez minutos olfateando cansan tanto como un paseo y bajan la ansiedad, sobre todo en días de lluvia.'),
  tip('RECREACION', 'FELINO', 'Jugar a cazar', 'Dos o tres ratitos al día con una caña o una pelotita imitan la caza. Terminá dejándole «atrapar» el juguete y dale su comida: así se relaja y duerme mejor.'),
  tip('RECREACION', 'FELINO', 'Rascadores y alturas', 'Los gatos necesitan rascar y mirar desde lo alto. Un rascador firme cerca de donde duerme y una repisa junto a la ventana cuidan tus muebles y le dan seguridad.'),
  tip('RECREACION', 'CANINO', 'Ejercicio suave pa’ perros mayores', 'Preferí paseos más cortos y seguidos, sobre superficies blandas, y evitá saltos y escaleras. Si notás rigidez o que se cansa antes, contale a tu veterinaria.', 84),
  tip('SALUD', null, 'Garrapatas después del paseo', 'En época de lluvias las garrapatas abundan en el pasto alto. Revisá orejas, cuello y entre los dedos al volver del paseo y sacalas enteras con una pinza o pedí ayuda en la veterinaria.'),
  tip('CUIDADO', null, 'Cohetes y tormentas sin miedo', 'Con los cohetes de las fiestas o las tormentas del surazo, dejale un rincón tranquilo con su cama, cerrá ventanas y poné música suave. No lo retes ni lo obligues a salir; si el miedo es fuerte, consultá a tu veterinaria con tiempo.'),
];
