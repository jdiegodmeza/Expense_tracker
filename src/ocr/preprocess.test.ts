import { describe, expect, it } from 'vitest';
import { findPaper, otsu, whitenBorderBackground } from './preprocess';

/** Imagen sintética: fondo oscuro con un rectángulo claro (el papel). */
function scene(w: number, h: number, paper?: { x: number; y: number; w: number; h: number }, noisy = true) {
  const g = new Uint8ClampedArray(w * h).fill(paper ? 40 : 230);
  // Textura de una mesa fotografiada (ruido determinista)
  if (paper && noisy) for (let i = 0; i < g.length; i++) g[i] = 40 + ((i * 7919) % 23) - 11;
  if (paper) for (let y = paper.y; y < paper.y + paper.h; y++) g.fill(225, y * w + paper.x, y * w + paper.x + paper.w);
  return g;
}

describe('preprocesado', () => {
  it('otsu separa tinta y papel', () => {
    const g = new Uint8ClampedArray([...Array(500).fill(30), ...Array(500).fill(220)]);
    const t = otsu(g);
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(220);
  });

  it('recorta un voucher sobre una mesa oscura', () => {
    const box = findPaper(scene(400, 600, { x: 120, y: 80, w: 160, h: 440 }), 400, 600);
    expect(box).not.toBeNull();
    expect(box!.x).toBeLessThanOrEqual(120);
    expect(box!.x + box!.w).toBeGreaterThanOrEqual(280);
    expect(box!.w).toBeLessThan(200);
    expect(box!.h).toBeLessThan(480);
  });

  it('no recorta una captura con marco de color plano (ej. Yape)', () => {
    expect(findPaper(scene(400, 800, { x: 30, y: 400, w: 340, h: 300 }, false), 400, 800)).toBeNull();
  });

  it('no recorta una captura de pantalla que ya es toda clara', () => {
    expect(findPaper(scene(300, 600), 300, 600)).toBeNull();
  });
});

it('pinta de blanco las esquinas de mesa sin borrar la tinta', () => {
  // 5x5: borde oscuro (40), papel claro (220) y un punto de tinta (90) en el centro
  const g = new Uint8ClampedArray([
    40, 40, 40, 40, 40,
    40, 220, 220, 220, 40,
    40, 220, 90, 220, 40,
    40, 220, 220, 220, 40,
    40, 40, 40, 40, 40,
  ]);
  whitenBorderBackground(g, 5, 5, 130);
  expect(g[0]).toBe(255);
  expect(g[12]).toBe(90); // la tinta queda
});
