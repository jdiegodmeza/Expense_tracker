import { isNative } from '../native';
import { db, initDatabase } from '../db/db';
import {
  METHOD_LABEL, TYPE_LABEL,
  type Account, type Category, type Goal, type Holiday, type Recurring, type Settings, type Transaction, type Wish,
} from '../db/types';
import { formatDate, todayISO } from '../domain/dates';

/**
 * Respaldo completo en JSON y exportación de movimientos a CSV.
 * Todo se arma en el celular; el archivo lo guardas o compartes tú.
 */

export const BACKUP_APP = 'mis-finanzas';
export const BACKUP_VERSION = 1;

export interface BackupData {
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  holidays: Holiday[];
  goals: Goal[];
  wishes: Wish[];
  recurring: Recurring[];
  settings: Settings[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string; // ISO con hora
  data: BackupData;
}

const TABLES: (keyof BackupData)[] = ['accounts', 'transactions', 'categories', 'holidays', 'goals', 'wishes', 'recurring', 'settings'];

export async function buildBackup(): Promise<BackupFile> {
  const data = {} as BackupData;
  await db.transaction('r', db.tables, async () => {
    for (const t of TABLES) (data as unknown as Record<string, unknown[]>)[t] = await db.table(t).toArray();
  });
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

/** Revisa que el archivo sea un respaldo válido de esta app. Lanza un error en español si no. */
export function validateBackup(obj: unknown): BackupFile {
  const f = obj as Partial<BackupFile>;
  if (!f || typeof f !== 'object' || f.app !== BACKUP_APP || !f.data) {
    throw new Error('El archivo no es un respaldo de Mis Finanzas.');
  }
  if (typeof f.version !== 'number' || f.version > BACKUP_VERSION) {
    throw new Error('El respaldo es de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.');
  }
  for (const t of TABLES) {
    const v = (f.data as unknown as Record<string, unknown>)[t];
    if (v !== undefined && !Array.isArray(v)) throw new Error(`El respaldo está dañado (sección "${t}").`);
  }
  if (!Array.isArray(f.data.accounts) || !Array.isArray(f.data.transactions)) {
    throw new Error('El respaldo está incompleto: faltan cuentas o movimientos.');
  }
  return f as BackupFile;
}

/** Reemplaza TODOS los datos por los del respaldo (en una sola transacción: o todo o nada). */
export async function restoreBackup(file: BackupFile, { keepPin = true } = {}): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLES) {
      const table = db.table(t);
      await table.clear();
      const rows = file.data[t];
      if (rows?.length) await table.bulkPut(rows);
    }
    // Lo recién restaurado ya está respaldado.
    await db.settings.update('app', { lastBackupAt: Date.now() });
    if (!keepPin) await db.settings.update('app', { pinHash: undefined, pinSalt: undefined });
  });
  // Si al respaldo le faltaba algo (ajustes, categorías, feriados), se vuelve a crear lo básico.
  await initDatabase();
}

// ---------- CSV para Excel en español ----------

/** Escapa un valor para CSV con separador ";". */
export function csvCell(v: string | number | undefined | null): string {
  const s = v == null ? '' : String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Monto en soles con punto decimal y sin separador de miles: 1234.50 */
const amountCell = (cents: number) => (cents / 100).toFixed(2);

export function buildCsv(
  txs: Transaction[],
  accounts: Map<string, Account>,
  categories: Map<string, Category>,
): string {
  const header = ['Fecha', 'Hora', 'Tipo', 'Monto (S/)', 'Monto con signo (S/)', 'Cuenta', 'Cuenta destino',
    'Categoría', 'Subcategoría', 'Método', 'Comercio o persona', 'Nota'];
  const rows = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((t) => {
      const signed = t.type === 'gasto' ? -t.amount : t.type === 'transferencia' ? 0 : t.amount;
      return [
        formatDate(t.date),
        t.time ?? '',
        TYPE_LABEL[t.type],
        amountCell(Math.abs(t.amount)),
        amountCell(t.type === 'ajuste' ? t.amount : signed),
        accounts.get(t.accountId)?.name ?? '',
        t.toAccountId ? accounts.get(t.toAccountId)?.name ?? '' : '',
        t.categoryId ? categories.get(t.categoryId)?.name ?? '' : '',
        t.subcategoryId ? categories.get(t.subcategoryId)?.name ?? '' : '',
        t.method ? METHOD_LABEL[t.method] : '',
        t.counterparty,
        t.note,
      ].map(csvCell).join(';');
    });
  // BOM (﻿) para que Excel reconozca UTF-8 (tildes y ñ) y CRLF como fin de línea.
  return '﻿' + [header.map(csvCell).join(';'), ...rows].join('\r\n') + '\r\n';
}

// ---------- Guardar o compartir el archivo ----------

/**
 * En Android abre el menú "Compartir" (Drive, WhatsApp, correo, Archivos…) si el navegador lo permite;
 * si no, descarga el archivo a la carpeta Descargas.
 * Devuelve false si el usuario canceló el menú de compartir.
 */
export async function saveFile(content: string, filename: string, mime: string, preferShare: boolean): Promise<boolean> {
  if (isNative) return saveFileNative(content, filename, preferShare);
  const blob = new Blob([content], { type: mime });
  if (preferShare) {
    const file = new File([blob], filename, { type: mime });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return true;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return false;
        // Otro error: seguir con la descarga normal.
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/**
 * En el APK no hay descargas del navegador: el archivo se guarda en Documentos/MisFinanzas
 * o se abre el menú Compartir de Android. Los plugins se cargan solo en el APK.
 */
async function saveFileNative(content: string, filename: string, share: boolean): Promise<boolean> {
  const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
  if (!share) {
    await Filesystem.writeFile({
      path: `MisFinanzas/${filename}`, data: content, directory: Directory.Documents,
      encoding: Encoding.UTF8, recursive: true,
    });
    return true;
  }
  const { Share } = await import('@capacitor/share');
  const { uri } = await Filesystem.writeFile({ path: filename, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: filename, files: [uri], dialogTitle: 'Guardar o compartir' });
    return true;
  } catch (e) {
    // El usuario cerró el menú sin elegir nada.
    if (/cancel/i.test(String((e as Error).message))) return false;
    throw e;
  }
}

export const backupFilename = () => `mis-finanzas-respaldo-${todayISO()}.json`;
export const csvFilename = () => `mis-finanzas-movimientos-${todayISO()}.csv`;

/** Días sin respaldo para mostrar el recordatorio. */
export const BACKUP_REMINDER_DAYS = 7;

export function needsBackupReminder(lastBackupAt: number | undefined, hasData: boolean, now = Date.now()): boolean {
  if (!hasData) return false;
  if (!lastBackupAt) return true;
  return now - lastBackupAt > BACKUP_REMINDER_DAYS * 86_400_000;
}
