import type { PaydayRule, PeriodMode } from '../domain/periods';

// Todos los montos están en céntimos (enteros). Todas las fechas son "aaaa-mm-dd".

export type AccountKind = 'ahorros' | 'corriente' | 'billetera' | 'efectivo' | 'credito';

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  ahorros: 'Cuenta de ahorros',
  corriente: 'Cuenta corriente',
  billetera: 'Billetera digital',
  efectivo: 'Efectivo',
  credito: 'Tarjeta de crédito',
};

export interface Account {
  id: string;
  name: string;            // "BCP Sueldo"
  institution: string;     // "BCP"
  kind: AccountKind;
  isSavings: boolean;      // "Es cuenta de ahorro" (para metas y total ahorrado)
  initialBalance: number;  // céntimos
  initialDate: string;     // fecha del saldo inicial
  archived: boolean;
  order: number;
  // Solo tarjetas de crédito (kind 'credito'). El saldo de la tarjeta es negativo cuando hay deuda.
  creditLimit?: number;    // línea de crédito en céntimos
  closingDay?: number;     // día de cierre (corte) del estado de cuenta, 1-31
  dueDay?: number;         // último día de pago, 1-31 (en el mes siguiente al cierre)
}

export type TxType = 'gasto' | 'ingreso' | 'transferencia' | 'ajuste';
export type PaymentMethod = 'debito' | 'credito' | 'transferencia' | 'yape' | 'efectivo';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  debito: 'Tarjeta de débito',
  credito: 'Tarjeta de crédito',
  transferencia: 'Transferencia',
  yape: 'Yape',
  efectivo: 'Efectivo',
};

export const TYPE_LABEL: Record<TxType, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Transferencia',
  ajuste: 'Ajuste de saldo',
};

export interface Transaction {
  id: string;
  date: string;
  time?: string;           // "hh:mm" (opcional, viene del OCR)
  /**
   * Siempre positivo para gasto/ingreso/transferencia.
   * En "ajuste" lleva signo: positivo suma al saldo, negativo resta.
   */
  amount: number;
  type: TxType;
  accountId: string;       // cuenta afectada (origen en transferencias)
  toAccountId?: string;    // solo transferencias: cuenta destino
  categoryId?: string;     // categoría principal (gasto/ingreso)
  subcategoryId?: string;
  method?: PaymentMethod;
  counterparty: string;    // comercio o persona
  note: string;
  recurringId?: string;    // pago recurrente que originó el movimiento
  recurringDue?: string;   // vencimiento de la cuota pagada (para deshacer)
  wishId?: string;         // fase 3
  installments?: number;   // compras con tarjeta de crédito en cuotas (2 o más); sin valor = 1 pago
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  kind: 'gasto' | 'ingreso';
  parentId: string | null; // null = categoría principal; si no, subcategoría
  icon: string;
  archived: boolean;
  order: number;
  /** Tope de gasto por periodo, en céntimos (solo categorías principales de gasto). */
  budget?: number;
}

export interface Holiday {
  date: string;
  name: string;
  source: 'auto' | 'manual';
  disabled: boolean; // un feriado automático "eliminado" queda desactivado para no volver a crearse
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  dueDate?: string;
  allocated: number;
  wishId?: string;
  closed: boolean;
  createdAt: number;
}

export interface Wish {
  id: string;
  item: string;
  estPrice: number;
  priority: 'alta' | 'media' | 'baja';
  url?: string;
  note: string;
  goalId?: string;
  status: 'pendiente' | 'comprado';
  txId?: string;
  createdAt: number;
}

export interface Recurring {
  id: string;
  name: string;
  amount: number;
  categoryId: string;
  subcategoryId?: string;
  accountId: string;
  method: PaymentMethod;
  counterparty: string;      // a quién se paga (opcional)
  frequency: 'mensual' | 'anual';
  day: number;               // 1-31 (si el mes es más corto, vence el último día)
  month?: number;            // 1-12, solo anual
  startDate: string;         // desde cuándo aplica: la primera cuota vence en esta fecha o después
  lastPaidDate?: string;     // vencimiento de la última cuota pagada o saltada
  active: boolean;
  createdAt: number;
}

export interface ReminderSettings {
  enabled: boolean;
  /** Días de anticipación en que se avisa: 7, 3 y/o 0 (el mismo día). */
  offsets: number[];
  /** Hora del aviso, "HH:MM" (hora de Lima). */
  time: string;
  /** Incluir los pagos de tarjetas de crédito. */
  cards: boolean;
}

export interface Settings {
  id: 'app';
  onboardingDone: boolean;
  debitAccountId?: string;   // Tarjeta de débito => cuenta de la que descuenta
  yapeAccountId?: string;    // Yape => cuenta vinculada
  creditAccountId?: string;  // Tarjeta de crédito => tarjeta por defecto
  salaryAccountId?: string;  // cuenta donde recibo el sueldo
  periodMode: PeriodMode;
  /** Cómo se calcula el día de pago (por defecto: último día hábil). */
  payday?: PaydayRule;
  /** Mostrar en Inicio la guía de primeros pasos (se activa al terminar el asistente). */
  showWelcome?: boolean;
  /** Recordatorios de pagos recurrentes en el celular. */
  reminders?: ReminderSettings;
  lastMethod: PaymentMethod;
  lastTransferAccountId?: string;
  lastBackupAt?: number;
  pinHash?: string;
  pinSalt?: string;
  seededHolidayYears: number[];
  /**
   * Correcciones aprendidas del OCR: nombre leído (normalizado) => nombre que el usuario guardó.
   * Ej. "hipermercados tottus sa" => "Tottus".
   */
  merchantAliases?: Record<string, string>;
}
