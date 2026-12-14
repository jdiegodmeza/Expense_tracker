import type { Account, PaymentMethod, Settings } from '../db/types';

/** Cuenta que corresponde a un método de pago según la configuración. */
export function accountForMethod(method: PaymentMethod, s: Settings, accounts: Account[]): string | undefined {
  const exists = (id?: string) => (id && accounts.some((a) => a.id === id) ? id : undefined);
  switch (method) {
    case 'debito': return exists(s.debitAccountId);
    case 'credito': return exists(s.creditAccountId) ?? accounts.find((a) => a.kind === 'credito' && !a.archived)?.id;
    case 'yape': return exists(s.yapeAccountId);
    case 'efectivo': return accounts.find((a) => a.kind === 'efectivo')?.id;
    case 'transferencia': return exists(s.lastTransferAccountId) ?? exists(s.salaryAccountId);
  }
}
