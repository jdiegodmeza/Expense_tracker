import { Camera, FolderOpen, Wallet } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useState } from 'react';
import { AccountForm, emptyAccount, type AccountDraft } from '../../components/AccountForm';
import { RestoreButton } from '../../components/RestoreButton';
import { Field, Money } from '../../components/ui';
import { db, newId } from '../../db/db';
import { loadSampleData } from '../../db/sample';
import { ACCOUNT_KIND_LABEL, type Account } from '../../db/types';
import { todayISO } from '../../domain/dates';
import { PaydayPicker } from '../../components/PaydayPicker';
import { isNative } from '../../native';
import { useOcrPrep } from '../../ocr/useOcrPrep';
import { useAccounts, useHolidaySet, useSettings } from '../../hooks';

/** Asistente de configuración inicial (solo la primera vez). */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const accounts = useAccounts();
  const settings = useSettings();
  const hol = useHolidaySet();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const { ocr, prepare } = useOcrPrep();
  const [ocrLater, setOcrLater] = useState(false);

  const start = async () => {
    // Cuenta "Efectivo" incluida por defecto.
    if ((await db.accounts.count()) === 0) {
      await db.accounts.add({
        id: newId(), name: 'Efectivo', institution: '—', kind: 'efectivo', isSavings: false,
        initialBalance: 0, initialDate: todayISO(), archived: false, order: 0,
      });
    }
    setStep(1);
  };

  const saveAccount = async (d: AccountDraft) => {
    if (editing && editing !== 'new') await db.accounts.update(editing.id, d);
    else await db.accounts.add({ ...d, id: newId(), archived: false, order: accounts?.length ?? 0 });
    setEditing(null);
  };

  if (!accounts || !settings || !hol) return null;
  const nonCash = accounts.filter((a) => a.kind !== 'efectivo' && a.kind !== 'credito');

  return (
    <div className="onboarding">
      {step > 0 && <div className="steps">Paso {step} de 3</div>}

      {/* Lector de fotos: se ofrece al empezar para que se descargue mientras configuras.
          En la app de Android ya viene incluido. */}
      {step > 0 && !isNative && !ocrLater && (
        ocr.state === 'idle' || ocr.state === 'error' ? (
          <section className="card ocr-offer">
            <div className="inline-ico"><Camera size={20} aria-hidden="true" /><strong>Registrar gastos con una foto</strong></div>
            <p className="small">
              Para leer capturas de Yape, de tu banco, boletas y vouchers, la app descarga su lector de texto
              (unos 5 MB, una sola vez). Después funciona sin internet. Te recomendamos hacerlo ahora con Wi-Fi:
              puedes seguir configurando mientras se descarga.
            </p>
            {ocr.state === 'error' && <p className="error small">{ocr.text}</p>}
            <div className="row-actions">
              <button className="btn primary" onClick={() => void prepare()}>{ocr.state === 'error' ? 'Reintentar' : 'Descargar ahora'}</button>
              <button className="btn ghost" onClick={() => setOcrLater(true)}>Más tarde</button>
            </div>
          </section>
        ) : (
          <p className={`ocr-status small ${ocr.state === 'ok' ? 'ok' : ''}`} role="status">
            <Camera size={16} aria-hidden="true" /> {ocr.state === 'ok' ? 'Lectura de fotos lista.' : `Descargando el lector de fotos: ${ocr.text}`}
          </p>
        )
      )}

      {step === 0 && (
        <section className="card center">
          <div className="hero"><Wallet size={56} strokeWidth={1.6} aria-hidden="true" /></div>
          <h1>Mis Finanzas</h1>
          <p>Controla tus gastos, ingresos y ahorros en soles. Todo se guarda solo en este celular.</p>
          <button className="btn primary block" onClick={start}>Empezar configuración</button>
          <button className="btn ghost block" onClick={async () => {
            if (confirm('Se cargarán cuentas y movimientos de ejemplo para probar la app. Luego puedes borrarlos en Ajustes. ¿Continuar?')) await loadSampleData();
          }}>Probar con datos de ejemplo</button>
          <RestoreButton label={<><Ico as={FolderOpen} /> Restaurar un respaldo</>} className="btn ghost block" onDone={(ok, text) => { if (ok) window.location.hash = '#/'; else alert(text); }} />
          <p className="muted small">¿Cambiaste de celular? Restaura el archivo de respaldo que guardaste.</p>
        </section>
      )}

      {step === 1 && (
        <section>
          <h2>Tus cuentas</h2>
          <p className="muted">Crea las cuentas donde tienes tu dinero. No necesitas números de cuenta ni de tarjeta.</p>
          {editing ? (
            <div className="card">
              <AccountForm
                initial={editing === 'new' ? emptyAccount() : editing}
                onSave={saveAccount}
                onCancel={() => setEditing(null)}
              />
            </div>
          ) : (
            <>
              <ul className="list card">
                {accounts.map((a) => (
                  <li key={a.id} onClick={() => setEditing(a)} className="clickable">
                    <div>
                      <strong>{a.name}</strong>
                      <small className="muted"> {a.institution !== '—' && a.institution} · {ACCOUNT_KIND_LABEL[a.kind]}{a.isSavings && ' · Ahorro'}</small>
                    </div>
                    <Money cents={a.initialBalance} />
                  </li>
                ))}
              </ul>
              <button className="btn ghost block" onClick={() => setEditing('new')}>+ Agregar cuenta</button>
              <p className="muted small">Toca una cuenta para editarla (por ejemplo, el saldo de Efectivo).</p>
              <div className="actions">
                <button className="btn primary" disabled={nonCash.length === 0} onClick={async () => {
                  // Valores por defecto: la primera cuenta bancaria para todo.
                  const first = nonCash[0].id;
                  await db.settings.update('app', {
                    debitAccountId: settings.debitAccountId ?? first,
                    yapeAccountId: settings.yapeAccountId ?? first,
                    salaryAccountId: settings.salaryAccountId ?? first,
                  });
                  setStep(2);
                }}>Siguiente</button>
              </div>
              {nonCash.length === 0 && <p className="muted small">Agrega al menos una cuenta bancaria o billetera.</p>}
            </>
          )}
        </section>
      )}

      {step === 2 && (
        <section>
          <h2>Métodos de pago</h2>
          <p className="muted">Así la app llena la cuenta sola cuando registras un movimiento.</p>
          <div className="card form">
            <Field label="Tarjeta de débito descuenta de">
              <AccountSelect accounts={nonCash} value={settings.debitAccountId}
                onChange={(id) => db.settings.update('app', { debitAccountId: id })} />
            </Field>
            <Field label="Yape está vinculado a">
              <AccountSelect accounts={nonCash} value={settings.yapeAccountId}
                onChange={(id) => db.settings.update('app', { yapeAccountId: id })} />
            </Field>
            <p className="muted small">Transferencia: eliges la cuenta cada vez que registras.<br />Efectivo: usa la cuenta "Efectivo".</p>
          </div>
          <div className="actions">
            <button className="btn ghost" onClick={() => setStep(1)}>Atrás</button>
            <button className="btn primary" onClick={() => setStep(3)}>Siguiente</button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <h2>Día de pago</h2>
          <div className="card form">
            <p><strong>¿Cuándo te pagan?</strong></p>
            <PaydayPicker settings={settings} hol={hol} />
            <Field label="Recibo el sueldo en">
              <AccountSelect accounts={nonCash} value={settings.salaryAccountId}
                onChange={(id) => db.settings.update('app', { salaryAccountId: id })} />
            </Field>
          </div>
          <div className="actions">
            <button className="btn ghost" onClick={() => setStep(2)}>Atrás</button>
            <button className="btn primary" onClick={() => db.settings.update('app', { onboardingDone: true, showWelcome: true })}>Terminar</button>
          </div>
        </section>
      )}
    </div>
  );
}

export function AccountSelect({ accounts, value, onChange, placeholder = 'Elegir cuenta…' }: {
  accounts: Account[]; value?: string; onChange: (id: string) => void; placeholder?: string;
}) {
  const v = value && accounts.some((a) => a.id === value) ? value : '';
  return (
    <select value={v} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>{placeholder}</option>
      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}
