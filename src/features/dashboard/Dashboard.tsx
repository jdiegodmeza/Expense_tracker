import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdjustBalance } from '../../components/AdjustBalance';
import { PeriodSwitcher } from '../../components/PeriodSwitcher';
import { Empty, Money, PageHeader } from '../../components/ui';
import type { Account } from '../../db/types';
import { needsBackupReminder } from '../../backup/backup';
import { computeTotals } from '../../domain/balances';
import { cardStatus } from '../../domain/credit';
import { CardSummary, dueLabel } from '../cards/CardPage';
import { formatMoney } from '../../domain/money';
import { goalProgress } from '../../domain/goals';
import { upcoming } from '../../domain/recurring';
import { lastPeriods } from '../../domain/periods';
import { todayISO } from '../../domain/dates';
import { expenseByCategory, summarize } from '../../domain/summary';
import {
  useAccountMap, useAccounts, useCategoryMap, useGoals, useHolidaySet, usePeriod, useRecurring, useSettings, useTransactions,
} from '../../hooks';

// Paleta para el gráfico de dona (se repite si hay más categorías).
export const CHART_COLORS = ['#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#64748b', '#f97316', '#a3e635', '#14b8a6'];

export function Dashboard() {
  const accounts = useAccounts();
  const accountMap = useAccountMap();
  const categoryMap = useCategoryMap();
  const txs = useTransactions();
  const settings = useSettings();
  const hol = useHolidaySet();
  const { period } = usePeriod();
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const goals = useGoals();
  const recurring = useRecurring();
  const next = useMemo(() => upcoming(recurring ?? [], todayISO()), [recurring]);
  const dueSoon = next.filter((x) => x.info.soon);
  // Tarjetas de crédito con su estado (deuda, próximo pago).
  const cards = useMemo(() => (accounts && txs
    ? accounts.filter((a) => a.kind === 'credito').map((card) => ({ card, status: cardStatus(card, txs, todayISO()) }))
    : []), [accounts, txs]);
  const cardsDue = cards.filter(({ status: s }) => s.next.amount > 0 && (s.next.overdue || s.next.daysLeft <= 3));

  const totals = useMemo(() => (accounts && txs ? computeTotals(accounts, txs) : null), [accounts, txs]);
  const summary = useMemo(() => (txs && period ? summarize(txs, period, accountMap) : null), [txs, period, accountMap]);
  const byCat = useMemo(() => (txs && period ? expenseByCategory(txs, period, categoryMap, accountMap) : []), [txs, period, categoryMap, accountMap]);
  const history = useMemo(() => {
    if (!txs || !period || !settings || !hol) return [];
    return lastPeriods(period, 6, settings.periodMode, hol).map((p) => {
      const s = summarize(txs, p, accountMap);
      return { name: p.label.slice(0, 3), Ingresos: s.income / 100, Gastos: s.expense / 100 };
    });
  }, [txs, period, settings, hol, accountMap]);

  if (!accounts || !totals || !summary || !period) return null;

  return (
    <div className="page">
      <PageHeader title="Inicio" />

      {settings && needsBackupReminder(settings.lastBackupAt, (txs?.length ?? 0) > 0) && (
        <Link to="/ajustes/respaldo" className="notice backup-reminder">
          💾 {settings.lastBackupAt ? 'Pasaron más de 7 días desde tu último respaldo.' : 'Aún no tienes un respaldo de tus datos.'} <strong>Respaldar ahora →</strong>
        </Link>
      )}

      {cardsDue.map(({ card, status }) => (
        <Link key={card.id} to={`/tarjeta/${card.id}`} className="notice warn due-alert">
          🪪 Tarjeta {card.name}: pagar {formatMoney(status.next.amount)}, {dueLabel(status)}. <strong>Ver →</strong>
        </Link>
      ))}

      {dueSoon.length > 0 && (
        <Link to="/pagos" className="notice warn due-alert">
          ⏰ {dueSoon.length === 1
            ? <>"{dueSoon[0].r.name}" ({formatMoney(dueSoon[0].r.amount)}): {dueSoon[0].info.label.toLowerCase()}.</>
            : <>{dueSoon.length} pagos vencen en 3 días o menos (o ya vencieron).</>} <strong>Ver →</strong>
        </Link>
      )}

      {/* Saldos por cuenta */}
      <section className="card">
        <div className={`totals ${cards.length ? 'three' : ''}`}>
          <div><small>Disponible</small><Money cents={totals.available} className="big" /></div>
          <div><small>Ahorrado</small><Money cents={totals.saved} className="big savings" /></div>
          {cards.length > 0 && <div><small>Deuda tarjetas</small><Money cents={totals.creditDebt} className="big neg" /></div>}
        </div>
        <ul className="list">
          {accounts.filter((a) => a.kind !== 'credito').map((a) => (
            <li key={a.id}>
              <div className="grow">
                <strong>{a.name}</strong>{a.isSavings && <span className="tag">Ahorro</span>}
                <button className="link small block" style={{ padding: 0 }} onClick={() => setAdjusting(a)}>Ajustar saldo</button>
              </div>
              <Money cents={totals.byAccount.get(a.id) ?? 0} colored={(totals.byAccount.get(a.id) ?? 0) < 0} />
            </li>
          ))}
        </ul>
      </section>

      {cards.length > 0 && (
        <section className="card">
          <h3>Tarjetas de crédito</h3>
          {cards.map(({ card, status }) => <CardSummary key={card.id} card={card} status={status} />)}
        </section>
      )}

      <PeriodSwitcher />

      {/* Resumen del periodo */}
      <section className="card">
        <div className="summary-grid">
          <div><small>Ingresos</small><Money cents={summary.income} className="pos" /></div>
          <div><small>Gastos</small><Money cents={summary.expense} className="neg" /></div>
        </div>
        <div className="summary-line">
          <span><strong>Disponible para ahorrar</strong><small className="block muted">Ingresos − Gastos</small></span>
          <Money cents={summary.available} colored className="big" />
        </div>
        <div className="summary-line">
          <span>Ya pasaste a ahorro</span>
          <Money cents={summary.toSavings} className="savings" />
        </div>
        {summary.cardPayments > 0 && (
          <p className="muted small">Los gastos incluyen {formatMoney(summary.cardPayments)} de pagos de tarjeta de crédito.</p>
        )}
        {summary.fromSavings > 0 && (
          <div className="summary-line"><span>Retiraste de ahorro</span><Money cents={summary.fromSavings} /></div>
        )}
        {summary.available > 0 && summary.available > summary.netSavings && (
          <p className="muted small">Te quedan {formatMoney(summary.available - summary.netSavings)} por pasar a ahorro en este periodo.</p>
        )}
      </section>

      {/* Gasto por categoría */}
      <section className="card">
        <h3>Gasto por categoría</h3>
        {byCat.length === 0 ? <Empty>Sin gastos en este periodo.</Empty> : (
          <>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCat.map((c) => ({ name: c.name, value: c.amount / 100 }))} dataKey="value" nameKey="name"
                    innerRadius="55%" outerRadius="90%" paddingAngle={1} isAnimationActive={false}>
                    {byCat.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="legend">
              {byCat.map((c, i) => (
                <li key={c.categoryId}>
                  <span className="dot" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="grow">{c.icon} {c.name}</span>
                  <small className="muted">{Math.round((c.amount / summary.expense) * 100)}%</small>
                  <Money cents={c.amount} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* Evolución últimos 6 periodos */}
      <section className="card">
        <h3>Últimos 6 periodos</h3>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <BarChart data={history} margin={{ left: -10, right: 4 }}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
              <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100))} />
              <Legend />
              <Bar dataKey="Ingresos" fill="#22c55e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="Gastos" fill="#ef4444" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Progreso de metas */}
      <section className="card">
        <div className="goal-head"><h3>Metas de ahorro</h3><Link to="/ahorro" className="small">Ver todas →</Link></div>
        {(goals ?? []).filter((g) => !g.closed).length === 0 ? (
          <Empty>Aún no tienes metas. <Link to="/ahorro">Crear una</Link></Empty>
        ) : (goals ?? []).filter((g) => !g.closed).slice(0, 4).map((g) => {
          const p = goalProgress(g, todayISO());
          return (
            <div key={g.id} className="mini-goal">
              <div className="goal-head small"><span>{p.reached ? '🎉 ' : ''}{g.name}</span><span>{Math.round(p.pct)}% · faltan {formatMoney(p.remaining)}</span></div>
              <div className="progress"><div style={{ width: `${p.pct}%` }} className={p.reached ? 'done' : ''} /></div>
            </div>
          );
        })}
      </section>

      {/* Próximos pagos */}
      <section className="card">
        <div className="goal-head"><h3>Próximos pagos</h3><Link to="/pagos" className="small">Ver todos →</Link></div>
        {cards.filter(({ status }) => status.next.amount > 0).map(({ card, status }) => (
          <Link key={card.id} to={`/tarjeta/${card.id}`} className="goal-head small upcoming-row">
            <span>{status.next.overdue ? '⚠️ ' : status.next.daysLeft <= 3 ? '⏰ ' : ''}🪪 {card.name}</span>
            <span className={status.next.overdue || status.next.daysLeft <= 3 ? 'due-badge' : 'muted'}>{formatMoney(status.next.amount)} · {dueLabel(status)}</span>
          </Link>
        ))}
        {next.length === 0 ? (
          <Empty>Sin pagos recurrentes. <Link to="/pagos">Agregar uno</Link></Empty>
        ) : next.slice(0, 4).map(({ r, info }) => (
          <div key={r.id} className="goal-head small upcoming-row">
            <span>{info.soon ? (info.overdue ? '⚠️ ' : '⏰ ') : ''}{r.name}</span>
            <span className={info.soon ? 'due-badge' : 'muted'}>{formatMoney(r.amount)} · {info.label.toLowerCase()}</span>
          </div>
        ))}
      </section>

      {adjusting && (
        <AdjustBalance account={adjusting} current={totals.byAccount.get(adjusting.id) ?? 0} onClose={() => setAdjusting(null)} />
      )}
    </div>
  );
}
