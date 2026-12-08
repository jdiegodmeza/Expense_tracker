import Dexie, { type EntityTable } from 'dexie';
import { defaultHolidays } from '../domain/holidays';
import { todayISO } from '../domain/dates';
import type {
  Account, Category, Goal, Holiday, Recurring, Settings, Transaction, Wish,
} from './types';
import { defaultCategories } from './seed';

/** Base de datos local (IndexedDB). Nada sale del celular. */
export class FinanzasDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  holidays!: EntityTable<Holiday, 'date'>;
  goals!: EntityTable<Goal, 'id'>;
  wishes!: EntityTable<Wish, 'id'>;
  recurring!: EntityTable<Recurring, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor() {
    super('finanzas');
    // Solo se indexan los campos por los que se filtra.
    this.version(1).stores({
      accounts: 'id, order',
      transactions: 'id, date, type, accountId, toAccountId, categoryId',
      categories: 'id, kind, parentId, order',
      holidays: 'date',
      goals: 'id',
      wishes: 'id, status',
      recurring: 'id',
      settings: 'id',
    });
  }
}

export const db = new FinanzasDB();

/**
 * Genera un id único (UUID v4).
 * crypto.randomUUID solo existe en contextos seguros (HTTPS o localhost); si se abre la app
 * por http://192.168.x.x no está disponible, así que se arma el UUID con crypto.getRandomValues,
 * que sí funciona en cualquier contexto.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  onboardingDone: false,
  periodMode: 'pago',
  lastMethod: 'yape',
  seededHolidayYears: [],
};

/**
 * Se ejecuta al abrir la app: crea ajustes, categorías y feriados la primera vez,
 * y agrega los feriados de años nuevos cuando hace falta.
 */
export async function initDatabase(): Promise<void> {
  await db.transaction('rw', db.settings, db.categories, db.holidays, async () => {
    let settings = await db.settings.get('app');
    if (!settings) {
      settings = { ...DEFAULT_SETTINGS };
      await db.settings.put(settings);
    }
    if ((await db.categories.count()) === 0) {
      await db.categories.bulkPut(defaultCategories());
    }
    const year = Number(todayISO().slice(0, 4));
    const wanted = [year - 2, year - 1, year, year + 1];
    const missing = wanted.filter((y) => !settings!.seededHolidayYears.includes(y));
    if (missing.length) {
      for (const y of missing) {
        for (const h of defaultHolidays(y)) {
          // No pisar un feriado que el usuario ya editó o desactivó.
          if (!(await db.holidays.get(h.date))) {
            await db.holidays.put({ ...h, source: 'auto', disabled: false });
          }
        }
      }
      await db.settings.update('app', {
        seededHolidayYears: [...settings.seededHolidayYears, ...missing].sort(),
      });
    }
  });
}

/** Borra todo (incluidos ajustes) y vuelve a inicializar. */
export async function wipeAll(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  await initDatabase();
}
