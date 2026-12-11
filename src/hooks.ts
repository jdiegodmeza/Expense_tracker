import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useMemo } from 'react';
import { db } from './db/db';
import type { Account, Category, Goal, Recurring, Settings, Transaction, Wish } from './db/types';
import { periodByKey, periodCfg, type Period } from './domain/periods';

// Hooks que leen IndexedDB y se actualizan solos cuando cambian los datos.

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('app'));
}

/** Cuentas ordenadas. Por defecto excluye las archivadas. */
export function useAccounts(includeArchived = false): Account[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.accounts.orderBy('order').toArray();
    return includeArchived ? all : all.filter((a) => !a.archived);
  }, [includeArchived]);
}

export function useAccountMap(): Map<string, Account> {
  const all = useAccounts(true);
  return useMemo(() => new Map((all ?? []).map((a) => [a.id, a])), [all]);
}

export function useCategories(): Category[] | undefined {
  return useLiveQuery(() => db.categories.orderBy('order').toArray());
}

export function useCategoryMap(): Map<string, Category> {
  const all = useCategories();
  return useMemo(() => new Map((all ?? []).map((c) => [c.id, c])), [all]);
}

/** Feriados activos como conjunto de fechas. */
export function useHolidaySet(): Set<string> | undefined {
  const list = useLiveQuery(() => db.holidays.toArray());
  return useMemo(
    () => (list ? new Set(list.filter((h) => !h.disabled).map((h) => h.date)) : undefined),
    [list],
  );
}

/** Todos los movimientos, del más reciente al más antiguo. */
export function useTransactions(): Transaction[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.transactions.orderBy('date').reverse().toArray();
    // Mismo día: el último registrado primero.
    return all.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : 0));
  });
}

export function useGoals(): Goal[] | undefined {
  return useLiveQuery(() => db.goals.toArray().then((g) => g.sort((a, b) => a.createdAt - b.createdAt)));
}

export function useWishes(): Wish[] | undefined {
  return useLiveQuery(() => db.wishes.toArray());
}

export function useRecurring(): Recurring[] | undefined {
  return useLiveQuery(() => db.recurring.toArray());
}

// ---- Periodo seleccionado (compartido entre Inicio e Historial) ----

export interface PeriodState {
  periodKey: string;
  setPeriodKey: (k: string) => void;
}
export const PeriodContext = createContext<PeriodState | null>(null);

export function usePeriod(): { period: Period | undefined; periodKey: string; setPeriodKey: (k: string) => void } {
  const ctx = useContext(PeriodContext)!;
  const settings = useSettings();
  const hol = useHolidaySet();
  const period = settings && hol ? periodByKey(ctx.periodKey, periodCfg(settings), hol) : undefined;
  return { period, periodKey: ctx.periodKey, setPeriodKey: ctx.setPeriodKey };
}
