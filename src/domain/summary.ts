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
}

export function inPeriod(tx: Transaction, p: Period): boolean {
  return tx.date >= p.start && tx.date <= p.end;
}

/** Resumen del periodo. Transferencias y ajustes NO cuentan como gasto ni ingreso. */
export function summarize(txs: Transaction[], p: Period, accounts: Map<string, Account>): PeriodSummary {
  let income = 0, expense = 0, toSavings = 0, fromSavings = 0;
  for (const tx of txs) {
    if (!inPeriod(tx, p)) continue;
    if (tx.type === 'ingreso') income += tx.amount;
    else if (tx.type === 'gasto') expense += tx.amount;
    else if (tx.type === 'transferencia') {
      const k = transferKind(tx, accounts);
      if (k === 'a_ahorro') toSavings += tx.amount;
      else if (k === 'retiro_ahorro') fromSavings += tx.amount;
    }
  }
  return {
    income, expense, available: income - expense,
    toSavings, fromSavings, netSavings: toSavings - fromSavings,
  };
}

export interface CategorySlice { categoryId: string; name: string; icon: string; amount: number }

/** Gasto por categoría principal en el periodo, de mayor a menor. */
export function expenseByCategory(txs: Transaction[], p: Period, categories: Map<string, Category>): CategorySlice[] {
  const sums = new Map<string, number>();
  for (const tx of txs) {
    if (tx.type !== 'gasto' || !inPeriod(tx, p)) continue;
    const id = tx.categoryId ?? 'sin';
    sums.set(id, (sums.get(id) ?? 0) + tx.amount);
  }
  return [...sums.entries()]
    .map(([categoryId, amount]) => {
      const c = categories.get(categoryId);
      return { categoryId, amount, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? '❔' };
    })
    .sort((a, b) => b.amount - a.amount);
}
