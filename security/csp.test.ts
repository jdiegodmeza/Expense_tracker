import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSP_HEADER, CSP_META, SECURITY_HEADERS } from './csp.ts';

describe('Política de seguridad del contenido', () => {
  it('no permite código en línea, eval ni otros dominios', () => {
    expect(CSP_META).toContain("default-src 'self'");
    expect(CSP_META).toContain("object-src 'none'");
    expect(CSP_META).not.toMatch(/'unsafe-inline'|\s'unsafe-eval'|\*|https?:|data:/);
    expect(CSP_HEADER).toContain("frame-ancestors 'none'");
  });
  it('la configuración de nginx usa exactamente las mismas cabeceras', () => {
    const conf = readFileSync('scripts/nginx/finanzas.conf', 'utf8');
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) expect(conf).toContain(`add_header ${k} "${v}" always;`);
  });
});
