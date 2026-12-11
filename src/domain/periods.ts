import { addDays, daysInMonth, isoOf, monthShort, weekday } from './dates';

/**
 * Periodos.
 * - Modo "pago": de un día de pago al día anterior del siguiente. Cómo se calcula
 *   el día de pago depende de la regla elegida (ver PaydayRule):
 *     · último día hábil del mes (por defecto);
 *     · un día fijo del mes (si cae en fin de semana o feriado, se adelanta);
 *     · quincenal: el 15 y el último día hábil (dos periodos por mes).
 *   Un periodo mensual se nombra por el mes que financia el sueldo: el que empieza
 *   el 30/11/2026 se llama "Dic 2026". Con día fijo, si el pago cae antes del 15
 *   financia ese mismo mes; desde el 15, el mes siguiente.
 * - Modo "calendario": del 1 al último día del mes.
 * La clave del periodo es "aaaa-mm" del mes que le da nombre; en quincenal se
 * agrega la mitad: "aaaa-mm-1" (primera quincena) y "aaaa-mm-2" (segunda).
 */
export type PeriodMode = 'pago' | 'calendario';

export type PaydayRule =
  | { kind: 'ultimo_habil' }
  | { kind: 'dia_fijo'; day: number }
  | { kind: 'quincenal' };

export const DEFAULT_PAYDAY: PaydayRule = { kind: 'ultimo_habil' };

/** Configuración de periodos: el modo y, en modo pago, la regla del día de pago. */
export interface PeriodCfg { mode: PeriodMode; rule: PaydayRule }

/** Las funciones aceptan el modo solo (regla por defecto) o la configuración completa. */
type CfgArg = PeriodMode | PeriodCfg;
const norm = (c: CfgArg): PeriodCfg => (typeof c === 'string' ? { mode: c, rule: DEFAULT_PAYDAY } : c);

export function periodCfg(s: { periodMode: PeriodMode; payday?: PaydayRule }): PeriodCfg {
  return { mode: s.periodMode, rule: s.payday ?? DEFAULT_PAYDAY };
}

export interface Period {
  key: string;   // "2026-12" o "2026-12-1"
  start: string; // inclusive
  end: string;   // inclusive
  label: string; // "Dic 2026" o "Dic 2026 · 1ª quincena"
  short: string; // para ejes de gráficos: "Dic" o "Dic 1"
}

export function isBusinessDay(iso: string, holidays: Set<string>): boolean {
  const wd = weekday(iso);
  return wd !== 0 && wd !== 6 && !holidays.has(iso);
}

/** Retrocede hasta el día hábil más cercano (el mismo día si ya lo es). */
function backToBusiness(d: string, holidays: Set<string>): string {
  while (!isBusinessDay(d, holidays)) d = addDays(d, -1);
  return d;
}

/** Último día hábil (lun-vie, sin feriados) del mes. */
export function lastBusinessDay(year: number, month: number, holidays: Set<string>): string {
  return backToBusiness(isoOf(year, month, daysInMonth(year, month)), holidays);
}

/** Día fijo del mes (31 en un mes de 30 días = día 30), adelantado si no es hábil. */
export function fixedPayday(year: number, month: number, day: number, holidays: Set<string>): string {
  return backToBusiness(isoOf(year, month, Math.min(day, daysInMonth(year, month))), holidays);
}

/** Todos los días de pago de un mes, en orden. */
export function paydaysIn(year: number, month: number, rule: PaydayRule, holidays: Set<string>): string[] {
  switch (rule.kind) {
    case 'dia_fijo': return [fixedPayday(year, month, rule.day, holidays)];
    case 'quincenal': return [fixedPayday(year, month, 15, holidays), lastBusinessDay(year, month, holidays)];
    default: return [lastBusinessDay(year, month, holidays)];
  }
}

/** Texto corto para Ajustes y el asistente. */
export function paydayRuleLabel(rule: PaydayRule): string {
  switch (rule.kind) {
    case 'dia_fijo': return `El día ${rule.day} de cada mes`;
    case 'quincenal': return 'Quincenal: el 15 y el último día hábil';
    default: return 'El último día hábil del mes';
  }
}

function shiftMonth(y: number, m: number, n: number): [number, number] {
  const idx = y * 12 + (m - 1) + n;
  return [Math.floor(idx / 12), (idx % 12) + 1];
}

function parseKey(key: string): [number, number, number] {
  const [y, m, h] = key.split('-').map(Number);
  return [y, m, h || 0];
}

export function keyOf(y: number, m: number, half = 0): string {
  return `${y}-${String(m).padStart(2, '0')}${half ? `-${half}` : ''}`;
}

/** En reglas mensuales: cuántos meses adelanta el nombre respecto del mes del pago. */
const monthShiftOf = (rule: PaydayRule) => (rule.kind === 'dia_fijo' && rule.day < 15 ? 0 : 1);

/** Periodo a partir de su clave. */
export function periodByKey(key: string, cfg: CfgArg, holidays: Set<string>): Period {
  const { mode, rule } = norm(cfg);
  const [y, m, half] = parseKey(key);
  const name = monthShort(m);
  const monthly = (start: string, end: string): Period => ({ key: keyOf(y, m), start, end, label: `${name} ${y}`, short: name });

  if (mode === 'calendario') return monthly(isoOf(y, m, 1), isoOf(y, m, daysInMonth(y, m)));

  if (rule.kind === 'quincenal') {
    const h = half === 2 ? 2 : 1;
    const [mid, last] = paydaysIn(y, m, rule, holidays);
    const [py, pm] = shiftMonth(y, m, -1);
    const start = h === 1 ? lastBusinessDay(py, pm, holidays) : mid;
    const end = addDays(h === 1 ? mid : last, -1);
    return { key: keyOf(y, m, h), start, end, label: `${name} ${y} · ${h}ª quincena`, short: `${name} ${h}` };
  }

  const shift = monthShiftOf(rule);
  const [sy, sm] = shiftMonth(y, m, -shift);
  const [ny, nm] = shiftMonth(sy, sm, 1);
  return monthly(paydaysIn(sy, sm, rule, holidays)[0], addDays(paydaysIn(ny, nm, rule, holidays)[0], -1));
}

/** Periodo al que pertenece una fecha. */
export function periodOf(iso: string, cfg: CfgArg, holidays: Set<string>): Period {
  const c = norm(cfg);
  const [y, m] = iso.split('-').map(Number);
  if (c.mode === 'calendario') return periodByKey(keyOf(y, m), c, holidays);

  if (c.rule.kind === 'quincenal') {
    const [mid, last] = paydaysIn(y, m, c.rule, holidays);
    if (iso >= last) { const [ny, nm] = shiftMonth(y, m, 1); return periodByKey(keyOf(ny, nm, 1), c, holidays); }
    return periodByKey(keyOf(y, m, iso >= mid ? 2 : 1), c, holidays);
  }

  // El periodo cuyo pago es el último pago <= iso.
  // (Un pago "día 1" que cae en domingo se adelanta al mes anterior: por eso se mira
  // también el pago del mes siguiente.)
  const [ny, nm] = shiftMonth(y, m, 1);
  const payday = paydaysIn(y, m, c.rule, holidays)[0];
  const [py, pm] = iso >= paydaysIn(ny, nm, c.rule, holidays)[0] ? [ny, nm] : iso >= payday ? [y, m] : shiftMonth(y, m, -1);
  const [ky, km] = shiftMonth(py, pm, monthShiftOf(c.rule));
  return periodByKey(keyOf(ky, km), c, holidays);
}

export function shiftPeriod(p: Period, n: number, cfg: CfgArg, holidays: Set<string>): Period {
  const c = norm(cfg);
  const [y, m, half] = parseKey(p.key);
  if (c.mode === 'pago' && c.rule.kind === 'quincenal' && half) {
    // Cada mes tiene dos periodos: se cuenta en medios meses.
    const idx = (y * 12 + (m - 1)) * 2 + (half - 1) + n;
    const mi = Math.floor(idx / 2);
    return periodByKey(keyOf(Math.floor(mi / 12), (mi % 12) + 1, (idx % 2) + 1), c, holidays);
  }
  const [ny, nm] = shiftMonth(y, m, n);
  return periodByKey(keyOf(ny, nm), c, holidays);
}

/** Los últimos `count` periodos terminando en `p` (en orden cronológico). */
export function lastPeriods(p: Period, count: number, cfg: CfgArg, holidays: Set<string>): Period[] {
  const out: Period[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(shiftPeriod(p, -i, cfg, holidays));
  return out;
}

/** Cuántos periodos hay en un mes (para pasar promedios por periodo a mensuales). */
export function periodsPerMonth(cfg: CfgArg): number {
  const c = norm(cfg);
  return c.mode === 'pago' && c.rule.kind === 'quincenal' ? 2 : 1;
}

/** Próximo día de pago (hoy incluido). */
export function nextPayday(today: string, holidays: Set<string>, rule: PaydayRule = DEFAULT_PAYDAY): string {
  const [y, m] = today.split('-').map(Number);
  const next = paydaysIn(y, m, rule, holidays).find((d) => d >= today);
  if (next) return next;
  const [ny, nm] = shiftMonth(y, m, 1);
  return paydaysIn(ny, nm, rule, holidays)[0];
}
