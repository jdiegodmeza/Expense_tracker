import { useLiveQuery } from 'dexie-react-hooks';
import { BellRing, Camera, CircleCheck, Circle, HandCoins, HardDriveDownload, PencilLine, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { db } from '../db/db';
import type { Settings } from '../db/types';
import { remindersSupported } from '../reminders/sync';

export const PHOTO_USED_KEY = 'mf-photo-used';

interface Step { icon: LucideIcon; title: string; text: string; done: boolean; go: () => void }

/**
 * Guía de primeros pasos en Inicio, después del asistente.
 * Cada paso se marca solo cuando lo haces; se puede ocultar y volver a mostrar desde Ajustes.
 */
export function WelcomeGuide({ settings }: { settings: Settings }) {
  const navigate = useNavigate();
  const counts = useLiveQuery(async () => ({
    gasto: await db.transactions.where('type').equals('gasto').count(),
    ingreso: await db.transactions.where('type').equals('ingreso').count(),
  }));
  if (!counts) return null;

  const steps: Step[] = [
    {
      icon: PencilLine, title: 'Registra un gasto a mano', done: counts.gasto > 0,
      text: 'Toca el botón + Registrar. La fecha de hoy y tu último método de pago ya vienen puestos: solo escribe el monto, elige la categoría y guarda.',
      go: () => navigate('/registrar'),
    },
    {
      icon: Camera, title: 'O regístralo con una foto', done: localStorage.getItem(PHOTO_USED_KEY) === '1',
      text: 'En Registrar toca "Desde foto": sube una captura de Yape o de tu banco, o toma una foto a una boleta o voucher. La app lee el monto, la fecha y el comercio; tú revisas y guardas. La foto no se guarda.',
      go: () => navigate('/registrar/foto'),
    },
    {
      icon: HandCoins, title: 'Registra un ingreso', done: counts.ingreso > 0,
      text: 'En Registrar elige "Ingreso" arriba (sueldo, trabajos extra, transferencias recibidas). También funciona con la captura de un Yape recibido.',
      go: () => navigate('/registrar', { state: { prefill: { type: 'ingreso' } } }),
    },
    remindersSupported
      ? {
        icon: BellRing, title: 'Activa los recordatorios', done: !!settings.reminders?.enabled,
        text: 'Te avisamos en el celular 7 días antes, 3 días antes y el mismo día de cada pago recurrente.',
        go: () => navigate('/ajustes/recordatorios'),
      }
      : {
        icon: BellRing, title: 'Agrega tus pagos fijos', done: false,
        text: 'Alquiler, suscripciones, mensualidades: en Ajustes › Pagos recurrentes. La campana de Inicio te avisa 3 días antes.',
        go: () => navigate('/pagos'),
      },
    {
      icon: HardDriveDownload, title: 'Guarda un respaldo', done: !!settings.lastBackupAt,
      text: 'Tus datos viven solo en este celular. Guarda una copia en Drive de vez en cuando por si lo cambias o se borra el navegador.',
      go: () => navigate('/ajustes/respaldo'),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const hide = () => db.settings.update('app', { showWelcome: false });

  return (
    <section className="card welcome span-all" aria-labelledby="welcome-title">
      <div className="welcome-head">
        <div>
          <h2 id="welcome-title">Primeros pasos</h2>
          <p className="muted small">{doneCount === steps.length ? '¡Listo! Ya sabes usar la app.' : `${doneCount} de ${steps.length} completados`}</p>
        </div>
        <button className="icon-btn" aria-label="Ocultar la guía" onClick={hide}><X size={20} /></button>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={steps.length}>
        <div className="done" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="welcome-steps">
        {steps.map((s) => (
          <li key={s.title} className={s.done ? 'done' : ''}>
            <button className="welcome-step" onClick={s.go}>
              <span className="welcome-check" aria-hidden="true">{s.done ? <CircleCheck size={20} /> : <Circle size={20} />}</span>
              <span className="welcome-icon" aria-hidden="true"><s.icon size={18} /></span>
              <span className="grow"><strong>{s.title}</strong><small className="block muted">{s.text}</small></span>
            </button>
          </li>
        ))}
      </ol>
      {doneCount === steps.length && <button className="btn ghost block" onClick={hide}>Ocultar guía</button>}
      <p className="muted small">Puedes volver a verla en Ajustes › Mostrar primeros pasos.</p>
    </section>
  );
}
