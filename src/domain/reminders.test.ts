import { describe, expect, it } from 'vitest';
import type { Recurring } from '../db/types';
import { limaInstant, planReminders, stableId } from './reminders';

const rec = (o: Partial<Recurring> = {}): Recurring => ({
  id: 'r1', name: 'Netflix', amount: 4490, categoryId: 'suscripciones', accountId: 'a', method: 'debito', counterparty: '',
  frequency: 'mensual', day: 18, startDate: '2026-01-01', lastPaidDate: '2026-11-18', active: true, createdAt: 0, ...o,
});
const cfg = { enabled: true, offsets: [7, 3, 0], time: '09:00', cards: true };
const now = limaInstant('2026-12-10', '10:00');

describe('recordatorios', () => {
  it('7 días antes, 3 días antes y el mismo día a las 9:00 (hora de Lima)', () => {
    const r = planReminders([rec()], [], cfg, now, '2026-12-10');
    const dec = r.filter((x) => x.body.includes('18/12'));
    // El aviso de 7 días (11/12) aún no pasó; el de 3 (15/12) y el del día (18/12) tampoco.
    expect(r.slice(0, 3).map((x) => x.at.toISOString())).toEqual([
      '2026-12-11T14:00:00.000Z', '2026-12-15T14:00:00.000Z', '2026-12-18T14:00:00.000Z']);
    expect(dec[0]).toMatchObject({ title: 'Pago próximo: Netflix', body: 'Netflix · S/ 44.90 vence en 7 días (viernes 18/12).', route: '/pagos' });
    expect(r[2]).toMatchObject({ title: 'Hoy vence: Netflix', body: 'Netflix · S/ 44.90 vence hoy.' });
  });
  it('no programa avisos pasados, y sigue con los meses siguientes', () => {
    const r = planReminders([rec({ day: 12 })], [], cfg, now, '2026-12-10');
    // 12/12: el de 7 días (05/12) ya pasó; quedan 09/12? no (pasado), 12/12 sí.
    expect(r[0].at.toISOString()).toBe('2026-12-12T14:00:00.000Z');
    expect(r.some((x) => x.body.includes('12/01'))).toBe(true);
    expect(r.every((x) => x.at > now)).toBe(true);
  });
  it('respeta la configuración: apagado, solo algunos avisos, otra hora, sin tarjetas', () => {
    expect(planReminders([rec()], [], { ...cfg, enabled: false }, now, '2026-12-10')).toEqual([]);
    const only = planReminders([rec()], [], { ...cfg, offsets: [0], time: '20:30' }, now, '2026-12-10');
    expect(only[0].at.toISOString()).toBe('2026-12-19T01:30:00.000Z');
    const card = { id: 'v', name: 'Visa', due: '2026-12-15', amount: 71400 };
    expect(planReminders([], [card], cfg, now, '2026-12-10').map((x) => x.title)).toEqual(['Pago próximo: Tarjeta Visa', 'Hoy vence: Tarjeta Visa']);
    expect(planReminders([], [card], { ...cfg, cards: false }, now, '2026-12-10')).toEqual([]);
    expect(planReminders([rec({ active: false })], [], cfg, now, '2026-12-10')).toEqual([]);
  });
  it('ids estables y distintos', () => {
    expect(stableId('a')).toBe(stableId('a'));
    expect(stableId('rec:r1:2026-12-18:7')).not.toBe(stableId('rec:r1:2026-12-18:3'));
  });
});
