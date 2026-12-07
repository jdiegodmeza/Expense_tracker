import type { Transaction } from '../db/types';

/** Normaliza un nombre de comercio/persona para comparar ("Tottus  S.A." => "tottus sa"). */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Busca movimientos que parezcan duplicados: mismo monto, fecha y comercio. */
export function findDuplicates(
  candidate: Pick<Transaction, 'amount' | 'date' | 'counterparty' | 'type'> & { id?: string },
  existing: Transaction[],
): Transaction[] {
  const name = normalizeName(candidate.counterparty);
  return existing.filter(
    (t) =>
      t.id !== candidate.id &&
      t.type === candidate.type &&
      t.amount === candidate.amount &&
      t.date === candidate.date &&
      normalizeName(t.counterparty) === name,
  );
}
