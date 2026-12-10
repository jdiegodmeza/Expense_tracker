import { describe, expect, it } from 'vitest';
import type { Goal, Wish } from '../db/types';
import { goalProgress, maxAllocatable, monthsUntil, sortWishes, totalAllocated, unallocated } from './goals';

const goal = (p: Partial<Goal>): Goal => ({ id: 'g', name: 'x', target: 100000, allocated: 0, closed: false, createdAt: 0, ...p });

describe('metas de ahorro', () => {
  it('progreso, lo que falta y cuánto por mes', () => {
    const p = goalProgress(goal({ target: 120000, allocated: 30000, dueDate: '2027-06-10' }), '2026-12-10');
    expect(p.pct).toBe(25);
    expect(p.remaining).toBe(90000);
    expect(p.monthsLeft).toBe(6);
    expect(p.perMonth).toBe(15000);
    expect(p.reached).toBe(false);
  });

  it('meta cumplida y meta vencida', () => {
    const done = goalProgress(goal({ allocated: 100000, dueDate: '2026-01-01' }), '2026-12-10');
    expect(done).toMatchObject({ reached: true, pct: 100, overdue: false });
    expect(done.perMonth).toBeUndefined();
    expect(goalProgress(goal({ allocated: 10000, dueDate: '2026-11-01' }), '2026-12-10')).toMatchObject({ overdue: true, monthsLeft: 1, perMonth: 90000 });
  });

  it('meses hasta la fecha: mínimo 1', () => {
    expect(monthsUntil('2026-12-10', '2026-12-20')).toBe(1);
    expect(monthsUntil('2026-12-10', '2027-12-10')).toBe(12);
    expect(monthsUntil('2026-12-09', '2027-06-10')).toBe(6);
    expect(monthsUntil('2026-12-10', '2027-06-09')).toBe(5);
  });

  it('lo asignado no puede superar lo ahorrado', () => {
    const goals = [goal({ id: 'a', allocated: 200000 }), goal({ id: 'b', allocated: 50000 }), goal({ id: 'c', allocated: 999999, closed: true })];
    expect(totalAllocated(goals)).toBe(250000);
    expect(unallocated(300000, goals)).toBe(50000);
    expect(maxAllocatable(goals[1], 300000, goals)).toBe(100000); // 300k − 200k de la otra meta abierta
    expect(maxAllocatable(goals[0], 100000, goals)).toBe(50000);
  });

  it('deseos por prioridad y antigüedad', () => {
    const w = (id: string, priority: Wish['priority'], createdAt: number) => ({ id, priority, createdAt }) as Wish;
    expect(sortWishes([w('1', 'baja', 1), w('2', 'alta', 3), w('3', 'alta', 2), w('4', 'media', 0)]).map((x) => x.id)).toEqual(['3', '2', '4', '1']);
  });
});
