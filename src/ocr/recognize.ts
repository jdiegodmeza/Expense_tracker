import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { parseOcrText, type OcrResult } from './parse';
import { preprocessImage, type PreprocessOptions } from './preprocess';

/**
 * OCR en el dispositivo con Tesseract.js (español + inglés).
 * Todos los archivos (worker, núcleo WASM, idiomas) se sirven desde /ocr de la
 * propia app. Tesseract guarda los idiomas en IndexedDB tras la primera carga,
 * y el service worker guarda el resto, así funciona sin conexión.
 */
let workerPromise: Promise<Worker> | null = null;
let progressCb: ((p: number, status: string) => void) | null = null;

const asset = (p: string) => new URL(`ocr/${p}`, document.baseURI).href;

/**
 * Descarga y deja listo el motor de lectura (para usarlo luego sin conexión).
 * El service worker guarda los archivos y Tesseract guarda los idiomas en IndexedDB.
 */
export async function prepareOcr(onProgress?: (p: number, status: string) => void): Promise<void> {
  progressCb = (p, s) => onProgress?.(p, STATUS_ES[s] ?? s);
  try {
    await getWorker();
  } finally {
    progressCb = null;
  }
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker(['spa', 'eng'], OEM.LSTM_ONLY, {
      workerPath: asset('worker.min.js'),
      corePath: asset('core'),
      langPath: asset('lang'),
      // Worker cargado desde su URL (no como blob) para que el service worker lo sirva sin conexión.
      workerBlobURL: false,
      logger: (m) => progressCb?.(m.progress, m.status),
    }).catch((e) => {
      workerPromise = null; // permitir reintentar
      throw e;
    });
  }
  return workerPromise;
}

const STATUS_ES: Record<string, string> = {
  'loading tesseract core': 'Cargando el motor de lectura…',
  'initializing tesseract': 'Iniciando…',
  'loading language traineddata': 'Cargando idiomas…',
  'loading language traineddata (from cache)': 'Cargando idiomas…',
  'initializing api': 'Preparando…',
  'recognizing text': 'Leyendo el texto…',
};

export interface RecognizeOutput { text: string; confidence: number }

/** Lee el texto de una imagen ya preprocesada. `psm` = modo de segmentación de página de Tesseract. */
export async function recognizeText(
  image: HTMLCanvasElement,
  onProgress?: (progress: number, label: string) => void,
  psm: PSM = PSM.AUTO,
): Promise<RecognizeOutput> {
  progressCb = (p, s) => onProgress?.(p, STATUS_ES[s] ?? s);
  try {
    const worker = await getWorker();
    await worker.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await worker.recognize(image);
    return { text: data.text, confidence: data.confidence };
  } finally {
    progressCb = null;
  }
}

export interface ReceiptReading {
  parsed: OcrResult;
  text: string;
  confidence: number; // 0–100, confianza media de Tesseract
  pass: number; // qué intento dio la mejor lectura (1 o 2)
}

/** Puntaje de una lectura: cuántos datos útiles encontró, y la confianza como desempate. */
export function scoreReading(r: OcrResult, confidence: number): number {
  return (r.amount ? 4 : 0) + (r.date ? 1 : 0) + (r.counterparty ? 1 : 0) + (r.time ? 0.5 : 0) + confidence / 100;
}

/** Confianza por debajo de la cual se intenta una segunda lectura y se avisa al usuario. */
export const LOW_CONFIDENCE = 60;

/**
 * Lee un comprobante probando hasta dos preprocesados:
 * 1) escala de grises con recorte del papel y segmentación automática;
 * 2) si faltó el monto o la confianza fue baja: blanco y negro (Otsu) y el texto como un solo bloque,
 *    que suele funcionar mejor con vouchers térmicos desteñidos.
 * Se queda con la lectura que encontró más datos.
 */
export async function readReceipt(
  file: Blob,
  opts: Pick<PreprocessOptions, 'rotate'>,
  onProgress?: (progress: number, label: string) => void,
): Promise<ReceiptReading> {
  const attempts: { opts: PreprocessOptions; psm: PSM; label: string }[] = [
    { opts: { ...opts }, psm: PSM.AUTO, label: '' },
    { opts: { ...opts, binarize: true }, psm: PSM.SINGLE_BLOCK, label: 'Segundo intento (blanco y negro)… ' },
  ];
  let best: ReceiptReading | null = null;
  for (let i = 0; i < attempts.length; i++) {
    const a = attempts[i];
    const canvas = await preprocessImage(file, a.opts);
    const { text, confidence } = await recognizeText(canvas, (p, l) => onProgress?.(p, a.label + l), a.psm);
    canvas.width = canvas.height = 0; // liberar memoria
    const parsed = parseOcrText(text);
    const reading = { parsed, text, confidence, pass: i + 1 };
    if (!best || scoreReading(parsed, confidence) > scoreReading(best.parsed, best.confidence)) best = reading;
    // Si ya tenemos monto y buena confianza, no hace falta otro intento.
    if (best.parsed.amount && best.confidence >= LOW_CONFIDENCE) break;
  }
  return best!;
}
