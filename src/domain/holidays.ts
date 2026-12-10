import { addDays, isoOf } from './dates';

export interface HolidayDef { date: string; name: string }

// Feriados nacionales fijos de Perú (mes, día, nombre).
// Los "días no laborables" que decreta el gobierno se agregan a mano en Ajustes > Feriados.
const FIXED: [number, number, string][] = [
  [1, 1, 'Año Nuevo'],
  [5, 1, 'Día del Trabajo'],
  [6, 7, 'Batalla de Arica y Día de la Bandera'],
  [6, 29, 'San Pedro y San Pablo'],
  [7, 23, 'Día de la Fuerza Aérea del Perú'],
  [7, 28, 'Fiestas Patrias'],
  [7, 29, 'Fiestas Patrias'],
  [8, 6, 'Batalla de Junín'],
  [8, 30, 'Santa Rosa de Lima'],
  [10, 8, 'Combate de Angamos'],
  [11, 1, 'Día de Todos los Santos'],
  [12, 8, 'Inmaculada Concepción'],
  [12, 9, 'Batalla de Ayacucho'],
  [12, 25, 'Navidad'],
];

/** Domingo de Pascua (algoritmo gregoriano anónimo / Meeus). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoOf(year, month, day);
}

/** Lista de feriados por defecto de un año (fijos + Jueves y Viernes Santo). */
export function defaultHolidays(year: number): HolidayDef[] {
  const easter = easterSunday(year);
  const list: HolidayDef[] = FIXED.map(([m, d, name]) => ({ date: isoOf(year, m, d), name }));
  list.push({ date: addDays(easter, -3), name: 'Jueves Santo' });
  list.push({ date: addDays(easter, -2), name: 'Viernes Santo' });
  return list.sort((x, y) => x.date.localeCompare(y.date));
}
