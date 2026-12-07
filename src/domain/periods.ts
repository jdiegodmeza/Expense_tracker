import { addDays, daysInMonth, isoOf, monthShort, weekday } from './dates';

/**
 * Periodos.
 * - Modo "pago": desde el último día hábil de un mes hasta el día anterior al
 *   último día hábil del mes siguiente. Se nombra por el mes que financia el sueldo:
 *   el periodo que empieza el 30/11/2026 se llama "Dic 2026".
 * - Modo "calendario": del 1 al último día del mes.
 * La clave del periodo es "aaaa-mm" del mes que le da nombre.
 */
export type PeriodMode = 'pago' | 'calendario';

export interface Period {
  key: string;   // "2026-12"
  start: string; // inclusive
  end: string;   // inclusive
  label: string; // "Dic 2026"
}

export function isBusinessDay(iso: string, holidays: Set<string>): boolean {
  const wd = weekday(iso);
  return wd !== 0 && wd !== 6 && !holidays.has(iso);
}

/** Último día hábil (lun-vie, sin feriados) del mes. */
export function lastBusinessDay(year: number, month: number, holidays: Set<string>): string {
  let d = isoOf(year, month, daysInMonth(year, month));
  while (!isBusinessDay(d, holidays)) d = addDays(d, -1);
  return d;
}

function shiftMonth(y: number, m: number, n: number): [number, number] {
  const idx = y * 12 + (m - 1) + n;
  return [Math.floor(idx / 12), (idx % 12) + 1];
}

function parseKey(key: string): [number, number] {
  const [y, m] = key.split('-').map(Number);
  return [y, m];
}

export function keyOf(y: number, m: number): string {
  return `${y}-${String(m).padStart(2, '0')}`;
}

/** Periodo a partir de su clave "aaaa-mm". */
export function periodByKey(key: string, mode: PeriodMode, holidays: Set<string>): Period {
  const [y, m] = parseKey(key);
  const label = `${monthShort(m)} ${y}`;
  if (mode === 'calendario') {
    return { key, start: isoOf(y, m, 1), end: isoOf(y, m, daysInMonth(y, m)), label };
  }
  const [py, pm] = shiftMonth(y, m, -1);
  const start = lastBusinessDay(py, pm, holidays);
  const end = addDays(lastBusinessDay(y, m, holidays), -1);
  return { key, start, end, label };
}

/** Periodo al que pertenece una fecha. */
export function periodOf(iso: string, mode: PeriodMode, holidays: Set<string>): Period {
  const [y, m] = iso.split('-').map(Number);
  if (mode === 'calendario') return periodByKey(keyOf(y, m), mode, holidays);
  const payday = lastBusinessDay(y, m, holidays);
  if (iso >= payday) {
    const [ny, nm] = shiftMonth(y, m, 1);
    return periodByKey(keyOf(ny, nm), mode, holidays);
  }
  return periodByKey(keyOf(y, m), mode, holidays);
}

export function shiftPeriod(p: Period, n: number, mode: PeriodMode, holidays: Set<string>): Period {
  const [y, m] = parseKey(p.key);
  const [ny, nm] = shiftMonth(y, m, n);
  return periodByKey(keyOf(ny, nm), mode, holidays);
}

/** Los últimos `count` periodos terminando en `p` (en orden cronológico). */
export function lastPeriods(p: Period, count: number, mode: PeriodMode, holidays: Set<string>): Period[] {
  const out: Period[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(shiftPeriod(p, -i, mode, holidays));
  return out;
}

/** Próximo día de pago (hoy incluido). */
export function nextPayday(today: string, holidays: Set<string>): string {
  const [y, m] = today.split('-').map(Number);
  const pd = lastBusinessDay(y, m, holidays);
  if (pd >= today) return pd;
  const [ny, nm] = shiftMonth(y, m, 1);
  return lastBusinessDay(ny, nm, holidays);
}
