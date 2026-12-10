import { useMemo, useState } from 'react';
import { AccountForm, emptyAccount, type AccountDraft } from '../../components/AccountForm';
import { AdjustBalance } from '../../components/AdjustBalance';
import { Money, PageHeader, Sheet } from '../../components/ui';
import { db, newId } from '../../db/db';
import { ACCOUNT_KIND_LABEL, type Account } from '../../db/types';
import { computeTotals } from '../../domain/balances';
import { formatDate } from '../../domain/dates';
import { useAccounts, useTransactions } from '../../hooks';
import { BackLink } from './BackLink';

/** Ajustes > Cuentas: agregar, editar/renombrar, archivar, reordenar y ajustar saldo. */
export function AccountsSettings() {
  const accounts = useAccounts(true);
  const txs = useTransactions();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const totals = useMemo(() => (accounts && txs ? computeTotals(accounts, txs) : null), [accounts, txs]);
  if (!accounts || !totals) return null;

  const save = async (d: AccountDraft) => {
    if (editing && editing !== 'new') await db.accounts.update(editing.id, d);
    else await db.accounts.add({ ...d, id: newId(), archived: false, order: accounts.length });
    setEditing(null);
  };

  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= accounts.length) return;
    await db.transaction('rw', db.accounts, async () => {
      await db.accounts.update(accounts[i].id, { order: j });
      await db.accounts.update(accounts[j].id, { order: i });
    });
  };

  const normalize = async () => {
    // Asegura órdenes 0..n-1 (por si hubo huecos).
    await Promise.all(accounts.map((a, i) => (a.order !== i ? db.accounts.update(a.id, { order: i }) : null)));
  };

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="Cuentas" right={<button className="btn small primary" onClick={() => setEditing('new')}>+ Nueva</button>} />
      <ul className="list card">
        {accounts.map((a, i) => (
          <li key={a.id} className={a.archived ? 'archived' : ''}>
            <div className="grow">
              <strong>{a.name}</strong>{a.isSavings && <span className="tag">Ahorro</span>}{a.archived && <span className="tag gray">Archivada</span>}
              <small className="muted block">
                {a.institution !== '—' && `${a.institution} · `}{ACCOUNT_KIND_LABEL[a.kind]} · inicial <Money cents={a.initialBalance} /> al {formatDate(a.initialDate)}
              </small>
              <div className="row-actions">
                <button className="link small" onClick={() => setEditing(a)}>Editar</button>
                {!a.archived && <button className="link small" onClick={() => setAdjusting(a)}>Ajustar saldo</button>}
                <button className="link small" onClick={() => db.accounts.update(a.id, { archived: !a.archived })}>
                  {a.archived ? 'Desarchivar' : 'Archivar'}
                </button>
                <button className="link small" onClick={async () => { await normalize(); await move(i, -1); }} disabled={i === 0}>↑</button>
                <button className="link small" onClick={async () => { await normalize(); await move(i, 1); }} disabled={i === accounts.length - 1}>↓</button>
              </div>
            </div>
            <Money cents={totals.byAccount.get(a.id) ?? 0} />
          </li>
        ))}
      </ul>
      <p className="muted small">Archivar oculta la cuenta en Inicio y en los formularios, pero conserva su historial.</p>

      {editing && (
        <Sheet title={editing === 'new' ? 'Nueva cuenta' : 'Editar cuenta'} onClose={() => setEditing(null)}>
          <AccountForm initial={editing === 'new' ? emptyAccount() : editing} onSave={save} onCancel={() => setEditing(null)} />
        </Sheet>
      )}
      {adjusting && (
        <AdjustBalance account={adjusting} current={totals.byAccount.get(adjusting.id) ?? 0} onClose={() => setAdjusting(null)} />
      )}
    </div>
  );
}
