import { formatDate, todayISO } from '../domain/dates';
import { periodCfg, periodOf, shiftPeriod } from '../domain/periods';
import { useHolidaySet, usePeriod, useSettings } from '../hooks';

/** Selector "‹ Dic 2026 ›" con el rango de fechas del periodo. */
export function PeriodSwitcher() {
  const { period, setPeriodKey } = usePeriod();
  const settings = useSettings();
  const hol = useHolidaySet();
  if (!period || !settings || !hol) return null;
  const mode = periodCfg(settings);
  const current = periodOf(todayISO(), mode, hol);
  return (
    <div className="period-switcher">
      <button className="icon-btn" aria-label="Periodo anterior" onClick={() => setPeriodKey(shiftPeriod(period, -1, mode, hol).key)}>‹</button>
      <div className="period-label">
        <strong>{period.label}</strong>
        <small>{formatDate(period.start)} – {formatDate(period.end)}</small>
        {period.key !== current.key && (
          <button className="link small" onClick={() => setPeriodKey(current.key)}>Ir al periodo actual</button>
        )}
      </div>
      <button className="icon-btn" aria-label="Periodo siguiente" onClick={() => setPeriodKey(shiftPeriod(period, 1, mode, hol).key)}>›</button>
    </div>
  );
}
