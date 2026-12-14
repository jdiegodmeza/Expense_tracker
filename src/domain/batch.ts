import type { Account, Category, PaymentMethod, Settings, Transaction } from '../db/types';
import { todayISO } from './dates';
import { findDuplicates, normalizeName } from './duplicates';
import { accountForMethod } from './methods';
import type { OcrResult } from '../ocr/parse';

/**
 * Registro de varias fotos a la vez: cada imagen leída se convierte en un borrador
 * que el usuario revisa en una lista antes de guardar todo junto.
 */
export const BATCH_MAX = 20;

export interface BatchDraft {
  type: 'gasto' | 'ingreso';
  amount: number | null;
  date: string;
  time?: string;
  method: PaymentMethod;
  accountId: string;
  categoryId: string;
  subcategoryId: string;
  counterparty: string;
  note: string;
  /** Nombre tal como lo leyó el OCR, para aprender si el usuario lo corrige. */
  ocrCounterparty?: string;
}

export interface DraftContext {
  settings: Settings;
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
}

/** Borrador a partir de lo que encontró el lector, con los mismos valores por defecto que el formulario. */
export function draftFromReading(p: OcrResult, ctx: DraftContext): BatchDraft {
  const { settings, accounts, transactions, categories } = ctx;
  const type = p.type === 'ingreso' ? 'ingreso' : 'gasto';
  const method = p.method ?? settings.lastMethod;
  const learned = p.counterparty ? settings.merchantAliases?.[normalizeName(p.counterparty)] : undefined;
  const counterparty = learned ?? p.counterparty ?? '';
  const draft: BatchDraft = {
    type,
    amount: p.amount ?? null,
    date: p.date ?? todayISO(),
    time: p.time,
    method,
    accountId: accountForMethod(method, settings, accounts) ?? accounts.find((a) => !a.archived)?.id ?? '',
    categoryId: '',
    subcategoryId: '',
    counterparty,
    note: p.note ?? '',
    ocrCounterparty: p.counterparty,
  };
  return withSuggestedCategory(draft, transactions, categories);
}

/** Si ya registraste antes a ese comercio o persona, usa su última categoría (si sigue activa). */
export function withSuggestedCategory(d: BatchDraft, txs: Transaction[], categories: Category[]): BatchDraft {
  if (d.categoryId || !d.counterparty.trim()) return d;
  const n = normalizeName(d.counterparty);
  const prev = txs
    .filter((t) => t.type === d.type && t.categoryId && normalizeName(t.counterparty) === n)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0];
  const active = (id?: string) => (id && categories.some((c) => c.id === id && !c.archived) ? id : '');
  if (!prev || !active(prev.categoryId)) return d;
  return { ...d, categoryId: prev.categoryId!, subcategoryId: active(prev.subcategoryId) };
}

/** Qué le falta a un borrador para poder guardarse ('' = está listo). */
export function draftProblem(d: BatchDraft): string {
  if (!d.amount || d.amount <= 0) return 'Falta el monto';
  if (!d.date) return 'Falta la fecha';
  if (!d.accountId) return 'Falta la cuenta';
  if (!d.categoryId) return 'Elige la categoría';
  return '';
}

/**
 * Índices de los borradores que parecen duplicados: de un movimiento ya guardado,
 * o de otro borrador anterior de la misma lista (misma foto subida dos veces).
 */
export function batchDuplicates(drafts: (BatchDraft | null)[], existing: Transaction[]): Set<number> {
  const out = new Set<number>();
  const seen: Transaction[] = [];
  drafts.forEach((d, i) => {
    if (!d || !d.amount) return;
    const cand = { amount: d.amount, date: d.date, counterparty: d.counterparty, type: d.type };
    if (findDuplicates(cand, existing).length > 0 || findDuplicates(cand, seen).length > 0) out.add(i);
    seen.push({ ...cand, id: `lote-${i}`, accountId: '', note: '', createdAt: 0, updatedAt: 0 });
  });
  return out;
}
