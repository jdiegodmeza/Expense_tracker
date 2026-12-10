import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../db/types';
import { buildCsv, csvCell, needsBackupReminder, validateBackup } from './backup';

describe('respaldo', () => {
  it('valida el archivo', () => {
    expect(() => validateBackup({ foo: 1 })).toThrow('no es un respaldo');
    expect(() => validateBackup({ app: 'mis-finanzas', version: 99, data: {} })).toThrow('versión más nueva');
    expect(() => validateBackup({ app: 'mis-finanzas', version: 1, data: { accounts: [] } })).toThrow('incompleto');
    expect(() => validateBackup({ app: 'mis-finanzas', version: 1, data: { accounts: [], transactions: [], goals: 'x' } })).toThrow('dañado');
    expect(validateBackup({ app: 'mis-finanzas', version: 1, exportedAt: '', data: { accounts: [], transactions: [] } }).version).toBe(1);
  });

  it('recordatorio a los 7 días', () => {
    const day = 86_400_000, now = 100 * day;
    expect(needsBackupReminder(undefined, false, now)).toBe(false);
    expect(needsBackupReminder(undefined, true, now)).toBe(true);
    expect(needsBackupReminder(now - 6 * day, true, now)).toBe(false);
    expect(needsBackupReminder(now - 8 * day, true, now)).toBe(true);
  });
});

describe('CSV para Excel', () => {
  it('escapa celdas con ; comillas o saltos de línea', () => {
    expect(csvCell('Tottus')).toBe('Tottus');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('dijo "hola"')).toBe('"dijo ""hola"""');
  });

  it('arma el archivo con BOM, ";" y montos con signo', () => {
    const acc = new Map<string, Account>([['a', { id: 'a', name: 'BCP Sueldo' } as Account], ['s', { id: 's', name: 'Ahorro' } as Account]]);
    const cat = new Map<string, Category>([['bowling', { id: 'bowling', name: 'Bowling' } as Category]]);
    const base = { counterparty: '', note: '', createdAt: 0, updatedAt: 0 };
    const txs = [
      { ...base, id: '2', date: '2026-12-05', amount: 4590, type: 'gasto', accountId: 'a', categoryId: 'bowling', method: 'yape', counterparty: 'Liga; Lima' },
      { ...base, id: '1', date: '2026-11-30', amount: 520000, type: 'ingreso', accountId: 'a' },
      { ...base, id: '3', date: '2026-12-06', amount: 10000, type: 'transferencia', accountId: 'a', toAccountId: 's' },
    ] as Transaction[];
    const csv = buildCsv(txs, acc, cat);
    expect(csv.startsWith('﻿Fecha;Hora;Tipo;')).toBe(true);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('30/11/2026;;Ingreso;5200.00;5200.00;BCP Sueldo;;;;;;');
    expect(lines[2]).toBe('05/12/2026;;Gasto;45.90;-45.90;BCP Sueldo;;Bowling;;Yape;"Liga; Lima";');
    expect(lines[3]).toBe('06/12/2026;;Transferencia;100.00;0.00;BCP Sueldo;Ahorro;;;;;');
  });
});
