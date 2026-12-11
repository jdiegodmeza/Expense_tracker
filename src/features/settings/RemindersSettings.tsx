import { useEffect, useState } from 'react';
import { PageHeader } from '../../components/ui';
import { db } from '../../db/db';
import type { ReminderSettings } from '../../db/types';
import { DEFAULT_REMINDERS } from '../../domain/reminders';
import { useSettings } from '../../hooks';
import {
  reminderPermission, remindersSupported, requestReminderPermission, syncReminders, testReminder, type PermissionState,
} from '../../reminders/sync';
import { BackLink } from './BackLink';

const OFFSETS = [
  { days: 7, label: '7 días antes' },
  { days: 3, label: '3 días antes' },
  { days: 0, label: 'El mismo día' },
];

/** Ajustes › Recordatorios: avisos en el celular antes de cada pago. */
export function RemindersSettings() {
  const settings = useSettings();
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { void reminderPermission().then(setPerm); }, []);
  const cfg: ReminderSettings = settings?.reminders ?? DEFAULT_REMINDERS;

  // Mostrar cuántos avisos quedaron programados después de cada cambio.
  useEffect(() => {
    if (!remindersSupported || !settings) return;
    const t = setTimeout(() => { void syncReminders().then(setCount).catch(() => setCount(null)); }, 400);
    return () => clearTimeout(t);
  }, [JSON.stringify(settings?.reminders)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings) return null;
  const save = (patch: Partial<ReminderSettings>) => db.settings.update('app', { reminders: { ...cfg, ...patch } });

  const toggle = async (on: boolean) => {
    if (on && perm !== 'granted') {
      const p = await requestReminderPermission();
      setPerm(p);
      if (p !== 'granted') {
        setMsg('Sin permiso no podemos mostrar avisos. Actívalo en Ajustes de Android › Apps › Mis Finanzas › Notificaciones.');
        return;
      }
    }
    setMsg('');
    await save({ enabled: on });
  };

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="Recordatorios" />

      {!remindersSupported ? <WebInfo /> : (
        <>
          <section className="card form">
            <label className="switch-row">
              <span><strong>Avisarme antes de cada pago</strong><small className="block muted">Pagos recurrentes y, si quieres, tus tarjetas de crédito.</small></span>
              <input type="checkbox" role="switch" checked={cfg.enabled} onChange={(e) => void toggle(e.target.checked)} />
            </label>
            {msg && <p className="notice warn">{msg}</p>}
            {perm === 'denied' && !msg && cfg.enabled && (
              <p className="notice warn">Android tiene bloqueadas las notificaciones de la app. Actívalas en Ajustes de Android › Apps › Mis Finanzas › Notificaciones.</p>
            )}
          </section>

          <section className={`card form ${cfg.enabled ? '' : 'disabled'}`} aria-disabled={!cfg.enabled}>
            <h3>Cuándo avisar</h3>
            {OFFSETS.map((o) => (
              <label key={o.days} className="check-row">
                <input type="checkbox" disabled={!cfg.enabled} checked={cfg.offsets.includes(o.days)}
                  onChange={(e) => save({ offsets: e.target.checked ? [...cfg.offsets, o.days].sort((a, b) => b - a) : cfg.offsets.filter((d) => d !== o.days) })} />
                {o.label}
              </label>
            ))}
            <label className="field inline-field">
              <span>Hora del aviso</span>
              <input type="time" disabled={!cfg.enabled} value={cfg.time} onChange={(e) => e.target.value && save({ time: e.target.value })} />
            </label>
            <label className="check-row">
              <input type="checkbox" disabled={!cfg.enabled} checked={cfg.cards} onChange={(e) => save({ cards: e.target.checked })} />
              Incluir el pago de mis tarjetas de crédito
            </label>
            {cfg.enabled && count !== null && (
              <p className="muted small">{count === 0 ? 'No hay pagos en los próximos 60 días.' : `${count} ${count === 1 ? 'aviso programado' : 'avisos programados'} para los próximos 60 días.`}</p>
            )}
            <button className="btn ghost block" disabled={!cfg.enabled || perm !== 'granted'} onClick={() => void testReminder().then(() => setMsg('Listo: el aviso de prueba aparecerá en 5 segundos.'))}>
              Enviar un aviso de prueba
            </button>
          </section>

          <p className="muted small">
            Los avisos los programa tu celular: llegan aunque la app esté cerrada y sin internet. Android puede retrasarlos
            unos minutos para ahorrar batería. Cuando marcas un pago como pagado, sus avisos se reprograman solos.
          </p>
        </>
      )}
    </div>
  );
}

function WebInfo() {
  return (
    <section className="card form">
      <h3>Disponible en la app de Android</h3>
      <p>
        Desde la web el celular no deja programar avisos a una hora fija (por ejemplo 9:00 a. m.) si la app no está abierta.
        Para recibir recordatorios 7 días antes, 3 días antes y el mismo día de cada pago, instala la app de Android (APK).
      </p>
      <p className="muted small">
        Mientras tanto, la campana de Inicio te muestra los pagos que vencen en 3 días o menos cada vez que abres la app.
        En iPhone, Apple no permite este tipo de avisos para apps web.
      </p>
    </section>
  );
}
