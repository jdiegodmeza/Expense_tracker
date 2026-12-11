import type { ReminderSettings, Recurring } from '../db/types';
import { addDays, formatDayHeader } from './dates';
import { formatMoney } from './money';
import { nextDue, occurrenceOnOrAfter } from './recurring';

/**
 * Recordatorios de pagos: qué avisos programar en el celular.
 * Lógica pura (sin Capacitor) para poder probarla; `native/reminders.ts` los programa.
 */

export const DEFAULT_REMINDERS: ReminderSettings = { enabled: false, offsets: [7, 3, 0], time: '09:00', cards: true };

/** Cuántos días hacia adelante se programan (se reprograma cada vez que abres la app). */
export const HORIZON_DAYS = 60;

export interface PlannedReminder {
  id: number;        // entero positivo estable (lo exige Android)
  at: Date;          // instante del aviso
  title: string;
  body: string;
  route: string;     // pantalla que se abre al tocarlo
}

export interface CardDue { id: string; name: string; due: string; amount: number }

/** Lima no tiene horario de verano: siempre UTC−5. */
export const limaInstant = (iso: string, time: string) => new Date(`${iso}T${time}:00-05:00`);

/** Hash estable de un texto a un entero positivo de 31 bits. */
export function stableId(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483647 || 1;
}

function texts(name: string, amount: number, due: string, offset: number) {
  const money = amount > 0 ? ` · ${formatMoney(amount)}` : '';
  if (offset === 0) return { title: `Hoy vence: ${name}`, body: `${name}${money} vence hoy.` };
  const when = offset === 1 ? 'mañana' : `en ${offset} días`;
  return { title: `Pago próximo: ${name}`, body: `${name}${money} vence ${when} (${formatDayHeader(due)}).` };
}

/** Avisos a programar desde `now` hasta HORIZON_DAYS días después, ordenados por fecha. */
export function planReminders(recurring: Recurring[], cards: CardDue[], cfg: ReminderSettings, now: Date, today: string): PlannedReminder[] {
  if (!cfg.enabled || cfg.offsets.length === 0) return [];
  const horizon = addDays(today, HORIZON_DAYS);
  const out: PlannedReminder[] = [];
  const add = (kind: string, id: string, name: string, amount: number, due: string, route: string) => {
    for (const offset of cfg.offsets) {
      const day = addDays(due, -offset);
      const at = limaInstant(day, cfg.time);
      if (at <= now || day > horizon) continue;
      out.push({ id: stableId(`${kind}:${id}:${due}:${offset}`), at, route, ...texts(name, amount, due, offset) });
    }
  };

  for (const r of recurring.filter((x) => x.active)) {
    // La cuota pendiente y las siguientes dentro del horizonte (aún no pagadas).
    for (let due = nextDue(r), n = 0; due <= addDays(horizon, 7) && n < 12; due = occurrenceOnOrAfter(r, addDays(due, 1)), n++) {
      add('rec', r.id, r.name, r.amount, due, '/pagos');
    }
  }
  if (cfg.cards) for (const c of cards) if (c.amount > 0) add('card', c.id, `Tarjeta ${c.name}`, c.amount, c.due, `/tarjeta/${c.id}`);

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
