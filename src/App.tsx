import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { Empty, PageHeader } from './components/ui';
import { initDatabase } from './db/db';
import { todayISO } from './domain/dates';
import { periodOf } from './domain/periods';
import { Dashboard } from './features/dashboard/Dashboard';
import { History } from './features/history/History';
import { Onboarding } from './features/onboarding/Onboarding';
import { PhotoImport } from './features/register/PhotoImport';
import { TxForm } from './features/register/TxForm';
import { SettingsRoutes } from './features/settings/Settings';
import { PeriodContext, useHolidaySet, useSettings } from './hooks';

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    initDatabase().then(() => setReady(true)).catch((e) => setError(String(e)));
  }, []);
  if (error) return <div className="page"><p className="error">No se pudo abrir la base de datos: {error}</p></div>;
  if (!ready) return <div className="splash">💸</div>;
  return <Shell />;
}

function Shell() {
  const settings = useSettings();
  const hol = useHolidaySet();
  const [periodKey, setPeriodKey] = useState<string | null>(null);

  // Periodo inicial = el que contiene hoy (se recalcula si cambia el modo de periodo).
  useEffect(() => {
    if (settings && hol) setPeriodKey(periodOf(todayISO(), settings.periodMode, hol).key);
  }, [settings?.periodMode, hol]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings || !hol || !periodKey) return <div className="splash">💸</div>;
  if (!settings.onboardingDone) return <Onboarding />;

  return (
    <PeriodContext.Provider value={{ periodKey, setPeriodKey }}>
      <HashRouter>
        <main className="app">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/registrar" element={<TxForm key="new" />} />
            <Route path="/registrar/foto" element={<PhotoImport />} />
            <Route path="/editar/:id" element={<TxForm key="edit" />} />
            <Route path="/historial" element={<History />} />
            <Route path="/ahorro" element={<Pending title="Ahorro" phase={3} />} />
            <Route path="/ajustes/*" element={<SettingsRoutes />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <BottomNav />
      </HashRouter>
    </PeriodContext.Provider>
  );
}

function Pending({ title, phase }: { title: string; phase: number }) {
  return (
    <div className="page">
      <PageHeader title={title} />
      <Empty>🚧 Disponible en la Fase {phase}.</Empty>
    </div>
  );
}
