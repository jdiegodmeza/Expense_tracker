import { describe, expect, it } from 'vitest';
import { lastPeriods, nextPayday, paydaysIn, periodByKey, periodOf, periodsPerMonth, shiftPeriod, type PeriodCfg } from './periods';

const H = new Set(['2026-12-08', '2026-12-25']);
const fijo = (day: number): PeriodCfg => ({ mode: 'pago', rule: { kind: 'dia_fijo', day } });
const quin: PeriodCfg = { mode: 'pago', rule: { kind: 'quincenal' } };

describe('día de pago fijo', () => {
  it('día 25: el periodo empieza el 25 y se nombra por el mes siguiente', () => {
    // 25/11/2026 es miércoles; 25/12/2026 es feriado → se adelanta al jueves 24.
    expect(periodByKey('2026-12', fijo(25), H)).toMatchObject({ start: '2026-11-25', end: '2026-12-23', label: 'Dic 2026' });
    expect(periodOf('2026-11-25', fijo(25), H).key).toBe('2026-12');
    expect(periodOf('2026-11-24', fijo(25), H).key).toBe('2026-11');
    expect(periodOf('2026-12-24', fijo(25), H).key).toBe('2027-01');
  });
  it('día 1 que cae en fin de semana se adelanta al mes anterior', () => {
    // 01/11/2026 es domingo → se paga el viernes 30/10.
    expect(paydaysIn(2026, 11, fijo(1).rule, H)).toEqual(['2026-10-30']);
    expect(periodOf('2026-10-30', fijo(1), H).key).toBe('2026-11');
    expect(periodOf('2026-10-29', fijo(1), H).key).toBe('2026-10');
    expect(periodByKey('2026-11', fijo(1), H)).toMatchObject({ start: '2026-10-30', end: '2026-11-30' });
  });
  it('día 31 en un mes de 30 días usa el último día', () => {
    expect(paydaysIn(2026, 9, fijo(31).rule, H)).toEqual(['2026-09-30']);
  });
});

describe('quincenal', () => {
  it('dos periodos por mes, del último hábil al 15 y del 15 al último hábil', () => {
    // 15/12/2026 es martes; último hábil de dic: jueves 31.
    expect(paydaysIn(2026, 12, quin.rule, H)).toEqual(['2026-12-15', '2026-12-31']);
    expect(periodByKey('2026-12-1', quin, H)).toMatchObject({ start: '2026-11-30', end: '2026-12-14', label: 'Dic 2026 · 1ª quincena', short: 'Dic 1' });
    expect(periodByKey('2026-12-2', quin, H)).toMatchObject({ start: '2026-12-15', end: '2026-12-30', short: 'Dic 2' });
    expect(periodOf('2026-12-10', quin, H).key).toBe('2026-12-1');
    expect(periodOf('2026-12-15', quin, H).key).toBe('2026-12-2');
    expect(periodOf('2026-12-31', quin, H).key).toBe('2027-01-1');
  });
  it('desplazar y listar periodos cuenta medios meses', () => {
    const p = periodByKey('2026-12-1', quin, H);
    expect(shiftPeriod(p, -1, quin, H).key).toBe('2026-11-2');
    expect(shiftPeriod(p, 3, quin, H).key).toBe('2027-01-2');
    expect(lastPeriods(p, 3, quin, H).map((x) => x.key)).toEqual(['2026-11-1', '2026-11-2', '2026-12-1']);
    expect(periodsPerMonth(quin)).toBe(2);
  });
  it('próximo pago', () => {
    expect(nextPayday('2026-12-10', H, quin.rule)).toBe('2026-12-15');
    expect(nextPayday('2026-12-16', H, quin.rule)).toBe('2026-12-31');
    expect(nextPayday('2026-12-10', H, fijo(5).rule)).toBe('2027-01-05');
  });
});
