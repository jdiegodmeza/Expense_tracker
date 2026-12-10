// Montos: siempre se guardan como enteros en céntimos (S/ 12.50 => 1250)
// para evitar errores de redondeo con decimales.

const nf = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123450 => "S/ 1,234.50"; -500 => "-S/ 5.00" */
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}S/ ${nf.format(Math.abs(cents) / 100)}`;
}

/** Igual que formatMoney pero sin el prefijo "S/ " (para inputs). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Convierte lo que escribe el usuario a céntimos.
 * Acepta "12.5", "12,50", "1,234.50", "S/ 1 234,50". Devuelve null si no es válido.
 */
export function parseMoney(input: string): number | null {
  let s = input.replace(/S\/\.?/gi, '').replace(/\s/g, '').trim();
  if (!s) return null;
  const negative = s.startsWith('-');
  s = s.replace(/^[-+]/, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // El separador que aparece al final es el decimal.
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    // Solo comas: si hay 1-2 dígitos después de la última, es decimal.
    const decimals = s.length - lastComma - 1;
    if ((s.match(/,/g) || []).length === 1 && decimals <= 2) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{0,2})?$/.test(s) && !/^\d*\.\d{1,2}$/.test(s)) return null;
  const cents = Math.round(parseFloat(s) * 100);
  if (!isFinite(cents)) return null;
  return negative ? -cents : cents;
}
