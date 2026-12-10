import type { Account, Transaction } from '../db/types';
import { accountBalance } from './balances';
import { addDays, daysInMonth, diffDays, isoOf } from './dates';

/**
 * Tarjetas de crédito.
 * - Una tarjeta es una cuenta de tipo 'credito'. Su saldo es negativo cuando hay deuda:
 *   las compras (gastos) la bajan y los pagos (transferencias hacia la tarjeta) la suben.
 * - Ciclo de facturación: del día siguiente al cierre anterior hasta el día de cierre (incluido).
 *   Lo comprado en un ciclo se paga hasta el "último día de pago", después del cierre.
 * - Compras en cuotas: usan la línea completa al comprar, pero cada estado de cuenta cobra solo una cuota.
 * - Los pagos se aplican primero a lo ya facturado (lo más antiguo).
 */

const clampDay = (y: number, m: number, day: number) => isoOf(y, m, Math.min(day, daysInMonth(y, m)));

function shiftMonth(y: number, m: number, n: number): [number, number] {
  const idx = y * 12 + (m - 1) + n;
  return [Math.floor(idx / 12), (idx % 12) + 1];
}

/** Fecha de cierre del ciclo al que pertenece una compra hecha en `iso`. */
export function cycleClose(iso: string, closingDay: number): string {
  const [y, m] = iso.split('-').map(Number);
  const c = clampDay(y, m, closingDay);
  if (iso <= c) return c;
  const [ny, nm] = shiftMonth(y, m, 1);
  return clampDay(ny, nm, closingDay);
}

/** Cierre `n` ciclos después de `close` (n puede ser negativo). */
export function shiftClose(close: string, n: number, closingDay: number): string {
  const [y, m] = close.split('-').map(Number);
  const [ny, nm] = shiftMonth(y, m, n);
  return clampDay(ny, nm, closingDay);
}

/** Último día de pago del estado de cuenta que cierra en `close`: el primer `dueDay` después del cierre. */
export function dueDateFor(close: string, dueDay: number): string {
  const [y, m] = close.split('-').map(Number);
  const same = clampDay(y, m, dueDay);
  if (same > close) return same;
  const [ny, nm] = shiftMonth(y, m, 1);
  return clampDay(ny, nm, dueDay);
}

/** Reparte un monto en cuotas: la última se lleva el resto de céntimos. */
export function splitInstallments(amount: number, n: number): number[] {
  const base = Math.floor(amount / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? amount - base * (n - 1) : base));
}

export interface Installment { close: string; amount: number }

/** Cargos de una compra por estado de cuenta (cierre). */
export function chargesOf(tx: Transaction, closingDay: number): Installment[] {
  const first = cycleClose(tx.date, closingDay);
  const n = tx.installments && tx.installments > 1 ? Math.floor(tx.installments) : 1;
  return splitInstallments(tx.amount, n).map((amount, i) => ({ close: shiftClose(first, i, closingDay), amount }));
}

export interface InstallmentPurchase {
  tx: Transaction;
  total: number;
  perMonth: number;
  count: number;
  remaining: number;        // cuotas que aún no se facturan
  remainingAmount: number;
}

export interface CardStatus {
  debt: number;             // deuda total (incluye cuotas futuras)
  limit: number;
  available: number;        // línea disponible
  usedPct: number;
  /** Último estado de cuenta cerrado. */
  statement?: { close: string; due: string; billed: number; pending: number; overdue: boolean };
  /** Ciclo abierto (lo que se facturará en el próximo cierre). */
  current: { close: string; due: string; amount: number };
  /** Próximo pago a realizar. */
  next: { amount: number; due: string; daysLeft: number; overdue: boolean; fromStatement: boolean };
  installments: InstallmentPurchase[];
}

/** Movimientos que afectan a la tarjeta, desde su fecha de saldo inicial. */
function cardTxs(card: Account, txs: Transaction[]): Transaction[] {
  return txs.filter((t) => t.date >= card.initialDate && (t.accountId === card.id || t.toAccountId === card.id));
}

export function cardStatus(card: Account, txs: Transaction[], today: string): CardStatus {
  const closingDay = card.closingDay ?? 1;
  const dueDay = card.dueDay ?? 1;
  const mine = cardTxs(card, txs);

  const debt = Math.max(0, -accountBalance(card, txs));
  const limit = card.creditLimit ?? 0;

  // Cierre del ciclo abierto: si hoy es el día de cierre, el ciclo de hoy sigue abierto.
  const currentClose = cycleClose(today, closingDay);
  const lastClose = shiftClose(currentClose, -1, closingDay);

  // Lo facturado por cierre: compras (y avances o transferencias desde la tarjeta) menos devoluciones.
  const billedAt = new Map<string, number>();
  const add = (close: string, v: number) => billedAt.set(close, (billedAt.get(close) ?? 0) + v);
  let paid = 0;
  const installments: InstallmentPurchase[] = [];
  for (const t of mine) {
    if (t.type === 'gasto' && t.accountId === card.id) {
      const parts = chargesOf(t, closingDay);
      parts.forEach((p) => add(p.close, p.amount));
      if (parts.length > 1) {
        const future = parts.filter((p) => p.close > lastClose);
        if (future.length) {
          installments.push({
            tx: t, total: t.amount, perMonth: parts[0].amount, count: parts.length,
            remaining: future.length, remainingAmount: future.reduce((s, p) => s + p.amount, 0),
          });
        }
      }
    } else if (t.type === 'ingreso' && t.accountId === card.id) {
      add(cycleClose(t.date, closingDay), -t.amount); // devolución o abono
    } else if (t.type === 'transferencia') {
      if (t.toAccountId === card.id) paid += t.amount; // pago de la tarjeta
      if (t.accountId === card.id) add(cycleClose(t.date, closingDay), t.amount); // avance de efectivo
    } else if (t.type === 'ajuste' && t.accountId === card.id) {
      // Un ajuste corrige la deuda: si la sube, se trata como cargo del ciclo; si la baja, como pago.
      if (t.amount < 0) add(cycleClose(t.date, closingDay), -t.amount);
      else paid += t.amount;
    }
  }

  const initialDebt = Math.max(0, -card.initialBalance);
  let billedUpToLast = initialDebt;
  for (const [close, v] of billedAt) if (close <= lastClose) billedUpToLast += v;

  const pending = Math.max(0, billedUpToLast - paid);
  const lastDue = dueDateFor(lastClose, dueDay);
  const hasHistory = card.initialDate <= lastClose;
  const statement = hasHistory
    ? { close: lastClose, due: lastDue, billed: billedAt.get(lastClose) ?? 0, pending, overdue: pending > 0 && today > lastDue }
    : undefined;

  // Lo que entra en el ciclo abierto (lo pagado de más se descuenta).
  const overpaid = Math.max(0, paid - billedUpToLast);
  const currentAmount = Math.max(0, (billedAt.get(currentClose) ?? 0) - overpaid);
  const current = { close: currentClose, due: dueDateFor(currentClose, dueDay), amount: currentAmount };

  const next = statement && pending > 0
    ? { amount: pending, due: lastDue, daysLeft: diffDays(today, lastDue), overdue: today > lastDue, fromStatement: true }
    : { amount: current.amount, due: current.due, daysLeft: diffDays(today, current.due), overdue: false, fromStatement: false };

  return {
    debt, limit, available: limit - debt,
    usedPct: limit > 0 ? Math.min(100, (debt / limit) * 100) : 0,
    statement, current, next,
    installments: installments.sort((a, b) => a.tx.date.localeCompare(b.tx.date)),
  };
}

/** Compras con la tarjeta en el ciclo abierto, por categoría (para ver en qué se usa). */
export function cycleCharges(card: Account, txs: Transaction[], close: string): Transaction[] {
  const start = addDays(shiftClose(close, -1, card.closingDay ?? 1), 1);
  return txs.filter((t) => t.accountId === card.id && t.type === 'gasto' && t.date >= start && t.date <= close);
}

export const isCreditCard = (a?: Pick<Account, 'kind'>) => a?.kind === 'credito';
