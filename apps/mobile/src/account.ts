import type { AccountStatement } from '@condominio360/shared';

/** `pendBreak()`: lo que queda por pagar de cada cargo (los pagos se imputan a los más antiguos). */
export function pendBreak(st: AccountStatement) {
  return st.charges
    .filter((c) => c.status !== 'VOID' && c.amountCents - c.paidCents > 0)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
    .map((c) => ({ id: c.id, c: c.description, a: c.amountCents - c.paidCents, type: c.type }));
}
