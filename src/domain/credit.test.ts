import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../db/types';
import { cardStatus, chargesOf, cycleClose, dueDateFor, splitInstallments } from './credit';
import { summarize, expenseByCategory } from './summary';
import { computeTotals } from './balances';

const card: Account = {
  id: 'visa', name: 'Visa', institution: 'BCP', kind: 'credito', isSavings: false,
  initialBalance: 0, initialDate: '2026-10-01', archived: false, order: 0,
  creditLimit: 500000, closingDay: 20, dueDay: 15,
};
const bank: Account = { id: 'bcp', name: 'BCP', institution: 'BCP', kind: 'ahorros', isSavings: false, initialBalance: 300000, initialDate: '2026-10-01', archived: false, order: 1 };
let n = 0;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, date: '2026-11-05', amount: 10000, type: 'gasto', accountId: 'visa', counterparty: '', note: '',
  createdAt: 0, updatedAt: 0, ...p,
});

describe('tarjeta de crédito: ciclos', () => {
  it('cierre y último día de pago', () => {
    expect(cycleClose('2026-11-20', 20)).toBe('2026-11-20');
    expect(cycleClose('2026-11-21', 20)).toBe('2026-12-20');
    expect(cycleClose('2027-02-10', 31)).toBe('2027-02-28');
    expect(dueDateFor('2026-11-20', 15)).toBe('2026-12-15');
    expect(dueDateFor('2026-11-05', 25)).toBe('2026-11-25'); // pago el mismo mes si es después del cierre
  });
  it('cuotas: reparte céntimos y factura una por mes', () => {
    expect(splitInstallments(100000, 3)).toEqual([33333, 33333, 33334]);
    const c = chargesOf(tx({ date: '2026-11-25', amount: 120000, installments: 6 }), 20);
    expect(c.map((x) => x.close)).toEqual(['2026-12-20', '2027-01-20', '2027-02-20', '2027-03-20', '2027-04-20', '2027-05-20']);
    expect(c.every((x) => x.amount === 20000)).toBe(true);
  });
});

describe('tarjeta de crédito: estado', () => {
  const txs = [
    tx({ date: '2026-11-05', amount: 30000 }),                       // ciclo que cierra el 20/11
    tx({ date: '2026-11-18', amount: 120000, installments: 6 }),     // 6 cuotas de 200
    tx({ date: '2026-11-25', amount: 15000 }),                       // ciclo que cierra el 20/12
  ];
  it('deuda, línea disponible y monto a pagar del estado de cuenta', () => {
    const s = cardStatus(card, txs, '2026-12-01');
    expect(s.debt).toBe(165000);
    expect(s.available).toBe(335000);
    expect(s.statement).toMatchObject({ close: '2026-11-20', due: '2026-12-15', pending: 50000, overdue: false });
    expect(s.current).toMatchObject({ close: '2026-12-20', amount: 35000 }); // 150 + segunda cuota de 200
    expect(s.next).toMatchObject({ amount: 50000, due: '2026-12-15', daysLeft: 14, fromStatement: true });
    expect(s.installments[0]).toMatchObject({ count: 6, remaining: 5, perMonth: 20000, remainingAmount: 100000 });
  });
  it('al pagar el estado de cuenta, el próximo pago es el ciclo abierto', () => {
    const paid = [...txs, tx({ type: 'transferencia', accountId: 'bcp', toAccountId: 'visa', amount: 50000, date: '2026-12-10' })];
    const s = cardStatus(card, paid, '2026-12-11');
    expect(s.statement?.pending).toBe(0);
    expect(s.debt).toBe(115000);
    expect(s.next).toMatchObject({ amount: 35000, due: '2027-01-15', fromStatement: false });
  });
  it('pago parcial vencido', () => {
    const partial = [...txs, tx({ type: 'transferencia', accountId: 'bcp', toAccountId: 'visa', amount: 20000, date: '2026-12-10' })];
    expect(cardStatus(card, partial, '2026-12-16').next).toMatchObject({ amount: 30000, overdue: true });
  });
});

describe('resumen con tarjeta de crédito', () => {
  const accounts = new Map([[card.id, card], [bank.id, bank]]);
  const p = { key: '2026-12', start: '2026-11-30', end: '2026-12-30', label: 'Dic 2026', short: 'Dic' };
  const txs = [
    tx({ date: '2026-12-02', amount: 15000, categoryId: 'comida' }),                                   // compra con tarjeta: no cuenta
    tx({ date: '2026-12-03', amount: 5000, accountId: 'bcp', categoryId: 'transporte' }),             // gasto normal
    tx({ date: '2026-12-10', type: 'transferencia', accountId: 'bcp', toAccountId: 'visa', amount: 50000 }), // pago: cuenta
  ];
  it('cuenta el pago de la tarjeta, no la compra', () => {
    const s = summarize(txs, p, accounts);
    expect(s.expense).toBe(55000);
    expect(s.cardPayments).toBe(50000);
    expect(expenseByCategory(txs, p, new Map(), accounts).map((x) => [x.name, x.amount])).toEqual([['Pago de tarjeta', 50000], ['Sin categoría', 5000]]);
  });
  it('la deuda de la tarjeta no resta del disponible', () => {
    const t = computeTotals([card, bank], txs);
    expect(t.available).toBe(300000 - 5000 - 50000);
    expect(t.creditDebt).toBe(0); // 150 de compra − 500 de pago: saldo a favor
  });
});
