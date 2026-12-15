import { randomBytes } from 'node:crypto';
import type { PaymentMethod } from '@prisma/client';

/**
 * Pasarela de pagos de la app (hoja `paySheet` del prototipo: QR interoperable, tarjeta, transferencia y
 * billetera electrónica).
 *
 * El cobro se inicia con `createCheckout` y queda como pago PENDING. Se confirma por dos vías:
 * - el webhook firmado de la pasarela (`POST /finance/webhooks/:provider`), o
 * - la consulta de estado cuando el residente toca «Ya pagué» (`POST /finance/payments/:id/check`).
 *
 * Por ahora sólo existe `SimulatedPaymentProvider`, que se comporta como la demo del prototipo. Un proveedor
 * real (QR interoperable de un banco, procesador de tarjetas, billetera) implementa esta misma interfaz con la
 * documentación vigente del proveedor. No se inventan aquí sus endpoints.
 */
export type CheckoutMethod = Extract<PaymentMethod, 'QR' | 'CARD' | 'TRANSFER' | 'EWALLET'>;

export interface CheckoutRequest {
  amountCents: number;
  method: CheckoutMethod;
  concept: string;
  unitCode: string;
  condominiumName: string;
  /** Período de referencia de la transferencia, ej. NOV26. */
  periodTag: string;
}

export interface CheckoutResult {
  /** Referencia con la que la pasarela identifica el cobro (la usa el webhook). */
  reference: string;
  expiresAt: Date | null;
  qrPayload: string | null;
  redirectUrl: string | null;
  bank: { holder: string; bank: string; reference: string } | null;
}

export type ProviderStatus = 'PAID' | 'PENDING' | 'FAILED';

export interface PaymentProvider {
  readonly name: string;
  readonly simulated: boolean;
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
  /** Estado del cobro en la pasarela. */
  status(p: { reference: string | null; method: PaymentMethod; amountCents: number }): Promise<ProviderStatus>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

/** QR vence a los 15 minutos, como en el prototipo («QR simulado · vence en 15 min»). */
export const QR_TTL_MS = 15 * 60_000;

/**
 * Proveedor simulado: genera la referencia y los datos de cada medio y aprueba el cobro cuando se consulta su
 * estado («Ya pagué desde mi banco», «Simular pago aprobado», «Ya transferí», «Simular aprobación»).
 */
export class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = 'simulado';
  readonly simulated = true;

  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    const token = randomBytes(5).toString('hex').toUpperCase();
    if (req.method === 'TRANSFER') {
      const reference = `${req.unitCode}-${req.periodTag}`;
      return { reference, expiresAt: null, qrPayload: null, redirectUrl: null, bank: { holder: req.condominiumName, bank: 'Banco de ejemplo', reference } };
    }
    const reference = `${req.method}-${token}`;
    return {
      reference,
      expiresAt: req.method === 'QR' ? new Date(Date.now() + QR_TTL_MS) : null,
      qrPayload: req.method === 'QR' ? `PAY${req.amountCents}${req.concept}${token}` : null,
      redirectUrl: null,
      bank: null,
    };
  }

  async status(): Promise<ProviderStatus> {
    return 'PAID';
  }
}
