import { Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BottomNav } from './components/BottomNav';
import { ReminderSync } from './reminders/ReminderSync';
import { LockScreen } from './components/LockScreen';
import { isNative } from './native';
import { PwaPrompt } from './pwa/PwaPrompt';
import { initDatabase } from './db/db';
import { todayISO } from './domain/dates';
import { periodCfg, periodOf } from './domain/periods';
import { CardPage } from './features/cards/CardPage';
import { Dashboard } from './features/dashboard/Dashboard';
import { History } from './features/history/History';
import { Analysis } from './features/analytics/Analysis';
import { CategoryDetail } from './features/analytics/CategoryDetail';
import { Onboarding } from './features/onboarding/Onboarding';
import { PhotoImport } from './features/register/PhotoImport';
import { TxForm } from './features/register/TxForm';
import { RecurringPage } from './features/recurring/RecurringPage';
import { Savings } from './features/savings/Savings';
import { SettingsRoutes } from './features/settings/Settings';
import { PeriodContext, useHolidaySet, useSettings } from './hooks';

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    initDatabase().then(() => setReady(true)).catch((e) => setError(String(e)));
  }, []);
  if (error) return <div className="page"><p className="error">No se pudo abrir la base de datos: {error}</p></div>;
  if (!ready) return <div className="splash"><Wallet size={56} strokeWidth={1.6} aria-hidden="true" /></div>;
  return <Shell />;
}

function Shell() {
  const settings = useSettings();
  const hol = useHolidaySet();
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const locked = useAppLock(settings?.pinHash, settings !== undefined);

  // Periodo inicial = el que contiene hoy (se recalcula si cambia el modo de periodo).
  useEffect(() => {
    if (settings && hol) setPeriodKey(periodOf(todayISO(), periodCfg(settings), hol).key);
  }, [settings?.periodMode, JSON.stringify(settings?.payday), hol]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settings || !hol || !periodKey) return <div className="splash"><Wallet size={56} strokeWidth={1.6} aria-hidden="true" /></div>;
  if (!settings.onboardingDone) return <Onboarding />;
  if (locked.value) return <LockScreen settings={settings} onUnlock={locked.unlock} />;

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
            <Route path="/analisis" element={<Analysis />} />
            <Route path="/analisis/categoria/:id" element={<CategoryDetail />} />
            <Route path="/ahorro" element={<Savings />} />
            <Route path="/pagos" element={<RecurringPage />} />
            <Route path="/tarjeta/:id" element={<CardPage />} />
            <Route path="/ajustes/*" element={<SettingsRoutes />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <BottomNav />
        {!isNative && <PwaPrompt />}
        {isNative && <ReminderSync />}
      </HashRouter>
    </PeriodContext.Provider>
  );
}

/** Minutos en segundo plano tras los cuales se vuelve a pedir el PIN. */
const RELOCK_MS = 60_000;

/**
 * Estado de bloqueo por PIN: bloqueada al abrir la app si hay PIN, y otra vez
 * si estuvo más de 1 minuto en segundo plano. Activar el PIN en Ajustes no bloquea al instante.
 */
function useAppLock(pinHash: string | undefined, loaded: boolean) {
  const [value, setValue] = useState<boolean | null>(null);
  const hiddenAt = useRef<number | null>(null);
  const pinRef = useRef(pinHash);
  pinRef.current = pinHash;

  useEffect(() => {
    if (loaded && value === null) setValue(!!pinHash);
  }, [loaded, pinHash, value]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (pinRef.current && hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_MS) setValue(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return { value: !!value && !!pinHash, unlock: () => setValue(false) };
}
