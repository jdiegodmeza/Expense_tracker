import { CalendarClock, Info, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CatIcon } from '../../components/Icon';
import { PeriodSwitcher } from '../../components/PeriodSwitcher';
import { Empty, PageHeader, Segmented } from '../../components/ui';
import { METHOD_LABEL } from '../../db/types';
import {
  budgetStatus, byCategory, byMethod, bySubcategory, byWeekday, cumulative, dailyAllowance, deltaPct, fixedVsVariable,
  monthlyCommitted, pace, pendingUntil, spendIn, sum, topMerchants, WEEKDAYS_LONG, yearOfCategory,
} from '../../domain/analytics';
import { cardStatus } from '../../domain/credit';
import { diffDays, formatDate, todayISO } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import { lastPeriods, nextPayday, periodCfg, periodsPerMonth, shiftPeriod } from '../../domain/periods';
import { upcoming } from '../../domain/recurring';
import { summarize } from '../../domain/summary';
import {
  useAccountMap, useAccounts, useCategories, useCategoryMap, useHolidaySet, usePeriod, useRecurring, useSettings, useTransactions,
} from '../../hooks';
import { Delta, GastosTabs, HBar, Stat } from './parts';

const soles = (v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)));
const tooltipProps = {
  formatter: (v: unknown) => formatMoney(Math.round(Number(v) * 100)),
  contentStyle: { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' },
};
const axisTick = { fontSize: 11, fill: 'var(--muted)' };

/** Pestaña Gastos › Análisis: en qué se va la plata y cómo va comparado con antes. */
export function Analysis() {
  const navigate = useNavigate();
  const txs = useTransactions();
  const categories = useCategories();
  const categoryMap = useCategoryMap();
  const accounts = useAccounts();
  const accountMap = useAccountMap();
  const recurring = useRecurring();
  const settings = useSettings();
  const hol = useHolidaySet();
  const { period } = usePeriod();
  const [trendView, setTrendView] = useState<'periodos' | 'ritmo'>('periodos');
  const [trendCount, setTrendCount] = useState(6);
  const [allCats, setAllCats] = useState(false);
  const today = todayISO();

  const data = useMemo(() => {
    if (!txs || !period || !settings || !hol || !categories || !accounts) return null;
    const mode = periodCfg(settings);
    const prevP = shiftPeriod(period, -1, mode, hol);
    const cur = spendIn(txs, period);
    const prev = spendIn(txs, prevP);
    const total = sum(cur);
    const prevTotal = sum(prev);
    const p = pace(total, period, today);

    // Lo que aún hay que pagar antes del cierre: recurrentes y tarjetas.
    const dues = upcoming(recurring ?? [], today).map(({ r, info }) => ({ amount: r.amount, due: info.due }));
    for (const card of accounts.filter((a) => a.kind === 'credito' && !a.archived)) {
      const s = cardStatus(card, txs, today);
      if (s.next.amount > 0) dues.push({ amount: s.next.amount, due: s.next.due });
    }
    const pending = p.current ? pendingUntil(dues, today, period.end) : 0;
    const available = summarize(txs, period, accountMap).available;
    const allowance = p.current ? dailyAllowance(available, pending, p.daysLeft + 1) : null;

    const periods = lastPeriods(period, trendCount, mode, hol);
    const trend = periods.map((pp) => ({ name: pp.short, Gasto: sum(spendIn(txs, pp)) / 100 }));
    const withData = trend.filter((t) => t.Gasto > 0);
    const trendAvg = withData.length ? withData.reduce((s, t) => s + t.Gasto, 0) / withData.length : 0;

    const curCum = cumulative(cur, period, today);
    const prevCum = cumulative(prev, prevP);
    const days = Math.max(prevCum.length, diffDays(period.start, period.end) + 1);
    const race = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      [period.label]: i < curCum.length ? curCum[i] / 100 : undefined,
      [prevP.label]: i < prevCum.length ? prevCum[i] / 100 : undefined,
    }));

    // Ingreso de los últimos 3 periodos (para el % comprometido).
    const incomes = lastPeriods(period, 3, mode, hol).map((pp) => summarize(txs, pp, accountMap).income).filter((v) => v > 0);
    // Ingreso mensual promedio (en quincenal, cada periodo es medio mes).
    const avgIncome = incomes.length ? (incomes.reduce((a, b) => a + b, 0) / incomes.length) * periodsPerMonth(mode) : 0;

    const bowlingCat = categories.find((c) => c.id === 'bowling' && !c.archived);
    const bowling = bowlingCat ? yearOfCategory(txs, bowlingCat.id, today) : null;

    return {
      prevP, cur, total, prevTotal, p, pending, available, allowance, trend, trendAvg, race,
      cats: byCategory(cur, prev, categoryMap),
      budgets: budgetStatus(cur, categories),
      merchants: topMerchants(cur, 10),
      methods: byMethod(cur, METHOD_LABEL),
      weekdays: byWeekday(cur),
      fv: fixedVsVariable(cur),
      committed: monthlyCommitted(recurring ?? []),
      avgIncome,
      payday: nextPayday(today, hol, mode.rule),
      bowling: bowling && bowling.total > 0 ? { ...bowling, subs: bySubcategory(bowling.txs, categoryMap), name: bowlingCat!.name } : null,
    };
  }, [txs, period, settings, hol, categories, accounts, accountMap, recurring, categoryMap, today, trendCount]);

  if (!data || !period) return null;
  const { p, prevP } = data;
  const maxCat = data.cats[0]?.amount ?? 0;
  const cats = allCats ? data.cats : data.cats.slice(0, 6);
  const maxW = Math.max(...data.weekdays.map((w) => w.amount));
  const topDay = data.weekdays.findIndex((w) => w.amount === maxW);
  const fvTotal = data.fv.fixed + data.fv.variable;
  const daysToPay = diffDays(today, data.payday);

  return (
    <div className="page wide">
      <PageHeader title="Gastos" />
      <GastosTabs active="analisis" />

      <section className="card span-all">
        <PeriodSwitcher />
        {data.total === 0 ? <Empty>Sin gastos en este periodo.</Empty> : (
          <>
            <small className="muted">Gastaste</small>
            <div className="hero-amount">{formatMoney(data.total)}</div>
            <Delta pct={deltaPct(data.total, data.prevTotal)} prevLabel={prevP.label} />
            <div className="stat-grid">
              <Stat label="Promedio por día" value={formatMoney(p.dailyAvg)} hint={`${p.elapsedDays} de ${p.totalDays} días`} />
              {p.projection !== null
                ? <Stat label="Al cierre (estimado)" value={formatMoney(p.projection)} hint="a este ritmo" />
                : <Stat label={`${prevP.label}`} value={formatMoney(data.prevTotal)} hint="periodo anterior" />}
              {p.current && <Stat label="Próximo sueldo" value={daysToPay === 0 ? 'hoy' : `en ${daysToPay} días`} hint={formatDate(data.payday)} />}
              {data.allowance !== null && (
                <Stat label="Puedes gastar" value={`${formatMoney(data.allowance)}/día`} hint="sin pasarte de lo que entró" />
              )}
            </div>
            {data.allowance !== null && (
              <p className="muted small note-line">
                <Info size={14} aria-hidden="true" /> Disponible del periodo {formatMoney(data.available)}
                {data.pending > 0 && <> menos {formatMoney(data.pending)} de pagos que vencen antes del cierre</>}, repartido en {p.daysLeft + 1} días.
              </p>
            )}
          </>
        )}
      </section>

      {/* Presupuestos */}
      <section className="card">
        <div className="goal-head"><h3>Presupuestos</h3><Link to="/ajustes/categorias" className="small">Editar</Link></div>
        {data.budgets.length === 0 ? (
          <p className="muted small note-line">
            <Target size={16} aria-hidden="true" /> Ponle un tope a una categoría (por ejemplo S/ 300 en Comida fuera) y te avisamos al llegar al 80%.
            {' '}<Link to="/ajustes/categorias">Definir topes</Link>
          </p>
        ) : data.budgets.map((b) => (
          <HBar key={b.id} icon={<CatIcon icon={b.icon} />} label={b.name} amount={b.spent} max={Math.max(b.budget, b.spent)} tone={b.level}
            onClick={() => navigate(`/analisis/categoria/${b.id}`)}
            sub={`de ${formatMoney(b.budget)}`}
            right={<span className={`budget-tag ${b.level}`}>{b.level === 'over' ? `Excedido ${b.pct}%` : b.level === 'warn' ? `${b.pct}% · cerca del tope` : `${b.pct}%`}</span>} />
        ))}
      </section>

      {/* Por categoría */}
      {data.cats.length > 0 && (
        <section className="card">
          <h3>Por categoría</h3>
          {cats.map((c) => (
            <HBar key={c.id} icon={<CatIcon icon={c.icon} />} label={c.name} amount={c.amount} max={maxCat}
              onClick={() => navigate(`/analisis/categoria/${c.id}`)}
              sub={`${c.share}% del total`} right={<Delta pct={c.delta} compact />} />
          ))}
          {data.cats.length > 6 && (
            <button className="link small" onClick={() => setAllCats((v) => !v)}>{allCats ? 'Ver menos' : `Ver las ${data.cats.length} categorías`}</button>
          )}
          <p className="muted small">Toca una categoría para ver sus subcategorías, comercios y movimientos. La flecha compara con {prevP.label}.</p>
        </section>
      )}

      {/* Tendencia */}
      <section className="card">
        <Segmented<'periodos' | 'ritmo'> value={trendView} onChange={setTrendView} options={[
          { value: 'periodos', label: 'Por periodo' },
          { value: 'ritmo', label: 'Ritmo del periodo' },
        ]} />
        {trendView === 'periodos' ? (
          <>
            <div className="chart-h">
              <ResponsiveContainer>
                <BarChart data={data.trend} margin={{ left: -14, right: 6, top: 14 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="name" tick={axisTick} tickLine={false} axisLine={false} />
                  <YAxis tick={axisTick} tickFormatter={soles} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltipProps} cursor={{ fill: 'var(--border)', opacity: .5 }} />
                  {data.trendAvg > 0 && <ReferenceLine y={data.trendAvg} stroke="var(--muted)" strokeDasharray="4 4"
                    label={{ value: `Promedio ${formatMoney(Math.round(data.trendAvg * 100))}`, position: 'insideTopRight', fontSize: 11, fill: 'var(--muted)' }} />}
                  <Bar dataKey="Gasto" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={28}>
                    {data.trend.map((_, i) => <Cell key={i} fill={i === data.trend.length - 1 ? 'var(--seq-strong)' : 'var(--seq)'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="chip-row">
              {[6, 12].map((n) => <button key={n} className={`chip ${trendCount === n ? 'active' : ''}`} onClick={() => setTrendCount(n)}>{n} periodos</button>)}
            </div>
          </>
        ) : (
          <>
            <div className="chart-h">
              <ResponsiveContainer>
                <LineChart data={data.race} margin={{ left: -14, right: 6, top: 14 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="day" tick={axisTick} tickLine={false} axisLine={false} interval={6} />
                  <YAxis tick={axisTick} tickFormatter={soles} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltipProps} labelFormatter={(d) => `Día ${d}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey={prevP.label} stroke="var(--muted)" strokeDasharray="4 4" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
                  <Line type="monotone" dataKey={period.label} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="muted small">Gasto acumulado día a día. Si la línea azul va por encima de la punteada, estás gastando más rápido que en {prevP.label}.</p>
          </>
        )}
      </section>

      {/* Comercios */}
      {data.merchants.length > 0 && (
        <section className="card">
          <h3>Dónde gastas más</h3>
          {data.merchants.map((m) => (
            <HBar key={m.key} label={m.label} amount={m.amount} max={data.merchants[0].amount}
              sub={`${m.count} ${m.count === 1 ? 'vez' : 'veces'}`} right={`${formatMoney(Math.round(m.amount / m.count))} c/u`} />
          ))}
        </section>
      )}

      {/* Método y día de la semana */}
      {data.total > 0 && (
        <section className="card">
          <h3>Cómo pagas</h3>
          {data.methods.map((m) => (
            <HBar key={m.key} label={m.label} amount={m.amount} max={data.methods[0].amount}
              sub={`${Math.round((m.amount / data.total) * 100)}% · ${m.count} ${m.count === 1 ? 'pago' : 'pagos'}`} />
          ))}
        </section>
      )}

      {data.total > 0 && (
        <section className="card">
          <h3>Por día de la semana</h3>
          <div className="chart-h short">
            <ResponsiveContainer>
              <BarChart data={data.weekdays.map((w) => ({ name: w.day, Gasto: w.amount / 100 }))} margin={{ left: -14, right: 6, top: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tick={axisTick} tickLine={false} axisLine={false} />
                <YAxis tick={axisTick} tickFormatter={soles} tickLine={false} axisLine={false} />
                <Tooltip {...tooltipProps} cursor={{ fill: 'var(--border)', opacity: .5 }} />
                <Bar dataKey="Gasto" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={28}>
                  {data.weekdays.map((_, i) => <Cell key={i} fill={i === topDay ? 'var(--seq-strong)' : 'var(--seq)'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {maxW > 0 && (
            <p className="small">Los <strong>{WEEKDAYS_LONG[topDay]}</strong> es cuando más gastas: {formatMoney(maxW)} ({Math.round((maxW / data.total) * 100)}% del periodo).</p>
          )}
        </section>
      )}

      {/* Fijos vs variables */}
      <section className="card">
        <h3>Fijos y variables</h3>
        {fvTotal > 0 && (
          <>
            <div className="split-bar" role="img" aria-label={`Fijos ${formatMoney(data.fv.fixed)}, variables ${formatMoney(data.fv.variable)}`}>
              {data.fv.fixed > 0 && <div className="seg s1" style={{ flexGrow: data.fv.fixed }} />}
              {data.fv.variable > 0 && <div className="seg s2" style={{ flexGrow: data.fv.variable }} />}
            </div>
            <ul className="legend">
              <li><span className="dot s1" /><span className="grow">Fijos (pagos recurrentes)</span><small className="muted">{Math.round((data.fv.fixed / fvTotal) * 100)}%</small><span className="money">{formatMoney(data.fv.fixed)}</span></li>
              <li><span className="dot s2" /><span className="grow">Variables</span><small className="muted">{Math.round((data.fv.variable / fvTotal) * 100)}%</small><span className="money">{formatMoney(data.fv.variable)}</span></li>
            </ul>
          </>
        )}
        {data.committed > 0 ? (
          <p className="small note-line">
            <CalendarClock size={16} aria-hidden="true" />
            <span>Tus pagos recurrentes suman <strong>{formatMoney(data.committed)}</strong> al mes
              {data.avgIncome > 0 && <>: el <strong>{Math.round((data.committed / data.avgIncome) * 100)}%</strong> de lo que te entra en promedio</>}.</span>
          </p>
        ) : (
          <p className="muted small">Registra tus pagos fijos en <Link to="/pagos">Pagos recurrentes</Link> para ver cuánto de tu sueldo ya está comprometido.</p>
        )}
      </section>

      {/* Bowling */}
      {data.bowling && (
        <section className="card">
          <div className="goal-head"><h3 className="inline-ico"><CatIcon icon="bowling" size={16} /> {data.bowling.name} {today.slice(0, 4)}</h3>
            <Link to="/analisis/categoria/bowling" className="small">Detalle</Link></div>
          <div className="stat-grid two">
            <Stat label="En el año" value={formatMoney(data.bowling.total)} />
            <Stat label="Promedio por mes" value={formatMoney(data.bowling.monthlyAvg)} />
          </div>
          {data.bowling.subs.map((s) => (
            <HBar key={s.key} label={s.label} amount={s.amount} max={data.bowling!.subs[0].amount} sub={`${s.count} ${s.count === 1 ? 'pago' : 'pagos'}`} />
          ))}
        </section>
      )}

      <p className="muted small center">
        Aquí cada compra con tarjeta de crédito cuenta en la fecha en que la hiciste. En Inicio cuenta cuando pagas la tarjeta, por eso los totales pueden diferir.
      </p>
    </div>
  );
}
