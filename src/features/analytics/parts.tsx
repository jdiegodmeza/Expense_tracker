// Piezas visuales del dashboard de gastos: barras horizontales, variación y pestañas Gastos.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Segmented } from '../../components/ui';
import { formatMoney } from '../../domain/money';

/** Pestañas de la sección Gastos: Análisis | Movimientos. */
export function GastosTabs({ active }: { active: 'analisis' | 'movimientos' }) {
  const navigate = useNavigate();
  return (
    <div className="gastos-tabs">
      <Segmented<'analisis' | 'movimientos'> value={active} onChange={(v) => navigate(v === 'analisis' ? '/analisis' : '/historial', { replace: true })}
        options={[{ value: 'analisis', label: 'Análisis' }, { value: 'movimientos', label: 'Movimientos' }]} />
    </div>
  );
}

/**
 * Variación contra el periodo anterior. Gastar MÁS se marca como alerta y gastar MENOS como bueno;
 * siempre con flecha y texto, nunca solo con color.
 */
export function Delta({ pct, prevLabel, compact }: { pct: number | null; prevLabel?: string; compact?: boolean }) {
  if (pct === null) return compact ? null : <span className="delta neutral">sin datos del periodo anterior</span>;
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  const cls = pct > 0 ? 'up' : pct < 0 ? 'down' : 'neutral';
  const text = compact ? `${Math.abs(pct)}%` : pct === 0 ? `igual que ${prevLabel}` : `${Math.abs(pct)}% ${pct > 0 ? 'más' : 'menos'} que ${prevLabel}`;
  return <span className={`delta ${cls}`}><Icon size={compact ? 13 : 15} aria-hidden="true" />{text}</span>;
}

/** Fila con barra horizontal proporcional al máximo de la lista (un solo color: magnitud). */
export function HBar({ label, amount, max, sub, right, onClick, icon, tone }: {
  label: ReactNode; amount: number; max: number; sub?: ReactNode; right?: ReactNode; onClick?: () => void; icon?: ReactNode;
  tone?: 'ok' | 'warn' | 'over';
}) {
  const w = max > 0 ? Math.max(2, Math.round((amount / max) * 100)) : 0;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`hbar ${onClick ? 'clickable' : ''}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      {icon}
      <div className="grow">
        <div className="hbar-head">
          <span className="hbar-label">{label}</span>
          <span className="money">{formatMoney(amount)}</span>
        </div>
        <div className="hbar-track"><div className={`hbar-fill ${tone ?? ''}`} style={{ width: `${w}%` }} /></div>
        {(sub || right) && <div className="hbar-sub"><span>{sub}</span><span>{right}</span></div>}
      </div>
    </Tag>
  );
}

/** Dato pequeño con etiqueta (para la cuadrícula del resumen). */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
}
