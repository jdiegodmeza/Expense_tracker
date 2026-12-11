import { useMemo, useState } from 'react';
import { WelcomeGuide } from '../../components/WelcomeGuide';
import { Link } from 'react-router-dom';
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdjustBalance } from '../../components/AdjustBalance';
import { PeriodSwitcher } from '../../components/PeriodSwitcher';
import { Empty, Money, PageHeader, Segmented } from '../../components/ui';
import { Ico } from '../../components/Icon';
import { AlarmClock, CalendarDays, ChevronDown, ChevronUp, CreditCard, PiggyBank } from 'lucide-react';
import type { Account } from '../../db/types';
import { NotificationBell } from '../../components/Notifications';
import { computeTotals } from '../../domain/balances';
import { cardStatus } from '../../domain/credit';
import { CardSummary, dueLabel } from '../cards/CardPage';
import { formatMoney } from '../../domain/money';
import { goalProgress } from '../../domain/goals';
import { upcoming } from '../../domain/recurring';
import { lastPeriods, periodCfg } from '../../domain/periods';
import { todayISO } from '../../domain/dates';
import { expenseByCategory, summarize } from '../../domain/summary';
import {
  useAccountMap, useAccounts, useCategoryMap, useGoals, useHolidaySet, usePeriod, useRecurring, useSettings, useTransactions,
} from '../../hooks';

// Paleta para el gráfico de dona (se repite si hay más categorías).
// Paleta categórica validada (orden fijo). Más de 6 categorías se agrupan en "Otras".
export const CHART_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-7)'];
const OTHER_COLOR = 'var(--series-other)';

export function Dashboard() {
  const accounts = useAccounts();
  const accountMap = useAccountMap();
  const categoryMap = useCategoryMap();
  const txs = useTransactions();
  const settings = useSettings();
  const hol = useHolidaySet();
  const { period } = usePeriod();
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const [showAccounts, setShowAccounts] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);
  const [chart, setChart] = useState<'cat' | 'hist'>('cat');
  const goals = useGoals();
  const recurring = useRecurring();
  const next = useMemo(() => upcoming(recurring ?? [], todayISO()), [recurring]);
  // Tarjetas de crédito con su estado (deuda, próximo pago).
  const cards = useMemo(() => (accounts && txs
    ? accounts.filter((a) => a.kind === 'credito').map((card) => ({ card, status: cardStatus(card, txs, todayISO()) }))
    : []), [accounts, txs]);

  const totals = useMemo(() => (accounts && txs ? computeTotals(accounts, txs) : null), [accounts, txs]);
  const summary = useMemo(() => (txs && period ? summarize(txs, period, accountMap) : null), [txs, period, accountMap]);
  const byCat = useMemo(() => (txs && period ? expenseByCategory(txs, period, categoryMap, accountMap) : []), [txs, period, categoryMap, accountMap]);
  const history = useMemo(() => {
    if (!txs || !period || !settings || !hol) return [];
    return lastPeriods(period, 6, periodCfg(settings), hol).map((p) => {
      const s = summarize(txs, p, accountMap);
      return { name: p.short, Ingresos: s.income / 100, Gastos: s.expense / 100 };
    });
  }, [txs, period, settings, hol, accountMap]);

  if (!accounts || !totals || !summary || !period) return null;

  const plain = accounts.filter((a) => a.kind !== 'credito' && !a.archived);
  const openGoals = (goals ?? []).filter((g) => !g.closed);
  // Próximos pagos: tarjetas y recurrentes juntos, ordenados por días restantes; se muestran 3.
  const payments = [
    ...cards.filter(({ status }) => status.next.amount > 0).map(({ card, status }) => ({
      key: card.id, to: `/tarjeta/${card.id}`, name: card.name, amount: status.next.amount, days: status.next.daysLeft,
      label: dueLabel(status), soon: status.next.overdue || status.next.daysLeft <= 3, card: true,
    })),
    ...next.map(({ r, info }) => ({
      key: r.id, to: '/pagos', name: r.name, amount: r.amount, days: info.daysLeft,
      label: info.label.toLowerCase(), soon: info.soon, card: false,
    })),
  ].sort((a, b) => a.days - b.days);
  // Las 6 categorías mayores con su color; el resto se agrupa en "Otras" (gris).
  const slices = byCat.length > 7
    ? [...byCat.slice(0, 6), { categoryId: '__otras', name: 'Otras', icon: 'otro', amount: byCat.slice(6).reduce((s, c) => s + c.amount, 0) }]
    : byCat;
  const colorOf = (i: number) => (slices[i]?.categoryId === '__otras' || i >= CHART_COLORS.length ? OTHER_COLOR : CHART_COLORS[i]);
  const topCats = showAllCats ? slices : slices.slice(0, 4);

  return (
    <div className="page wide">
      <PageHeader title="Inicio" right={<NotificationBell />} />
      {settings?.showWelcome && <WelcomeGuide settings={settings} />}

      {/* Saldos: disponible destacado, el resto en una línea; las cuentas se despliegan */}
      <section className="card balance-hero span-all">
        <small className="muted">Disponible</small>
        <Money cents={totals.available} className="hero-amount" />
        <div className="hero-row">
          <span><Ico as={PiggyBank} size={16} /> Ahorrado <Money cents={totals.saved} className="savings" /></span>
          {cards.length > 0 && <span><Ico as={CreditCard} size={16} /> Deuda <Money cents={totals.creditDebt} className="neg" /></span>}
        </div>
        <button className="disclosure" onClick={() => setShowAccounts((v) => !v)} aria-expanded={showAccounts}>
          <span>Cuentas ({plain.length})</span>
          <Ico as={showAccounts ? ChevronUp : ChevronDown} />
        </button>
        {showAccounts && (
          <ul className="list">
            {plain.map((a) => (
              <li key={a.id}>
                <div className="grow">
                  <strong>{a.name}</strong>{a.isSavings && <span className="tag">Ahorro</span>}
                  <button className="link small block" style={{ padding: 0 }} onClick={() => setAdjusting(a)}>Ajustar saldo</button>
                </div>
                <Money cents={totals.byAccount.get(a.id) ?? 0} colored={(totals.byAccount.get(a.id) ?? 0) < 0} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Resumen del periodo, con el selector dentro de la misma tarjeta */}
      <section className="card">
        <PeriodSwitcher />
        <div className="summary-grid three">
          <div><small>Ingresos</small><Money cents={summary.income} className="pos" /></div>
          <div><small>Gastos</small><Money cents={summary.expense} className="neg" /></div>
          <div><small>Pasé a ahorro</small><Money cents={summary.toSavings} className="savings" /></div>
        </div>
        <div className="summary-line">
          <span><strong>Disponible para ahorrar</strong><small className="block muted">Ingresos − Gastos</small></span>
          <Money cents={summary.available} colored className="big" />
        </div>
        {summary.available > 0 && summary.available > summary.netSavings && (
          <p className="muted small">Te quedan {formatMoney(summary.available - summary.netSavings)} por pasar a ahorro.</p>
        )}
        {summary.fromSavings > 0 && <p className="muted small">Retiraste {formatMoney(summary.fromSavings)} de ahorro.</p>}
        {summary.cardPayments > 0 && (
          <p className="muted small">Los gastos incluyen {formatMoney(summary.cardPayments)} de pagos de tarjeta.</p>
        )}
      </section>

      {/* Próximos pagos (tarjetas + recurrentes), solo los 3 más cercanos */}
      {payments.length > 0 && (
        <section className="card">
          <div className="goal-head"><h3>Próximos pagos</h3><Link to="/pagos" className="small">Ver todos</Link></div>
          <ul className="list">
            {payments.slice(0, 3).map((x) => (
              <li key={x.key}>
                <Link to={x.to} className="pay-row">
                  <Ico as={x.card ? CreditCard : x.soon ? AlarmClock : CalendarDays} className={`ico ${x.soon ? 'warn-ico' : 'muted'}`} />
                  <span className="grow">{x.name}<small className={`block ${x.soon ? 'due-badge' : 'muted'}`}>{x.label}</small></span>
                  <Money cents={x.amount} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tarjetas de crédito: uso de la línea */}
      {cards.length > 0 && (
        <section className="card">
          <h3>Tarjetas de crédito</h3>
          {cards.map(({ card, status }) => <CardSummary key={card.id} card={card} status={status} />)}
        </section>
      )}

      {/* Gráficos en una sola tarjeta con pestañas */}
      <section className="card">
        <Segmented<'cat' | 'hist'> value={chart} onChange={setChart} options={[
          { value: 'cat', label: 'Por categoría' },
          { value: 'hist', label: 'Últimos 6 periodos' },
        ]} />
        {chart === 'cat' ? (byCat.length === 0 ? <Empty>Sin gastos en este periodo.</Empty> : (
          <div className="cat-chart">
            <div className="donut">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={slices.map((c) => ({ name: c.name, value: c.amount / 100 }))} dataKey="value" nameKey="name"
                    innerRadius="58%" outerRadius="95%" paddingAngle={0} isAnimationActive={false}>
                    {slices.map((_, i) => <Cell key={i} fill={colorOf(i)} stroke="var(--card)" strokeWidth={2} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="legend">
              {topCats.map((c, i) => (
                <li key={c.categoryId}>
                  <span className="dot" style={{ background: colorOf(i) }} />
                  <span className="grow">{c.name}</span>
                  <small className="muted">{Math.round((c.amount / summary.expense) * 100)}%</small>
                  <Money cents={c.amount} />
                </li>
              ))}
            </ul>
            <div className="link-row">
              <Link to="/analisis" className="small">Ver análisis de gastos</Link>
              {slices.length > 4 && (
                <button className="link small" onClick={() => setShowAllCats((v) => !v)}>
                  {showAllCats ? 'Ver menos' : 'Ver todas'}
                </button>
              )}
            </div>
          </div>
        )) : (
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={history} margin={{ left: -10, right: 4, top: 10 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100))} />
                <Legend />
                <Bar dataKey="Ingresos" fill="var(--series-3)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Gastos" fill="var(--series-2)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Metas: solo si hay alguna abierta */}
      {openGoals.length > 0 && (
        <section className="card">
          <div className="goal-head"><h3>Metas de ahorro</h3><Link to="/ahorro" className="small">Ver todas</Link></div>
          {openGoals.slice(0, 3).map((g) => {
            const p = goalProgress(g, todayISO());
            return (
              <div key={g.id} className="mini-goal">
                <div className="goal-head small"><span>{g.name}</span><span>{Math.round(p.pct)}% · faltan {formatMoney(p.remaining)}</span></div>
                <div className="progress"><div style={{ width: `${p.pct}%` }} className={p.reached ? 'done' : ''} /></div>
              </div>
            );
          })}
        </section>
      )}

      {adjusting && (
        <AdjustBalance account={adjusting} current={totals.byAccount.get(adjusting.id) ?? 0} onClose={() => setAdjusting(null)} />
      )}
    </div>
  );
}
