import { useState } from 'react';
import { db, newId } from '../db/db';
import type { Account } from '../db/types';
import { todayISO } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { Field, Money, MoneyInput, Sheet } from './ui';

/**
 * "Ajustar saldo": el usuario escribe el saldo real que ve en el banco y se crea
 * un movimiento de ajuste por la diferencia (no cuenta como gasto ni ingreso).
 */
export function AdjustBalance({ account, current, onClose }: {
  account: Account; current: number; onClose: () => void;
}) {
  // En tarjetas de crédito se escribe la DEUDA (positiva); el saldo de la tarjeta es su negativo.
  const isCard = account.kind === 'credito';
  const [input, setInput] = useState<number | null>(isCard ? -current : current);
  const real = input == null ? null : isCard ? -input : input;
  const diff = real == null ? 0 : real - current;

  const save = async () => {
    if (real == null) return;
    if (diff !== 0) {
      const now = Date.now();
      await db.transactions.add({
        id: newId(), date: todayISO(), amount: diff, type: 'ajuste', accountId: account.id,
        counterparty: '', note: isCard ? `Ajuste: deuda real ${formatMoney(-real)}` : `Ajuste: saldo real ${formatMoney(real)}`,
        createdAt: now, updatedAt: now,
      });
    }
    onClose();
  };

  return (
    <Sheet title={`Ajustar saldo · ${account.name}`} onClose={onClose}>
      <p className="muted">{isCard ? 'Deuda en la app' : 'Saldo en la app'}: <Money cents={isCard ? -current : current} /></p>
      <Field label={isCard ? 'Deuda real que ves en el banco' : 'Saldo real que ves en el banco'}>
        <MoneyInput value={input} onChange={setInput} autoFocus allowNegative={!isCard} />
      </Field>
      <p>Diferencia: <Money cents={diff} colored /></p>
      <p className="muted small">Se registrará un "ajuste de saldo" con fecha de hoy. No aparece como gasto ni ingreso en los resúmenes.</p>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn primary" onClick={save} disabled={real == null}>Ajustar</button>
      </div>
    </Sheet>
  );
}
