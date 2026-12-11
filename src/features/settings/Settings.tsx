import { BellRing, CalendarDays, HardDriveDownload, Landmark, Lock, Repeat, Smartphone, Tags } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Field, PageHeader, Segmented } from '../../components/ui';
import { getTheme, setTheme, type ThemeChoice } from '../../theme/theme';
import { db, wipeAll } from '../../db/db';
import { loadSampleData } from '../../db/sample';
import type { PeriodMode } from '../../domain/periods';
import { useAccounts, useHolidaySet, useSettings } from '../../hooks';
import { AccountSelect } from '../onboarding/Onboarding';
import { AccountsSettings } from './AccountsSettings';
import { AppSettings } from './AppSettings';
import { BackupSettings } from './BackupSettings';
import { CategoriesSettings } from './CategoriesSettings';
import { HolidaysSettings } from './HolidaysSettings';
import { PinSettings } from './PinSettings';
import { RemindersSettings } from './RemindersSettings';
import { PaydayPicker } from '../../components/PaydayPicker';

export function SettingsRoutes() {
  return (
    <Routes>
      <Route index element={<SettingsHome />} />
      <Route path="cuentas" element={<AccountsSettings />} />
      <Route path="categorias" element={<CategoriesSettings />} />
      <Route path="feriados" element={<HolidaysSettings />} />
      <Route path="respaldo" element={<BackupSettings />} />
      <Route path="pin" element={<PinSettings />} />
      <Route path="app" element={<AppSettings />} />
      <Route path="recordatorios" element={<RemindersSettings />} />
    </Routes>
  );
}

function SettingsHome() {
  const settings = useSettings();
  const hol = useHolidaySet();
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme);
  const accounts = useAccounts();
  if (!settings || !accounts || !hol) return null;
  const nonCash = accounts.filter((a) => a.kind !== 'efectivo' && a.kind !== 'credito');
  const creditCards = accounts.filter((a) => a.kind === 'credito');

  return (
    <div className="page wide">
      <PageHeader title="Ajustes" />
      <nav className="card list menu">
        <Link to="cuentas"><span><Ico as={Landmark} /> Cuentas</span> <span>›</span></Link>
        <Link to="categorias"><span><Ico as={Tags} /> Categorías</span> <span>›</span></Link>
        <Link to="feriados"><span><Ico as={CalendarDays} /> Feriados</span> <span>›</span></Link>
        <Link to="/pagos"><span><Ico as={Repeat} /> Pagos recurrentes</span> <span>›</span></Link>
        <Link to="recordatorios"><span><Ico as={BellRing} /> Recordatorios</span> <span>{settings.reminders?.enabled ? 'Activados ›' : '›'}</span></Link>
        <Link to="respaldo"><span><Ico as={HardDriveDownload} /> Respaldo y exportación</span> <span>›</span></Link>
        <Link to="app"><span><Ico as={Smartphone} /> App: instalar y sin conexión</span> <span>›</span></Link>
        <Link to="pin"><span><Ico as={Lock} /> PIN de bloqueo</span> <span>{settings.pinHash ? 'Activado ›' : '›'}</span></Link>
      </nav>

      <section className="card form">
        <h3>Métodos de pago</h3>
        <Field label="Tarjeta de débito descuenta de">
          <AccountSelect accounts={nonCash} value={settings.debitAccountId} onChange={(id) => db.settings.update('app', { debitAccountId: id })} />
        </Field>
        <Field label="Yape está vinculado a">
          <AccountSelect accounts={nonCash} value={settings.yapeAccountId} onChange={(id) => db.settings.update('app', { yapeAccountId: id })} />
        </Field>
        {creditCards.length > 0 && (
          <Field label="Tarjeta de crédito por defecto">
            <AccountSelect accounts={creditCards} value={settings.creditAccountId ?? creditCards[0].id} onChange={(id) => db.settings.update('app', { creditAccountId: id })} />
          </Field>
        )}
        <Field label="Recibo el sueldo en">
          <AccountSelect accounts={nonCash} value={settings.salaryAccountId} onChange={(id) => db.settings.update('app', { salaryAccountId: id })} />
        </Field>
      </section>

      <section className="card form">
        <h3>Tema</h3>
        <Segmented<ThemeChoice> value={theme} onChange={(v) => { setTheme(v); setThemeState(v); }} options={[
          { value: 'auto', label: 'Automático' },
          { value: 'claro', label: 'Claro' },
          { value: 'oscuro', label: 'Oscuro' },
        ]} />
        <p className="muted small">Automático sigue el modo claro u oscuro de tu celular.</p>
      </section>

      <section className="card form">
        <h3>Día de pago</h3>
        <PaydayPicker settings={settings} hol={hol} />
      </section>

      <section className="card form">
        <h3>Vista de periodos</h3>
        <Segmented<PeriodMode> value={settings.periodMode} onChange={(v) => db.settings.update('app', { periodMode: v })} options={[
          { value: 'pago', label: 'Periodo de pago' },
          { value: 'calendario', label: 'Mes calendario' },
        ]} />
        <p className="muted small">
          {settings.periodMode === 'pago'
            ? 'De un día de pago al día anterior del siguiente (según tu día de pago).'
            : 'Del 1 al último día de cada mes.'}
        </p>
      </section>

      <section className="card form">
        <h3>Datos</h3>
        <div className="row-actions">
        <button className="btn ghost" onClick={async () => {
          if (confirm('Se BORRARÁN todos tus datos y se cargarán datos de ejemplo. ¿Continuar?')) await loadSampleData();
        }}>Cargar datos de ejemplo</button>
        <button className="btn danger" onClick={async () => {
          if (confirm('Se borrarán TODOS tus datos (cuentas, movimientos, ajustes). No se puede deshacer. ¿Continuar?')
            && confirm('¿Seguro? Esta es la última confirmación.')) await wipeAll();
        }}>Borrar todos los datos</button>
        </div>
        {!settings.showWelcome && (
          <button className="link" onClick={() => { void db.settings.update('app', { showWelcome: true }); window.location.hash = '#/'; }}>
            Mostrar primeros pasos
          </button>
        )}
      </section>
      <p className="muted small center">Mis Finanzas · tus datos se guardan solo en este dispositivo.</p>
    </div>
  );
}
