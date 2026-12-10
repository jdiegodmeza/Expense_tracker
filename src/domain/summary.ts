import type { Account, Category, Transaction } from '../db/types';
import { transferKind } from './balances';
import type { Period } from './periods';

export interface PeriodSummary {
  income: number;
  expense: number;
  available: number;   // Ingresos − Gastos = Disponible para ahorrar
  toSavings: number;   // transferencias a cuentas de ahorro
  fromSavings: number; // retiros de ahorro
  netSavings: number;  // toSavings − fromSavings
  cardPayments: number; // pagos de tarjeta de crédito (ya incluidos en expense)
}

/** ¿El movimiento es una compra o abono hecho con tarjeta de crédito? */
const onCreditCard = (tx: Transaction, accounts: Map<string, Account>) => accounts.get(tx.accountId)?.kind === 'credito';

export function inPeriod(tx: Transaction, p: Period): boolean {
  return tx.date >= p.start && tx.date <= p.end;
}

/**
 * Resumen del periodo. Transferencias y ajustes NO cuentan como gasto ni ingreso.
 * Tarjetas de crédito: las compras no cuentan cuando se hacen; cuenta el PAGO de la tarjeta
 * (transferencia de una cuenta hacia la tarjeta) como gasto, cuando se paga.
 */
export function summarize(txs: Transaction[], p: Period, accounts: Map<string, Account>): PeriodSummary {
  let income = 0, expense = 0, toSavings = 0, fromSavings = 0, cardPayments = 0;
  for (const tx of txs) {
    if (!inPeriod(tx, p)) continue;
    if ((tx.type === 'ingreso' || tx.type === 'gasto') && onCreditCard(tx, accounts)) continue;
    if (tx.type === 'ingreso') income += tx.amount;
    else if (tx.type === 'gasto') expense += tx.amount;
    else if (tx.type === 'transferencia') {
      const k = transferKind(tx, accounts);
      if (k === 'a_ahorro') toSavings += tx.amount;
      else if (k === 'retiro_ahorro') fromSavings += tx.amount;
      else if (k === 'pago_tarjeta') { expense += tx.amount; cardPayments += tx.amount; }
    }
  }
  return {
    income, expense, available: income - expense,
    toSavings, fromSavings, netSavings: toSavings - fromSavings, cardPayments,
  };
}

export interface CategorySlice { categoryId: string; name: string; icon: string; amount: number }

export const CARD_PAYMENT_SLICE = '__pago_tarjeta';

/**
 * Gasto por categoría principal en el periodo, de mayor a menor.
 * Los pagos de tarjeta de crédito aparecen como una porción propia ("Pago de tarjeta").
 */
export function expenseByCategory(
  txs: Transaction[], p: Period, categories: Map<string, Category>, accounts: Map<string, Account>,
): CategorySlice[] {
  const sums = new Map<string, number>();
  for (const tx of txs) {
    if (!inPeriod(tx, p)) continue;
    let id: string | null = null;
    if (tx.type === 'gasto' && !onCreditCard(tx, accounts)) id = tx.categoryId ?? 'sin';
    else if (tx.type === 'transferencia' && transferKind(tx, accounts) === 'pago_tarjeta') id = CARD_PAYMENT_SLICE;
    if (id) sums.set(id, (sums.get(id) ?? 0) + tx.amount);
  }
  return [...sums.entries()]
    .map(([categoryId, amount]) => {
      if (categoryId === CARD_PAYMENT_SLICE) return { categoryId, amount, name: 'Pago de tarjeta', icon: 'tarjeta' };
      const c = categories.get(categoryId);
      return { categoryId, amount, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? 'otro' };
    })
    .sort((a, b) => b.amount - a.amount);
}
