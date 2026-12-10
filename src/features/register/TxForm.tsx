import { ArrowRightLeft, Banknote, Camera, CreditCard, Smartphone, WalletCards, type LucideIcon } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { isCreditCard } from '../../domain/credit';
import { lastPaidAfterUndo } from '../../domain/recurring';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Field, MoneyInput, PageHeader, Segmented } from '../../components/ui';
import { db, newId } from '../../db/db';
import { METHOD_LABEL, type Account, type PaymentMethod, type Settings, type Transaction, type TxType } from '../../db/types';
import { TRANSFER_KIND_LABEL, transferKind } from '../../domain/balances';
import { formatDate, todayISO } from '../../domain/dates';
import { findDuplicates, normalizeName } from '../../domain/duplicates';
import { formatMoney } from '../../domain/money';
import { useAccountMap, useAccounts, useCategories, useSettings, useTransactions } from '../../hooks';
import { AccountSelect } from '../onboarding/Onboarding';

const METHOD_ICON: Record<PaymentMethod, LucideIcon> = { debito: CreditCard, credito: WalletCards, transferencia: ArrowRightLeft, yape: Smartphone, efectivo: Banknote };

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24, 36];

/** Datos que otras pantallas (OCR, deseos, recurrentes) pueden pasar para prellenar el formulario. */
export type TxPrefill = Partial<Pick<Transaction,
  'type' | 'amount' | 'date' | 'time' | 'counterparty' | 'note' | 'categoryId' | 'subcategoryId' | 'method' | 'accountId' | 'toAccountId'>> & {
  /** Viene de leer una foto (muestra el aviso de revisar los datos). */
  fromPhoto?: boolean;
  /** Nombre tal como lo leyó el OCR, para aprender si el usuario lo corrige. */
  ocrCounterparty?: string;
  /** Deseo que se está comprando: al guardar, queda como comprado. */
  wishId?: string;
};

/** Cuenta que corresponde a un método de pago según la configuración. */
export function accountForMethod(method: PaymentMethod, s: Settings, accounts: Account[]): string | undefined {
  const exists = (id?: string) => (id && accounts.some((a) => a.id === id) ? id : undefined);
  switch (method) {
    case 'debito': return exists(s.debitAccountId);
    case 'credito': return exists(s.creditAccountId) ?? accounts.find((a) => a.kind === 'credito' && !a.archived)?.id;
    case 'yape': return exists(s.yapeAccountId);
    case 'efectivo': return accounts.find((a) => a.kind === 'efectivo')?.id;
    case 'transferencia': return exists(s.lastTransferAccountId) ?? exists(s.salaryAccountId);
  }
}

interface Draft {
  type: Exclude<TxType, 'ajuste'>;
  amount: number | null;
  date: string;
  time?: string;
  method: PaymentMethod;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  subcategoryId: string;
  counterparty: string;
  note: string;
  installments: number; // 1 = sin cuotas (solo compras con tarjeta de crédito)
}

export function TxForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = (location.state as { prefill?: TxPrefill } | null)?.prefill;

  const settings = useSettings();
  const accounts = useAccounts();
  const accountMap = useAccountMap();
  const categories = useCategories();
  const allTxs = useTransactions();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const editing = Boolean(id);

  // Inicializar el borrador: desde el movimiento a editar, desde un prellenado o con valores por defecto.
  useEffect(() => {
    if (!settings || !accounts || draft) return;
    (async () => {
      if (id) {
        const tx = await db.transactions.get(id);
        if (!tx) return navigate('/historial', { replace: true });
        if (tx.type === 'ajuste') return navigate('/historial', { replace: true });
        setDraft({
          type: tx.type, amount: tx.amount, date: tx.date, time: tx.time,
          method: tx.method ?? 'transferencia', accountId: tx.accountId, toAccountId: tx.toAccountId ?? '',
          categoryId: tx.categoryId ?? '', subcategoryId: tx.subcategoryId ?? '',
          counterparty: tx.counterparty, note: tx.note, installments: tx.installments ?? 1,
        });
      } else {
        setDraft(defaultDraft(settings, accounts, prefill));
      }
    })();
  }, [settings, accounts, id, draft, navigate, prefill]);

  const counterpartyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of allTxs ?? []) if (t.counterparty) set.add(t.counterparty);
    return [...set].slice(0, 200);
  }, [allTxs]);

  // Si ya registré antes a este comercio/persona, sugerir su última categoría.
  const suggestCategory = (name: string) => {
    if (!draft || draft.type === 'transferencia' || draft.categoryId || !name.trim()) return;
    const n = normalizeName(name);
    const prev = allTxs?.find((t) => t.type === draft.type && t.categoryId && normalizeName(t.counterparty) === n);
    if (prev) setDraft((d) => (d && !d.categoryId ? { ...d, categoryId: prev.categoryId!, subcategoryId: prev.subcategoryId ?? '' } : d));
  };

  // Con datos prellenados (foto), sugerir la categoría una sola vez al cargar.
  const suggested = useRef(false);
  useEffect(() => {
    if (suggested.current || !prefill || !draft || !allTxs) return;
    suggested.current = true;
    suggestCategory(draft.counterparty);
  });

  if (!draft || !settings || !accounts || !categories) return null;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const kind = draft.type === 'ingreso' ? 'ingreso' : 'gasto';
  const mains = categories.filter((c) => c.kind === kind && !c.parentId && (!c.archived || c.id === draft.categoryId));
  const subs = categories.filter((c) => c.parentId === draft.categoryId && (!c.archived || c.id === draft.subcategoryId));

  const changeMethod = (m: PaymentMethod) => {
    const acc = accountForMethod(m, settings, accounts);
    setDraft((d) => (d ? { ...d, method: m, accountId: acc ?? d.accountId } : d));
  };

  const changeType = (t: Draft['type']) => {
    setDraft((d) => {
      if (!d) return d;
      const sameKind = (t === 'ingreso') === (d.type === 'ingreso');
      return {
        ...d, type: t,
        categoryId: sameKind ? d.categoryId : '', subcategoryId: sameKind ? d.subcategoryId : '',
        method: t === 'transferencia' ? 'transferencia' : d.method,
      };
    });
  };

  const save = async (another: boolean) => {
    setError('');
    if (!draft.amount || draft.amount <= 0) return setError('Ingresa un monto mayor a cero.');
    if (!draft.date) return setError('Indica la fecha.');
    if (!draft.accountId) return setError('Elige la cuenta.');
    if (draft.type === 'transferencia') {
      if (!draft.toAccountId) return setError('Elige la cuenta de destino.');
      if (draft.toAccountId === draft.accountId) return setError('El origen y el destino deben ser distintos.');
    } else if (!draft.categoryId) return setError('Elige una categoría.');

    const dups = findDuplicates(
      { id, amount: draft.amount, date: draft.date, counterparty: draft.counterparty, type: draft.type },
      allTxs ?? [],
    );
    if (dups.length > 0 && !confirm(
      `Parece duplicado: ya existe un movimiento de ${formatMoney(draft.amount)} el ${formatDate(draft.date)}` +
      `${draft.counterparty ? ` en "${draft.counterparty}"` : ''}. ¿Guardar de todas formas?`,
    )) return;

    const now = Date.now();
    const isTransfer = draft.type === 'transferencia';
    const tx: Transaction = {
      id: id ?? newId(),
      date: draft.date,
      time: draft.time || undefined,
      amount: draft.amount,
      type: draft.type,
      accountId: draft.accountId,
      toAccountId: isTransfer ? draft.toAccountId : undefined,
      categoryId: isTransfer ? undefined : draft.categoryId,
      subcategoryId: isTransfer ? undefined : draft.subcategoryId || undefined,
      method: draft.method,
      installments: draft.type === 'gasto' && isCreditCard(accountMap.get(draft.accountId)) && draft.installments > 1
        ? draft.installments : undefined,
      counterparty: draft.counterparty.trim(),
      note: draft.note.trim(),
      createdAt: now,
      updatedAt: now,
    };
    if (id) {
      const old = await db.transactions.get(id);
      tx.createdAt = old?.createdAt ?? now;
      tx.recurringId = old?.recurringId;
      tx.recurringDue = old?.recurringDue;
      tx.wishId = old?.wishId;
    }
    if (!id && prefill?.wishId) tx.wishId = prefill.wishId;
    await db.transactions.put(tx);
    // Compra de un deseo: cerrar el deseo y su meta (si tenía una).
    if (!id && prefill?.wishId) {
      const wish = await db.wishes.get(prefill.wishId);
      if (wish) {
        await db.wishes.update(wish.id, { status: 'comprado', txId: tx.id });
        if (wish.goalId) await db.goals.update(wish.goalId, { closed: true });
      }
    }
    // Si el nombre vino del OCR y el usuario lo corrigió, recordarlo para la próxima vez.
    const ocrName = prefill?.ocrCounterparty;
    const aliases = { ...(settings.merchantAliases ?? {}) };
    if (!editing && ocrName && tx.counterparty && normalizeName(ocrName) !== normalizeName(tx.counterparty)) {
      aliases[normalizeName(ocrName)] = tx.counterparty;
    }
    // Recordar el último método (y la cuenta usada para transferencias) como valor por defecto.
    await db.settings.update('app', {
      lastMethod: draft.method,
      merchantAliases: aliases,
      ...(draft.method === 'transferencia' ? { lastTransferAccountId: draft.accountId } : {}),
    });

    if (editing) navigate(-1);
    else if (another) {
      setDraft({ ...defaultDraft({ ...settings, lastMethod: draft.method }, accounts), type: draft.type, date: draft.date });
      setToast('Guardado');
      setTimeout(() => setToast(''), 1800);
    } else navigate('/');
  };

  const remove = async () => {
    if (id && confirm('¿Eliminar este movimiento?')) {
      const tx = await db.transactions.get(id);
      await db.transactions.delete(id);
      // Si era la compra de un deseo, el deseo vuelve a estar pendiente.
      if (tx?.wishId) await db.wishes.update(tx.wishId, { status: 'pendiente', txId: undefined });
      // Si era el pago de una cuota recurrente (y es la última pagada), la cuota vuelve a quedar pendiente.
      if (tx?.recurringId && tx.recurringDue) {
        const r = await db.recurring.get(tx.recurringId);
        if (r && r.lastPaidDate === tx.recurringDue) {
          await db.recurring.update(r.id, { lastPaidDate: lastPaidAfterUndo(r, tx.recurringDue) });
        }
      }
      navigate(-1);
    }
  };

  const tk = draft.type === 'transferencia' && draft.toAccountId
    ? transferKind({ accountId: draft.accountId, toAccountId: draft.toAccountId }, accountMap) : null;

  return (
    <div className="page">
      <PageHeader title={editing ? 'Editar movimiento' : 'Registrar'} right={!editing && (
        <button className="btn small ghost" onClick={() => navigate('/registrar/foto')} title="Desde captura o foto"><Ico as={Camera} size={16} /> Desde foto</button>
      )} />
      {prefill?.fromPhoto && !editing && <p className="notice">Revisa y corrige los datos detectados antes de guardar.</p>}
      {prefill?.wishId && !editing && <p className="notice">Registra el gasto con el precio real. Al guardar, el deseo se marcará como comprado{' '}y su meta (si tiene) se cerrará.</p>}

      <form className="form" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <Segmented value={draft.type} onChange={changeType} options={[
          { value: 'gasto', label: 'Gasto' },
          { value: 'ingreso', label: 'Ingreso' },
          { value: 'transferencia', label: 'Transferencia' },
        ]} />

        <Field label="Monto">
          <MoneyInput value={draft.amount} onChange={(v) => set('amount', v)} autoFocus={!editing && !prefill} />
        </Field>

        <div className="row2">
          <Field label="Fecha">
            <input type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="Hora (opcional)">
            <input type="time" value={draft.time ?? ''} onChange={(e) => set('time', e.target.value)} />
          </Field>
        </div>

        {draft.type !== 'transferencia' ? (
          <>
            <Field label="Método de pago" group>
              <div className="chips">
                {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
                  <button key={m} type="button" className={`chip ${draft.method === m ? 'active' : ''}`} onClick={() => changeMethod(m)}>
                    <Ico as={METHOD_ICON[m]} size={16} /> {METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Cuenta">
              <AccountSelect accounts={accounts} value={draft.accountId} onChange={(v) => set('accountId', v)} />
            </Field>
            {draft.type === 'gasto' && isCreditCard(accountMap.get(draft.accountId)) && (
              <>
                <Field label="Cuotas">
                  <select value={draft.installments} onChange={(e) => set('installments', Number(e.target.value))}>
                    {INSTALLMENT_OPTIONS.map((n) => (
                      <option key={n} value={n}>{n === 1 ? 'Sin cuotas (1 pago)' : `${n} cuotas${draft.amount ? ` de ${formatMoney(Math.floor(draft.amount / n))}` : ''}`}</option>
                    ))}
                  </select>
                </Field>
                <p className="notice small">Compra con tarjeta de crédito: usa tu línea ahora y cuenta como gasto en tu resumen cuando pagues la tarjeta.</p>
              </>
            )}
            <div className="row2">
              <Field label="Categoría">
                <select value={draft.categoryId} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value, subcategoryId: '' })}>
                  <option value="" disabled>Elegir…</option>
                  {mains.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Subcategoría">
                <select value={draft.subcategoryId} onChange={(e) => set('subcategoryId', e.target.value)} disabled={subs.length === 0}>
                  <option value="">{subs.length ? '(ninguna)' : '—'}</option>
                  {subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            </div>
          </>
        ) : (
          <>
            <div className="row2">
              <Field label="Desde">
                <AccountSelect accounts={accounts} value={draft.accountId} onChange={(v) => set('accountId', v)} />
              </Field>
              <Field label="Hacia">
                <AccountSelect accounts={accounts} value={draft.toAccountId} onChange={(v) => set('toAccountId', v)} />
              </Field>
            </div>
            {tk && <p className="notice">{TRANSFER_KIND_LABEL[tk]} · {tk === 'pago_tarjeta' ? 'cuenta como gasto en tu resumen (las compras con la tarjeta no se cuentan aparte).' : 'no cuenta como gasto ni ingreso.'}</p>}
          </>
        )}

        <Field label={draft.type === 'ingreso' ? 'De quién (persona o empresa)' : draft.type === 'gasto' ? 'Comercio o persona' : 'Referencia (opcional)'}>
          <input value={draft.counterparty} onChange={(e) => set('counterparty', e.target.value)} onBlur={(e) => suggestCategory(e.target.value)}
            list="counterparties" placeholder="Ej. Tottus" />
          <datalist id="counterparties">{counterpartyOptions.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Nota (opcional)">
          <input value={draft.note} onChange={(e) => set('note', e.target.value)} />
        </Field>

        {error && <p className="error">{error}</p>}
        <div className="actions">
          {editing ? (
            <>
              <button type="button" className="btn danger" onClick={remove}>Eliminar</button>
              <button type="submit" className="btn primary">Guardar cambios</button>
            </>
          ) : (
            <>
              <button type="button" className="btn ghost" onClick={() => save(true)}>Guardar y otro</button>
              <button type="submit" className="btn primary">Guardar</button>
            </>
          )}
        </div>
      </form>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function defaultDraft(s: Settings, accounts: Account[], p?: TxPrefill): Draft {
  const method = p?.method ?? s.lastMethod;
  const type = (p?.type && p.type !== 'ajuste' ? p.type : 'gasto') as Draft['type'];
  return {
    type,
    amount: p?.amount ?? null,
    date: p?.date ?? todayISO(),
    time: p?.time,
    method,
    accountId: p?.accountId ?? accountForMethod(method, s, accounts) ?? accounts[0]?.id ?? '',
    toAccountId: p?.toAccountId ?? '',
    installments: 1,
    categoryId: p?.categoryId ?? '',
    subcategoryId: p?.subcategoryId ?? '',
    counterparty: p?.counterparty ?? '',
    note: p?.note ?? '',
  };
}
