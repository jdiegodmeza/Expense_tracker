import { Trash2 } from 'lucide-react';
import { CatIcon, TxKindIcon } from '../../components/Icon';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PeriodSwitcher } from '../../components/PeriodSwitcher';
import { Empty, Money, PageHeader } from '../../components/ui';
import { GastosTabs } from '../analytics/parts';
import { db } from '../../db/db';
import { METHOD_LABEL, TYPE_LABEL, type PaymentMethod, type Transaction, type TxType } from '../../db/types';
import { TRANSFER_KIND_LABEL, transferKind } from '../../domain/balances';
import { formatDayHeader } from '../../domain/dates';
import { normalizeName } from '../../domain/duplicates';
import { inPeriod } from '../../domain/summary';
import { useAccountMap, useAccounts, useCategories, useCategoryMap, usePeriod, useTransactions } from '../../hooks';

interface Filters {
  allPeriods: boolean;
  type: '' | TxType;
  accountId: string;
  categoryId: string;
  method: '' | PaymentMethod;
  text: string;
}

const EMPTY: Filters = { allPeriods: false, type: '', accountId: '', categoryId: '', method: '', text: '' };

export function History() {
  const txs = useTransactions();
  const accounts = useAccounts(true);
  const accountMap = useAccountMap();
  const categories = useCategories();
  const categoryMap = useCategoryMap();
  const { period } = usePeriod();
  const navigate = useNavigate();
  // Aviso de otra pantalla (ej. "Se guardaron 5 movimientos" al registrar varias fotos).
  const location = useLocation();
  const [toast, setToast] = useState((location.state as { toast?: string } | null)?.toast ?? '');
  useEffect(() => {
    if (!toast) return;
    navigate(location.pathname, { replace: true, state: null }); // que no reaparezca al volver
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [f, setF] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));

  const filtered = useMemo(() => {
    if (!txs || !period) return [];
    const q = normalizeName(f.text);
    return txs.filter((t) => {
      if (!f.allPeriods && !inPeriod(t, period)) return false;
      if (f.type && t.type !== f.type) return false;
      if (f.accountId && t.accountId !== f.accountId && t.toAccountId !== f.accountId) return false;
      if (f.categoryId && t.categoryId !== f.categoryId) return false;
      if (f.method && t.method !== f.method) return false;
      if (q) {
        const cat = t.categoryId ? categoryMap.get(t.categoryId)?.name ?? '' : '';
        const sub = t.subcategoryId ? categoryMap.get(t.subcategoryId)?.name ?? '' : '';
        const hay = normalizeName(`${t.counterparty} ${t.note} ${cat} ${sub}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [txs, period, f, categoryMap]);

  // Agrupar por fecha
  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of filtered) {
      if (!m.has(t.date)) m.set(t.date, []);
      m.get(t.date)!.push(t);
    }
    return [...m.entries()];
  }, [filtered]);

  const totals = useMemo(() => {
    let inc = 0, exp = 0;
    for (const t of filtered) {
      if (t.type === 'ingreso') inc += t.amount;
      if (t.type === 'gasto') exp += t.amount;
    }
    return { inc, exp };
  }, [filtered]);

  if (!txs || !accounts || !categories) return null;
  const activeFilters = [f.type, f.accountId, f.categoryId, f.method].filter(Boolean).length;

  return (
    <div className="page medium">
      <PageHeader title="Gastos" right={
        <button className="btn small ghost" onClick={() => setShowFilters((s) => !s)}>
          Filtros{activeFilters ? ` (${activeFilters})` : ''}
        </button>
      } />
      <GastosTabs active="movimientos" />
      <input className="search" type="search" placeholder="Buscar comercio, nota o categoría" value={f.text}
        onChange={(e) => set('text', e.target.value)} />

      {showFilters && (
        <div className="card form filters">
          <label className="check">
            <input type="checkbox" checked={f.allPeriods} onChange={(e) => set('allPeriods', e.target.checked)} />
            <span>Todos los periodos</span>
          </label>
          <select value={f.type} onChange={(e) => set('type', e.target.value as Filters['type'])}>
            <option value="">Todos los tipos</option>
            {Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select value={f.accountId} onChange={(e) => set('accountId', e.target.value)}>
            <option value="">Todas las cuentas</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (archivada)' : ''}</option>)}
          </select>
          <select value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">Todas las categorías</option>
            {categories.filter((c) => !c.parentId).map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>
            ))}
          </select>
          <select value={f.method} onChange={(e) => set('method', e.target.value as Filters['method'])}>
            <option value="">Todos los métodos</option>
            {Object.entries(METHOD_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="btn ghost" onClick={() => setF({ ...EMPTY, text: f.text })}>Limpiar filtros</button>
        </div>
      )}

      {!f.allPeriods && <PeriodSwitcher />}

      <div className="history-totals">
        <span>{filtered.length} movimientos</span>
        <span>Ingresos <Money cents={totals.inc} className="pos" /></span>
        <span>Gastos <Money cents={totals.exp} className="neg" /></span>
      </div>

      {groups.length === 0 && <Empty>No hay movimientos con estos filtros.</Empty>}
      {groups.map(([date, items]) => (
        <section key={date} className="day-group">
          <h4>{formatDayHeader(date)}</h4>
          <ul className="list card">
            {items.map((t) => {
              const cat = t.categoryId ? categoryMap.get(t.categoryId) : undefined;
              const sub = t.subcategoryId ? categoryMap.get(t.subcategoryId) : undefined;
              const acc = accountMap.get(t.accountId);
              let title = t.counterparty || cat?.name || TYPE_LABEL[t.type];
              let detail = [sub?.name ?? cat?.name, acc?.name, t.method && METHOD_LABEL[t.method]].filter(Boolean).join(' · ');
              let icon: ReactNode = <CatIcon icon={cat?.icon} tone={t.type === 'ingreso' ? 'pos' : undefined} />;
              let amount = t.type === 'gasto' ? -t.amount : t.amount;
              if (t.type === 'transferencia') {
                icon = <TxKindIcon kind="transferencia" />;
                title = TRANSFER_KIND_LABEL[transferKind(t, accountMap)];
                detail = `${acc?.name ?? '?'} → ${accountMap.get(t.toAccountId ?? '')?.name ?? '?'}`;
                amount = t.amount;
              } else if (t.type === 'ajuste') {
                icon = <TxKindIcon kind="ajuste" />;
                title = 'Ajuste de saldo';
                detail = acc?.name ?? '';
              }
              const editable = t.type !== 'ajuste';
              return (
                <li key={t.id} className={editable ? 'clickable' : ''} onClick={() => editable && navigate(`/editar/${t.id}`)}>
                  {icon}
                  <div className="grow">
                    <strong>{title}</strong>
                    <small className="muted block">{detail}{t.note ? ` · ${t.note}` : ''}</small>
                  </div>
                  <Money cents={amount} className={t.type === 'transferencia' ? 'transfer' : amount > 0 ? 'pos' : ''} />
                  {t.type === 'ajuste' && <AdjustDelete id={t.id} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/** Los ajustes no se editan, pero se pueden eliminar. */
function AdjustDelete({ id }: { id: string }) {
  return (
    <button className="icon-btn" aria-label="Eliminar ajuste" onClick={async (e) => {
      e.stopPropagation();
      if (confirm('¿Eliminar este ajuste de saldo?')) {
        await db.transactions.delete(id);
      }
    }}><Trash2 size={18} aria-hidden="true" /></button>
  );
}
