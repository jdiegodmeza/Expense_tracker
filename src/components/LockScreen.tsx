import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { wipeAll } from '../db/db';
import type { Settings } from '../db/types';
import { clearFailures, failuresLeft, lockedUntil, registerFailure, verifyPin } from '../security/pin';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

/** Pantalla de bloqueo con teclado numérico. */
export function LockScreen({ settings, onUnlock }: { settings: Settings; onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [until, setUntil] = useState(lockedUntil());
  const [now, setNow] = useState(Date.now());
  const waiting = until > now;

  // Cuenta regresiva mientras está bloqueado por intentos fallidos.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [waiting]);

  const press = (k: string) => {
    if (waiting || !k) return;
    setError('');
    if (k === '⌫') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      // Pequeña pausa para que se vea el cuarto punto antes de comprobar.
      setTimeout(() => {
        if (verifyPin(next, settings.pinHash, settings.pinSalt)) {
          clearFailures();
          onUnlock();
        } else {
          const u = registerFailure();
          setPin('');
          if (u) { setUntil(u); setNow(Date.now()); setError(''); }
          else setError(`PIN incorrecto. Te quedan ${failuresLeft()} intentos.`);
        }
      }, 120);
    }
  };

  // Teclado físico (útil en tablet o computadora).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const forgot = async () => {
    if (!confirm('Sin el PIN no se pueden recuperar los datos de este dispositivo.\n\n'
      + 'Puedes BORRAR todos los datos de la app y luego restaurar un respaldo (podrás elegir quitar el PIN). ¿Continuar?')) return;
    if (!confirm('Se borrarán TODOS los datos de este dispositivo. ¿Seguro?')) return;
    await wipeAll();
    clearFailures();
    window.location.hash = '#/';
    window.location.reload();
  };

  return (
    <div className="lock-screen">
      <div className="lock-icon"><Lock size={44} aria-hidden="true" /></div>
      <h1>Mis Finanzas</h1>
      <p className="muted">Ingresa tu PIN</p>
      <div className="pin-dots" aria-label={`${pin.length} de 4 dígitos`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
      </div>
      <p className="error lock-msg" role="alert">
        {waiting ? `Demasiados intentos. Espera ${Math.ceil((until - now) / 1000)} s.` : error}
      </p>
      <div className="keypad">
        {KEYS.map((k, i) => (
          <button key={i} type="button" disabled={!k || waiting} onClick={() => press(k)}
            aria-label={k === '⌫' ? 'Borrar' : k || undefined} className={!k ? 'blank' : ''}>{k}</button>
        ))}
      </div>
      <button type="button" className="link small" onClick={forgot}>Olvidé mi PIN</button>
    </div>
  );
}
