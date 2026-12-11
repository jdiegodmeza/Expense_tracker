import { Target, AlarmClock, Bell, CircleCheck, CreditCard, HardDriveDownload, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { needsBackupReminder } from '../backup/backup';
import { cardStatus } from '../domain/credit';
import { todayISO } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { upcoming } from '../domain/recurring';
import { useAccounts, useCategories, useHolidaySet, useRecurring, useSettings, useTransactions } from '../hooks';
import { budgetStatus, spendIn } from '../domain/analytics';
import { periodCfg, periodOf } from '../domain/periods';
import { dueLabel } from '../features/cards/CardPage';

export interface Alert {
  id: string;
  icon: LucideIcon;
  text: string;
  to: string;
  tone: 'info' | 'warn' | 'danger';
}

/** Junta los avisos de la app: respaldo pendiente, tarjetas por pagar y pagos recurrentes próximos. */
export function useAlerts(): Alert[] {
  const accounts = useAccounts();
  const txs = useTransactions();
  const settings = useSettings();
  const recurring = useRecurring();
  const categories = useCategories();
  const hol = useHolidaySet();
  return useMemo(() => {
    const list: Alert[] = [];
    const today = todayISO();
    if (settings && needsBackupReminder(settings.lastBackupAt, (txs?.length ?? 0) > 0)) {
      list.push({
        id: 'backup', icon: HardDriveDownload, to: '/ajustes/respaldo', tone: 'info',
        text: settings.lastBackupAt ? 'Pasaron más de 7 días desde tu último respaldo.' : 'Aún no tienes un respaldo de tus datos.',
      });
    }
    if (accounts && txs) {
      for (const card of accounts.filter((a) => a.kind === 'credito' && !a.archived)) {
        const s = cardStatus(card, txs, today);
        if (s.next.amount > 0 && (s.next.overdue || s.next.daysLeft <= 3)) {
          list.push({
            id: `card-${card.id}`, icon: CreditCard, to: `/tarjeta/${card.id}`, tone: s.next.overdue ? 'danger' : 'warn',
            text: `Tarjeta ${card.name}: pagar ${formatMoney(s.next.amount)}, ${dueLabel(s)}.`,
          });
        }
      }
    }
    for (const x of upcoming(recurring ?? [], today).filter((x) => x.info.soon)) {
      list.push({
        id: `rec-${x.r.id}`, icon: AlarmClock, to: '/pagos', tone: x.info.overdue ? 'danger' : 'warn',
        text: `${x.r.name} (${formatMoney(x.r.amount)}): ${x.info.label.toLowerCase()}.`,
      });
    }
    // Presupuestos del periodo en curso: aviso desde el 80% del tope.
    if (txs && categories && settings && hol) {
      const cur = spendIn(txs, periodOf(today, periodCfg(settings), hol));
      for (const b of budgetStatus(cur, categories).filter((b) => b.level !== 'ok')) {
        list.push({
          id: `budget-${b.id}`, icon: Target, to: `/analisis/categoria/${b.id}`, tone: b.level === 'over' ? 'danger' : 'warn',
          text: b.level === 'over'
            ? `${b.name}: pasaste tu tope (${formatMoney(b.spent)} de ${formatMoney(b.budget)}).`
            : `${b.name}: llevas el ${b.pct}% de tu tope (${formatMoney(b.spent)} de ${formatMoney(b.budget)}).`,
        });
      }
    }
    return list;
  }, [accounts, txs, settings, recurring, categories, hol]);
}

/** Campana con contador en la esquina superior derecha; al tocarla muestra los avisos. */
export function NotificationBell() {
  const alerts = useAlerts();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Cierra al tocar fuera o con la tecla Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const urgent = alerts.some((a) => a.tone !== 'info');
  return (
    <div className="notif" ref={ref}>
      <button
        className="notif-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true"
        aria-label={alerts.length ? `Avisos: ${alerts.length}` : 'Avisos: ninguno'}
      >
        <Bell size={22} aria-hidden="true" />
        {alerts.length > 0 && <span className={`notif-badge ${urgent ? 'urgent' : ''}`}>{alerts.length}</span>}
      </button>
      {open && (
        <div className="notif-panel" role="menu">
          <div className="notif-head">Avisos</div>
          {alerts.length === 0
            ? <p className="notif-empty"><CircleCheck size={18} aria-hidden="true" className="ico" /> Todo al día. No tienes avisos.</p>
            : alerts.map((a) => (
              <Link key={a.id} to={a.to} role="menuitem" className={`notif-item ${a.tone}`} onClick={() => setOpen(false)}>
                <span className="notif-icon"><a.icon size={20} aria-hidden="true" /></span>
                <span className="grow">{a.text}</span>
                <span className="notif-go">›</span>
              </Link>
            ))}
        </div>
      )}
    </div>
  );
}
