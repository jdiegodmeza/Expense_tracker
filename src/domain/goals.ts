import type { Goal, Wish } from '../db/types';

/**
 * Metas de ahorro.
 * El dinero no se mueve: cada meta tiene un "monto asignado" que es una parte del
 * saldo de las cuentas de ahorro. La suma de lo asignado no debe superar lo ahorrado.
 */

export interface GoalProgress {
  pct: number;          // 0–100
  remaining: number;    // céntimos que faltan (0 si ya se llegó)
  reached: boolean;
  monthsLeft?: number;  // meses hasta la fecha objetivo (mínimo 1), si tiene fecha
  perMonth?: number;    // cuánto habría que asignar por mes para llegar a tiempo
  overdue: boolean;     // la fecha ya pasó y no se llegó
}

/**
 * Meses completos entre hoy y la fecha objetivo (mínimo 1).
 * Del 10/12 al 10/06 son 6 meses; del 09/12 al 10/06 también (un día extra no suma un mes).
 */
export function monthsUntil(today: string, due: string): number {
  const [y1, m1, d1] = today.split('-').map(Number);
  const [y2, m2, d2] = due.split('-').map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return Math.max(1, months);
}

export function goalProgress(g: Pick<Goal, 'target' | 'allocated' | 'dueDate'>, today: string): GoalProgress {
  const remaining = Math.max(0, g.target - g.allocated);
  const reached = g.target > 0 && remaining === 0;
  const pct = g.target > 0 ? Math.min(100, (g.allocated / g.target) * 100) : 0;
  const p: GoalProgress = { pct, remaining, reached, overdue: false };
  if (g.dueDate && !reached) {
    p.overdue = g.dueDate < today;
    p.monthsLeft = monthsUntil(today, g.dueDate);
    p.perMonth = Math.ceil(remaining / p.monthsLeft);
  }
  return p;
}

/** Total asignado a metas abiertas. */
export function totalAllocated(goals: Goal[]): number {
  return goals.filter((g) => !g.closed).reduce((s, g) => s + g.allocated, 0);
}

/** Lo ahorrado que aún no está asignado a ninguna meta (puede ser negativo si se asignó de más). */
export function unallocated(saved: number, goals: Goal[]): number {
  return saved - totalAllocated(goals);
}

/** Máximo que se puede asignar a una meta sin superar lo ahorrado. */
export function maxAllocatable(goal: Pick<Goal, 'id' | 'allocated'>, saved: number, goals: Goal[]): number {
  const others = totalAllocated(goals.filter((g) => g.id !== goal.id));
  return Math.max(0, saved - others);
}

const PRIORITY_ORDER: Record<Wish['priority'], number> = { alta: 0, media: 1, baja: 2 };

/** Deseos pendientes ordenados: prioridad alta primero, luego los más antiguos. */
export function sortWishes(wishes: Wish[]): Wish[] {
  return [...wishes].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.createdAt - b.createdAt);
}
