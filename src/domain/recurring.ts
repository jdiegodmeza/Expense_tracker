import type { Recurring } from '../db/types';
import { addDays, daysInMonth, diffDays, isoOf } from './dates';

/**
 * Pagos recurrentes.
 * Cada plantilla vence un día fijo del mes (mensual) o un día y mes fijos (anual).
 * Si el día no existe en el mes (ej. 31 en febrero), vence el último día del mes.
 * `lastPaidDate` guarda el vencimiento de la última cuota atendida (pagada o saltada),
 * así la siguiente cuota es la primera que vence después de esa fecha.
 */

/** Días antes del vencimiento en que se muestra el aviso. */
export const SOON_DAYS = 3;

/** Fecha de vencimiento en un mes dado. */
export function occurrenceIn(r: Pick<Recurring, 'day'>, year: number, month: number): string {
  return isoOf(year, month, Math.min(r.day, daysInMonth(year, month)));
}

/** Primer vencimiento en `iso` o después. */
export function occurrenceOnOrAfter(r: Pick<Recurring, 'day' | 'frequency' | 'month'>, iso: string): string {
  let [y, m] = iso.split('-').map(Number);
  if (r.frequency === 'anual') {
    const month = r.month ?? 1;
    const d = occurrenceIn(r, y, month);
    return d >= iso ? d : occurrenceIn(r, y + 1, month);
  }
  const d = occurrenceIn(r, y, m);
  if (d >= iso) return d;
  if (++m > 12) { m = 1; y++; }
  return occurrenceIn(r, y, m);
}

/** Último vencimiento antes de `iso` (para deshacer un pago). */
export function occurrenceBefore(r: Pick<Recurring, 'day' | 'frequency' | 'month'>, iso: string): string {
  let [y, m] = iso.split('-').map(Number);
  if (r.frequency === 'anual') {
    const month = r.month ?? 1;
    const d = occurrenceIn(r, y, month);
    return d < iso ? d : occurrenceIn(r, y - 1, month);
  }
  const d = occurrenceIn(r, y, m);
  if (d < iso) return d;
  if (--m < 1) { m = 12; y--; }
  return occurrenceIn(r, y, m);
}

/** Próxima cuota pendiente (puede estar vencida). */
export function nextDue(r: Recurring): string {
  return r.lastPaidDate
    ? occurrenceOnOrAfter(r, addDays(r.lastPaidDate, 1))
    : occurrenceOnOrAfter(r, r.startDate);
}

/**
 * Valor de `lastPaidDate` después de deshacer el pago de la cuota `due`:
 * la cuota anterior, o ninguna si `due` era la primera.
 */
export function lastPaidAfterUndo(r: Recurring, due: string): string | undefined {
  const prev = occurrenceBefore(r, due);
  return prev >= r.startDate ? prev : undefined;
}

export interface DueInfo {
  due: string;
  daysLeft: number;   // negativo = vencido
  overdue: boolean;
  soon: boolean;      // vence en SOON_DAYS días o menos (o ya venció)
  label: string;
}

export function dueInfo(r: Recurring, today: string): DueInfo {
  const due = nextDue(r);
  const daysLeft = diffDays(today, due);
  const overdue = daysLeft < 0;
  const label = overdue
    ? `Venció hace ${-daysLeft} ${-daysLeft === 1 ? 'día' : 'días'}`
    : daysLeft === 0 ? 'Vence hoy'
    : daysLeft === 1 ? 'Vence mañana'
    : `En ${daysLeft} días`;
  return { due, daysLeft, overdue, soon: daysLeft <= SOON_DAYS, label };
}

/** Plantillas activas ordenadas por próximo vencimiento. */
export function upcoming(list: Recurring[], today: string): { r: Recurring; info: DueInfo }[] {
  return list
    .filter((r) => r.active)
    .map((r) => ({ r, info: dueInfo(r, today) }))
    .sort((a, b) => a.info.due.localeCompare(b.info.due) || a.r.name.localeCompare(b.r.name));
}
