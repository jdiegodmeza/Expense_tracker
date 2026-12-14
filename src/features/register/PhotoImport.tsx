import { Camera, Check, Copy, Images } from 'lucide-react';
import { PHOTO_USED_KEY } from '../../components/WelcomeGuide';
import { Ico } from '../../components/Icon';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Money, PageHeader } from '../../components/ui';
import { METHOD_LABEL } from '../../db/types';
import { formatDate } from '../../domain/dates';
import { normalizeName } from '../../domain/duplicates';
import { useSettings } from '../../hooks';
import type { OcrResult } from '../../ocr/parse';
import { LOW_CONFIDENCE, readReceipt, type ReceiptReading, type Rotation } from '../../ocr/recognize';
import { BackLink } from '../settings/BackLink';
import { BATCH_MAX } from '../../domain/batch';
import { BatchImport } from './BatchImport';
import type { TxPrefill } from './TxForm';

const KIND_LABEL: Record<NonNullable<OcrResult['kind']>, string> = {
  yape: 'Captura de Yape',
  transferencia: 'Constancia de transferencia',
  voucher: 'Voucher de tarjeta (POS)',
  boleta: 'Boleta o ticket',
  movimiento: 'Consumo con tarjeta (app del banco)',
};


/**
 * Registrar desde una captura o foto: la imagen se procesa en el celular,
 * se extrae el texto y se abre el formulario prellenado para revisar.
 * La imagen NO se guarda: solo vive en memoria mientras estás en esta pantalla
 * (para poder girarla y volver a leerla) y se descarta al salir.
 */
export function PhotoImport() {
  const navigate = useNavigate();
  const settings = useSettings();
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ p: 0, label: '' });
  const [reading, setReading] = useState<ReceiptReading | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [batch, setBatch] = useState<{ files: File[]; truncated: number } | null>(null);

  // Liberar la vista previa al cambiar de imagen o salir de la pantalla.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const read = async (f: File, rot: Rotation, autoRotate = false) => {
    setError('');
    setReading(null);
    setBusy(true);
    setProgress({ p: 0, label: 'Preparando la imagen…' });
    try {
      const r = await readReceipt(f, { rotate: rot, autoRotate }, (p, label) => setProgress({ p, label }));
      if (r.autoRotated) setRotation(r.rotation); // girar también la vista previa
      setReading(r);
      localStorage.setItem(PHOTO_USED_KEY, '1'); // para la guía de primeros pasos
      localStorage.setItem('mf-ocr-ready', '1');
    } catch (e) {
      console.error(e);
      setError('No se pudo leer la imagen. Si es la primera vez, necesitas conexión para descargar los datos de idioma (~5 MB).');
    } finally {
      setBusy(false);
    }
  };

  const pick = (f: File | undefined) => {
    if (galleryRef.current) galleryRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setRotation(0);
    read(f, 0, true);
  };

  // Galería: con varias imágenes se pasa a la lista de revisión en lote.
  const pickMany = (list: FileList | null) => {
    const all = list ? [...list] : [];
    if (all.length <= 1) return pick(all[0]);
    if (galleryRef.current) galleryRef.current.value = '';
    setFile(null);
    setPreview(null);
    setReading(null);
    setBatch({ files: all.slice(0, BATCH_MAX), truncated: Math.max(0, all.length - BATCH_MAX) });
  };

  const rotate = (delta: 90 | -90) => {
    if (!file) return;
    const r = (((rotation + delta) % 360) + 360) % 360 as Rotation;
    setRotation(r);
    read(file, r);
  };

  // Aplicar los nombres aprendidos: si antes corregiste "HIPERMERCADOS TOTTUS S.A." por "Tottus".
  const parsed = reading?.parsed;
  const learned = parsed?.counterparty ? settings?.merchantAliases?.[normalizeName(parsed.counterparty)] : undefined;
  const counterparty = learned ?? parsed?.counterparty;

  const continueToForm = () => {
    if (!parsed) return;
    const prefill: TxPrefill = {
      type: parsed.type,
      amount: parsed.amount,
      date: parsed.date,
      time: parsed.time,
      counterparty,
      note: parsed.note,
      ocrCounterparty: parsed.counterparty,
      fromPhoto: true,
      method: parsed.method,
    };
    navigate('/registrar', { state: { prefill } });
  };

  const copyText = async () => {
    if (!reading) return;
    try {
      await navigator.clipboard.writeText(reading.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('No se pudo copiar. Mantén presionado el texto para seleccionarlo.');
    }
  };

  const lowConfidence = reading && reading.confidence < LOW_CONFIDENCE;

  return (
    <div className="page">
      <BackLink to="/registrar" label="Registrar" />
      <PageHeader title="Desde captura o foto" />
      {batch ? (
        <BatchImport files={batch.files} truncated={batch.truncated} onCancel={() => setBatch(null)} />
      ) : (<>
      <p className="muted small">Sube una captura de Yape o de una transferencia, o toma una foto a un voucher de tarjeta (POS) o una boleta. En la galería puedes elegir varias a la vez (hasta {BATCH_MAX}). La lectura se hace en tu celular y las imágenes no se guardan.</p>

      <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => pickMany(e.target.files)} />
      {/* capture="environment" abre directo la cámara trasera (ideal para vouchers y boletas) */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div className="actions">
        <button className="btn primary" disabled={busy} onClick={() => cameraRef.current?.click()}><Ico as={Camera} /> Tomar foto</button>
        <button className="btn ghost" disabled={busy} onClick={() => galleryRef.current?.click()}><Ico as={Images} /> Galería</button>
      </div>

      {preview && (
        <div className="card ocr-preview">
          <img src={preview} alt="Imagen a leer" style={{ transform: `rotate(${rotation}deg)` }} />
          <div className="actions">
            <button className="btn small ghost" disabled={busy} onClick={() => rotate(-90)} aria-label="Girar a la izquierda">↺ Girar</button>
            <button className="btn small ghost" disabled={busy} onClick={() => rotate(90)} aria-label="Girar a la derecha">Girar ↻</button>
          </div>
          <p className="muted small center">¿Salió de lado o al revés? Gírala y se vuelve a leer.</p>
        </div>
      )}

      {busy && (
        <div className="card">
          <p>{progress.label}</p>
          <progress value={progress.p} max={1} style={{ width: '100%' }} />
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {parsed && reading && (
        <section className="card">
          <h3>Esto es lo que encontré</h3>
          {parsed.kind && <p className="muted small">Comprobante: <strong>{KIND_LABEL[parsed.kind]}</strong></p>}
          {parsed.warning && <p className="notice warn">{parsed.warning}</p>}
          {reading.autoRotated && (
            <p className="notice">La foto estaba girada; la enderecé para leerla.</p>
          )}
          {lowConfidence && (
            <p className="notice warn">La imagen se leyó con dificultad ({Math.round(reading.confidence)}% de confianza). Revisa bien los datos o toma otra foto con más luz.</p>
          )}
          <ul className="list">
            <li><span className="grow">Monto</span>{parsed.amount ? <Money cents={parsed.amount} /> : <em className="muted">no detectado</em>}</li>
            <li><span className="grow">Fecha</span>{parsed.date ? formatDate(parsed.date) : <em className="muted">no detectada (se usará hoy)</em>}</li>
            <li><span className="grow">Hora</span>{parsed.time ?? <em className="muted">no detectada</em>}</li>
            <li>
              <span className="grow">Comercio o persona</span>
              <span className="right">
                {counterparty ?? <em className="muted">no detectado</em>}
                {learned && <small className="muted block">aprendido de "{parsed.counterparty}"</small>}
              </span>
            </li>
            {parsed.note && <li><span className="grow">Nota</span><span className="right">{parsed.note}</span></li>}
            <li><span className="grow">Método</span>{parsed.method ? METHOD_LABEL[parsed.method] : <em className="muted">el último usado</em>}</li>
            <li><span className="grow">Tipo</span>{parsed.type === 'ingreso' ? 'Ingreso' : 'Gasto'}</li>
          </ul>
          <button className="btn primary block" onClick={continueToForm}>Revisar y guardar →</button>
          <details className="raw-text">
            <summary>Ver texto leído{reading.pass > 1 ? ' (2.º intento)' : ''}</summary>
            <button className="btn small ghost" onClick={copyText}>{copied ? <><Ico as={Check} size={16} /> Copiado</> : <><Ico as={Copy} size={16} /> Copiar texto</>}</button>
            <pre>{reading.text || '(vacío)'}</pre>
          </details>
        </section>
      )}

      {!busy && !reading && !preview && (
        <section className="card muted small">
          <strong>Consejos para una mejor lectura</strong>
          <ul>
            <li>Usa capturas de pantalla en vez de fotos cuando puedas.</li>
            <li>Vouchers de tarjeta (POS) y boletas: buena luz, sin flash directo, papel plano y que el TOTAL o IMPORTE se vea completo.</li>
            <li>Encuadra solo el papel; si queda mesa alrededor, la app intenta recortarla.</li>
            <li>El papel térmico de los vouchers se borra con el tiempo: tómale la foto el mismo día.</li>
            <li>La primera lectura descarga el motor y los idiomas; con la app instalada, después funciona sin conexión.</li>
          </ul>
        </section>
      )}
      </>)}
    </div>
  );
}
