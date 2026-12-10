# Mis Finanzas 💸

App web personal (PWA) para controlar gastos, ingresos y ahorros en soles (PEN), pensada para usarse desde un celular Android con Chrome. Todos los datos se guardan **solo en tu dispositivo** (IndexedDB). No hay servidor ni APIs de pago.

## Estado

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Configuración inicial, cuentas, registro manual, categorías, historial y resumen | ✅ |
| 2 | Registro desde captura o foto (OCR con Tesseract.js) | ✅ |
| 3 | Ahorro, metas y lista de deseos | ✅ |
| 4 | Pagos recurrentes, respaldo (JSON/CSV) y PIN | ✅ |
| 5 | PWA instalable y despliegue | ⏳ |

## Requisitos

- [Node.js](https://nodejs.org) 20 o superior.

## Correr el proyecto

```bash
npm install
npm run dev        # servidor de desarrollo en https://localhost:5173 (y en la red local)
npm test           # pruebas de la lógica (periodos, feriados, saldos, lectura de capturas)
npm run build      # versión de producción en dist/
```

### Probar en tu celular (antes de desplegar)

👉 **Guía completa paso a paso, con lista de cosas por revisar: [docs/COMO-PROBAR.md](docs/COMO-PROBAR.md)** (incluye cómo hacerlo solo con el celular usando GitHub Codespaces).

Resumen:

1. La computadora y el celular deben estar en la **misma red Wi-Fi**.
2. Ejecuta `npm run dev`.
3. Vite mostrará una línea `Network: https://192.168.x.x:5173/`. Abre esa dirección en Chrome del celular y acepta el aviso del certificado de prueba (**Configuración avanzada › Acceder a … (sitio no seguro)**).

> Los datos que crees en esa dirección quedan en el navegador del celular asociados a esa dirección. Cuando despliegues la app tendrás que configurarla de nuevo (o usar el respaldo, en la Fase 4).

## Cómo funciona

- **Montos** en céntimos (enteros) para evitar errores de redondeo. Se muestran como `S/ 1,234.50`.
- **Fechas** en hora de Lima, mostradas como dd/mm/aaaa.
- **Periodo de pago**: desde el último día hábil de un mes (lunes a viernes, sin feriados) hasta el día anterior al último día hábil del mes siguiente. Se nombra por el mes que financia: el periodo que empieza el 30/11/2026 es "Dic 2026". En Ajustes se puede cambiar a mes calendario.
- **Feriados de Perú**: se generan solos (fijos + Jueves y Viernes Santo). Los días no laborables decretados se agregan en Ajustes › Feriados.
- **Saldo de una cuenta** = saldo inicial + ingresos − gastos ± transferencias ± ajustes. Los movimientos con fecha anterior a la del saldo inicial no afectan el saldo.
- **Transferencias** (incluidas las de ahorro) y **ajustes de saldo** no cuentan como gasto ni ingreso.

## Registro desde captura o foto (OCR)

En **Registrar › 📷 Desde foto** subes una captura de Yape o de una transferencia, o tomas una foto (botón **📸 Tomar foto**, abre la cámara directo) a un **voucher de tarjeta (POS)** o una boleta. La app:

1. Preprocesa la imagen en el celular: agranda, pasa a grises, recorta el papel si la foto tiene mesa alrededor, ajusta el contraste e invierte si el fondo es oscuro.
2. Lee el texto con Tesseract.js (español + inglés). Si falta el monto o la lectura salió con poca confianza, hace un segundo intento en blanco y negro y se queda con el mejor.
3. Detecta monto, fecha, hora, comercio o persona, método (Yape / transferencia / débito) y si es ingreso ("Te yapearon", devoluciones). En vouchers POS (Niubiz, Izipay, VisaNet…) toma el IMPORTE o el TOTAL con propina, el nombre del comercio, y avisa si el voucher es de anulación o de tarjeta de crédito.
4. Abre el formulario prellenado para que revises antes de guardar. Si ya registraste antes a ese comercio, sugiere su categoría.
5. Si corriges el nombre del comercio (ej. "HIPERMERCADOS TOTTUS S.A." → "Tottus"), lo recuerda para las próximas fotos.

Si la foto salió de lado, los botones **↺ / ↻** la giran y la vuelven a leer. **📋 Copiar texto** copia lo leído, útil para reportar un comprobante que no se lee bien.

La imagen **no se guarda**: solo vive en memoria mientras estás en esa pantalla (para poder girarla) y se descarta al salir. Los archivos del OCR (motor y modelos `spa` y `eng`, ~5 MB descargados una vez) se copian a `public/ocr/` desde `node_modules` al correr `npm run dev` o `npm run build` (script `scripts/copy-ocr-assets.mjs`), así no dependen de ningún servicio externo.

## Respaldo

Tus datos viven solo en el navegador donde usas la app. **Ajustes › Respaldo y exportación**:

- **Guardar en Drive o compartir / Descargar archivo:** crea un respaldo completo en JSON (cuentas, movimientos, categorías, feriados, metas, deseos, recurrentes y ajustes).
- **Restaurar respaldo:** reemplaza todos los datos del dispositivo por los del archivo. En un celular nuevo, usa **"Restaurar un respaldo"** en la pantalla de bienvenida.
- **Exportar movimientos (CSV):** para Excel, con separador `;`, UTF-8 con BOM y montos con punto decimal.
- Si pasan más de 7 días sin respaldo, Inicio muestra un recordatorio.

## Ahorro, metas y lista de deseos

Pestaña **Ahorro** (🐷):

- **Arriba:** cuánto tienes ahorrado (suma de las cuentas marcadas como de ahorro), cuánto está asignado a metas y cuánto queda sin asignar.
- **Metas:** nombre, monto objetivo, fecha objetivo opcional y monto asignado. Lo asignado sale de tu saldo de ahorro: la suma de todas las metas no puede superarlo. Cada meta muestra barra de progreso, cuánto falta y, si tiene fecha, cuánto asignar por mes para llegar a tiempo. Al cumplirla puedes cerrarla.
- **Deseos:** artículo, precio estimado, prioridad (alta, media, baja), enlace y nota. Puedes **crear una meta** a partir de un deseo o **vincularlo** a una existente. **✔ Comprado** abre el formulario de gasto prellenado; al guardarlo, el deseo se cierra (y su meta vinculada también). Si eliminas ese gasto, el deseo vuelve a pendiente.
- Inicio muestra el progreso de tus metas abiertas.

## Pagos recurrentes

**Ajustes › Pagos recurrentes** (o "Ver todos" en la tarjeta *Próximos pagos* de Inicio):

- Plantillas con nombre, monto, categoría, método, cuenta, frecuencia (mensual o anual) y día de pago. Si el día no existe en un mes (ej. 31), vence el último día de ese mes.
- La lista se ordena por vencimiento. Con **3 días o menos** (o si ya venció) se resalta y aparece un aviso en Inicio.
- **✔ Marcar como pagado** registra el gasto (puedes cambiar monto, fecha y cuenta, útil para la luz) y pasa a la siguiente cuota. **Saltar** pasa a la siguiente sin registrar nada (por ejemplo, si ya lo registraste a mano).
- Si eliminas el gasto de la última cuota pagada desde el Historial, esa cuota vuelve a quedar pendiente.
- Puedes pausar una plantilla sin borrarla.

## PIN de bloqueo

**Ajustes › PIN de bloqueo**: un PIN opcional de 4 dígitos que se pide al abrir la app y al volver después de más de 1 minuto en segundo plano. Se guarda solo un hash con sal (SHA-256 repetido). Tras 5 intentos fallidos hay que esperar 30 s (y más en cada nueva tanda).

> ⚠️ Es una **protección básica**: no cifra los datos y un PIN de 4 dígitos se puede adivinar. Si lo olvidas, la única salida es borrar los datos y restaurar un respaldo; al restaurar puedes elegir quitar el PIN.

## Estructura

```
src/
├─ db/          base de datos (Dexie), tipos, categorías por defecto, datos de ejemplo
├─ backup/      respaldo JSON, restauración y CSV
├─ security/    PIN: hash SHA-256 con sal e intentos fallidos
├─ ocr/         preprocesado de imagen, lectura con Tesseract.js y detección de datos
├─ domain/      lógica pura con pruebas: dinero, fechas, feriados, periodos, saldos, resumen, duplicados, metas, pagos recurrentes
├─ components/  componentes reutilizables (formularios, hojas, navegación)
├─ features/    pantallas: onboarding, dashboard, register, history, savings, recurring, settings
└─ hooks.ts     lectura reactiva de la base de datos
```

## Datos de ejemplo

En la primera pantalla toca **"Probar con datos de ejemplo"**, o en **Ajustes › Datos › Cargar datos de ejemplo**. Esto **borra** lo que tengas. Para empezar de cero: **Ajustes › Borrar todos los datos**.

## Despliegue e instalación en Android

Se completa en la Fase 5 (GitHub Pages con GitHub Actions).
