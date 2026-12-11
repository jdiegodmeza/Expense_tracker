import { Check, CircleCheck } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Empty, Money, PageHeader, Segmented, Sheet } from '../../components/ui';
import { db } from '../../db/db';
import type { Goal, Wish } from '../../db/types';
import { computeTotals } from '../../domain/balances';
import { formatDate, todayISO } from '../../domain/dates';
import { goalProgress, maxAllocatable, sortWishes, totalAllocated, unallocated } from '../../domain/goals';
import { formatMoney } from '../../domain/money';
import { useAccounts, useGoals, useTransactions, useWishes } from '../../hooks';
import type { TxPrefill } from '../register/TxForm';
import { AllocateSheet, GoalForm } from './GoalForms';
import { PRIORITY_LABEL, WishForm } from './WishForm';

type Tab = 'metas' | 'deseos';

/** Pantalla Ahorro: resumen del ahorro, metas y lista de deseos. */
export function Savings() {
  const accounts = useAccounts();
  const txs = useTransactions();
  const goals = useGoals();
  const wishes = useWishes();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'deseos' ? 'deseos' : 'metas';

  const saved = useMemo(() => (accounts && txs ? computeTotals(accounts, txs).saved : 0), [accounts, txs]);
  if (!accounts || !txs || !goals || !wishes) return null;

  const allocated = totalAllocated(goals);
  const free = unallocated(saved, goals);
  const hasSavingsAccount = accounts.some((a) => a.isSavings);

  return (
    <div className="page medium">
      <PageHeader title="Ahorro" />
      <section className="card">
        <div className="totals three">
          <div><small>Ahorrado</small><Money cents={saved} className="savings" /></div>
          <div><small>En metas</small><Money cents={allocated} /></div>
          <div><small>Sin asignar</small><Money cents={free} colored={free < 0} /></div>
        </div>
        {!hasSavingsAccount && (
          <p className="muted small">No tienes cuentas marcadas como "cuenta de ahorro". Márcala en Ajustes › Cuentas para ver tu ahorro aquí.</p>
        )}
        {free < 0 && (
          <p className="notice warn">Asignaste {formatMoney(-free)} más de lo que tienes ahorrado. Reduce lo asignado en alguna meta.</p>
        )}
      </section>

      <Segmented value={tab} onChange={(t) => setParams(t === 'metas' ? {} : { tab: t }, { replace: true })} options={[
        { value: 'metas', label: `Metas (${goals.filter((g) => !g.closed).length})` },
        { value: 'deseos', label: `Deseos (${wishes.filter((w) => w.status === 'pendiente').length})` },
      ]} />

      {tab === 'metas'
        ? <GoalsTab goals={goals} wishes={wishes} saved={saved} />
        : <WishesTab goals={goals} wishes={wishes} saved={saved} />}
    </div>
  );
}

// ---------------- Metas ----------------

function GoalsTab({ goals, wishes, saved }: { goals: Goal[]; wishes: Wish[]; saved: number }) {
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [allocating, setAllocating] = useState<Goal | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const open = goals.filter((g) => !g.closed);
  const closed = goals.filter((g) => g.closed);

  const remove = async (g: Goal) => {
    if (!confirm(`¿Eliminar la meta "${g.name}"? Lo asignado vuelve a quedar sin asignar. Tu dinero no cambia.`)) return;
    await db.transaction('rw', db.goals, db.wishes, async () => {
      await db.goals.delete(g.id);
      // Los deseos vinculados quedan sin meta.
      for (const w of wishes.filter((x) => x.goalId === g.id)) await db.wishes.update(w.id, { goalId: undefined });
    });
  };

  const toggleClosed = (g: Goal) => db.goals.update(g.id, { closed: !g.closed });

  return (
    <>
      <button className="btn primary block" onClick={() => setEditing('new')}>+ Nueva meta</button>
      {open.length === 0 && <Empty>Aún no tienes metas. Crea una, por ejemplo "Bola nueva" o "Fondo de emergencia".</Empty>}
      <div className="card-grid">
        {open.map((g) => (
          <GoalCard key={g.id} goal={g} wish={wishes.find((w) => w.id === g.wishId)}
            onAllocate={() => setAllocating(g)} onEdit={() => setEditing(g)}
            onClose={() => toggleClosed(g)} onDelete={() => remove(g)} />
        ))}
      </div>

      {closed.length > 0 && (
        <>
          <button className="link block center" onClick={() => setShowClosed((s) => !s)}>
            {showClosed ? 'Ocultar' : 'Ver'} metas cerradas ({closed.length})
          </button>
          {showClosed && closed.map((g) => (
            <div key={g.id} className="card archived">
              <strong>{g.name}</strong> <span className="tag gray">Cerrada</span>
              <p className="muted small">Objetivo <Money cents={g.target} /> · tenía asignado <Money cents={g.allocated} /></p>
              <div className="row-actions">
                <button className="link small" onClick={() => toggleClosed(g)}>Reabrir</button>
                <button className="link small" onClick={() => remove(g)}>Eliminar</button>
              </div>
            </div>
          ))}
        </>
      )}

      {editing && (
        <GoalForm goal={editing === 'new' ? undefined : editing}
          maxAlloc={maxAllocatable(editing === 'new' ? { id: '', allocated: 0 } : editing, saved, goals)}
          onClose={() => setEditing(null)} />
      )}
      {allocating && (
        <AllocateSheet goal={allocating} maxAlloc={maxAllocatable(allocating, saved, goals)} onClose={() => setAllocating(null)} />
      )}
    </>
  );
}

function GoalCard({ goal, wish, onAllocate, onEdit, onClose, onDelete }: {
  goal: Goal; wish?: Wish; onAllocate: () => void; onEdit: () => void; onClose: () => void; onDelete: () => void;
}) {
  const p = goalProgress(goal, todayISO());
  return (
    <div className="card goal">
      <div className="goal-head">
        <strong>{p.reached ? '' : ''}{goal.name}</strong>
        <span><Money cents={goal.allocated} /> <small className="muted">de {formatMoney(goal.target)}</small></span>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={Math.round(p.pct)} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${p.pct}%` }} className={p.reached ? 'done' : ''} />
      </div>
      <p className="small goal-info">
        {p.reached ? <strong className="pos">¡Meta cumplida!</strong> : <>Faltan <strong><Money cents={p.remaining} /></strong> · {Math.round(p.pct)}%</>}
        {goal.dueDate && !p.reached && (
          <span className={p.overdue ? 'neg' : 'muted'}>
            {' · '}{p.overdue ? `venció el ${formatDate(goal.dueDate)}` : `para el ${formatDate(goal.dueDate)}`}
          </span>
        )}
      </p>
      {p.perMonth !== undefined && !p.overdue && (
        <p className="small">Necesitas asignar <strong><Money cents={p.perMonth} /></strong> por mes ({p.monthsLeft} {p.monthsLeft === 1 ? 'mes' : 'meses'}).</p>
      )}
      {p.overdue && p.perMonth !== undefined && <p className="small neg">Cambia la fecha o asigna lo que falta.</p>}
      {wish && <p className="muted small">Para el deseo: {wish.item}</p>}
      <div className="row-actions">
        <button className="btn small primary" onClick={onAllocate}>Asignar</button>
        <button className="link small" onClick={onEdit}>Editar</button>
        {p.reached && <button className="link small" onClick={onClose}>Cerrar meta</button>}
        <button className="link small" onClick={onDelete}>Eliminar</button>
      </div>
    </div>
  );
}

// ---------------- Lista de deseos ----------------

function WishesTab({ goals, wishes, saved }: { goals: Goal[]; wishes: Wish[]; saved: number }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Wish | 'new' | null>(null);
  const [linking, setLinking] = useState<Wish | null>(null);
  const [goalFrom, setGoalFrom] = useState<Wish | null>(null);
  const [showBought, setShowBought] = useState(false);
  const pending = sortWishes(wishes.filter((w) => w.status === 'pendiente'));
  const bought = wishes.filter((w) => w.status === 'comprado').sort((a, b) => b.createdAt - a.createdAt);
  const openGoals = goals.filter((g) => !g.closed);

  const markBought = (w: Wish) => {
    // Abre el formulario de gasto prellenado; al guardar, el deseo queda como comprado.
    const prefill: TxPrefill = { type: 'gasto', amount: w.estPrice, note: w.item, wishId: w.id };
    navigate('/registrar', { state: { prefill } });
  };

  const remove = async (w: Wish) => {
    if (confirm(`¿Eliminar "${w.item}" de tu lista de deseos?`)) await db.wishes.delete(w.id);
  };

  return (
    <>
      <button className="btn primary block" onClick={() => setEditing('new')}>+ Nuevo deseo</button>
      {pending.length === 0 && <Empty>Tu lista de deseos está vacía.</Empty>}
      <div className="card-grid">
      {pending.map((w) => {
        const goal = w.goalId ? goals.find((g) => g.id === w.goalId) : undefined;
        const p = goal ? goalProgress(goal, todayISO()) : undefined;
        return (
          <div key={w.id} className="card wish">
            <div className="goal-head">
              <strong>{w.item}</strong>
              <Money cents={w.estPrice} />
            </div>
            <p className="small">
              <span className={`tag prio-${w.priority}`}>Prioridad {PRIORITY_LABEL[w.priority].toLowerCase()}</span>
              {w.url && <> · <a href={w.url} target="_blank" rel="noopener noreferrer">Ver enlace ↗</a></>}
            </p>
            {w.note && <p className="muted small">{w.note}</p>}
            {goal && p && (
              <>
                <p className="small">Meta "{goal.name}": <Money cents={goal.allocated} /> de {formatMoney(goal.target)}{goal.closed ? ' (cerrada)' : ''}</p>
                <div className="progress"><div style={{ width: `${p.pct}%` }} className={p.reached ? 'done' : ''} /></div>
              </>
            )}
            <div className="row-actions">
              <button className="btn small primary" onClick={() => markBought(w)}><Ico as={Check} size={16} /> Comprado</button>
              {!goal && <button className="link small" onClick={() => setGoalFrom(w)}>Crear meta</button>}
              {!goal && openGoals.length > 0 && <button className="link small" onClick={() => setLinking(w)}>Vincular a meta</button>}
              {goal && <button className="link small" onClick={() => db.wishes.update(w.id, { goalId: undefined })}>Desvincular meta</button>}
              <button className="link small" onClick={() => setEditing(w)}>Editar</button>
              <button className="link small" onClick={() => remove(w)}>Eliminar</button>
            </div>
          </div>
        );
      })}
      </div>

      {bought.length > 0 && (
        <>
          <button className="link block center" onClick={() => setShowBought((s) => !s)}>
            {showBought ? 'Ocultar' : 'Ver'} comprados ({bought.length})
          </button>
          {showBought && bought.map((w) => (
            <div key={w.id} className="card archived">
              <div className="goal-head"><strong className="inline-ico"><Ico as={CircleCheck} size={16} /> {w.item}</strong><Money cents={w.estPrice} /></div>
              <div className="row-actions">
                {w.txId && <button className="link small" onClick={() => navigate(`/editar/${w.txId}`)}>Ver gasto</button>}
                <button className="link small" onClick={() => db.wishes.update(w.id, { status: 'pendiente', txId: undefined })}>Volver a pendiente</button>
                <button className="link small" onClick={() => remove(w)}>Eliminar</button>
              </div>
            </div>
          ))}
        </>
      )}

      {editing && <WishForm wish={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {goalFrom && (
        <GoalForm maxAlloc={maxAllocatable({ id: '', allocated: 0 }, saved, goals)}
          initial={{ name: goalFrom.item, target: goalFrom.estPrice, wishId: goalFrom.id }}
          onSaved={(g) => db.wishes.update(goalFrom.id, { goalId: g.id })}
          onClose={() => setGoalFrom(null)} />
      )}
      {linking && (
        <Sheet title={`Vincular "${linking.item}"`} onClose={() => setLinking(null)}>
          <ul className="list">
            {openGoals.map((g) => (
              <li key={g.id} className="clickable" onClick={async () => {
                await db.wishes.update(linking.id, { goalId: g.id });
                setLinking(null);
              }}>
                <span className="grow">{g.name}</span>
                <small className="muted"><Money cents={g.allocated} /> de {formatMoney(g.target)}</small>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}
