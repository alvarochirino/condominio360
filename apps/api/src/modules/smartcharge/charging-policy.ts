/**
 * Políticas de uso de la carga EV (prototipo admin: «Tarifas y políticas de uso»). Reglas puras:
 * SmartChargeService las aplica al iniciar, en la tarea programada y al liberarse el conector.
 */

export interface PolicyRules {
  evMaxKw: number;
  allocation: 'PRIORITY' | 'EQUAL';
  /** null = sin límite. */
  maxSessionMinutes: number | null;
  reservationGraceMinutes: number;
  idleFeeCentsPerHour: number;
  idleGraceMinutes: number;
  maxActiveSessionsPerUnit: number;
}

/** Valores de ejemplo (configurables por condominio): 40 kW, 8 h, 15 min de tolerancia, sin tarifa por ocupación. */
export const DEFAULT_POLICY: PolicyRules = {
  evMaxKw: 40,
  allocation: 'PRIORITY',
  maxSessionMinutes: 480,
  reservationGraceMinutes: 15,
  idleFeeCentsPerHour: 0,
  idleGraceMinutes: 15,
  maxActiveSessionsPerUnit: 1,
};

/** La sesión superó la duración máxima y hay que detenerla. */
export function exceedsMaxDuration(startedAt: Date | null, now: Date, p: Pick<PolicyRules, 'maxSessionMinutes'>) {
  if (!startedAt || p.maxSessionMinutes == null || p.maxSessionMinutes <= 0) return false;
  return now.getTime() - startedAt.getTime() >= p.maxSessionMinutes * 60_000;
}

/** Momento en que vence una reserva de cargador que no se usó (inicio + tolerancia). */
export const reservationExpiry = (startsAt: Date, p: Pick<PolicyRules, 'reservationGraceMinutes'>) =>
  new Date(startsAt.getTime() + Math.max(0, p.reservationGraceMinutes) * 60_000);

/**
 * Tarifa por ocupación después de terminar: desde el fin de la carga hasta que el conector se libera.
 * Se cobran los minutos que exceden la tolerancia, prorrateando la tarifa por hora.
 */
export function idleFee(endedAt: Date, freedAt: Date, p: Pick<PolicyRules, 'idleFeeCentsPerHour' | 'idleGraceMinutes'>) {
  const minutes = Math.max(0, Math.floor((freedAt.getTime() - endedAt.getTime()) / 60_000));
  const billable = Math.max(0, minutes - Math.max(0, p.idleGraceMinutes));
  const cents = p.idleFeeCentsPerHour > 0 ? Math.round((billable * p.idleFeeCentsPerHour) / 60) : 0;
  return { minutes, billableMinutes: billable, cents };
}

/** La unidad puede iniciar otra carga con las sesiones activas que ya tiene. */
export const canStartAnother = (activeSessions: number, p: Pick<PolicyRules, 'maxActiveSessionsPerUnit'>) =>
  activeSessions < Math.max(1, p.maxActiveSessionsPerUnit);

/** Por debajo de 1,4 kW (6 A) la carga AC se pausa. */
export const MIN_AC_KW = 1.4;

/**
 * Potencia que un vehículo puede tomar ahora (prototipo: `vmax*(soc>.8?max(.35,(1-soc)/.2):1)`):
 * plena hasta el 80 % de batería y decreciente después, con un piso del 35 %.
 */
export function requestKw(maxKw: number, socPct: number | null) {
  const soc = (socPct ?? 0) / 100;
  return maxKw * (soc > 0.8 ? Math.max(0.35, (1 - soc) / 0.2) : 1);
}

export interface PowerRequest {
  id: string;
  /** Potencia que el vehículo puede tomar ahora (kW). */
  requestKw: number;
  /** 0 visitante, 1 residente, 2 alta (flota o urgencia). */
  priority: number;
  startedAt: number;
}

/**
 * Reparto de la potencia disponible entre vehículos (`step()` del prototipo, «asignación dinámica»):
 * por prioridad y orden de llegada, o equitativo con redistribución del sobrante.
 */
export function allocatePower(reqs: PowerRequest[], availableKw: number, mode: PolicyRules['allocation']) {
  const out = new Map<string, number>(reqs.map((r) => [r.id, 0]));
  let rem = Math.max(0, availableKw);
  if (mode === 'EQUAL') {
    let open = reqs.filter((r) => r.requestKw > 0);
    while (open.length && rem > 1e-6) {
      const share = rem / open.length;
      let used = 0;
      open = open.filter((r) => {
        const d = Math.min(share, r.requestKw - out.get(r.id)!);
        out.set(r.id, out.get(r.id)! + d);
        used += d;
        return r.requestKw - out.get(r.id)! > 1e-6;
      });
      rem -= used;
      if (used < 1e-6) break;
    }
  } else {
    for (const r of [...reqs].sort((a, b) => b.priority - a.priority || a.startedAt - b.startedAt)) {
      const a = Math.min(r.requestKw, rem);
      out.set(r.id, a);
      rem -= a;
    }
  }
  for (const [id, kw] of out) if (kw < MIN_AC_KW) out.set(id, 0);
  return out;
}
