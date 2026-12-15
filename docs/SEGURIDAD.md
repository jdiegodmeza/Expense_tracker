# Seguridad de Mis Finanzas

Resumen de las medidas técnicas de la app y de los controles del **Anexo A de ISO/IEC 27001:2022** a los que contribuyen.

> **Importante:** ISO 27001 certifica el *sistema de gestión de seguridad de la información* de una organización (políticas, riesgos, procesos, auditorías), no una app ni una configuración. Ninguna cabecera hace "cumplir ISO 27001" por sí sola. Lo que sigue documenta controles técnicos que **apoyan** los requisitos de la norma y sirven como evidencia si la app forma parte de un sistema de gestión.

## 1. Política de seguridad del contenido (CSP)

Definida en un solo lugar: [`security/csp.ts`](../security/csp.ts).

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self';
img-src 'self' blob:; style-src 'self'; font-src 'self'; manifest-src 'self'; media-src 'none';
object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
```

- **Solo el propio origen:** la app no carga código, estilos ni datos de otros dominios. Una inyección de código no podría enviar tus datos a un servidor externo (`connect-src 'self'`).
- **Sin código en línea ni `eval`:** no hay `'unsafe-inline'` ni `'unsafe-eval'`. `'wasm-unsafe-eval'` solo permite compilar el WebAssembly del lector de fotos (Tesseract); no habilita `eval()`.
- **`blob:` en imágenes:** solo para la vista previa de la foto elegida, creada en el propio navegador.
- **Sin incrustación:** `frame-ancestors 'none'` y `X-Frame-Options: DENY` impiden mostrar la app dentro de otra página (clickjacking).

**Dónde se aplica**

| Hosting | Cómo | Limitación |
|---|---|---|
| GitHub Pages | Etiqueta `<meta http-equiv="Content-Security-Policy">` que Vite agrega en el build | Pages no permite cabeceras propias: `frame-ancestors` y las demás cabeceras no aplican |
| Servidor propio (nginx) | Cabeceras HTTP completas en [`scripts/nginx/finanzas.conf`](../scripts/nginx/finanzas.conf) | — |

En desarrollo (`npm run dev`) la CSP no se aplica, porque Vite inyecta código en línea para recargar al instante.

**Cabeceras adicionales en nginx:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (sin cámara en vivo, micrófono, ubicación, pagos ni USB; la cámara para fotos usa la app del sistema y no se ve afectada), `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy: same-origin`, `server_tokens off`.

**Para cambiar la política:** edita `security/csp.ts` y ejecuta `node --experimental-strip-types scripts/nginx/generate.mts`. Una prueba automática falla si `finanzas.conf` no coincide con la política.

## 2. CSV protegido contra fórmulas

Al exportar movimientos, un texto que empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro (por ejemplo un comercio llamado `=HYPERLINK(...)`) se guarda con un apóstrofo delante, así Excel lo muestra como texto y no lo ejecuta (recomendación de OWASP sobre *CSV injection*). Los montos como `-45.90` no se modifican.

## 3. Otras medidas

- **Datos solo en el dispositivo** (IndexedDB): no hay servidor, cuentas ni envío de datos.
- **Sin números de cuenta ni de tarjeta**; las fotos se descartan después de leerlas.
- **PIN** guardado como hash con sal (protección básica, no cifra los datos).
- **HTTPS** en GitHub Pages y en Tailscale.

## 4. Relación con ISO/IEC 27001:2022 (Anexo A)

| Control | Cómo contribuye la app |
|---|---|
| 5.34 Privacidad y protección de datos personales | Datos solo en el dispositivo; no se piden números de cuenta ni tarjeta; las fotos no se guardan |
| 8.5 Autenticación segura | PIN con hash y sal, con espera creciente tras intentos fallidos |
| 8.9 Gestión de la configuración | La política de seguridad está versionada en un solo archivo y una prueba verifica que nginx la use |
| 8.12 Prevención de fuga de datos | `connect-src 'self'` bloquea el envío de datos a otros dominios |
| 8.13 Respaldo de la información | Respaldo JSON completo y recordatorio a los 7 días |
| 8.24 Uso de criptografía | HTTPS en el transporte; hash SHA-256 del PIN |
| 8.25 Ciclo de vida de desarrollo seguro / 8.29 Pruebas de seguridad | Pruebas automáticas de la CSP y de la protección del CSV en cada build |
| 8.26 Requisitos de seguridad de las aplicaciones | CSP estricta, cabeceras de seguridad, protección contra inyección de fórmulas |
| 8.28 Codificación segura | Sin HTML insertado sin escapar, sin `eval`, entradas neutralizadas al exportar |

**Pendiente (no cubierto):** cifrado de los respaldos con contraseña, cifrado de los datos en el dispositivo, fijar las acciones de GitHub a commits exactos y actualizar las dependencias de compilación con avisos.
