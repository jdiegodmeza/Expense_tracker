import { useState } from 'react';
import { prepareOcr } from './recognize';

export type OcrPrepState = { state: 'idle' | 'busy' | 'ok' | 'error'; text: string };

const READY_KEY = 'mf-ocr-ready';
export const ocrMarkedReady = () => localStorage.getItem(READY_KEY) === '1';

/** Descargar y dejar listo el lector de fotos (para usarlo sin conexión). */
export function useOcrPrep() {
  const [ocr, setOcr] = useState<OcrPrepState>(
    ocrMarkedReady() ? { state: 'ok', text: 'Lectura de fotos lista.' } : { state: 'idle', text: '' },
  );
  const prepare = async () => {
    setOcr({ state: 'busy', text: 'Descargando…' });
    try {
      await prepareOcr((p, s) => setOcr({ state: 'busy', text: `${s} ${Math.round(p * 100)}%` }));
      localStorage.setItem(READY_KEY, '1');
      setOcr({ state: 'ok', text: 'Lectura de fotos lista. Ya funciona sin conexión.' });
    } catch (e) {
      setOcr({ state: 'error', text: `No se pudo descargar: ${(e as Error).message}. Revisa tu conexión e inténtalo otra vez.` });
    }
  };
  return { ocr, prepare };
}
