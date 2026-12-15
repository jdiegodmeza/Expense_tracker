// Política de seguridad del contenido (CSP) y cabeceras HTTP de la app.
// Fuente única: la usan vite.config.ts (etiqueta <meta> en el build) y la prueba que
// comprueba que scripts/nginx/finanzas.conf (servidor propio) usa la misma política.
//
// La app no carga nada de otros dominios: todo (código, estilos, íconos, lector de fotos)
// se sirve desde el mismo origen y los datos nunca salen del dispositivo.

/** Directivas que funcionan en <meta> (GitHub Pages no permite cabeceras propias). */
export const CSP_DIRECTIVES: Record<string, string[]> = {
  'default-src': ["'self'"],
  // 'wasm-unsafe-eval' permite compilar el WebAssembly del lector de fotos (Tesseract); no habilita eval().
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  'worker-src': ["'self'"],
  'connect-src': ["'self'"],
  // blob: = vista previa de la foto elegida (se crea en el propio navegador).
  'img-src': ["'self'", 'blob:'],
  'style-src': ["'self'"],
  'font-src': ["'self'"],
  'manifest-src': ["'self'"],
  'media-src': ["'none'"],
  'object-src': ["'none'"],
  'frame-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'none'"],
};

/** Solo válidas como cabecera HTTP (los navegadores las ignoran en <meta>). */
export const CSP_HEADER_ONLY: Record<string, string[]> = {
  'frame-ancestors': ["'none'"],
};

const join = (d: Record<string, string[]>) => Object.entries(d).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ');

export const CSP_META = join(CSP_DIRECTIVES);
export const CSP_HEADER = join({ ...CSP_DIRECTIVES, ...CSP_HEADER_ONLY });

/** Cabeceras recomendadas para un servidor propio (nginx). */
export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CSP_HEADER,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};
