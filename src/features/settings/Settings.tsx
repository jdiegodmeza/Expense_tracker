import { Link, Route, Routes } from 'react-router-dom';
import { Field, PageHeader, Segmented } from '../../components/ui';
import { db, wipeAll } from '../../db/db';
import { loadSampleData } from '../../db/sample';
import type { PeriodMode } from '../../domain/periods';
import { useAccounts, useSettings } from '../../hooks';
import { AccountSelect } from '../onboarding/Onboarding';
import { AccountsSettings } from './AccountsSettings';
import { BackupSettings } from './BackupSettings';
import { CategoriesSettings } from './CategoriesSettings';
import { HolidaysSettings } from './HolidaysSettings';

export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<SettingsHome />} />
      <Route path="cuentas" element={<AccountsSettings />} />
      <Route path="categorias" element={<CategoriesSettings />} />
      <Route path="feriados" element={<HolidaysSettings />} />
      <Route path="respaldo" element={<BackupSettings />} />
    </Routes>
  );
}

function SettingsHome() {
  const settings = useSettings();
  const accounts = useAccounts();
  if (!settings || !accounts) return null;
  const nonCash = accounts.filter((a) => a.kind !== 'efectivo');

  return (
    <div className="page">
      <PageHeader title="Ajustes" />
      <nav className="card list menu">
        <Link to="cuentas">🏦 Cuentas <span>›</span></Link>
        <Link to="categorias">🏷️ Categorías <span>›</span></Link>
        <Link to="feriados">📅 Feriados <span>›</span></Link>
        <div className="disabled">🔁 Pagos recurrentes <small>(Fase 4)</small></div>
        <Link to="respaldo">💾 Respaldo y exportación <span>›</span></Link>
        <div className="disabled">🔒 PIN de bloqueo <small>(Fase 4)</small></div>
      </nav>

      <section className="card form">
        <h3>Métodos de pago</h3>
        <Field label="💳 Tarjeta de débito descuenta de">
          <AccountSelect accounts={nonCash} value={settings.debitAccountId} onChange={(id) => db.settings.update('app', { debitAccountId: id })} />
        </Field>
        <Field label="📲 Yape está vinculado a">
          <AccountSelect accounts={nonCash} value={settings.yapeAccountId} onChange={(id) => db.settings.update('app', { yapeAccountId: id })} />
        </Field>
        <Field label="💼 Recibo el sueldo en">
          <AccountSelect accounts={nonCash} value={settings.salaryAccountId} onChange={(id) => db.settings.update('app', { salaryAccountId: id })} />
        </Field>
      </section>

      <section className="card form">
        <h3>Vista de periodos</h3>
        <Segmented<PeriodMode> value={settings.periodMode} onChange={(v) => db.settings.update('app', { periodMode: v })} options={[
          { value: 'pago', label: 'Periodo de pago' },
          { value: 'calendario', label: 'Mes calendario' },
        ]} />
        <p className="muted small">
          {settings.periodMode === 'pago'
            ? 'Del último día hábil de un mes al día anterior del último día hábil del mes siguiente. Se nombra por el mes que financia.'
            : 'Del 1 al último día de cada mes.'}
        </p>
      </section>

      <section className="card form">
        <h3>Datos</h3>
        <button className="btn ghost" onClick={async () => {
          if (confirm('Se BORRARÁN todos tus datos y se cargarán datos de ejemplo. ¿Continuar?')) await loadSampleData();
        }}>Cargar datos de ejemplo</button>
        <button className="btn danger" onClick={async () => {
          if (confirm('Se borrarán TODOS tus datos (cuentas, movimientos, ajustes). No se puede deshacer. ¿Continuar?')
            && confirm('¿Seguro? Esta es la última confirmación.')) await wipeAll();
        }}>Borrar todos los datos</button>
      </section>
      <p className="muted small center">Mis Finanzas · tus datos se guardan solo en este dispositivo.</p>
    </div>
  );
}
