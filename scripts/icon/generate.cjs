/**
 * Genera todos los íconos de la app a partir del diseño "B2 · Billetera con moneda".
 *   node scripts/icon/generate.cjs
 * Requiere Playwright (con Chromium) instalado. El texto "S/" va como trazo
 * (scripts/icon/glyph.json, sacado de Inter ExtraBold con glyphs.py), así el SVG
 * se ve igual en todos los dispositivos.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const G = JSON.parse(fs.readFileSync(path.join(__dirname, 'glyph.json'), 'utf8'));
const B1 = '#1d4ed8', B2 = '#3b82f6', SKY = '#bfdbfe', GOLD = '#fde68a', GOLDD = '#a16207';

/** "S/" centrado en (cx, baseline), con altura de mayúscula `cap` px. */
function sol(cx, baseline, cap, fill) {
  const s = cap / G.cap;
  return `<path transform="translate(${cx - (G.width * s) / 2} ${baseline}) scale(${s})" d="${G.d}" fill="${fill}"/>`;
}

/** El dibujo (billetera + moneda) en un lienzo de 512, centrado en 256,256. */
const art = () => `
  <path d="M146 186 L316 142 a20 20 0 0 1 25 15 l7 29 Z" fill="rgba(255,255,255,.7)"/>
  <circle cx="296" cy="122" r="70" fill="${GOLD}" stroke="${B1}" stroke-width="10"/>
  ${sol(296, 144, 44, GOLDD)}
  <rect x="122" y="182" width="268" height="196" rx="36" fill="#fff"/>
  <rect x="290" y="246" width="112" height="76" rx="24" fill="${SKY}"/>
  <circle cx="328" cy="284" r="14" fill="${B1}"/>`;
// El dibujo ocupa y ≈ 47–378: se baja un poco para centrarlo ópticamente.
const centered = (scale) => `<g transform="translate(256 256) scale(${scale}) translate(-256 -${(47 + 378) / 2})">${art()}</g>`;

const grad = (id = 'g') => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${B2}"/><stop offset="1" stop-color="${B1}"/></linearGradient></defs>`;
const svg = (inner, w = 512, h = 512) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`;

const ICON = {
  /** Esquinas redondeadas (favicon, ícono "any" de la PWA). */
  rounded: svg(`${grad()}<rect width="512" height="512" rx="112" fill="url(#g)"/>${centered(1)}`),
  /** Cuadrado completo (iPhone recorta solo; maskable con el dibujo en la zona segura del 80%). */
  square: svg(`${grad()}<rect width="512" height="512" fill="url(#g)"/>${centered(1)}`),
  maskable: svg(`${grad()}<rect width="512" height="512" fill="url(#g)"/>${centered(0.8)}`),
  /** Android adaptable: primer plano transparente; la zona segura es 66/108 del lienzo. */
  foreground: svg(`${centered(0.6)}`),
  /** Android antiguo (sin íconos adaptables): círculo y cuadrado redondeado. */
  legacyRound: svg(`${grad()}<circle cx="256" cy="256" r="256" fill="url(#g)"/>${centered(0.82)}`),
  legacy: svg(`${grad()}<rect width="512" height="512" rx="96" fill="url(#g)"/>${centered(0.9)}`),
};
const splash = (w, h) => svg(`${grad()}<rect width="${w}" height="${h}" fill="url(#g)"/>
  <g transform="translate(${w / 2 - 256} ${h / 2 - 256}) translate(256 256) scale(${Math.min(w, h) * 0.32 / 512}) translate(-256 -256)">${centered(1)}</g>`, w, h);

async function render(page, markup, out, w, h = w) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}"`)}</body></html>`);
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
}

(async () => {
  const pub = path.join(ROOT, 'public');
  fs.writeFileSync(path.join(pub, 'favicon.svg'), ICON.rounded);
  fs.writeFileSync(path.join(__dirname, 'icon.svg'), ICON.square);

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await render(page, ICON.rounded, path.join(pub, 'icons/icon-192.png'), 192);
  await render(page, ICON.rounded, path.join(pub, 'icons/icon-512.png'), 512);
  await render(page, ICON.maskable, path.join(pub, 'icons/maskable-512.png'), 512);
  await render(page, ICON.square, path.join(pub, 'icons/apple-touch-icon.png'), 180);

  const res = path.join(ROOT, 'android/app/src/main/res');
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    await render(page, ICON.legacy, path.join(res, `mipmap-${d}/ic_launcher.png`), 48 * k);
    await render(page, ICON.legacyRound, path.join(res, `mipmap-${d}/ic_launcher_round.png`), 48 * k);
    await render(page, ICON.foreground, path.join(res, `mipmap-${d}/ic_launcher_foreground.png`), 108 * k);
  }
  // Pantallas de carga: mismo tamaño que las que ya existen.
  const { imageSize } = { imageSize: (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; } };
  for (const dir of fs.readdirSync(res).filter((x) => x.startsWith('drawable'))) {
    const f = path.join(res, dir, 'splash.png');
    if (!fs.existsSync(f)) continue;
    const [w, h] = imageSize(f);
    await render(page, splash(w, h), f, w, h);
  }
  await browser.close();
  console.log('Íconos generados.');
})();
