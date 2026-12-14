import { describe, expect, it } from 'vitest';
import type { Account, Category, Settings, Transaction } from '../db/types';
import { batchDuplicates, draftFromReading, draftProblem } from './batch';

const acc = (id: string, kind: Account['kind']): Account => ({
  id, name: id, institution: '', kind, isSavings: false, initialBalance: 0, initialDate: '2026-01-01', archived: false, order: 0,
});
const accounts = [acc('bcp', 'ahorros'), acc('visa', 'credito'), acc('cash', 'efectivo')];
const settings = { lastMethod: 'yape', debitAccountId: 'bcp', yapeAccountId: 'bcp', merchantAliases: { 'hipermercados tottus': 'Tottus' } } as unknown as Settings;
const cat = (id: string, archived = false): Category => ({ id, name: id, kind: 'gasto', parentId: null, icon: '', archived, order: 0 });
const categories = [cat('comida'), cat('transporte'), cat('vieja', true)];
let n = 0;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, date: '2026-12-01', amount: 1000, type: 'gasto', accountId: 'bcp', counterparty: '', note: '',
  createdAt: n, updatedAt: n, ...p,
});
const ctx = (transactions: Transaction[] = []) => ({ settings, accounts, transactions, categories });

describe('fotos en lote', () => {
  it('arma el borrador: cuenta por método, nombre aprendido y categoría sugerida', () => {
    const txs = [tx({ counterparty: 'Tottus', categoryId: 'comida', date: '2026-11-01' })];
    const d = draftFromReading({ amount: 4590, date: '2026-12-10', counterparty: 'HIPERMERCADOS TOTTUS', method: 'credito', type: 'gasto' }, ctx(txs));
    expect(d).toMatchObject({ amount: 4590, counterparty: 'Tottus', ocrCounterparty: 'HIPERMERCADOS TOTTUS', accountId: 'visa', categoryId: 'comida' });
    expect(draftProblem(d)).toBe('');
  });

  it('sin método usa el último; sin monto ni categoría avisa qué falta', () => {
    const d = draftFromReading({ counterparty: 'Nuevo' }, ctx());
    expect(d.method).toBe('yape');
    expect(d.accountId).toBe('bcp');
    expect(draftProblem(d)).toBe('Falta el monto');
    expect(draftProblem({ ...d, amount: 500 })).toBe('Elige la categoría');
  });

  it('no sugiere una categoría archivada', () => {
    const d = draftFromReading({ amount: 100, counterparty: 'Uber' }, ctx([tx({ counterparty: 'Uber', categoryId: 'vieja' })]));
    expect(d.categoryId).toBe('');
  });

  it('marca duplicados contra lo guardado y dentro de la misma lista', () => {
    const base = draftFromReading({ amount: 1300, date: '2026-12-10', counterparty: 'Luis Paz' }, ctx());
    const other = { ...base, amount: 2000 };
    const saved = [tx({ amount: 2000, date: '2026-12-10', counterparty: 'luis paz' })];
    expect([...batchDuplicates([base, other, base, null], saved)]).toEqual([1, 2]);
  });
});
