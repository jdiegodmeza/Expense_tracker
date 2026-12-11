import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { PageHeader } from '../../components/ui';
import { db } from '../../db/db';
import { formatDayHeader, todayISO } from '../../domain/dates';
import { defaultHolidays } from '../../domain/holidays';
import { DEFAULT_PAYDAY, paydayRuleLabel, paydaysIn } from '../../domain/periods';
import { useHolidaySet, useSettings } from '../../hooks';
import { BackLink } from './BackLink';

/** Ajustes > Feriados: lista editable usada para calcular el último día hábil. */
export function HolidaysSettings() {
  const [year, setYear] = useState(Number(todayISO().slice(0, 4)));
  const list = useLiveQuery(() => db.holidays.where('date').between(`${year}-01-01`, `${year}-12-31`, true, true).toArray(), [year]);
  const hol = useHolidaySet();
  const settings = useSettings();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  if (!list || !hol) return null;

  const add = async () => {
    if (!date || !name.trim()) return;
    await db.holidays.put({ date, name: name.trim(), source: 'manual', disabled: false });
    setDate(''); setName('');
  };

  const restore = async () => {
    if (!confirm(`¿Restaurar los feriados oficiales de ${year}? Tus feriados manuales se conservan.`)) return;
    for (const h of defaultHolidays(year)) await db.holidays.put({ ...h, source: 'auto', disabled: false });
  };

  const rule = settings?.payday ?? DEFAULT_PAYDAY;
  const paydays = Array.from({ length: 12 }, (_, i) => paydaysIn(year, i + 1, rule, hol)).flat();

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="Feriados" right={
        <div className="year-nav">
          <button className="icon-btn" onClick={() => setYear(year - 1)}>‹</button>
          <strong>{year}</strong>
          <button className="icon-btn" onClick={() => setYear(year + 1)}>›</button>
        </div>
      } />
      <p className="muted small">Se usan para calcular tu día de pago: si cae en feriado, se toma el día hábil anterior. Agrega aquí los días no laborables que decrete el gobierno.</p>

      <div className="card form">
        <div className="row2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" />
        </div>
        <button className="btn primary" onClick={add} disabled={!date || !name.trim()}>Agregar feriado</button>
      </div>

      <ul className="list card">
        {list.length === 0 && <li className="muted">No hay feriados cargados para {year}. <button className="link" onClick={restore}>Cargar oficiales</button></li>}
        {list.map((h) => (
          <li key={h.date} className={h.disabled ? 'archived' : ''}>
            <div className="grow">
              <strong>{formatDayHeader(h.date)}</strong> <small className="muted block">{h.name}{h.source === 'manual' && ' · manual'}</small>
            </div>
            {h.source === 'auto' ? (
              <button className="link small" onClick={() => db.holidays.update(h.date, { disabled: !h.disabled })}>
                {h.disabled ? 'Activar' : 'Desactivar'}
              </button>
            ) : (
              <button className="link small" onClick={() => db.holidays.delete(h.date)}>Eliminar</button>
            )}
          </li>
        ))}
      </ul>
      {list.length > 0 && <button className="btn ghost block" onClick={restore}>Restaurar feriados oficiales de {year}</button>}

      <section className="card">
        <h3>Días de pago {year}</h3>
        <p className="muted small">{paydayRuleLabel(rule)}. Cámbialo en Ajustes › Día de pago.</p>
        <ul className="paydays">
          {paydays.map((d) => <li key={d}>{formatDayHeader(d)}</li>)}
        </ul>
      </section>
    </div>
  );
}
