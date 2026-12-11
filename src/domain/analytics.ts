// Cálculos del dashboard de gastos (pestaña "Análisis").
//
// Base de cálculo: CONSUMO. Cuenta cada gasto en la fecha en que se hizo, en su categoría,
// incluidas las compras con tarjeta de crédito. Los pagos de tarjeta son transferencias y no
// se suman (así nada se cuenta dos veces). Por eso el total puede diferir del de Inicio, donde
// las compras con tarjeta cuentan recién cuando pagas la tarjeta.
import type { Category, PaymentMethod, Recurring, Transaction } from '../db/types';
import { diffDays, weekday } from './dates';
import type { Period } from './periods';

/** Gastos del periodo (base consumo). */
export function spendIn(txs: Transaction[], p: Period): Transaction[] {
  return txs.filter((t) => t.type === 'gasto' && t.date >= p.start && t.date <= p.end);
}

export const sum = (txs: Transaction[]) => txs.reduce((s, t) => s + t.amount, 0);

/** Variación porcentual (null si no hay base para comparar). */
export function deltaPct(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

// ---------- Ritmo del periodo ----------

export interface Pace {
  totalDays: number;
  elapsedDays: number;   // días transcurridos (incluye hoy); = totalDays si el periodo ya cerró
  daysLeft: number;      // días que faltan después de hoy (0 si cerró)
  dailyAvg: number;      // gasto promedio por día transcurrido
  projection: number | null; // gasto estimado al cierre (solo periodo en curso)
  current: boolean;
}

export function pace(spent: number, p: Period, today: string): Pace {
  const totalDays = diffDays(p.start, p.end) + 1;
  const current = today >= p.start && today <= p.end;
  const future = today < p.start;
  const elapsedDays = future ? 0 : current ? diffDays(p.start, today) + 1 : totalDays;
  const daysLeft = current ? diffDays(today, p.end) : future ? totalDays : 0;
  const dailyAvg = elapsedDays > 0 ? Math.round(spent / elapsedDays) : 0;
  const projection = current && elapsedDays > 0 ? Math.round((spent / elapsedDays) * totalDays) : null;
  return { totalDays, elapsedDays, daysLeft, dailyAvg, projection, current };
}

/**
 * Cuánto se puede gastar por día hasta el fin del periodo sin gastar más de lo que entró:
 * (disponible del periodo − pagos que aún vencen antes del cierre) / días restantes.
 */
export function dailyAllowance(available: number, pendingPayments: number, daysLeft: number): number | null {
  if (daysLeft <= 0) return null;
  return Math.max(0, Math.floor((available - pendingPayments) / daysLeft));
}

// ---------- Agrupaciones ----------

export interface CategoryRow {
  id: string;
  name: string;
  icon: string;
  amount: number;
  prev: number;
  delta: number | null;
  share: number;          // % del total del periodo
  budget?: number;
}

export function byCategory(cur: Transaction[], prev: Transaction[], categories: Map<string, Category>): CategoryRow[] {
  const total = sum(cur);
  const curMap = new Map<string, number>();
  const prevMap = new Map<string, number>();
  for (const t of cur) curMap.set(t.categoryId ?? '', (curMap.get(t.categoryId ?? '') ?? 0) + t.amount);
  for (const t of prev) prevMap.set(t.categoryId ?? '', (prevMap.get(t.categoryId ?? '') ?? 0) + t.amount);
  return [...curMap.entries()]
    .map(([id, amount]) => {
      const c = categories.get(id);
      const p = prevMap.get(id) ?? 0;
      return {
        id, amount, prev: p, delta: deltaPct(amount, p),
        name: c?.name ?? 'Sin categoría', icon: c?.icon ?? 'otro',
        share: total ? Math.round((amount / total) * 100) : 0, budget: c?.budget,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface Row { key: string; label: string; amount: number; count: number }

function group(txs: Transaction[], key: (t: Transaction) => string, label: (k: string, t: Transaction) => string): Row[] {
  const m = new Map<string, Row>();
  for (const t of txs) {
    const k = key(t);
    const r = m.get(k) ?? { key: k, label: label(k, t), amount: 0, count: 0 };
    r.amount += t.amount;
    r.count += 1;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount);
}

/** Normaliza el nombre de un comercio para agrupar "Uber", "UBER " y "uber". */
export function merchantKey(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Comercios o personas con más gasto. Se muestra el nombre tal como se escribió la primera vez. */
export function topMerchants(txs: Transaction[], n = 10): Row[] {
  return group(txs.filter((t) => t.counterparty.trim()), (t) => merchantKey(t.counterparty), (_, t) => t.counterparty.trim()).slice(0, n);
}

export function bySubcategory(txs: Transaction[], categories: Map<string, Category>): Row[] {
  return group(txs, (t) => t.subcategoryId ?? '', (k) => categories.get(k)?.name ?? 'Sin subcategoría');
}

export function byMethod(txs: Transaction[], labels: Record<PaymentMethod, string>): Row[] {
  return group(txs, (t) => t.method ?? 'sin', (k) => labels[k as PaymentMethod] ?? 'Sin método');
}

export const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const WEEKDAYS_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];

/** Gasto por día de la semana, de lunes a domingo. */
export function byWeekday(txs: Transaction[]): { day: string; amount: number; count: number }[] {
  const out = WEEKDAYS.map((day) => ({ day, amount: 0, count: 0 }));
  for (const t of txs) {
    const i = (weekday(t.date) + 6) % 7; // 0 = lunes
    out[i].amount += t.amount;
    out[i].count += 1;
  }
  return out;
}

/** Gasto acumulado por día del periodo (día 1..N). Si `upTo` cae dentro, corta ahí. */
export function cumulative(txs: Transaction[], p: Period, upTo?: string): number[] {
  const n = diffDays(p.start, p.end) + 1;
  const last = upTo && upTo >= p.start && upTo <= p.end ? diffDays(p.start, upTo) + 1 : upTo && upTo < p.start ? 0 : n;
  const daily = new Array(n).fill(0);
  for (const t of txs) {
    const i = diffDays(p.start, t.date);
    if (i >= 0 && i < n) daily[i] += t.amount;
  }
  const out: number[] = [];
  let acc = 0;
  for (let i = 0; i < last; i++) out.push((acc += daily[i]));
  return out;
}

// ---------- Fijos y variables ----------

/** Fijos = gastos creados desde un pago recurrente ("Marcar como pagado"). */
export function fixedVsVariable(txs: Transaction[]): { fixed: number; variable: number } {
  let fixed = 0, variable = 0;
  for (const t of txs) (t.recurringId ? (fixed += t.amount) : (variable += t.amount));
  return { fixed, variable };
}

/** Lo que suman al mes los pagos recurrentes activos (los anuales se reparten en 12). */
export function monthlyCommitted(list: Recurring[]): number {
  return list.filter((r) => r.active).reduce((s, r) => s + (r.frequency === 'anual' ? Math.round(r.amount / 12) : r.amount), 0);
}

// ---------- Presupuestos ----------

export type BudgetLevel = 'ok' | 'warn' | 'over';

export interface BudgetRow { id: string; name: string; icon: string; spent: number; budget: number; pct: number; level: BudgetLevel }

/** Estado de los topes por categoría en el periodo. Aviso desde el 80%. */
export function budgetStatus(cur: Transaction[], categories: Category[]): BudgetRow[] {
  return categories
    .filter((c) => !c.parentId && !c.archived && c.kind === 'gasto' && (c.budget ?? 0) > 0)
    .map((c) => {
      const spent = sum(cur.filter((t) => t.categoryId === c.id));
      const budget = c.budget!;
      const pct = Math.round((spent / budget) * 100);
      return { id: c.id, name: c.name, icon: c.icon, spent, budget, pct, level: (pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok') as BudgetLevel };
    })
    .sort((a, b) => b.pct - a.pct);
}

// ---------- Año de una categoría (Bowling) ----------

/** Gasto de una categoría en el año calendario de `today`, y su promedio por mes transcurrido. */
export function yearOfCategory(txs: Transaction[], categoryId: string, today: string): { total: number; monthlyAvg: number; txs: Transaction[] } {
  const year = today.slice(0, 4);
  const list = txs.filter((t) => t.type === 'gasto' && t.categoryId === categoryId && t.date.startsWith(year) && t.date <= today);
  const total = sum(list);
  const months = +today.slice(5, 7);
  return { total, monthlyAvg: Math.round(total / months), txs: list };
}

/** Pagos recurrentes que vencen entre hoy y el cierre del periodo (aún sin pagar). */
export function pendingUntil(due: { amount: number; due: string }[], today: string, end: string): number {
  return due.filter((d) => d.due >= today && d.due <= end).reduce((s, d) => s + d.amount, 0);
}

