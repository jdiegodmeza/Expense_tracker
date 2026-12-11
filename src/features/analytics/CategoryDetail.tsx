import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CatIcon } from '../../components/Icon';
import { PeriodSwitcher } from '../../components/PeriodSwitcher';
import { Empty, Money } from '../../components/ui';
import { db } from '../../db/db';
import { bySubcategory, deltaPct, spendIn, sum, topMerchants } from '../../domain/analytics';
import { formatDate } from '../../domain/dates';
import { centsToInput, formatMoney, parseMoney } from '../../domain/money';
import { lastPeriods, shiftPeriod } from '../../domain/periods';
import { useAccountMap, useCategoryMap, useHolidaySet, usePeriod, useSettings, useTransactions } from '../../hooks';
import { Delta, HBar } from './parts';

/** Pide el tope por periodo de una categoría (vacío o 0 lo quita). */
export async function editBudget(categoryId: string, name: string, current?: number) {
  const input = prompt(`Tope de gasto por periodo para "${name}" (S/). Déjalo vacío para quitarlo.`, current ? centsToInput(current) : '');
  if (input === null) return;
  const cents = input.trim() === '' ? 0 : parseMoney(input);
  if (cents === null || cents < 0) { alert('Monto no válido.'); return; }
  await db.categories.update(categoryId, { budget: cents > 0 ? cents : undefined });
}

/** Gastos › Análisis › una categoría: subcategorías, comercios, tendencia y movimientos. */
export function CategoryDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const txs = useTransactions();
  const categoryMap = useCategoryMap();
  const accountMap = useAccountMap();
  const settings = useSettings();
  const hol = useHolidaySet();
  const { period } = usePeriod();
  const cat = categoryMap.get(id);

  const data = useMemo(() => {
    if (!txs || !period || !settings || !hol) return null;
    const mine = txs.filter((t) => t.type === 'gasto' && (t.categoryId ?? '') === id);
    const prevP = shiftPeriod(period, -1, settings.periodMode, hol);
    const cur = spendIn(mine, period).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const total = sum(cur);
    return {
      prevP, cur, total, prevTotal: sum(spendIn(mine, prevP)),
      subs: bySubcategory(cur, categoryMap),
      merchants: topMerchants(cur, 5),
      trend: lastPeriods(period, 6, settings.periodMode, hol).map((p) => ({ name: p.label.slice(0, 3), Gasto: sum(spendIn(mine, p)) / 100 })),
    };
  }, [txs, period, settings, hol, id, categoryMap]);

  if (!data || !period) return null;
  const budget = cat?.budget;
  const pct = budget ? Math.round((data.total / budget) * 100) : 0;
  const level = pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
  const name = cat?.name ?? 'Sin categoría';

  return (
    <div className="page wide">
      <Link to="/analisis" className="back-link">‹ Análisis</Link>
      <header className="page-header"><h1 className="inline-ico"><CatIcon icon={cat?.icon} /> {name}</h1></header>

      <section className="card span-all">
        <PeriodSwitcher />
        <small className="muted">Gastaste</small>
        <div className="hero-amount">{formatMoney(data.total)}</div>
        <Delta pct={deltaPct(data.total, data.prevTotal)} prevLabel={data.prevP.label} />
        {cat && cat.kind === 'gasto' && !cat.parentId && (
          <div className="budget-box">
            {budget ? (
              <HBar label="Presupuesto" amount={data.total} max={Math.max(budget, data.total)} tone={level}
                sub={`de ${formatMoney(budget)}`}
                right={<span className={`budget-tag ${level}`}>{level === 'over' ? `Excedido ${pct}%` : `${pct}%`}</span>} />
            ) : <p className="muted small">Sin presupuesto.</p>}
            <button className="link small" onClick={() => editBudget(cat.id, cat.name, budget)}>{budget ? 'Cambiar tope' : 'Definir tope'}</button>
          </div>
        )}
      </section>

      <section className="card">
        <h3>Últimos 6 periodos</h3>
        <div className="chart-h short">
          <ResponsiveContainer>
            <BarChart data={data.trend} margin={{ left: -14, right: 6, top: 8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
              <Tooltip formatter={(v) => formatMoney(Math.round(Number(v) * 100))} cursor={{ fill: 'var(--border)', opacity: .5 }}
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
              <Bar dataKey="Gasto" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={28}>
                {data.trend.map((_, i) => <Cell key={i} fill={i === data.trend.length - 1 ? 'var(--seq-strong)' : 'var(--seq)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {data.subs.length > 1 || (data.subs[0] && data.subs[0].key) ? (
        <section className="card">
          <h3>Subcategorías</h3>
          {data.subs.map((s) => <HBar key={s.key} label={s.label} amount={s.amount} max={data.subs[0].amount} sub={`${s.count} ${s.count === 1 ? 'gasto' : 'gastos'}`} />)}
        </section>
      ) : null}

      {data.merchants.length > 0 && (
        <section className="card">
          <h3>Comercios</h3>
          {data.merchants.map((m) => <HBar key={m.key} label={m.label} amount={m.amount} max={data.merchants[0].amount} sub={`${m.count} ${m.count === 1 ? 'vez' : 'veces'}`} />)}
        </section>
      )}

      <section className="card">
        <h3>Movimientos</h3>
        {data.cur.length === 0 ? <Empty>Sin gastos en este periodo.</Empty> : (
          <ul className="list">
            {data.cur.map((t) => (
              <li key={t.id} className="clickable" onClick={() => navigate(`/editar/${t.id}`)}>
                <div className="grow">
                  <strong>{t.counterparty || categoryMap.get(t.subcategoryId ?? '')?.name || name}</strong>
                  <small className="muted block">{formatDate(t.date)} · {accountMap.get(t.accountId)?.name ?? ''}</small>
                </div>
                <Money cents={t.amount} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
