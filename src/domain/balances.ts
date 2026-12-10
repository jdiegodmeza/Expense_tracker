import type { Account, Transaction } from '../db/types';

/**
 * Efecto de un movimiento sobre el saldo de una cuenta (en céntimos).
 * Saldo = saldo inicial + ingresos − gastos ± transferencias ± ajustes.
 */
export function effectOn(tx: Transaction, accountId: string): number {
  switch (tx.type) {
    case 'ingreso':
      return tx.accountId === accountId ? tx.amount : 0;
    case 'gasto':
      return tx.accountId === accountId ? -tx.amount : 0;
    case 'ajuste':
      return tx.accountId === accountId ? tx.amount : 0;
    case 'transferencia': {
      let e = 0;
      if (tx.accountId === accountId) e -= tx.amount;
      if (tx.toAccountId === accountId) e += tx.amount;
      return e;
    }
  }
}

/**
 * Saldo de una cuenta a una fecha (incluida). Los movimientos con fecha anterior
 * a la fecha del saldo inicial se ignoran: se asume que ya están en ese saldo.
 */
export function accountBalance(acc: Account, txs: Transaction[], upTo?: string): number {
  let bal = acc.initialBalance;
  for (const tx of txs) {
    if (tx.date < acc.initialDate) continue;
    if (upTo && tx.date > upTo) continue;
    bal += effectOn(tx, acc.id);
  }
  return bal;
}

export interface Totals {
  byAccount: Map<string, number>;
  available: number;  // cuentas normales + efectivo
  saved: number;      // cuentas marcadas como de ahorro
  creditDebt: number; // deuda total en tarjetas de crédito (positiva)
}

export function computeTotals(accounts: Account[], txs: Transaction[]): Totals {
  const byAccount = new Map<string, number>();
  let available = 0;
  let saved = 0;
  let creditDebt = 0;
  for (const a of accounts) {
    const b = accountBalance(a, txs);
    byAccount.set(a.id, b);
    if (a.archived) continue;
    // Las tarjetas de crédito son deuda: no suman al disponible.
    if (a.kind === 'credito') creditDebt += Math.max(0, -b);
    else if (a.isSavings) saved += b;
    else available += b;
  }
  return { byAccount, available, saved, creditDebt };
}

/** Clasifica una transferencia según las cuentas involucradas. */
export function transferKind(
  tx: Pick<Transaction, 'accountId' | 'toAccountId'>,
  accounts: Map<string, Account>,
): 'a_ahorro' | 'retiro_ahorro' | 'pago_tarjeta' | 'entre_cuentas' {
  const from = accounts.get(tx.accountId);
  const to = tx.toAccountId ? accounts.get(tx.toAccountId) : undefined;
  if (to?.kind === 'credito' && from?.kind !== 'credito') return 'pago_tarjeta';
  if (to?.isSavings && !from?.isSavings) return 'a_ahorro';
  if (from?.isSavings && to && !to.isSavings) return 'retiro_ahorro';
  return 'entre_cuentas';
}

export const TRANSFER_KIND_LABEL = {
  a_ahorro: 'Transferencia a ahorro',
  retiro_ahorro: 'Retiro de ahorro',
  pago_tarjeta: 'Pago de tarjeta de crédito',
  entre_cuentas: 'Transferencia entre cuentas',
} as const;
