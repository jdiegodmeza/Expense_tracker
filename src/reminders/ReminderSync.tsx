import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db } from '../db/db';
import { syncReminders } from './sync';

/**
 * Mantiene programados los recordatorios (solo app de Android): se reprograma cuando
 * cambian los pagos recurrentes, las cuentas, los movimientos o los ajustes, y al
 * volver a la app.
 */
export function ReminderSync() {
  const stamp = useLiveQuery(async () => {
    const [r, a, n, s] = await Promise.all([db.recurring.toArray(), db.accounts.toArray(), db.transactions.count(), db.settings.get('app')]);
    return JSON.stringify([r, a.map((x) => [x.id, x.kind, x.archived]), n, s?.reminders]);
  });

  useEffect(() => {
    if (stamp === undefined) return;
    const t = setTimeout(() => { void syncReminders().catch(() => undefined); }, 800);
    return () => clearTimeout(t);
  }, [stamp]);

  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') void syncReminders().catch(() => undefined); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  return null;
}
