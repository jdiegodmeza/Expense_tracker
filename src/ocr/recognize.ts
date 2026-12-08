import { createWorker, OEM, type Worker } from 'tesseract.js';

/**
 * OCR en el dispositivo con Tesseract.js (español + inglés).
 * Todos los archivos (worker, núcleo WASM, idiomas) se sirven desde /ocr de la
 * propia app. Tesseract guarda los idiomas en IndexedDB tras la primera carga,
 * y el service worker (Fase 5) guarda el resto, así funciona sin conexión.
 */
let workerPromise: Promise<Worker> | null = null;
let progressCb: ((p: number, status: string) => void) | null = null;

const asset = (p: string) => new URL(`ocr/${p}`, document.baseURI).href;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker(['spa', 'eng'], OEM.LSTM_ONLY, {
      workerPath: asset('worker.min.js'),
      corePath: asset('core'),
      langPath: asset('lang'),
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

export async function recognizeText(
  image: HTMLCanvasElement,
  onProgress?: (progress: number, label: string) => void,
): Promise<string> {
  progressCb = (p, s) => onProgress?.(p, STATUS_ES[s] ?? s);
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    progressCb = null;
  }
}
