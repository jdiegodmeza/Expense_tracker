/**
 * Preprocesa la imagen para mejorar la lectura del OCR:
 * 1) gira la imagen si el usuario lo pidió,
 * 2) agranda las imágenes pequeñas (Tesseract lee mejor letras de ~30 px),
 * 3) escala de grises,
 * 4) recorta el papel cuando la foto tiene mucho fondo oscuro (voucher sobre una mesa),
 * 5) estira el contraste (niveles automáticos),
 * 6) si el fondo es oscuro (ej. pantallas moradas de Yape), invierte para tener texto oscuro sobre claro,
 * 7) opcional: blanco y negro puro (umbral de Otsu), útil para papel térmico desteñido.
 * Todo ocurre en memoria; la imagen no se guarda.
 */
export interface PreprocessOptions {
  rotate?: 0 | 90 | 180 | 270;
  binarize?: boolean;
  crop?: boolean; // recortar fondo oscuro alrededor del papel (por defecto sí)
  maxSide?: number; // lado máximo en px (más chico = lectura más rápida, para probar la orientación)
}

export async function preprocessImage(file: Blob, opts: PreprocessOptions = {}): Promise<HTMLCanvasElement> {
  const { rotate = 0, binarize = false, crop = true, maxSide } = opts;
  const bitmap = await createImageBitmap(file); // respeta la orientación EXIF de las fotos
  const swap = rotate === 90 || rotate === 270;
  const srcW = swap ? bitmap.height : bitmap.width;
  const srcH = swap ? bitmap.width : bitmap.height;
  const TARGET = 2000; // ancho objetivo aproximado
  const MAX_SIDE = maxSide ?? 3000;
  let scale = srcW < TARGET && !maxSide ? Math.min(2.5, TARGET / srcW) : 1;
  scale = Math.min(scale, MAX_SIDE / Math.max(srcW, srcH));
  let w = Math.round(srcW * scale);
  let h = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  const dw = (swap ? h : w), dh = (swap ? w : h);
  ctx.drawImage(bitmap, -dw / 2, -dh / 2, dw, dh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  bitmap.close();

  let img = ctx.getImageData(0, 0, w, h);
  let gray = toGray(img.data);

  if (crop) {
    const box = findPaper(gray, w, h);
    if (box) {
      const cropped = new Uint8ClampedArray(box.w * box.h);
      for (let y = 0; y < box.h; y++) {
        cropped.set(gray.subarray((box.y + y) * w + box.x, (box.y + y) * w + box.x + box.w), y * box.w);
      }
      gray = cropped;
      w = box.w;
      h = box.h;
      // Si el papel estaba inclinado, quedan esquinas de mesa dentro del recuadro: pintarlas de blanco
      // para que el contraste y el umbral se calculen solo con papel y tinta.
      whitenBorderBackground(gray, w, h, box.threshold);
      canvas.width = w;
      canvas.height = h;
      ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      img = ctx.createImageData(w, h);
    }
  }

  stretchContrast(gray);
  const mean = gray.reduce((a, v) => a + v, 0) / gray.length;
  const invert = mean < 110; // fondo mayormente oscuro
  // Umbral expresado en la misma escala que el valor final (ya invertido si corresponde).
  const t = binarize ? otsu(gray) : 0;
  const tv = invert ? 255 - t : t;

  const d = img.data;
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    let v = invert ? 255 - gray[j] : gray[j];
    if (binarize) v = v > tv ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Luminancia de cada píxel (0–255). */
export function toGray(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const g = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) {
    g[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  }
  return g;
}

/** Niveles automáticos: ignora el 1 % más oscuro y el 1 % más claro y estira el resto a 0–255. */
export function stretchContrast(g: Uint8ClampedArray): void {
  const hist = new Uint32Array(256);
  for (const v of g) hist[v]++;
  const total = g.length;
  let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.01) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.01) { hi = v; break; } }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < g.length; i++) g[i] = ((g[i] - lo) * 255) / range;
}

/** Umbral de Otsu: el que mejor separa tinta y papel según el histograma. */
export function otsu(g: Uint8ClampedArray): number {
  const hist = new Float64Array(256);
  for (const v of g) hist[v]++;
  const total = g.length;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; threshold = t; }
  }
  return threshold;
}

/**
 * Busca el papel claro sobre un fondo oscuro (foto de un voucher sobre la mesa).
 * Devuelve el recuadro a recortar, o null si no hay un fondo claro que quitar
 * (capturas de pantalla, fotos que ya llenan el encuadre).
 */
export function findPaper(g: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number; threshold: number } | null {
  const t = otsu(g);
  const bright = (v: number) => v > t;
  // Fracción de píxeles claros por fila y por columna.
  const rows = new Float64Array(h), cols = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (bright(g[y * w + x])) { rows[y]++; cols[x]++; }
    }
  }
  for (let y = 0; y < h; y++) rows[y] /= w;
  for (let x = 0; x < w; x++) cols[x] /= h;
  const span = (arr: Float64Array, min: number) => {
    let a = 0, b = arr.length - 1;
    while (a < arr.length && arr[a] < min) a++;
    while (b > a && arr[b] < min) b--;
    return [a, b] as const;
  };
  const [y0, y1] = span(rows, 0.15);
  const [x0, x1] = span(cols, 0.15);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return null;
  const ratio = (bw * bh) / (w * h);
  // Solo recortar si se quita una parte apreciable y lo que queda es razonable.
  if (ratio > 0.85 || ratio < 0.05) return null;
  // El recuadro debe ser casi todo papel (claro) y lo de afuera casi todo fondo (oscuro).
  // Una pantalla con texto blanco sobre un marco de color no cumple esto.
  let inB = 0, inN = 0, outB = 0, outN = 0;
  const st = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  for (let yy = 0; yy < h; yy += st) {
    for (let xx = 0; xx < w; xx += st) {
      const isIn = xx >= x0 && xx <= x1 && yy >= y0 && yy <= y1;
      const b = bright(g[yy * w + xx]) ? 1 : 0;
      if (isIn) { inN++; inB += b; } else { outN++; outB += b; }
    }
  }
  if (inN === 0 || outN === 0 || inB / inN < 0.6 || outB / outN > 0.12) return null;
  // Las pantallas de apps (ej. el marco morado de Yape) tienen fondo de color plano; una mesa o
  // tela fotografiada tiene textura y ruido. Si el fondo es plano, es una captura: no recortar.
  let n = 0, sum = 0, sum2 = 0;
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000))); // muestreo para ir rápido
  for (let yy = 0; yy < h; yy += step) {
    for (let xx = 0; xx < w; xx += step) {
      if (xx >= x0 && xx <= x1 && yy >= y0 && yy <= y1) continue;
      const v = g[yy * w + xx];
      n++; sum += v; sum2 += v * v;
    }
  }
  const std = n ? Math.sqrt(sum2 / n - (sum / n) ** 2) : 0;
  if (std < 4) return null;
  // Un pequeño margen para no cortar letras del borde.
  const m = Math.round(Math.min(w, h) * 0.015);
  const x = Math.max(0, x0 - m), y = Math.max(0, y0 - m);
  return { x, y, w: Math.min(w - x, bw + 2 * m), h: Math.min(h - y, bh + 2 * m), threshold: t };
}

/**
 * Pinta de blanco el fondo oscuro que toca los bordes de la imagen (relleno por inundación).
 * La tinta no toca el borde (hay margen), así que no se borra.
 */
export function whitenBorderBackground(g: Uint8ClampedArray, w: number, h: number, threshold: number): void {
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => { if (!seen[i] && g[i] <= threshold) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    g[i] = 255;
    const x = i % w, y = (i - x) / w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
}
