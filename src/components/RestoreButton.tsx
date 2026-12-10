import { FolderOpen } from 'lucide-react';
import { Ico } from './Icon';
import { useRef, useState, type ReactNode } from 'react';
import { restoreBackup, validateBackup } from '../backup/backup';
import { formatDate, todayISO } from '../domain/dates';

/** Botón "elegir archivo de respaldo" que valida, confirma y restaura. Se usa en Ajustes y en la bienvenida. */
export function RestoreButton({ label = <><Ico as={FolderOpen} /> Elegir archivo de respaldo</>, className = 'btn ghost', onDone }: {
  label?: ReactNode; className?: string; onDone?: (ok: boolean, text: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handle = async (file: File | undefined) => {
    if (ref.current) ref.current.value = '';
    if (!file) return;
    let backup;
    try {
      backup = validateBackup(JSON.parse(await file.text()));
    } catch (e) {
      return onDone?.(false, e instanceof SyntaxError ? 'El archivo no es un JSON válido.' : (e as Error).message);
    }
    const d = backup.data;
    const when = backup.exportedAt ? formatDate(todayISO(new Date(backup.exportedAt))) : '¿?';
    if (!confirm(`Respaldo del ${when}: ${d.accounts.length} cuentas y ${d.transactions.length} movimientos.\n\n`
      + 'Se REEMPLAZARÁN todos los datos actuales de este dispositivo. ¿Continuar?')) return;
    // Si el respaldo trae PIN, se puede quitar (por ejemplo, si lo olvidaste).
    const keepPin = !d.settings?.[0]?.pinHash
      || confirm('Este respaldo tiene PIN de bloqueo.\n\nAceptar = mantener el PIN\nCancelar = quitar el PIN');
    setBusy(true);
    try {
      await restoreBackup(backup, { keepPin });
      onDone?.(true, 'Respaldo restaurado.');
    } catch (e) {
      onDone?.(false, `No se pudo restaurar: ${(e as Error).message}. Tus datos actuales no se modificaron.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input ref={ref} type="file" accept="application/json,.json" hidden onChange={(e) => handle(e.target.files?.[0])} />
      <button type="button" className={className} disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'Restaurando…' : label}</button>
    </>
  );
}
