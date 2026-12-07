// Fechas: se guardan como texto ISO "aaaa-mm-dd" (hora de Lima) y se muestran dd/mm/aaaa.
// Para la aritmética usamos Date en UTC, así nunca influye la zona horaria del navegador.

export const TZ = 'America/Lima';

/** Fecha de hoy en Lima, "aaaa-mm-dd". */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

/** Hora actual en Lima, "hh:mm". */
export function nowTime(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now);
}

export function toUTC(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isoOf(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDays(iso: string, n: number): string {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** 0 = domingo ... 6 = sábado */
export function weekday(iso: string): number {
  return toUTC(iso).getUTCDay();
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Diferencia en días (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000);
}

/** "2026-12-07" => "07/12/2026" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function monthShort(m: number): string { return MESES[m - 1]; }
export function monthLong(m: number): string { return MESES_LARGO[m - 1]; }

/** "2026-12-07" => "lunes 07/12" */
export function formatDayHeader(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${DIAS[weekday(iso)]} ${d}/${m}`;
}

/** "2026-12-07" => "lunes, 7 de diciembre de 2026" */
export function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${DIAS[weekday(iso)]}, ${d} de ${MESES_LARGO[m - 1]} de ${y}`;
}
