import { CreditCard } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdjustBalance } from '../../components/AdjustBalance';
import { Empty, Money, PageHeader } from '../../components/ui';
import type { Account, Settings } from '../../db/types';
import { accountBalance } from '../../domain/balances';
import { cardStatus, cycleCharges, type CardStatus } from '../../domain/credit';
import { formatDate, todayISO } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import { useAccountMap, useCategoryMap, useSettings, useTransactions } from '../../hooks';
import type { TxPrefill } from '../register/TxForm';

/** Texto del próximo pago: "vence en 3 días", "venció hace 2 días"… */
export function dueLabel(s: CardStatus): string {
  const d = s.next.daysLeft;
  if (d < 0) return `venció hace ${-d} ${d === -1 ? 'día' : 'días'}`;
  if (d === 0) return 'vence hoy';
  if (d === 1) return 'vence mañana';
  return `vence en ${d} días`;
}

/** Prellenado del formulario para pagar la tarjeta: transferencia desde la cuenta habitual hacia la tarjeta. */
export function payCardPrefill(card: Account, amount: number, settings: Settings): TxPrefill {
  return {
    type: 'transferencia', method: 'transferencia', amount: amount > 0 ? amount : undefined,
    accountId: settings.debitAccountId ?? settings.salaryAccountId, toAccountId: card.id,
    note: `Pago ${card.name}`,
  };
}

/** Resumen corto de una tarjeta (Inicio y lista). */
export function CardSummary({ card, status }: { card: Account; status: CardStatus }) {
  const { next } = status;
  return (
    <Link to={`/tarjeta/${card.id}`} className="card-summary">
      <div className="goal-head"><strong className="inline-ico"><Ico as={CreditCard} size={16} /> {card.name}</strong><span className="small muted">Disponible {formatMoney(status.available)}</span></div>
      <div className="progress"><div style={{ width: `${status.usedPct}%` }} className={status.usedPct >= 90 ? 'over' : ''} /></div>
      <div className="goal-head small">
        <span>Deuda <span className="money">{formatMoney(status.debt)}</span></span>
        {next.amount > 0
          ? <span className={next.overdue || next.daysLeft <= 3 ? 'due-badge' : 'muted'}>Pagar {formatMoney(next.amount)} · {dueLabel(status)}</span>
          : <span className="muted">Nada por pagar</span>}
      </div>
    </Link>
  );
}

export function CardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const accounts = useAccountMap();
  const categories = useCategoryMap();
  const txs = useTransactions();
  const settings = useSettings();
  const [adjusting, setAdjusting] = useState(false);
  const card = id ? accounts.get(id) : undefined;
  const today = todayISO();
  const status = useMemo(() => (card && txs ? cardStatus(card, txs, today) : null), [card, txs, today]);
  if (!card || !txs || !status || !settings) return null;
  if (card.kind !== 'credito') return <div className="page"><Empty>Esta cuenta no es una tarjeta de crédito.</Empty></div>;

  const charges = cycleCharges(card, txs, status.current.close);
  const { statement, current, next } = status;
  const pay = (amount: number) => navigate('/registrar', { state: { prefill: payCardPrefill(card, amount, settings) } });

  return (
    <div className="page wide">
      <Link to="/" className="back-link">‹ Inicio</Link>
      <PageHeader title={card.name} />

      <section className="card span-all">
        <div className="totals three">
          <div><small>Deuda</small><Money cents={status.debt} className="big neg" /></div>
          <div><small>Disponible</small><Money cents={status.available} className="big" /></div>
          <div><small>Línea</small><Money cents={status.limit} /></div>
        </div>
        <div className="progress"><div style={{ width: `${status.usedPct}%` }} className={status.usedPct >= 90 ? 'over' : ''} /></div>
        <p className="muted small">Usas el {Math.round(status.usedPct)}% de tu línea. Cierre el día {card.closingDay}, pago hasta el día {card.dueDay}.</p>
        <button className="link small" style={{ padding: 0 }} onClick={() => setAdjusting(true)}>Ajustar deuda</button>
      </section>

      <section className={`card ${next.overdue ? 'recurring overdue' : next.amount > 0 && next.daysLeft <= 3 ? 'recurring soon' : ''}`}>
        <h3>Próximo pago</h3>
        {next.amount > 0 ? (
          <>
            <div className="goal-head"><Money cents={next.amount} className="big" /><span className={next.overdue || next.daysLeft <= 3 ? 'due-badge' : 'muted'}>{formatDate(next.due)} · {dueLabel(status)}</span></div>
            <p className="muted small">
              {next.fromStatement
                ? `Estado de cuenta que cerró el ${formatDate(statement!.close)}${statement && statement.pending < statement.billed ? ' (ya pagaste una parte)' : ''}.`
                : `Lo que llevas en el ciclo actual; cierra el ${formatDate(current.close)} y puede subir.`}
            </p>
            <button className="btn primary block" onClick={() => pay(next.amount)}>Pagar tarjeta</button>
          </>
        ) : (
          <p>No tienes nada pendiente por pagar.</p>
        )}
        <p className="muted small">El pago se registra como transferencia desde tu cuenta hacia la tarjeta, y cuenta como gasto en tu resumen.</p>
      </section>

      {statement && next.fromStatement && (
        <section className="card">
          <h3>Ciclo actual</h3>
          <div className="goal-head"><span>Cierra el {formatDate(current.close)}</span><Money cents={current.amount} /></div>
          <p className="muted small">Se paga hasta el {formatDate(current.due)}.</p>
        </section>
      )}

      {status.installments.length > 0 && (
        <section className="card">
          <h3>Compras en cuotas</h3>
          <ul className="list">
            {status.installments.map((i) => (
              <li key={i.tx.id}>
                <div className="grow">
                  <strong>{i.tx.counterparty || i.tx.note || 'Compra'}</strong>
                  <small className="muted block">{formatDate(i.tx.date)} · {formatMoney(i.total)} en {i.count} cuotas · faltan {i.remaining}</small>
                </div>
                <div className="right"><Money cents={i.perMonth} /><small className="muted block">por mes</small></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h3>Compras del ciclo actual</h3>
        {charges.length === 0 ? <Empty>Sin compras en este ciclo.</Empty> : (
          <ul className="list">
            {charges.map((t) => (
              <li key={t.id} onClick={() => navigate(`/editar/${t.id}`)} style={{ cursor: 'pointer' }}>
                <div className="grow">
                  <strong>{t.counterparty || categories.get(t.categoryId ?? '')?.name || 'Compra'}</strong>
                  <small className="muted block">{formatDate(t.date)}{t.installments ? ` · ${t.installments} cuotas` : ''}</small>
                </div>
                <Money cents={t.amount} />
              </li>
            ))}
          </ul>
        )}
        <Link to="/registrar" state={{ prefill: { type: 'gasto', method: 'credito', accountId: card.id } satisfies TxPrefill }} className="btn ghost block">+ Registrar compra con esta tarjeta</Link>
      </section>

      {adjusting && <AdjustBalance account={card} current={accountBalance(card, txs)} onClose={() => setAdjusting(false)} />}
    </div>
  );
}
