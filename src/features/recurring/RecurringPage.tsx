import { Check } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Field, Money, MoneyInput, PageHeader, Segmented, Sheet } from '../../components/ui';
import { db, newId } from '../../db/db';
import { METHOD_LABEL, type Account, type PaymentMethod, type Recurring, type Transaction } from '../../db/types';
import { daysInMonth, formatDate, monthLong, todayISO } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import { dueInfo, upcoming, type DueInfo } from '../../domain/recurring';
import { useAccountMap, useAccounts, useCategories, useCategoryMap, useRecurring, useSettings } from '../../hooks';
import { AccountSelect } from '../onboarding/Onboarding';
import { accountForMethod } from '../register/TxForm';

/** Pantalla "Pagos recurrentes": próximos pagos, marcar como pagado y plantillas. */
export function RecurringPage() {
  const list = useRecurring();
  const accountMap = useAccountMap();
  const categoryMap = useCategoryMap();
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null);
  const [paying, setPaying] = useState<{ r: Recurring; info: DueInfo } | null>(null);
  const [toast, setToast] = useState('');
  if (!list) return null;

  const today = todayISO();
  const active = upcoming(list, today);
  const paused = list.filter((r) => !r.active).sort((a, b) => a.name.localeCompare(b.name));

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2500); };

  const skip = async (r: Recurring, info: DueInfo) => {
    if (!confirm(`¿Saltar la cuota del ${formatDate(info.due)} de "${r.name}"? No se registra ningún movimiento.`)) return;
    await db.recurring.update(r.id, { lastPaidDate: info.due });
    flash('Cuota saltada.');
  };

  return (
    <div className="page">
      <PageHeader title="Pagos recurrentes" />
      <button className="btn primary block" onClick={() => setEditing('new')}>+ Nuevo pago recurrente</button>

      {active.length === 0 && paused.length === 0 && (
        <Empty>
          Agrega tus pagos fijos (alquiler, mensualidad de bowling, suscripciones, federación) y la app te avisará
          cuando falten 3 días o menos.
        </Empty>
      )}

      {active.length > 0 && <h3 className="section-title">Próximos pagos</h3>}
      {active.map(({ r, info }) => {
        const cat = categoryMap.get(r.subcategoryId ?? '') ?? categoryMap.get(r.categoryId);
        return (
          <section key={r.id} className={`card recurring ${info.overdue ? 'overdue' : info.soon ? 'soon' : ''}`}>
            <div className="goal-head">
              <strong>{r.name}</strong>
              <Money cents={r.amount} />
            </div>
            <div className="goal-head small">
              <span className={info.soon ? 'due-badge' : 'muted'}>{info.label}</span>
              <span className="muted">{formatDate(info.due)}</span>
            </div>
            <p className="muted small">
              {r.frequency === 'mensual' ? `Cada mes, día ${r.day}` : `Cada año, ${r.day} de ${monthLong(r.month ?? 1).toLowerCase()}`}
              {' · '}{METHOD_LABEL[r.method]} · {accountMap.get(r.accountId)?.name ?? '¿cuenta?'}
              {cat ? ` · ${cat.name}` : ''}
            </p>
            <div className="chips">
              <button className="btn primary small" onClick={() => setPaying({ r, info })}><Ico as={Check} size={16} /> Marcar como pagado</button>
              <button className="link" onClick={() => skip(r, info)}>Saltar</button>
              <button className="link" onClick={() => setEditing(r)}>Editar</button>
            </div>
          </section>
        );
      })}

      {paused.length > 0 && (
        <details className="card">
          <summary>Pausados ({paused.length})</summary>
          {paused.map((r) => (
            <div key={r.id} className="goal-head small paused-row">
              <span>{r.name} · {formatMoney(r.amount)}</span>
              <button className="link" onClick={() => setEditing(r)}>Editar</button>
            </div>
          ))}
        </details>
      )}

      <p className="muted small center">
        ¿Registraste el pago desde <Link to="/registrar">Registrar</Link>? Usa <b>Saltar</b> para que no vuelva a avisarte esa cuota.
      </p>

      {editing && <RecurringForm recurring={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {paying && <PaySheet r={paying.r} due={paying.info.due} onClose={() => setPaying(null)} onPaid={() => flash('Pago registrado.')} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/** Confirma el pago de una cuota: crea el gasto y avanza a la siguiente. */
function PaySheet({ r, due, onClose, onPaid }: { r: Recurring; due: string; onClose: () => void; onPaid: () => void }) {
  const accounts = useAccounts();
  const [amount, setAmount] = useState<number | null>(r.amount);
  const [date, setDate] = useState(todayISO());
  const [accountId, setAccountId] = useState(r.accountId);
  const [error, setError] = useState('');
  if (!accounts) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || amount <= 0) return setError('Indica el monto pagado.');
    if (!accounts.some((a) => a.id === accountId)) return setError('Elige la cuenta.');
    const now = Date.now();
    const tx: Transaction = {
      id: newId(), date, amount, type: 'gasto', accountId,
      categoryId: r.categoryId, subcategoryId: r.subcategoryId, method: r.method,
      counterparty: r.counterparty || r.name, note: r.counterparty ? r.name : '',
      recurringId: r.id, recurringDue: due, createdAt: now, updatedAt: now,
    };
    await db.transaction('rw', db.transactions, db.recurring, async () => {
      await db.transactions.add(tx);
      await db.recurring.update(r.id, { lastPaidDate: due });
    });
    onPaid();
    onClose();
  };

  return (
    <Sheet title={`Pagar: ${r.name}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="muted small">Cuota que vence el {formatDate(due)}. Se registrará como gasto.</p>
        <div className="row2">
          <Field label="Monto pagado" hint={amount !== r.amount ? 'Cambia el monto si esta vez fue distinto (ej. luz).' : undefined}>
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Fecha de pago">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>
        <Field label={`Cuenta (${METHOD_LABEL[r.method]})`}>
          <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} />
        </Field>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary">Registrar pago</button>
        </div>
      </form>
    </Sheet>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Crear o editar una plantilla de pago recurrente. */
export function RecurringForm({ recurring, onClose }: { recurring?: Recurring; onClose: () => void }) {
  const settings = useSettings();
  const accounts = useAccounts();
  const categories = useCategories();
  const today = todayISO();
  const [name, setName] = useState(recurring?.name ?? '');
  const [amount, setAmount] = useState<number | null>(recurring?.amount ?? null);
  const [frequency, setFrequency] = useState<Recurring['frequency']>(recurring?.frequency ?? 'mensual');
  const [day, setDay] = useState(String(recurring?.day ?? Number(today.slice(8, 10))));
  const [month, setMonth] = useState(recurring?.month ?? Number(today.slice(5, 7)));
  const [categoryId, setCategoryId] = useState(recurring?.categoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(recurring?.subcategoryId ?? '');
  const [method, setMethod] = useState<PaymentMethod>(recurring?.method ?? 'transferencia');
  const [accountId, setAccountId] = useState(recurring?.accountId ?? '');
  const [counterparty, setCounterparty] = useState(recurring?.counterparty ?? '');
  const [startDate, setStartDate] = useState(recurring?.startDate ?? today);
  const [active, setActive] = useState(recurring?.active ?? true);
  const [error, setError] = useState('');
  if (!settings || !accounts || !categories) return null;

  const accountFor = (m: PaymentMethod, list: Account[]) => accountForMethod(m, settings, list) ?? '';
  const effectiveAccount = accountId || accountFor(method, accounts);
  const mains = categories.filter((c) => c.kind === 'gasto' && !c.parentId && (!c.archived || c.id === categoryId));
  const subs = categories.filter((c) => c.parentId === categoryId && (!c.archived || c.id === subcategoryId));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = Number(day);
    if (!name.trim()) return setError('Ponle un nombre (ej. Alquiler).');
    if (!amount || amount <= 0) return setError('Indica el monto.');
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError('El día de pago debe estar entre 1 y 31.');
    // 2024 es bisiesto: febrero admite hasta el 29 (en años normales vence el 28).
    if (frequency === 'anual' && d > daysInMonth(2024, month)) return setError(`El mes de ${monthLong(month)} no tiene día ${d}.`);
    if (!categoryId) return setError('Elige una categoría.');
    if (!effectiveAccount) return setError('Elige la cuenta de la que sale el pago.');
    const r: Recurring = {
      id: recurring?.id ?? newId(),
      name: name.trim(), amount, categoryId, subcategoryId: subcategoryId || undefined,
      accountId: effectiveAccount, method, counterparty: counterparty.trim(),
      frequency, day: d, month: frequency === 'anual' ? month : undefined,
      startDate,
      // Si cambia la frecuencia o el día, se conserva la última cuota atendida: la siguiente se recalcula.
      lastPaidDate: recurring?.lastPaidDate,
      active, createdAt: recurring?.createdAt ?? Date.now(),
    };
    await db.recurring.put(r);
    onClose();
  };

  const remove = async () => {
    if (recurring && confirm(`¿Eliminar "${recurring.name}"? Los pagos ya registrados se conservan.`)) {
      await db.recurring.delete(recurring.id);
      onClose();
    }
  };

  return (
    <Sheet title={recurring ? 'Editar pago recurrente' : 'Nuevo pago recurrente'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Nombre">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Alquiler, Mensualidad de bowling" autoFocus={!recurring} />
        </Field>
        <Field label="Monto">
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Frecuencia" group>
          <Segmented<Recurring['frequency']> value={frequency} onChange={setFrequency} options={[
            { value: 'mensual', label: 'Mensual' },
            { value: 'anual', label: 'Anual' },
          ]} />
        </Field>
        <div className="row2">
          <Field label="Día de pago" hint={frequency === 'mensual' && Number(day) > 28 ? 'En meses más cortos vence el último día.' : undefined}>
            <input type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          {frequency === 'anual' && (
            <Field label="Mes">
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {MONTHS.map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}
              </select>
            </Field>
          )}
        </div>
        <div className="row2">
          <Field label="Categoría">
            <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setSubcategoryId(''); }}>
              <option value="" disabled>Elegir…</option>
              {mains.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Subcategoría">
            <select value={subcategoryId} onChange={(e) => setSubcategoryId(e.target.value)} disabled={subs.length === 0}>
              <option value="">{subs.length ? '(ninguna)' : '—'}</option>
              {subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="row2">
          <Field label="Método de pago">
            <select value={method} onChange={(e) => {
              const m = e.target.value as PaymentMethod;
              setMethod(m);
              const auto = accountFor(m, accounts);
              if (auto) setAccountId(auto);
            }}>
              {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </select>
          </Field>
          <Field label="Cuenta">
            <AccountSelect accounts={accounts} value={effectiveAccount} onChange={setAccountId} />
          </Field>
        </div>
        <Field label="A quién se paga (opcional)">
          <input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Ej. Academia Strike, Sr. Ramírez" />
        </Field>
        <Field label="Desde" hint="La primera cuota es la que vence en esta fecha o después.">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </Field>
        {recurring && (
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Activo (desmarca para pausarlo)
          </label>
        )}
        {recurring && <p className="muted small">Próxima cuota: {formatDate(dueInfo({ ...recurring, day: Number(day) || recurring.day, frequency, month, startDate }, today).due)}</p>}
        {error && <p className="error">{error}</p>}
        <div className="actions">
          {recurring
            ? <button type="button" className="btn danger" onClick={remove}>Eliminar</button>
            : <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>}
          <button type="submit" className="btn primary">Guardar</button>
        </div>
      </form>
    </Sheet>
  );
}
