import { Download, Share2, Sheet } from 'lucide-react';
import { Ico } from '../../components/Icon';
import { useState } from 'react';
import { RestoreButton } from '../../components/RestoreButton';
import { PageHeader } from '../../components/ui';
import { backupFilename, buildBackup, buildCsv, csvFilename, saveFile } from '../../backup/backup';
import { db } from '../../db/db';
import { formatDate, todayISO } from '../../domain/dates';
import { useAccountMap, useCategoryMap, useSettings, useTransactions } from '../../hooks';
import { isNative } from '../../native';
import { BackLink } from './BackLink';

/** Ajustes > Respaldo y exportación. */
export function BackupSettings() {
  const settings = useSettings();
  const txs = useTransactions();
  const accounts = useAccountMap();
  const categories = useCategoryMap();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!settings || !txs) return null;

  const exportJson = async (share: boolean) => {
    setMsg(null);
    setBusy(true);
    try {
      const backup = await buildBackup();
      const saved = await saveFile(JSON.stringify(backup), backupFilename(), 'application/json', share);
      if (saved) {
        await db.settings.update('app', { lastBackupAt: Date.now() });
        setMsg({ ok: true, text: share ? 'Respaldo listo para compartir.' : isNative ? `Respaldo guardado en Documentos/MisFinanzas/${backupFilename()}.` : 'Respaldo descargado (carpeta Descargas).' });
      }
    } catch (e) {
      setMsg({ ok: false, text: `No se pudo crear el respaldo: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    setMsg(null);
    await saveFile(buildCsv(txs, accounts, categories), csvFilename(), 'text/csv;charset=utf-8', false);
    setMsg({ ok: true, text: `${txs.length} movimientos exportados a CSV${isNative ? ` (Documentos/MisFinanzas/${csvFilename()})` : ''}.` });
  };

  const last = settings.lastBackupAt;
  const canShare = isNative || typeof navigator.canShare === 'function';

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="Respaldo" />
      <p className="muted small">
        Tus datos se guardan solo en {isNative ? 'esta app' : 'este navegador'}. Si borras los datos {isNative ? 'de la app' : 'de Chrome'}, desinstalas la app o cambias de celular,
        se pierden. Guarda un respaldo seguido, por ejemplo en Google Drive.
      </p>
      <p className={last ? '' : 'error'}>
        Último respaldo: <strong>{last ? `${formatDate(todayISO(new Date(last)))}` : 'nunca'}</strong>
      </p>

      <section className="card form">
        <h3>Respaldo completo (JSON)</h3>
        <p className="muted small">Incluye cuentas, movimientos, categorías, feriados, metas, deseos, recurrentes y ajustes.</p>
        {canShare && (
          <button className="btn primary" disabled={busy} onClick={() => exportJson(true)}><Ico as={Share2} /> Guardar en Drive o compartir</button>
        )}
        <button className={`btn ${canShare ? 'ghost' : 'primary'}`} disabled={busy} onClick={() => exportJson(false)}><Ico as={Download} /> Descargar archivo</button>
      </section>

      <section className="card form">
        <h3>Restaurar respaldo</h3>
        <p className="muted small">Reemplaza todos los datos de este dispositivo por los del archivo. Úsalo al cambiar de celular o de navegador.</p>
        <RestoreButton onDone={(ok, text) => setMsg({ ok, text })} />
      </section>

      <section className="card form">
        <h3>Exportar movimientos (CSV)</h3>
        <p className="muted small">Para abrir en Excel: separador ";" y UTF-8. Es solo una exportación; para restaurar usa el respaldo JSON.</p>
        <button className="btn ghost" disabled={busy || txs.length === 0} onClick={exportCsv}><Ico as={Sheet} /> Exportar {txs.length} movimientos</button>
      </section>

      {msg && <p className={msg.ok ? 'notice' : 'error'}>{msg.text}</p>}
    </div>
  );
}
