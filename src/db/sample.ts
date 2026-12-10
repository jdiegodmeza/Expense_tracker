import { addDays, todayISO } from '../domain/dates';
import { defaultHolidays } from '../domain/holidays';
import { lastBusinessDay } from '../domain/periods';
import { db, newId, wipeAll } from './db';
import { occurrenceBefore } from '../domain/recurring';
import type { Account, PaymentMethod, Recurring, Transaction } from './types';

/**
 * Datos de ejemplo para probar la app: 3 cuentas y ~5 meses de movimientos.
 * BORRA todo lo que haya antes de cargarlos.
 */
export async function loadSampleData(): Promise<void> {
  await wipeAll();
  const today = todayISO();
  const start = addDays(today, -150);

  const acc = (name: string, institution: string, kind: Account['kind'], isSavings: boolean,
    initial: number, order: number): Account => ({
    id: newId(), name, institution, kind, isSavings, initialBalance: initial,
    initialDate: start, archived: false, order,
  });
  const sueldo = acc('BCP Sueldo', 'BCP', 'ahorros', false, 85000, 0);
  const ahorro = acc('Interbank Ahorro', 'Interbank', 'ahorros', true, 300000, 1);
  const efectivo = acc('Efectivo', '—', 'efectivo', false, 12000, 2);

  // Generador pseudoaleatorio fijo: siempre los mismos datos.
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  const between = (a: number, b: number) => Math.round((a + rnd() * (b - a)) / 10) * 10;

  const txs: Transaction[] = [];
  const now = Date.now();
  const add = (t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'note' | 'counterparty'> &
    Partial<Pick<Transaction, 'note' | 'counterparty'>>) =>
    txs.push({ id: newId(), note: '', counterparty: '', createdAt: now, updatedAt: now, ...t });

  const gastos: [string, string | undefined, string[], number, number, PaymentMethod][] = [
    ['alimentacion', 'alimentacion--supermercado', ['Tottus', 'Plaza Vea', 'Wong', 'Metro'], 3000, 18000, 'debito'],
    ['alimentacion', 'alimentacion--mercado', ['Mercado de Surquillo'], 1500, 6000, 'efectivo'],
    ['comida-fuera', 'comida-fuera--delivery', ['Rappi', 'PedidosYa'], 2500, 7000, 'debito'],
    ['comida-fuera', 'comida-fuera--cafe-y-snacks', ['Juan Valdez', 'Starbucks', 'Bodega Don Lucho'], 800, 2500, 'yape'],
    ['transporte', 'transporte--apps-de-transporte', ['Uber', 'Cabify', 'InDrive'], 900, 3500, 'debito'],
    ['transporte', 'transporte--bus', ['Metropolitano'], 300, 600, 'efectivo'],
    ['entretenimiento', undefined, ['Cineplanet', 'Bar Barranco'], 2000, 9000, 'yape'],
    ['bowling', 'bowling--fechas-de-liga', ['Liga de Bowling'], 3000, 5000, 'yape'],
    ['ropa', undefined, ['Saga Falabella', 'Ripley'], 5000, 20000, 'debito'],
    ['cuidado', undefined, ['Barbería'], 2500, 4000, 'yape'],
  ];

  for (let d = start; d <= today; d = addDays(d, 1)) {
    const [y, m, day] = d.split('-').map(Number);
    const hol = new Set(defaultHolidays(y).map((h) => h.date));
    // Sueldo el último día hábil del mes.
    if (d === lastBusinessDay(y, m, hol)) {
      add({ date: d, amount: 520000, type: 'ingreso', accountId: sueldo.id, categoryId: 'sueldo',
        method: 'transferencia', counterparty: 'Empresa SAC' });
    }
    // El día 3 paso al ahorro lo que sobró y pago el alquiler.
    if (day === 3) {
      add({ date: d, amount: between(60000, 120000), type: 'transferencia', accountId: sueldo.id,
        toAccountId: ahorro.id, method: 'transferencia', note: 'Lo que sobró' });
      add({ date: d, amount: 150000, type: 'gasto', accountId: sueldo.id, categoryId: 'vivienda',
        subcategoryId: 'vivienda--alquiler', method: 'transferencia', counterparty: 'Sr. Ramírez' });
    }
    if (day === 5) add({ date: d, amount: 18000, type: 'gasto', accountId: sueldo.id, categoryId: 'bowling',
      subcategoryId: 'bowling--mensualidad-de-entrenamiento', method: 'yape', counterparty: 'Academia Strike' });
    if (day === 10) add({ date: d, amount: 9900, type: 'gasto', accountId: sueldo.id, categoryId: 'internet-celular',
      subcategoryId: 'internet-celular--internet', method: 'debito', counterparty: 'Movistar' });
    if (day === 12) add({ date: d, amount: between(8000, 14000), type: 'gasto', accountId: sueldo.id,
      categoryId: 'vivienda', subcategoryId: 'vivienda--luz', method: 'debito', counterparty: 'Luz del Sur' });
    if (day === 15) add({ date: d, amount: 4490, type: 'gasto', accountId: sueldo.id, categoryId: 'suscripciones',
      method: 'debito', counterparty: 'Netflix' });
    if (day === 20) add({ date: d, amount: 20000, type: 'transferencia', accountId: sueldo.id,
      toAccountId: efectivo.id, method: 'efectivo', note: 'Retiro cajero' });
    // 0 a 2 gastos variables por día
    const n = Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const [cat, sub, places, min, max, method] = pick(gastos);
      const accountId = method === 'efectivo' ? efectivo.id : sueldo.id;
      add({ date: d, amount: between(min, max), type: 'gasto', accountId, categoryId: cat,
        subcategoryId: sub, method, counterparty: pick(places) });
    }
  }
  add({ date: addDays(today, -40), amount: 80000, type: 'ingreso', accountId: sueldo.id,
    categoryId: 'freelance', method: 'transferencia', counterparty: 'Cliente freelance' });

  // Pagos recurrentes: los mensuales ya están pagados hasta hoy (coinciden con los gastos de arriba).
  const rec = (name: string, amount: number, day: number, categoryId: string, subcategoryId: string | undefined,
    method: PaymentMethod, counterparty: string, accountId: string, extra: Partial<Recurring> = {}): Recurring => {
    const r: Recurring = { id: newId(), name, amount, day, categoryId, subcategoryId, method, counterparty, accountId,
      frequency: 'mensual', startDate: start, active: true, createdAt: now, ...extra };
    if (r.frequency === 'mensual') r.lastPaidDate = occurrenceBefore(r, addDays(today, 1));
    return r;
  };
  const recurring = [
    rec('Alquiler', 150000, 3, 'vivienda', 'vivienda--alquiler', 'transferencia', 'Sr. Ramírez', sueldo.id),
    rec('Mensualidad de entrenamiento', 18000, 5, 'bowling', 'bowling--mensualidad-de-entrenamiento', 'yape', 'Academia Strike', sueldo.id),
    rec('Internet Movistar', 9900, 10, 'internet-celular', 'internet-celular--internet', 'debito', 'Movistar', sueldo.id),
    rec('Luz', 11000, 12, 'vivienda', 'vivienda--luz', 'debito', 'Luz del Sur', sueldo.id),
    rec('Netflix', 4490, 15, 'suscripciones', undefined, 'debito', 'Netflix', sueldo.id),
    rec('Federación (pago anual)', 25000, 15, 'bowling', 'bowling--federacion-pago-anual', 'transferencia', 'Federación Peruana de Bowling', sueldo.id,
      { frequency: 'anual', month: 2, startDate: today }),
  ];

  await db.transaction('rw', [db.accounts, db.transactions, db.settings, db.recurring], async () => {
    await db.accounts.bulkPut([sueldo, ahorro, efectivo]);
    await db.transactions.bulkPut(txs);
    await db.recurring.bulkPut(recurring);
    await db.settings.update('app', {
      onboardingDone: true,
      debitAccountId: sueldo.id,
      yapeAccountId: sueldo.id,
      salaryAccountId: sueldo.id,
    });
  });
}
