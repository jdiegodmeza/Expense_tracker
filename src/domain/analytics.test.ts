import { describe, expect, it } from 'vitest';
import type { Category, Recurring, Transaction } from '../db/types';
import {
  budgetStatus, byCategory, byWeekday, cumulative, dailyAllowance, deltaPct, fixedVsVariable, merchantKey,
  monthlyCommitted, pace, spendIn, topMerchants, yearOfCategory,
} from './analytics';

const P = { key: '2026-12', start: '2026-11-30', end: '2026-12-30', label: 'Dic 2026', short: 'Dic' };
let n = 0;
const tx = (date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: String(++n), date, amount, type: 'gasto', accountId: 'a', counterparty: '', note: '', createdAt: 0, updatedAt: 0, ...extra,
});
const cat = (id: string, extra: Partial<Category> = {}): Category => ({ id, name: id, kind: 'gasto', parentId: null, icon: '', archived: false, order: 0, ...extra });

describe('análisis de gastos', () => {
  it('solo cuenta gastos dentro del periodo (incluye compras con tarjeta)', () => {
    const list = [tx('2026-11-29', 100), tx('2026-11-30', 200), tx('2026-12-30', 300), tx('2026-12-05', 50, { type: 'ingreso' }),
      tx('2026-12-05', 70, { type: 'transferencia' }), tx('2026-12-06', 40, { accountId: 'visa' })];
    expect(spendIn(list, P).map((t) => t.amount)).toEqual([200, 300, 40]);
  });

  it('ritmo: promedio, proyección y días restantes', () => {
    const r = pace(31000, P, '2026-12-10'); // 11 días transcurridos de 31
    expect(r).toMatchObject({ totalDays: 31, elapsedDays: 11, daysLeft: 20, current: true });
    expect(r.dailyAvg).toBe(2818);
    expect(r.projection).toBe(87364);
    expect(pace(31000, P, '2027-01-05')).toMatchObject({ elapsedDays: 31, daysLeft: 0, projection: null });
  });

  it('puedes gastar por día: descuenta pagos pendientes y nunca es negativo', () => {
    expect(dailyAllowance(100000, 40000, 20)).toBe(3000);
    expect(dailyAllowance(10000, 40000, 20)).toBe(0);
    expect(dailyAllowance(10000, 0, 0)).toBeNull();
  });

  it('variación contra el periodo anterior', () => {
    expect(deltaPct(1250, 1000)).toBe(25);
    expect(deltaPct(800, 1000)).toBe(-20);
    expect(deltaPct(500, 0)).toBeNull();
  });

  it('categorías ordenadas con participación y variación', () => {
    const cats = new Map([['comida', cat('comida', { budget: 30000 })], ['bus', cat('bus')]]);
    const rows = byCategory([tx('2026-12-01', 7500, { categoryId: 'comida' }), tx('2026-12-02', 2500, { categoryId: 'bus' })],
      [tx('2026-11-01', 5000, { categoryId: 'comida' })], cats);
    expect(rows.map((r) => [r.id, r.share, r.delta, r.budget])).toEqual([['comida', 75, 50, 30000], ['bus', 25, null, undefined]]);
  });

  it('comercios: agrupa mayúsculas, espacios y tildes', () => {
    expect(merchantKey('  UBER  Rides ')).toBe('uber rides');
    const top = topMerchants([tx('2026-12-01', 100, { counterparty: 'Uber' }), tx('2026-12-02', 300, { counterparty: 'UBER ' }),
      tx('2026-12-02', 250, { counterparty: 'Tottus' }), tx('2026-12-03', 999, { counterparty: '' })]);
    expect(top.map((r) => [r.label, r.amount, r.count])).toEqual([['Uber', 400, 2], ['Tottus', 250, 1]]);
  });

  it('día de la semana empieza en lunes', () => {
    const w = byWeekday([tx('2026-12-07', 100), tx('2026-12-13', 50)]); // lunes y domingo
    expect(w[0]).toMatchObject({ day: 'Lun', amount: 100 });
    expect(w[6]).toMatchObject({ day: 'Dom', amount: 50 });
  });

  it('acumulado diario hasta hoy', () => {
    const c = cumulative([tx('2026-11-30', 100), tx('2026-12-02', 50)], P, '2026-12-02');
    expect(c).toEqual([100, 100, 150]);
    expect(cumulative([tx('2026-11-30', 100)], P).length).toBe(31);
  });

  it('fijos (desde recurrentes) y comprometido al mes', () => {
    expect(fixedVsVariable([tx('2026-12-01', 1000, { recurringId: 'r' }), tx('2026-12-02', 300)])).toEqual({ fixed: 1000, variable: 300 });
    const r = (amount: number, frequency: Recurring['frequency'], active = true) => ({ amount, frequency, active }) as Recurring;
    expect(monthlyCommitted([r(150000, 'mensual'), r(24000, 'anual'), r(5000, 'mensual', false)])).toBe(152000);
  });

  it('presupuestos: aviso desde 80% y excedido desde 100%', () => {
    const cats = [cat('comida', { budget: 10000 }), cat('bus', { budget: 10000 }), cat('ropa', { budget: 10000 }), cat('otros')];
    const rows = budgetStatus([tx('2026-12-01', 12000, { categoryId: 'comida' }), tx('2026-12-01', 8000, { categoryId: 'bus' }),
      tx('2026-12-01', 1000, { categoryId: 'ropa' })], cats);
    expect(rows.map((r) => [r.id, r.pct, r.level])).toEqual([['comida', 120, 'over'], ['bus', 80, 'warn'], ['ropa', 10, 'ok']]);
  });

  it('año de una categoría y promedio mensual', () => {
    const y = yearOfCategory([tx('2026-01-10', 12000, { categoryId: 'bowling' }), tx('2025-12-10', 9999, { categoryId: 'bowling' }),
      tx('2026-06-10', 12000, { categoryId: 'bowling' })], 'bowling', '2026-12-11');
    expect(y.total).toBe(24000);
    expect(y.monthlyAvg).toBe(2000);
  });
});
