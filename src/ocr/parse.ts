import type { PaymentMethod } from '../db/types';
import { isoOf, todayISO } from '../domain/dates';

/**
 * Lee el texto que devuelve el OCR e intenta detectar monto, fecha, hora,
 * comercio/persona, método y tipo. Todo es una "mejor suposición": el usuario
 * siempre revisa el formulario antes de guardar.
 */
export interface OcrResult {
  amount?: number;      // céntimos
  date?: string;        // aaaa-mm-dd
  time?: string;        // hh:mm (24 h)
  counterparty?: string;
  method?: PaymentMethod;
  type?: 'gasto' | 'ingreso';
  kind?: 'yape' | 'transferencia' | 'voucher' | 'boleta' | 'movimiento'; // tipo de comprobante detectado
  note?: string; // mensaje escrito en el yapeo (p. ej. "menú jueves")
  warning?: string;     // algo que el usuario debe revisar (ej. voucher de anulación)
}

// Procesadores de pago y marcas que aparecen en vouchers de POS en Perú.
const POS_BRANDS = /\b(niubiz|visanet|izipay|culqi|vendem[aá]s|openpay|mercado\s*pago|pos\s*bbva|bbva\s*pos|interbank\s*pos)\b/i;
const POS_HINTS = /\b(autorizaci[oó]n|terminal|lote|ref(?:erencia)?\.?:|no\s+requiere\s+firma|firma\s+del\s+cliente|visa|mastercard|master\s*card|amex|american\s+express|diners)\b|[*xX]{4}[\s*xX]*\d{4}/i;

const MONTHS: Record<string, number> = {
  ene: 1, enero: 1, jan: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, apr: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, aug: 8,
  set: 9, sep: 9, sept: 9, setiembre: 9, septiembre: 9, oct: 10, octubre: 10,
  nov: 11, noviembre: 11, dic: 12, diciembre: 12, dec: 12,
};

/** Normaliza un número leído por OCR ("1,234.50", "1.234,50", "25", "25 . 90") a céntimos. */
export function numberToCents(raw: string): number | null {
  let s = raw.replace(/\s/g, '').replace(/[oO]/g, '0');
  if (!/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const sep = Math.max(lastDot, lastComma);
  if (sep >= 0 && s.length - sep - 1 === 2) {
    // El último separador seguido de 2 dígitos es el decimal.
    s = s.slice(0, sep).replace(/[.,]/g, '') + '.' + s.slice(sep + 1);
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const v = Math.round(parseFloat(s) * 100);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// "S/", "S/.", y lecturas típicas del OCR: "SI", "S1", "5/", "S|", "s/"
const CURRENCY = String.raw`(?:S\s*\/\s*\.?|S\.\/|S[I1l|]\s|5\s*\/|PEN|soles)`;
const NUMBER = String.raw`(\d{1,3}(?:[.,\s]\d{3})*(?:\s?[.,]\s?\d{2})?|\d+(?:\s?[.,]\s?\d{2})?)`;
const AMOUNT_RE = new RegExp(`${CURRENCY}\\s*${NUMBER}`, 'gi');
const TOTAL_KEYWORDS = /(total\s*a\s*pagar|importe\s*total|^\s*total\b|monto\s*(?:transferido|enviado|pagado|total)?|importe|yapeaste|te\s*yape|pagaste|enviaste|venta\s+total)/i;
const SUBTOTAL = /sub\s*-?\s*total|op\.?\s*gravada|igv|descuento|comisi[oó]n|vuelto|recibido|efectivo|propina/i;

interface Candidate { cents: number; line: number; score: number }

export function detectAmount(lines: string[]): number | undefined {
  const cands: Candidate[] = [];
  lines.forEach((line, i) => {
    const kw = TOTAL_KEYWORDS.test(line) && !SUBTOTAL.test(line);
    const sub = SUBTOTAL.test(line);
    // 1) Montos con símbolo de moneda
    for (const m of line.matchAll(AMOUNT_RE)) {
      const c = numberToCents(m[1]);
      if (c) cands.push({ cents: c, line: i, score: 5 + (kw ? 10 : 0) - (sub ? 8 : 0) });
    }
    // 2) Líneas "TOTAL 45.90" sin símbolo
    if (kw) {
      const m = line.match(/(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})\s*$/);
      if (m) {
        const c = numberToCents(m[1]);
        if (c) cands.push({ cents: c, line: i, score: 12 });
      }
    }
    // 3) La palabra clave en una línea y el monto en la siguiente (pantallas de Yape/banco)
    if (kw && i + 1 < lines.length) {
      const next = lines[i + 1];
      // El OCR a veces lee "S/10" como "s10".
      const m = next.match(new RegExp(`^\\s*(?:${CURRENCY}|[sS](?=\\d))?\\s*${NUMBER}\\s*$`, 'i'));
      if (m) {
        const c = numberToCents(m[1]);
        if (c) cands.push({ cents: c, line: i + 1, score: 14 });
      }
    }
  });
  if (!cands.length) return undefined;
  // Mayor puntaje; a igual puntaje, el monto mayor (en boletas el total es el mayor).
  cands.sort((a, b) => b.score - a.score || b.cents - a.cents);
  return cands[0].cents;
}

function validDate(y: number, m: number, d: number): string | undefined {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return undefined;
  const iso = isoOf(y, m, d);
  // Rechazar fechas imposibles (31/02) comparando con Date.
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCDate() === d ? iso : undefined;
}

export function detectDate(text: string, today = todayISO()): string | undefined {
  const t = text.toLowerCase();
  // dd/mm/aaaa, dd-mm-aaaa, dd.mm.aa
  let m = t.match(/\b(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4}|\d{2})\b/);
  if (m) {
    const r = validDate(+m[3], +m[2], +m[1]);
    if (r) return r;
  }
  // aaaa-mm-dd
  m = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) {
    const r = validDate(+m[1], +m[2], +m[3]);
    if (r) return r;
  }
  // "07 dic. 2026", "7 de diciembre de 2026", "07 dic 2026", "7 dic" (año actual). Solo dentro de una línea.
  for (const mm of t.matchAll(/\b(\d{1,2})[ \t\-/]*(?:de[ \t]+)?([a-záéíóú]{3,10})\.?[ \t,\-/]*(?:(?:de|del)[ \t]+)?(\d{4})?\b/g)) {
    const month = MONTHS[mm[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '')];
    if (!month) continue;
    let year = mm[3] ? +mm[3] : +today.slice(0, 4);
    // Sin año y en el futuro => es del año pasado (ej. registrar en enero algo de diciembre)
    if (!mm[3] && isoOf(year, month, +mm[1]) > today) year -= 1;
    const r = validDate(year, month, +mm[1]);
    if (r) return r;
  }
  return undefined;
}

export function detectTime(text: string): string | undefined {
  // Se revisan todas las horas: la de la barra de estado del celular (primera línea, sin a. m./p. m.)
  // suele aparecer antes que la de la operación. Se prefiere una hora con a. m./p. m.
  const re = /\b(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*\d{2})?\s*(a\.?\s?m\.?|p\.?\s?m\.?|hrs?|h)?/gi;
  const firstLineEnd = text.trimStart().indexOf('\n');
  // Barra de estado de una captura: la primera línea empieza con la hora ("11:24 ...").
  const statusBar = /^\s*\d{1,2}:\d{2}(?!\s*(?:a\.?\s?m|p\.?\s?m))/i.test(text) && firstLineEnd > 0;
  const offset = text.length - text.trimStart().length;
  const found: { h: number; min: number; ampm?: string; firstLine: boolean }[] = [];
  for (const m of text.matchAll(re)) {
    const h = +m[1], min = +m[2];
    if (h > 23 || min > 59) continue;
    found.push({ h, min, ampm: m[3]?.toLowerCase().replace(/[\s.]/g, ''), firstLine: firstLineEnd >= 0 && (m.index ?? 0) - offset < firstLineEnd });
  }
  if (found.length === 0) return undefined;
  const usable = statusBar ? found.filter((f) => !f.firstLine) : found;
  const pick = usable.find((f) => f.ampm === 'am' || f.ampm === 'pm') ?? usable.find((f) => !f.firstLine) ?? usable[0];
  if (!pick) return undefined;
  let h = pick.h;
  if (pick.ampm === 'pm' && h < 12) h += 12;
  if (pick.ampm === 'am' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(pick.min).padStart(2, '0')}`;
}

const NAME_KEYWORDS = /^(?:para|destino|destinatario|beneficiario|nombre\s+del\s+(?:destinatario|beneficiario)|enviado\s+a|yapeaste\s+a|pagaste\s+a|pagado\s+a|comercio|establecimiento|raz[oó]n\s+social|cliente\s+destino)\b\s*[:\-]?\s*(.*)$/i;
const NOT_A_NAME = /(boleta|factura|ruc|r\.u\.c|constancia|operaci[oó]n|exitos|yapeaste|te\s+yape|^\W*yape\W*$|plin|transferencia|fecha|hora|total|monto|importe|n[º°o]\.?\s*\d|c[oó]digo|celular|cuenta|interbank|bcp|bbva|scotiabank|comprobante|electr[oó]nica|direcci[oó]n|av\.|jr\.|calle|tel[eé]fono|www|\.com|@|niubiz|visanet|izipay|culqi|vendem[aá]s|openpay|^\W*(?:visa|mastercard|amex|diners)\b|d[eé]bito|cr[eé]dito|terminal|autorizaci|^\W*(?:venta|compra|anulaci[oó]n|devoluci[oó]n|duplicado|cliente|comercio)\W*$|lima\s*$|^\W*(?:san|santiago)\s+\w+\s*-\s*lima|\b\d+\s*(?:un|und|unid|uds?)\b|\bx\s*\d+[.,]\d{2}|cajer[oa]|mesa\s*:|sucursal|productos|descargar|compartir|titular|detalle\s+de\s+movimiento|monto\s+enviado|\b(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b.*\d{4}|\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|se[pt]tiembre|octubre|noviembre|diciembre)\b.*\d{4})/i;

function looksLikeName(line: string): boolean {
  const letters = (line.match(/[a-záéíóúñ]/gi) ?? []).length;
  const digits = (line.match(/\d/g) ?? []).length;
  const hasAmount = new RegExp(`${CURRENCY}\\s*\\d`, 'i').test(line);
  return letters >= 3 && letters > digits * 2 && line.trim().length <= 60 && !hasAmount && !NOT_A_NAME.test(line);
}

// Sufijos de razón social (y cómo suele leerlos mal el OCR, p. ej. "S.A.C." => "SU").
const LEGAL_SUFFIX = /\s+(?:S\.?\s?A\.?\s?C\.?|S\.?\s?A\.?\s?A\.?|S\.?\s?A\.?|E\.?\s?I\.?\s?R\.?\s?L\.?|S\.?\s?R\.?\s?L\.?|SU|SAG)\s*$/i;

function clean(name: string): string {
  // Prefijo de la pasarela en compras con tarjeta: "IZI*CABINA LIMA SA", "DLC*UBER RIDES".
  const base = name.replace(/^\s*[A-Z0-9]{2,6}\s?\*\s?(?=\S)/, '').replace(/[*•|_~"“”]/g, ' ').replace(/\s+/g, ' ').trim()
    // Símbolos sueltos al final del logo: "TAMBO +", "OXXO -".
    .replace(/(?:\s+[^\p{L}\p{N}\s]+)+$/u, '');
  // Quita "S.A.C." y similares si queda un nombre de al menos 2 palabras.
  const noSuffix = base.replace(LEGAL_SUFFIX, '');
  return (noSuffix.split(' ').length >= 2 ? noSuffix : base)
    // "JUAN PEREZ" => "Juan Perez" (más legible); deja intactos nombres con minúsculas
    .replace(/^[A-ZÁÉÍÓÚÑ0-9 .&-]+$/, (s) => s.split(' ').map((w) =>
      // Siglas como "S.A." o "SAC" se dejan en mayúsculas
      /\./.test(w) || /^(SAC|SA|EIRL|SRL|SAA|BCP|BBVA)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()).join(' '));
}

/** Quita el prefijo de la billetera: "Plin - Ana Díaz", "YC-PLIN-Camila Pic". */
function stripWallet(line: string): string {
  return line.replace(/^\W*(?:[A-Z]{2,4}\s*-\s*)?(?:plin|yape)\s*[-–:]\s*/i, '');
}

export function detectCounterparty(lines: string[]): string | undefined {
  // 0a) Detalle de movimiento en la app del banco: el comercio va justo antes de "Monto enviado".
  const sentLine = lines.findIndex((l) => /^\W*monto\s+(?:enviado|pagado|cargado)\b/i.test(l));
  if (sentLine > 0) {
    for (let i = sentLine - 1; i >= Math.max(0, sentLine - 3); i--) {
      const l = stripWallet(lines[i]);
      if (looksLikeName(l)) return clean(l);
    }
  }
  // 0a') Yape: el nombre va justo antes de la línea de la fecha ("11 dic. 2026 | 06:06 p. m.").
  //      Es lo más fiable: el dibujo del encabezado a veces se lee como texto.
  const isYape = lines.some((l) => /yapeaste|te\s+yape(?:aron|ó)/i.test(l));
  if (isYape) {
    const dateLine = lines.findIndex((l) => /\b\d{1,2}\s+[a-z]{3,}\.?\s+\d{4}\b/i.test(l));
    if (dateLine > 0) {
      const prev = stripWallet(lines[dateLine - 1]);
      if (looksLikeName(prev)) return clean(prev);
    }
  }
  // 0) Yape: el nombre va después de "¡Yapeaste!" / "¡Te yapearon!" y del monto
  //    (el OCR a veces no lee el "S/", así que el monto puede venir solo como "6.65").
  const yapeLine = lines.findIndex((l) => /yapeaste|te\s+yape(?:aron|ó)/i.test(l));
  if (yapeLine >= 0) {
    for (const l of lines.slice(yapeLine + 1, yapeLine + 4)) {
      if (/^[^a-záéíóúñ]*\d[\d.,]*\s*$/i.test(l)) continue; // línea del monto
      if (looksLikeName(l)) return clean(l);
    }
  }
  // En boletas y facturas el comercio está en la cabecera; la regla de Yape (nombre bajo el monto)
  // tomaría un producto de la lista, así que no se usa.
  const isReceipt = lines.some((l) => /boleta|factura|\bruc\b|r\.u\.c|op\.?\s*gravad/i.test(l));
  // 1) Etiquetas explícitas: "Destino: Juan Pérez" o la etiqueta y el nombre en la línea siguiente
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(NAME_KEYWORDS);
    if (!m) continue;
    if (m[1] && looksLikeName(m[1])) return clean(m[1]);
    const next = lines[i + 1];
    if (next && looksLikeName(next)) return clean(next);
  }
  // 2) Pantallas tipo Yape: el nombre va justo después de una línea que solo tiene el monto
  const amountOnly = new RegExp(`^\\s*${CURRENCY}\\s*${NUMBER}\\s*$`, 'i');
  const amountLine = isReceipt ? -1 : lines.findIndex((l) => amountOnly.test(l));
  if (amountLine >= 0) {
    for (const l of lines.slice(amountLine + 1, amountLine + 3)) if (looksLikeName(l)) return clean(l);
  }
  // 3) Boletas: el nombre del comercio suele ser la primera línea con texto
  for (const l of lines.slice(0, 6)) if (looksLikeName(l)) return clean(l);
  return undefined;
}

/** Mensaje del yapeo: la línea entre la fecha y "Código de seguridad" / "Datos de la transacción". */
export function detectYapeNote(lines: string[]): string | undefined {
  const dateLine = lines.findIndex((l) => /\b\d{1,2}\s+[a-z]{3,}\.?\s+\d{4}\b/i.test(l) && /yape|p\.?\s?m|a\.?\s?m|\d{1,2}:\d{2}/i.test(l));
  if (dateLine < 0) return undefined;
  for (const l of lines.slice(dateLine + 1, dateLine + 3)) {
    if (/c[oó]digo\s+de\s+seguridad|datos\s+de\s+la|nro\.?|destino/i.test(l)) return undefined;
    const t = l.replace(/^[^a-záéíóúñ0-9]+/i, '').trim();
    if ((t.match(/[a-záéíóúñ]/gi) ?? []).length >= 3 && t.length <= 60) return t;
  }
  return undefined;
}

export function parseOcrText(text: string, today = todayISO()): OcrResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();
  const r: OcrResult = {
    amount: detectAmount(lines),
    date: detectDate(text, today),
    time: detectTime(text),
    counterparty: detectCounterparty(lines),
  };
  // Las constancias de transferencia también traen "Referencia:"; por eso las pistas genéricas
  // solo cuentan si el texto no parece Yape ni transferencia.
  const bankApp = /pago\s+de\s+servicio|pagado\s+a|pago\s+exitoso|operaci[oó]n\s+exitosa/i.test(lower);
  const looksLikeTransfer = bankApp || /\byape|transferencia|transferiste/i.test(lower);
  const isVoucher = POS_BRANDS.test(text) || (POS_HINTS.test(text) && !looksLikeTransfer);
  if (isVoucher) {
    r.kind = 'voucher';
    r.method = 'debito';
    if (/anulaci[oó]n|anulad[oa]|\bvoid\b/i.test(lower)) r.warning = 'Es un voucher de ANULACIÓN: normalmente no se registra como gasto.';
    // Voucher de tarjeta de crédito: se registra en la tarjeta (cuenta cuando la pagues).
    if (/cr[eé]dito/i.test(lower) && !/d[eé]bito/i.test(lower)) r.method = 'credito';
  } else if (/\byape/i.test(lower)) { r.method = 'yape'; r.kind = 'yape'; }
  else if (bankApp || /transferencia|transferiste|constancia\s+de\s+(?:operaci|transf)/i.test(lower)) { r.method = 'transferencia'; r.kind = 'transferencia'; }
  // Boleta pagada con tarjeta: "Tarjeta de crédito ****0430" va a la tarjeta de crédito.
  else if (/tarjeta\s+(?:de\s+)?cr[eé]dito|\bcr[eé]dito\b(?!\s+fiscal)/i.test(lower) && !/d[eé]bito/i.test(lower)) r.method = 'credito';
  else if (/tarjeta|d[eé]bito/i.test(lower)) r.method = 'debito';
  // Detalle de un consumo con tarjeta en la app del banco ("IZI*COMERCIO", "Monto enviado").
  if (!r.kind && /detalle\s+de\s+movimiento/i.test(lower) && /monto\s+(?:enviado|pagado|cargado)/i.test(lower)) {
    r.kind = 'movimiento';
    r.method = /cr[eé]dito/i.test(lower) ? 'credito' : 'debito';
    // El banco siempre muestra 2 decimales: "S/ 790" es S/ 7.90 con el punto perdido.
    const sent = lines.findIndex((l) => /^\W*monto\s+(?:enviado|pagado|cargado)\b/i.test(l));
    const m = sent >= 0 ? lines[sent + 1]?.match(/^\s*S\s*\/\s*(\d{3,})\s*$/i) : null;
    if (m) r.amount = +m[1];
  }
  if (r.kind === 'yape') r.note = detectYapeNote(lines);
  if (!r.kind && /boleta|factura|ticket|ruc/i.test(lower)) r.kind = 'boleta';
  r.type = /te\s+yape(?:aron|ó)|recibiste|abono\s+recibido|dep[oó]sito\s+recibido|devoluci[oó]n|extorno|reembolso/i.test(lower) ? 'ingreso' : 'gasto';
  return r;
}
