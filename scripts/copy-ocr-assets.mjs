// Copia los archivos de Tesseract.js (worker, núcleo WASM y datos de idioma spa/eng)
// a public/ocr para servirlos desde la propia app: así el OCR no depende de CDNs
// y puede quedar en caché para usarse sin conexión.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// fileURLToPath convierte bien las rutas en Windows (C:\...) y en Linux/Mac.
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, 'public', 'ocr');
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

const files = [
  [join(pkgDir('tesseract.js'), 'dist', 'worker.min.js'), 'worker.min.js'],
  // Solo las variantes LSTM (las que usamos). El navegador descarga una sola, según lo que soporte.
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']
    .map((f) => [join(pkgDir('tesseract.js-core'), f), join('core', f)]),
  // Modelos "best_int": buena precisión y tamaño moderado (~5 MB entre los dos).
  [join(pkgDir('@tesseract.js-data/spa'), '4.0.0_best_int', 'spa.traineddata.gz'), join('lang', 'spa.traineddata.gz')],
  [join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), join('lang', 'eng.traineddata.gz')],
];

for (const [src, rel] of files) {
  const dest = join(out, rel);
  mkdirSync(dirname(dest), { recursive: true });
  if (!existsSync(src)) throw new Error(`No se encontró ${src}. ¿Corriste npm install?`);
  copyFileSync(src, dest);
}
console.log(`OCR: ${files.length} archivos copiados a public/ocr`);
