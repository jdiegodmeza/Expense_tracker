/**
 * Preprocesa la imagen para mejorar la lectura del OCR:
 * 1) agranda las imágenes pequeñas (Tesseract lee mejor letras de ~30 px),
 * 2) escala de grises,
 * 3) estira el contraste (niveles automáticos),
 * 4) si el fondo es oscuro (ej. pantallas moradas de Yape), invierte para tener texto oscuro sobre claro.
 * Todo ocurre en memoria; la imagen no se guarda.
 */
export async function preprocessImage(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const TARGET = 2000; // ancho objetivo aproximado
  const MAX_SIDE = 3000;
  let scale = bitmap.width < TARGET ? Math.min(2.5, TARGET / bitmap.width) : 1;
  scale = Math.min(scale, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hist = new Uint32Array(256);
  // Escala de grises (luminancia)
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = g;
    hist[g]++;
  }
  // Niveles automáticos: ignorar el 1 % más oscuro y el 1 % más claro.
  const total = w * h;
  let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.01) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.01) { hi = v; break; } }
  const range = Math.max(1, hi - lo);
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / range));
    d[i] = v;
    sum += v;
  }
  const invert = sum / total < 110; // fondo mayormente oscuro
  for (let i = 0; i < d.length; i += 4) {
    const v = invert ? 255 - d[i] : d[i];
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
