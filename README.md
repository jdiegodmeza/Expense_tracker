# Mis Finanzas 💸

App web personal (PWA) para controlar gastos, ingresos y ahorros en soles (PEN), pensada para usarse desde un celular Android con Chrome. Todos los datos se guardan **solo en tu dispositivo** (IndexedDB). No hay servidor ni APIs de pago.

## Estado

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Configuración inicial, cuentas, registro manual, categorías, historial y resumen | ✅ |
| 2 | Registro desde captura o foto (OCR con Tesseract.js) | ✅ |
| 3 | Ahorro, metas y lista de deseos | ✅ |
| 4 | Pagos recurrentes, respaldo (JSON/CSV) y PIN | ✅ |
| 5 | PWA instalable y despliegue | ✅ |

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

### Varias fotos a la vez

En **Desde foto › Galería** puedes elegir varias imágenes (hasta 20). Se leen una por una en el celular y aparecen en una lista para revisar: cada fila trae monto, fecha, comercio y método, y ahí mismo eliges la categoría (o se sugiere la que usaste antes con ese comercio). **Editar** abre todos los campos. Las filas que parecen duplicadas (de un movimiento ya guardado o de otra imagen de la lista) empiezan sin marcar. **Guardar N movimientos** registra las marcadas. Las imágenes no se guardan.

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

## Tarjetas de crédito

Agrega tu tarjeta en **Ajustes › Cuentas** con el tipo **Tarjeta de crédito**: línea de crédito, día de cierre, último día de pago y deuda actual (sin número de tarjeta).

- **Compras:** registra el gasto con el método **Tarjeta de crédito** (o lee el voucher: si dice CRÉDITO se detecta solo). Puedes elegir **cuotas**: la compra usa tu línea completa al instante, pero cada estado de cuenta cobra solo una cuota.
- **Cuándo cuenta como gasto:** las compras con tarjeta **no** cuentan en tu resumen cuando las haces; cuenta el **pago de la tarjeta** (transferencia de tu cuenta hacia la tarjeta), cuando pagas. En el gráfico aparece como *Pago de tarjeta*.
- **Inicio:** deuda total en tarjetas (no resta de tu disponible), línea usada y próximo pago de cada tarjeta, con aviso cuando faltan 3 días o menos o si venció.
- **Página de la tarjeta:** deuda, línea disponible, monto a pagar del último estado de cuenta y su fecha límite, lo que llevas en el ciclo actual, compras en cuotas pendientes y el botón **Pagar tarjeta**.
- **Ajustar deuda:** escribe la deuda que ves en el banco y la app crea un ajuste por la diferencia.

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
├─ native.ts   detecta si corre como APK (Capacitor)
├─ pwa/         instalación, avisos de versión nueva y almacenamiento persistente
├─ ocr/         preprocesado de imagen, lectura con Tesseract.js y detección de datos
├─ domain/      lógica pura con pruebas: dinero, fechas, feriados, periodos, saldos, resumen, duplicados, metas, pagos recurrentes, tarjetas de crédito
├─ components/  componentes reutilizables (formularios, hojas, navegación)
├─ features/    pantallas: onboarding, dashboard, register, history, savings, recurring, cards, settings
└─ hooks.ts     lectura reactiva de la base de datos
```

## Datos de ejemplo

En la primera pantalla toca **"Probar con datos de ejemplo"**, o en **Ajustes › Datos › Cargar datos de ejemplo**. Esto **borra** lo que tengas. Para empezar de cero: **Ajustes › Borrar todos los datos**.

## Uso sin conexión (PWA)

- Desde la primera visita por HTTPS, la app queda guardada en el celular y abre sin internet.
- El motor de lectura de fotos se guarda la primera vez que lees una foto. Para dejarlo listo antes: **Ajustes › App › Preparar lectura de fotos**.
- Cuando publicas una versión nueva, la app muestra **"Hay una versión nueva"** con un botón **Actualizar** (no se recarga sola para no interrumpir un registro).
- **Ajustes › App** también tiene el botón **Instalar app** y **Proteger mis datos** (pide al navegador que no borre los datos cuando falte espacio).

> El service worker solo funciona con HTTPS (o `localhost`). Con `npm run dev` y el certificado de prueba la app se puede usar, pero no se instala ni funciona sin conexión: para eso usa una de las opciones de abajo.

## Día de pago

En el asistente y en *Ajustes › Día de pago* eliges cuándo te pagan:

- **Último día hábil del mes** (por defecto).
- **Un día fijo** (1–31). Si cae en fin de semana o feriado se toma el día hábil anterior; el 31 en un mes de 30 días es el 30.
- **Quincenal:** el 15 y el último día hábil. Cada quincena es un periodo ("Dic 2026 · 1ª quincena").

Un periodo mensual se nombra por el mes que financia el sueldo. Con día fijo, un pago antes del 15 financia ese mismo mes y desde el 15 el siguiente.

## Recordatorios de pagos

*Ajustes › Recordatorios* (solo en la app de Android): avisos en el celular **7 días antes, 3 días antes y el mismo día** de cada pago recurrente, a la hora que elijas (9:00 por defecto), y opcionalmente del pago de tus tarjetas de crédito. Los programa el propio celular (notificaciones locales): llegan con la app cerrada y sin internet, sin servidores. Se reprograman solos al cambiar un pago o marcarlo como pagado.

En la versión web no es posible: el navegador no permite programar avisos a una hora si la app no está abierta (eso requeriría un servidor de notificaciones). Ahí la campana de Inicio avisa a 3 días.

## Primeros pasos

Al terminar el asistente, Inicio muestra una guía (registrar un gasto a mano, con foto, un ingreso, recordatorios y respaldo) que se marca sola a medida que la usas. Se oculta con la X y se vuelve a mostrar en *Ajustes › Mostrar primeros pasos*. El asistente también ofrece descargar el lector de fotos al empezar.

## iPhone

Funciona en Safari (y en Chrome, Firefox o Edge de iPhone, que usan el mismo motor de Safari). Para instalarla: **Compartir › Agregar a inicio**, *antes* de registrar datos, porque en iPhone la app instalada guarda sus datos aparte de Safari. Los recordatorios del celular y el APK son solo para Android.

## Versión de escritorio

La misma app se adapta a pantallas grandes, sin instalar nada aparte:

- **Desde 900 px de ancho** (laptop o monitor): menú lateral con *Registrar* destacado, accesos directos a *Movimientos* y *Pagos recurrentes*, y ventanas centradas en vez de hojas inferiores.
- **Desde 1180 px**: Inicio, Gastos, el detalle de categoría, la tarjeta de crédito y Ajustes acomodan sus tarjetas en dos columnas.
- En el celular todo sigue igual (barra inferior).

**Importante:** cada navegador guarda sus propios datos. Lo que registres en la computadora no aparece en el celular, ni al revés. Para pasar datos de uno a otro usa *Ajustes › Respaldo* (descargar en uno, restaurar en el otro). Esto aplica también si la sirves desde tu servidor Proxmox: el servidor solo entrega la app; los datos siguen en cada dispositivo.

## Ícono de la app

El ícono (billetera con una moneda "S/") se genera con un script, para web y Android a la vez:

```bash
node scripts/icon/generate.cjs
```

Escribe `public/favicon.svg`, los PNG de `public/icons/`, los íconos `mipmap-*` de Android y las pantallas de inicio (`splash.png`). Necesita Playwright con Chromium. Para cambiar el diseño, edita el SVG dentro de `scripts/icon/generate.cjs`. El trazo de "S/" sale de la fuente Inter con `scripts/icon/glyphs.py` (requiere `fonttools`) y queda guardado en `glyph.json`.

## Despliegue

Tus datos **nunca** se suben: lo que se publica es solo el código. Cada dirección (GitHub Pages, tu servidor, `localhost`) guarda sus propios datos; para pasar de una a otra usa **Respaldo › Descargar** y luego **Restaurar**.

### Opción A: GitHub Pages (gratis, acceso desde cualquier lugar)

1. En GitHub, abre el repositorio › **Settings › Pages**.
2. En **Build and deployment › Source** elige **GitHub Actions**.
3. Listo: cada cambio en `main` se publica solo (workflow `.github/workflows/deploy.yml`, que también corre las pruebas). Puedes ver el avance en la pestaña **Actions**.
4. La app queda en **https://jdiegodmeza.github.io/Expense_tracker/**.

El repositorio debe ser público para usar Pages gratis. Cualquiera con el enlace puede abrir la app, pero vacía: tus datos solo existen en tu celular.

### Opción B: tu servidor Proxmox con Tailscale (solo tus dispositivos)

En un contenedor LXC (Debian/Ubuntu) con Tailscale funcionando:

```bash
apt update && apt install -y git nginx rsync curl
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc && nvm install 22
git clone https://github.com/jdiegodmeza/Expense_tracker.git /opt/finanzas
bash /opt/finanzas/scripts/deploy-server.sh /var/www/html
tailscale serve --bg 80
```

`tailscale serve` muestra una dirección `https://<nombre>.<tu-tailnet>.ts.net` con certificado válido: ábrela en Chrome con Tailscale conectado en el celular. Para actualizar: `bash /opt/finanzas/scripts/deploy-server.sh`.

## App de Android (APK)

Además de la PWA, GitHub compila un **APK** en cada cambio a `main` (workflow `.github/workflows/android.yml`, con [Capacitor](https://capacitorjs.com)). La app y la lectura de fotos van dentro del APK, así funciona sin conexión desde el primer momento.

- **Descargar:** en el repositorio, **Releases › apk-latest › mis-finanzas.apk** (desde el celular).
- **Instalar:** abre el archivo descargado. La primera vez Android pide permitir *Instalar apps desconocidas* para Chrome o Archivos.
- **Actualizar:** descarga el APK nuevo e instálalo encima: tus datos se conservan. Las actualizaciones no son automáticas.
- **Datos:** el APK guarda sus datos aparte de la PWA y del navegador. Para pasarlos, usa **Respaldo** y **Restaurar**. Si desinstalas el APK, sus datos se borran.
- **Respaldos en el APK:** *Descargar archivo* guarda en **Documentos/MisFinanzas**; *Guardar en Drive o compartir* abre el menú Compartir de Android.

### Firma (una sola vez)

Para que cada APK nuevo se pueda instalar encima del anterior, todos deben firmarse con la **misma llave**. Se guarda en **Settings › Secrets and variables › Actions** del repositorio (nunca en el código):

| Secreto | Contenido |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | el archivo de la llave (`.jks`) en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | contraseña de la llave |
| `ANDROID_KEY_ALIAS` | alias de la llave |
| `ANDROID_KEY_PASSWORD` | contraseña del alias |

Sin esos secretos el workflow genera un APK de prueba (*debug*) que no se puede actualizar encima. Guarda una copia de la llave en un lugar seguro: si la pierdes, tendrás que desinstalar la app (haz un respaldo antes) e instalar una firmada con una llave nueva.

### Compilar el APK en tu computadora (opcional)

Necesitas Node.js 24, Java 21 y Android Studio (con el SDK de Android):

```bash
npm run build:apk          # compila la web en modo "apk" y la copia a android/
npx cap open android       # abre el proyecto en Android Studio › Build › Build APK
```

## Instalar en Android

1. Abre la dirección HTTPS de la app (Pages o Tailscale) en **Chrome**.
2. Toca **Ajustes › App › Instalar app**, o el menú **⋮ › Agregar a la pantalla principal / Instalar app**.
3. Aparece el ícono **Finanzas** en tu pantalla de inicio. Se abre a pantalla completa y funciona sin conexión.
4. Recomendado: activa el **PIN** (Ajustes › PIN de bloqueo) y haz un **respaldo** semanal.
