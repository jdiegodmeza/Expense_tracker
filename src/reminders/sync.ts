import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from '../db/db';
import { cardStatus, isCreditCard } from '../domain/credit';
import { todayISO } from '../domain/dates';
import { DEFAULT_REMINDERS, planReminders } from '../domain/reminders';
import { isNative } from '../native';

/**
 * Programa los recordatorios de pagos como notificaciones locales del celular
 * (solo en la app de Android). No usa internet ni servidores: Android los muestra
 * a la hora indicada aunque la app esté cerrada. Se reprograma todo cada vez que
 * cambian los pagos, las tarjetas o los ajustes, y al volver a abrir la app.
 */
const CHANNEL = 'pagos';
/** Android limita las alarmas por app: con 64 avisos alcanza para ~2 meses. */
const MAX = 64;

export const remindersSupported = isNative;

let channelReady = false;
let listening = false;

export type PermissionState = 'granted' | 'denied' | 'prompt';

export async function reminderPermission(): Promise<PermissionState> {
  if (!isNative) return 'denied';
  const p = await LocalNotifications.checkPermissions();
  return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
}

export async function requestReminderPermission(): Promise<PermissionState> {
  if (!isNative) return 'denied';
  const p = await LocalNotifications.requestPermissions();
  return p.display === 'granted' ? 'granted' : 'denied';
}

async function setup() {
  if (!channelReady) {
    await LocalNotifications.createChannel({
      id: CHANNEL, name: 'Recordatorios de pagos', description: 'Avisos antes de que venza un pago', importance: 4, visibility: 1,
    });
    channelReady = true;
  }
  if (!listening) {
    // Al tocar un aviso se abre la pantalla del pago.
    await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
      const route = (e.notification.extra as { route?: string } | undefined)?.route;
      if (route) window.location.hash = `#${route}`;
    });
    listening = true;
  }
}

/** Reprograma todos los avisos. Devuelve cuántos quedaron programados. */
export async function syncReminders(): Promise<number> {
  if (!isNative) return 0;
  await setup();
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  }
  const settings = await db.settings.get('app');
  const cfg = settings?.reminders ?? DEFAULT_REMINDERS;
  if (!cfg.enabled || (await reminderPermission()) !== 'granted') return 0;

  const today = todayISO();
  const [recurring, accounts, txs] = await Promise.all([db.recurring.toArray(), db.accounts.toArray(), db.transactions.toArray()]);
  const cards = accounts.filter((a) => isCreditCard(a) && !a.archived).map((c) => {
    const s = cardStatus(c, txs, today);
    return { id: c.id, name: c.name, due: s.next.due, amount: s.next.amount };
  });
  const plan = planReminders(recurring, cards, cfg, new Date(), today).slice(0, MAX);
  if (plan.length) {
    await LocalNotifications.schedule({
      notifications: plan.map((p) => ({
        id: p.id, title: p.title, body: p.body, channelId: CHANNEL, extra: { route: p.route },
        schedule: { at: p.at, allowWhileIdle: true },
      })),
    });
  }
  return plan.length;
}

/** Muestra un aviso de prueba en 5 segundos. */
export async function testReminder(): Promise<void> {
  await setup();
  await LocalNotifications.schedule({
    notifications: [{
      id: 1, title: 'Prueba de recordatorio', body: 'Así te avisaremos antes de cada pago.', channelId: CHANNEL,
      extra: { route: '/pagos' }, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
    }],
  });
}
