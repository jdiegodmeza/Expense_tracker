import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { centsToInput, formatMoney, parseMoney } from '../domain/money';

/** Campo de monto en soles. Trabaja en céntimos hacia afuera. */
export function MoneyInput({ value, onChange, autoFocus, allowNegative, placeholder = '0.00', id }: {
  value: number | null;
  onChange: (cents: number | null) => void;
  autoFocus?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  id?: string;
}) {
  const [text, setText] = useState(value == null ? '' : centsToInput(value));
  // Si el valor cambia desde afuera (p. ej. al prellenar), actualizar el texto.
  useEffect(() => {
    if (value == null) return;
    if (parseMoney(text) !== value) setText(centsToInput(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="money-input">
      <span>S/</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const t = allowNegative ? e.target.value : e.target.value.replace('-', '');
          setText(t);
          onChange(parseMoney(t));
        }}
      />
    </div>
  );
}

export function Money({ cents, className = '', colored }: { cents: number; className?: string; colored?: boolean }) {
  const cls = colored ? (cents < 0 ? 'neg' : cents > 0 ? 'pos' : '') : '';
  return <span className={`money ${cls} ${className}`}>{formatMoney(cents)}</span>;
}

/** Hoja modal que sube desde abajo (cómoda en celular). */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={20} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Campo con etiqueta. Para un solo control (input/select) usa <label>.
 * Para grupos de botones (chips, Segmented) pasa `group`: usa un <div role="group">,
 * porque un <label> le pondría su texto al primer botón y lo activaría al tocar la etiqueta.
 */
export function Field({ label, children, hint, group }: { label: string; children: ReactNode; hint?: ReactNode; group?: boolean }) {
  const content = (
    <>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </>
  );
  return group
    ? <div className="field" role="group" aria-label={label}>{content}</div>
    : <label className="field">{content}</label>;
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
