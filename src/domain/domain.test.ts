import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../db/types';
import { accountBalance, computeTotals, transferKind } from './balances';
import { easterSunday, defaultHolidays } from './holidays';
import { formatMoney, parseMoney } from './money';
import { lastBusinessDay, nextPayday, periodByKey, periodOf } from './periods';
import { summarize } from './summary';
import { findDuplicates } from './duplicates';

const hol = (y: number) => new Set(defaultHolidays(y).map((h) => h.date));
const H = new Set([...hol(2026), ...hol(2027)]);

describe('dinero', () => {
  it('formatea en soles', () => {
    expect(formatMoney(123450)).toBe('S/ 1,234.50');
    expect(formatMoney(-500)).toBe('-S/ 5.00');
  });
  it('interpreta montos escritos de varias formas', () => {
    expect(parseMoney('12.5')).toBe(1250);
    expect(parseMoney('12,50')).toBe(1250);
    expect(parseMoney('1,234.50')).toBe(123450);
    expect(parseMoney('S/ 1.234,50')).toBe(123450);
    expect(parseMoney('1,234')).toBe(123400);
    expect(parseMoney('abc')).toBeNull();
  });
});

describe('feriados y días de pago', () => {
  it('calcula Semana Santa', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(H.has('2026-04-02')).toBe(true); // Jueves Santo
    expect(H.has('2026-04-03')).toBe(true); // Viernes Santo
  });
  it('último día hábil', () => {
    expect(lastBusinessDay(2026, 11, H)).toBe('2026-11-30'); // lunes
    expect(lastBusinessDay(2026, 2, H)).toBe('2026-02-27');  // 28 es sábado
    expect(lastBusinessDay(2027, 1, H)).toBe('2027-01-29');  // 31 es domingo
    const extra = new Set([...H, '2026-12-31']);
    expect(lastBusinessDay(2026, 12, extra)).toBe('2026-12-30'); // feriado agregado a mano
  });
  it('periodo de pago nombrado por el mes que financia', () => {
    const p = periodByKey('2026-12', 'pago', H);
    expect(p).toMatchObject({ start: '2026-11-30', end: '2026-12-30', label: 'Dic 2026' });
    expect(periodOf('2026-12-07', 'pago', H).key).toBe('2026-12');
    expect(periodOf('2026-11-29', 'pago', H).key).toBe('2026-11');
    expect(periodOf('2026-11-30', 'pago', H).key).toBe('2026-12');
    expect(periodOf('2026-12-31', 'pago', H).key).toBe('2027-01');
    expect(periodByKey('2026-12', 'calendario', H)).toMatchObject({ start: '2026-12-01', end: '2026-12-31' });
    expect(nextPayday('2026-12-07', H)).toBe('2026-12-31');
  });
});

const acc = (id: string, isSavings = false, initialBalance = 0): Account => ({
  id, name: id, institution: '', kind: 'ahorros', isSavings, initialBalance,
  initialDate: '2026-12-01', archived: false, order: 0,
});
let n = 0;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: String(n++), date: '2026-12-05', amount: 0, type: 'gasto', accountId: 'a',
  counterparty: '', note: '', createdAt: 0, updatedAt: 0, ...p,
});

describe('saldos y resumen', () => {
  const a = acc('a', false, 100000);
  const s = acc('s', true, 50000);
  const txs = [
    tx({ type: 'ingreso', amount: 500000, accountId: 'a' }),
    tx({ type: 'gasto', amount: 20000, accountId: 'a' }),
    tx({ type: 'transferencia', amount: 100000, accountId: 'a', toAccountId: 's' }),
    tx({ type: 'ajuste', amount: -500, accountId: 'a' }),
    tx({ type: 'gasto', amount: 99999, accountId: 'a', date: '2026-11-01' }), // antes del saldo inicial
  ];
  it('saldo = inicial + ingresos − gastos ± transferencias ± ajustes', () => {
    expect(accountBalance(a, txs)).toBe(100000 + 500000 - 20000 - 100000 - 500);
    expect(accountBalance(s, txs)).toBe(150000);
    const t = computeTotals([a, s], txs);
    expect(t.saved).toBe(150000);
    expect(t.available).toBe(479500);
  });
  it('las transferencias a ahorro y ajustes no cuentan como gasto ni ingreso', () => {
    const m = new Map([[a.id, a], [s.id, s]]);
    const r = summarize(txs, periodByKey('2026-12', 'pago', H), m);
    expect(r).toMatchObject({ income: 500000, expense: 20000, available: 480000, toSavings: 100000 });
    expect(transferKind({ accountId: 's', toAccountId: 'a' }, m)).toBe('retiro_ahorro');
  });
  it('detecta duplicados', () => {
    const list = [tx({ amount: 1500, counterparty: 'Tottus S.A.' })];
    expect(findDuplicates({ amount: 1500, date: '2026-12-05', counterparty: 'tottus sa', type: 'gasto' }, list)).toHaveLength(1);
    expect(findDuplicates({ amount: 1600, date: '2026-12-05', counterparty: 'tottus sa', type: 'gasto' }, list)).toHaveLength(0);
  });
});
