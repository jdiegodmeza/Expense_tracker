// Genera scripts/nginx/finanzas.conf a partir de security/csp.ts (fuente única de la política).
// Uso: node --experimental-strip-types scripts/nginx/generate.mts
import { writeFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../../security/csp.ts';

const headers = Object.entries(SECURITY_HEADERS).map(([k, v]) => `    add_header ${k} "${v}" always;`).join('\n');
const conf = `# Mis Finanzas en un servidor propio (nginx, p. ej. un contenedor LXC en Proxmox con Tailscale).
# Archivo generado por scripts/nginx/generate.mts: no lo edites a mano, cambia security/csp.ts.
# Instalar:  cp scripts/nginx/finanzas.conf /etc/nginx/sites-available/default && nginx -t && systemctl reload nginx

server {
    listen 80 default_server;
    listen [::]:80 default_server;
    root /var/www/html;
    index index.html;
    server_tokens off;

    # Cabeceras de seguridad (en todas las respuestas, también las de error).
${headers}

    # La app y el service worker deben revisarse siempre: así llegan las versiones nuevas.
    location = /index.html { add_header Cache-Control "no-cache" always;
${headers.replace(/^ {4}/gm, '        ')}
    }
    location = /sw.js { add_header Cache-Control "no-cache" always;
${headers.replace(/^ {4}/gm, '        ')}
    }
    # Archivos con huella en el nombre: se pueden guardar en caché por un año.
    location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable" always;
${headers.replace(/^ {4}/gm, '        ')}
    }
    location / { try_files $uri $uri/ /index.html; }
}
`;
writeFileSync(new URL('./finanzas.conf', import.meta.url), conf);
console.log('scripts/nginx/finanzas.conf generado.');
