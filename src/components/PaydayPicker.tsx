import { db } from '../db/db';
import type { Settings } from '../db/types';
import { formatLongDate, todayISO } from '../domain/dates';
import { DEFAULT_PAYDAY, nextPayday, type PaydayRule } from '../domain/periods';

const OPTIONS: { kind: PaydayRule['kind']; label: string; hint: string }[] = [
  { kind: 'ultimo_habil', label: 'El último día hábil del mes', hint: 'Lunes a viernes, sin feriados.' },
  { kind: 'dia_fijo', label: 'Un día fijo del mes', hint: 'Por ejemplo el 5, el 25 o el 30.' },
  { kind: 'quincenal', label: 'Quincenal', hint: 'El 15 y el último día hábil de cada mes.' },
];

/** Elegir cómo se calcula el día de pago (asistente y Ajustes). */
export function PaydayPicker({ settings, hol }: { settings: Settings; hol: Set<string> }) {
  const rule = settings.payday ?? DEFAULT_PAYDAY;
  const set = (r: PaydayRule) => db.settings.update('app', { payday: r });
  const day = rule.kind === 'dia_fijo' ? rule.day : 30;

  return (
    <div className="payday-picker">
      <div role="radiogroup" aria-label="¿Cuándo te pagan?" className="radio-list">
        {OPTIONS.map((o) => (
          <label key={o.kind} className={`radio-row ${rule.kind === o.kind ? 'checked' : ''}`}>
            <input type="radio" name="payday" checked={rule.kind === o.kind}
              onChange={() => set(o.kind === 'dia_fijo' ? { kind: 'dia_fijo', day } : { kind: o.kind } as PaydayRule)} />
            <span><strong>{o.label}</strong><small className="block muted">{o.hint}</small></span>
          </label>
        ))}
      </div>
      {rule.kind === 'dia_fijo' && (
        <label className="field inline-field">
          <span>Día del mes</span>
          <input type="number" inputMode="numeric" min={1} max={31} value={rule.day}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value));
              if (n >= 1 && n <= 31) void set({ kind: 'dia_fijo', day: n });
            }} />
        </label>
      )}
      <p className="small">Tu próximo pago: <strong>{formatLongDate(nextPayday(todayISO(), hol, rule))}</strong></p>
      <p className="muted small">
        Si el día de pago cae en fin de semana o feriado, se toma el día hábil anterior.
        {rule.kind === 'quincenal'
          ? ' Cada quincena es un periodo: del último día hábil al 14, y del 15 al día anterior al último día hábil.'
          : ' Cada periodo va de un pago al día anterior del siguiente, y se nombra por el mes que financia.'}
      </p>
    </div>
  );
}
