import { useState } from 'react';
import { Field, PageHeader } from '../../components/ui';
import { db } from '../../db/db';
import { useSettings } from '../../hooks';
import { clearFailures, hashPin, isValidPin, newSalt, verifyPin } from '../../security/pin';
import { BackLink } from './BackLink';

/** Campo para escribir un PIN de 4 dígitos (oculto, teclado numérico). */
function PinInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} pattern="\d{4}" className="pin-input"
      value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))} />
  );
}

export function PinSettings() {
  const settings = useSettings();
  const [mode, setMode] = useState<'idle' | 'set' | 'change' | 'remove'>('idle');
  const [current, setCurrent] = useState('');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  if (!settings) return null;
  const hasPin = !!settings.pinHash;

  const reset = (m: typeof mode = 'idle') => { setMode(m); setCurrent(''); setPin1(''); setPin2(''); setError(''); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode !== 'set' && !verifyPin(current, settings.pinHash, settings.pinSalt)) return setError('El PIN actual no es correcto.');
    if (mode === 'remove') {
      await db.settings.update('app', { pinHash: undefined, pinSalt: undefined });
      clearFailures();
      setMsg('PIN desactivado.');
      return reset();
    }
    if (!isValidPin(pin1)) return setError('El PIN debe tener exactamente 4 dígitos.');
    if (pin1 !== pin2) return setError('Los dos PIN no coinciden.');
    const salt = newSalt();
    await db.settings.update('app', { pinHash: hashPin(pin1, salt), pinSalt: salt });
    clearFailures();
    setMsg(mode === 'set' ? '🔒 PIN activado. Se pedirá al abrir la app.' : 'PIN cambiado.');
    reset();
  };

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="PIN de bloqueo" />

      <section className="card">
        <p><strong>Estado:</strong> {hasPin ? '🔒 Activado' : 'Desactivado'}</p>
        <p className="muted small">
          Con el PIN activado, la app lo pide al abrirse y al volver después de más de 1 minuto en segundo plano.
        </p>
        {mode === 'idle' && (
          <div className="actions">
            {hasPin ? (
              <>
                <button className="btn ghost" onClick={() => reset('remove')}>Desactivar</button>
                <button className="btn primary" onClick={() => reset('change')}>Cambiar PIN</button>
              </>
            ) : (
              <button className="btn primary block" onClick={() => reset('set')}>Activar PIN</button>
            )}
          </div>
        )}
        {msg && mode === 'idle' && <p className="notice">{msg}</p>}
      </section>

      {mode !== 'idle' && (
        <form className="card form" onSubmit={submit}>
          <h3>{mode === 'set' ? 'Elige un PIN de 4 dígitos' : mode === 'change' ? 'Cambiar PIN' : 'Desactivar PIN'}</h3>
          {mode !== 'set' && (
            <Field label="PIN actual"><PinInput value={current} onChange={setCurrent} autoFocus /></Field>
          )}
          {mode !== 'remove' && (
            <>
              <Field label="Nuevo PIN"><PinInput value={pin1} onChange={setPin1} autoFocus={mode === 'set'} /></Field>
              <Field label="Repite el nuevo PIN"><PinInput value={pin2} onChange={setPin2} /></Field>
            </>
          )}
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => reset()}>Cancelar</button>
            <button type="submit" className="btn primary">{mode === 'remove' ? 'Desactivar' : 'Guardar'}</button>
          </div>
        </form>
      )}

      <section className="card notice warn small">
        <strong>⚠️ Es una protección básica.</strong> Evita que alguien que toma tu celular vea tus finanzas de un vistazo,
        pero no cifra tus datos: el PIN se guarda solo como hash, y un PIN de 4 dígitos se puede adivinar con tiempo y
        conocimientos técnicos. Tus respaldos (JSON) tampoco están protegidos: guárdalos en un lugar seguro.
        <br /><br />
        <strong>Si olvidas el PIN</strong> no hay forma de recuperarlo: tendrás que borrar los datos de la app y
        restaurar un respaldo. Al restaurar podrás elegir quitar el PIN.
      </section>
    </div>
  );
}
