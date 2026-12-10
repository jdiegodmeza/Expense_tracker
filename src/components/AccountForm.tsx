import { useState } from 'react';
import { ACCOUNT_KIND_LABEL, type Account, type AccountKind } from '../db/types';
import { todayISO } from '../domain/dates';
import { Field, MoneyInput } from './ui';

export type AccountDraft = Omit<Account, 'id' | 'order' | 'archived'>;

export function emptyAccount(): AccountDraft {
  return { name: '', institution: '', kind: 'ahorros', isSavings: false, initialBalance: 0, initialDate: todayISO() };
}

/** Formulario de cuenta. No pide números de cuenta ni de tarjeta. */
export function AccountForm({ initial, onSave, onCancel, saveLabel = 'Guardar' }: {
  initial: AccountDraft;
  onSave: (a: AccountDraft) => void;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const [a, setA] = useState<AccountDraft>(initial);
  const [error, setError] = useState('');
  const set = <K extends keyof AccountDraft>(k: K, v: AccountDraft[K]) => setA((p) => ({ ...p, [k]: v }));
  const isCard = a.kind === 'credito';
  const dayInput = (k: 'closingDay' | 'dueDay') => (
    <input type="number" inputMode="numeric" min={1} max={31} value={a[k] ?? ''}
      onChange={(e) => set(k, e.target.value ? Number(e.target.value) : undefined)} />
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!a.name.trim()) return setError('Ponle un nombre a la cuenta.');
    if (!a.initialDate) return setError('Indica la fecha del saldo inicial.');
    if (isCard) {
      if (!a.creditLimit || a.creditLimit <= 0) return setError('Indica la línea de crédito de la tarjeta.');
      const ok = (d?: number) => d && Number.isInteger(d) && d >= 1 && d <= 31;
      if (!ok(a.closingDay)) return setError('El día de cierre debe estar entre 1 y 31.');
      if (!ok(a.dueDay)) return setError('El último día de pago debe estar entre 1 y 31.');
      return onSave({ ...a, isSavings: false, name: a.name.trim(), institution: a.institution.trim() });
    }
    // Si dejó de ser tarjeta, se quitan los datos de tarjeta.
    onSave({ ...a, creditLimit: undefined, closingDay: undefined, dueDay: undefined, name: a.name.trim(), institution: a.institution.trim() });
  };

  return (
    <form onSubmit={submit} className="form">
      <Field label="Nombre">
        <input value={a.name} onChange={(e) => set('name', e.target.value)} placeholder={isCard ? 'Ej. "Visa BCP"' : 'Ej. "BCP Sueldo"'} />
      </Field>
      <Field label="Banco o entidad">
        <input value={a.institution} onChange={(e) => set('institution', e.target.value)} placeholder="Ej. BCP, Interbank, BBVA" />
      </Field>
      <Field label="Tipo">
        <select value={a.kind} onChange={(e) => set('kind', e.target.value as AccountKind)}>
          {Object.entries(ACCOUNT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      {isCard ? (
        <>
          <Field label="Línea de crédito">
            <MoneyInput value={a.creditLimit ?? null} onChange={(c) => set('creditLimit', c ?? undefined)} />
          </Field>
          <div className="row2">
            <Field label="Día de cierre" hint="Fecha de corte del estado de cuenta.">{dayInput('closingDay')}</Field>
            <Field label="Último día de pago" hint="Del mes siguiente al cierre.">{dayInput('dueDay')}</Field>
          </div>
          <div className="row2">
            <Field label="Deuda actual" hint="Lo que debes hoy (0 si no debes nada).">
              <MoneyInput value={-a.initialBalance} onChange={(c) => set('initialBalance', -(c ?? 0))} />
            </Field>
            <Field label="Fecha">
              <input type="date" value={a.initialDate} onChange={(e) => set('initialDate', e.target.value)} />
            </Field>
          </div>
          <p className="muted small">No se pide el número de la tarjeta. La deuda inicial se toma como ya facturada.</p>
        </>
      ) : (
        <>
          <label className="check">
            <input type="checkbox" checked={a.isSavings} onChange={(e) => set('isSavings', e.target.checked)} />
            <span>Es cuenta de ahorro <small>(su saldo cuenta como "ahorrado")</small></span>
          </label>
          <div className="row2">
            <Field label="Saldo inicial">
              <MoneyInput value={a.initialBalance} onChange={(c) => set('initialBalance', c ?? 0)} allowNegative />
            </Field>
            <Field label="Fecha del saldo">
              <input type="date" value={a.initialDate} onChange={(e) => set('initialDate', e.target.value)} />
            </Field>
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button>}
        <button type="submit" className="btn primary">{saveLabel}</button>
      </div>
    </form>
  );
}
