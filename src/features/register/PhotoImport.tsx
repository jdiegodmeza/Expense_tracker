import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Money, PageHeader } from '../../components/ui';
import { METHOD_LABEL } from '../../db/types';
import { formatDate } from '../../domain/dates';
import { parseOcrText, type OcrResult } from '../../ocr/parse';
import { preprocessImage } from '../../ocr/preprocess';
import { recognizeText } from '../../ocr/recognize';
import { BackLink } from '../settings/BackLink';
import type { TxPrefill } from './TxForm';

/**
 * Registrar desde una captura o foto: la imagen se procesa en el celular,
 * se extrae el texto y se abre el formulario prellenado para revisar.
 * La imagen NO se guarda: solo vive en memoria mientras se lee.
 */
export function PhotoImport() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ p: 0, label: '' });
  const [result, setResult] = useState<{ parsed: OcrResult; text: string } | null>(null);
  const [error, setError] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setResult(null);
    setBusy(true);
    setProgress({ p: 0, label: 'Preparando la imagen…' });
    try {
      const canvas = await preprocessImage(file);
      const text = await recognizeText(canvas, (p, label) => setProgress({ p, label }));
      // Descartar la imagen: se libera el canvas y se limpia el input.
      canvas.width = canvas.height = 0;
      if (inputRef.current) inputRef.current.value = '';
      setResult({ parsed: parseOcrText(text), text });
    } catch (e) {
      console.error(e);
      setError('No se pudo leer la imagen. Si es la primera vez, necesitas conexión para descargar los datos de idioma (~5 MB).');
    } finally {
      setBusy(false);
    }
  };

  const continueToForm = () => {
    if (!result) return;
    const { parsed } = result;
    const prefill: TxPrefill = {
      type: parsed.type,
      amount: parsed.amount,
      date: parsed.date,
      time: parsed.time,
      counterparty: parsed.counterparty,
      method: parsed.method,
    };
    navigate('/registrar', { state: { prefill } });
  };

  const r = result?.parsed;
  return (
    <div className="page">
      <BackLink to="/registrar" label="Registrar" />
      <PageHeader title="Desde captura o foto" />
      <p className="muted small">Sube una captura de Yape, de una transferencia o una foto de una boleta. La lectura se hace en tu celular y la imagen no se guarda.</p>

      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      <button className="btn primary block" disabled={busy} onClick={() => inputRef.current?.click()}>
        📷 {result ? 'Elegir otra imagen' : 'Elegir imagen o tomar foto'}
      </button>

      {busy && (
        <div className="card">
          <p>{progress.label}</p>
          <progress value={progress.p} max={1} style={{ width: '100%' }} />
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {r && (
        <section className="card">
          <h3>Esto es lo que encontré</h3>
          <ul className="list">
            <li><span className="grow">Monto</span>{r.amount ? <Money cents={r.amount} /> : <em className="muted">no detectado</em>}</li>
            <li><span className="grow">Fecha</span>{r.date ? formatDate(r.date) : <em className="muted">no detectada (se usará hoy)</em>}</li>
            <li><span className="grow">Hora</span>{r.time ?? <em className="muted">no detectada</em>}</li>
            <li><span className="grow">Comercio o persona</span>{r.counterparty ?? <em className="muted">no detectado</em>}</li>
            <li><span className="grow">Método</span>{r.method ? METHOD_LABEL[r.method] : <em className="muted">el último usado</em>}</li>
            <li><span className="grow">Tipo</span>{r.type === 'ingreso' ? 'Ingreso' : 'Gasto'}</li>
          </ul>
          <button className="btn primary block" onClick={continueToForm}>Revisar y guardar →</button>
          <details className="raw-text">
            <summary>Ver texto leído</summary>
            <pre>{result.text || '(vacío)'}</pre>
          </details>
        </section>
      )}

      {!busy && !result && (
        <section className="card muted small">
          <strong>Consejos para una mejor lectura</strong>
          <ul>
            <li>Usa capturas de pantalla en vez de fotos cuando puedas.</li>
            <li>En boletas: buena luz, papel plano y que el TOTAL se vea completo.</li>
            <li>La primera lectura descarga el motor y los idiomas; con la app instalada, después funciona sin conexión.</li>
          </ul>
        </section>
      )}
    </div>
  );
}
