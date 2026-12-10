import { describe, expect, it } from 'vitest';
import type { Recurring } from '../db/types';
import { dueInfo, lastPaidAfterUndo, nextDue, occurrenceBefore, occurrenceOnOrAfter, upcoming } from './recurring';

const rec = (p: Partial<Recurring>): Recurring => ({
  id: 'r', name: 'X', amount: 1000, categoryId: 'c', accountId: 'a', method: 'debito', counterparty: '',
  frequency: 'mensual', day: 5, startDate: '2026-12-01', active: true, createdAt: 0, ...p,
});

describe('pagos recurrentes', () => {
  it('mensual: vencimiento del mes o del siguiente', () => {
    const r = rec({ day: 5 });
    expect(occurrenceOnOrAfter(r, '2026-12-05')).toBe('2026-12-05');
    expect(occurrenceOnOrAfter(r, '2026-12-06')).toBe('2027-01-05');
    expect(occurrenceBefore(r, '2026-12-05')).toBe('2026-11-05');
    expect(occurrenceBefore(r, '2027-01-03')).toBe('2026-12-05');
  });
  it('día 31 en meses cortos vence el último día', () => {
    const r = rec({ day: 31 });
    expect(occurrenceOnOrAfter(r, '2027-02-01')).toBe('2027-02-28');
    expect(occurrenceOnOrAfter(r, '2027-03-01')).toBe('2027-03-31');
    expect(occurrenceOnOrAfter(r, '2028-02-10')).toBe('2028-02-29');
  });
  it('anual: mismo día cada año', () => {
    const r = rec({ frequency: 'anual', day: 15, month: 3 });
    expect(occurrenceOnOrAfter(r, '2026-12-10')).toBe('2027-03-15');
    expect(occurrenceOnOrAfter(r, '2027-03-15')).toBe('2027-03-15');
    expect(occurrenceOnOrAfter(r, '2027-03-16')).toBe('2028-03-15');
    expect(occurrenceBefore(r, '2027-03-15')).toBe('2026-03-15');
  });
  it('la siguiente cuota avanza al pagar y se puede deshacer', () => {
    const r = rec({ day: 5, startDate: '2026-12-01' });
    expect(nextDue(r)).toBe('2026-12-05');
    const paid = { ...r, lastPaidDate: '2026-12-05' };
    expect(nextDue(paid)).toBe('2027-01-05');
    expect(lastPaidAfterUndo(r, '2026-12-05')).toBeUndefined();
    expect(lastPaidAfterUndo(r, '2027-01-05')).toBe('2026-12-05');
  });
  it('avisa con 3 días o menos y marca los vencidos', () => {
    const r = rec({ day: 13 });
    expect(dueInfo(r, '2026-12-09')).toMatchObject({ daysLeft: 4, soon: false });
    expect(dueInfo(r, '2026-12-10')).toMatchObject({ daysLeft: 3, soon: true, label: 'En 3 días' });
    expect(dueInfo(r, '2026-12-13')).toMatchObject({ daysLeft: 0, label: 'Vence hoy' });
    expect(dueInfo(r, '2026-12-15')).toMatchObject({ overdue: true, soon: true, label: 'Venció hace 2 días' });
  });
  it('ordena por vencimiento y omite las pausadas', () => {
    const list = [rec({ id: '1', name: 'B', day: 20 }), rec({ id: '2', name: 'A', day: 8 }), rec({ id: '3', day: 1, active: false })];
    expect(upcoming(list, '2026-12-05').map((x) => x.r.id)).toEqual(['2', '1']);
  });
});
