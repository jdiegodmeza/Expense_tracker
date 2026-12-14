# Cómo probar Mis Finanzas

Esta guía explica cómo abrir la app en tu celular, ya sea publicada (GitHub Pages o tu servidor con Tailscale, ver el README) o corriéndola tú mismo para probar, y qué revisar en cada fase.

Hay dos formas de correrla. Elige una:

| | Opción A: GitHub Codespaces | Opción B: tu computadora |
|---|---|---|
| Necesitas | Solo el celular (o cualquier navegador) | Una computadora con Node.js |
| Costo | Gratis (60 horas al mes en el plan gratuito) | Gratis |
| Red | Cualquiera | Celular y computadora en la misma Wi-Fi |

> **Importante sobre tus datos:** la app guarda todo en el navegador, asociado a la dirección donde la abriste. Lo que registres en estas pruebas **no** pasará a la versión publicada. Usa datos de ejemplo o datos de prueba.

---

## Opción A: GitHub Codespaces (sin computadora)

Codespaces es una computadora en la nube de GitHub que se maneja desde el navegador.

### 1. Crear el Codespace
1. En Chrome del celular, entra a **https://github.com/jdiegodmeza/Expense_tracker** con tu cuenta iniciada.
   - Tip: activa **"Sitio de escritorio"** en el menú ⋮ de Chrome; los botones se ven mejor.
2. Cambia a la rama que quieres probar: toca el selector de rama (dice `main`) y elige **`claude/fase-2`** (incluye la Fase 1 y la Fase 2).
   - Si ya uniste los pull requests, quédate en `main`.
3. Toca el botón verde **`<> Code`** › pestaña **Codespaces** › **Create codespace on claude/fase-2**.
4. Espera 1–2 minutos a que cargue el editor (VS Code en el navegador).

### 2. Arrancar la app
1. Abajo verás una **Terminal**. Si no aparece, menú ☰ › **Terminal** › **New Terminal**.
2. Escribe y presiona Enter:
   ```bash
   npm install
   ```
   Tarda 1–2 minutos la primera vez.
3. Luego:
   ```bash
   npm run dev -- --host
   ```
4. Aparecerá un aviso **"Your application running on port 5173 is available"**. Toca **Open in Browser**.
   - Si no aparece: pestaña **Ports** (junto a Terminal) › en el puerto **5173** toca el ícono 🌐 (Open in Browser).
   - La app se sirve por HTTPS. Si la dirección muestra un error ("Bad Request" o página en blanco), en la pestaña **Ports** mantén presionado (o clic derecho) el puerto **5173** › **Change Port Protocol** › **HTTPS**, y ábrela de nuevo.
5. Se abre una dirección parecida a `https://xxxx-5173.app.github.dev`. **Esa es tu app.** Puedes abrirla en el celular aunque hayas creado el Codespace desde otro dispositivo (te pedirá iniciar sesión en GitHub).

### 3. Al terminar
- El Codespace se apaga solo tras 30 minutos sin uso. Para volver: `<> Code` › **Codespaces** › toca el que ya creaste y repite el paso 2 (desde `npm run dev -- --host`).
- Para no gastar horas: en **https://github.com/codespaces** puedes detenerlo (⋯ › **Stop codespace**) o borrarlo cuando ya no lo necesites.

---

## Opción B: tu computadora

### 1. Instalar lo necesario (solo la primera vez)
- **Node.js 20 o superior:** https://nodejs.org (versión "LTS").
- **Git:** https://git-scm.com/downloads

Para comprobar, abre una terminal (en Windows: "Símbolo del sistema" o "PowerShell") y escribe `node -v` y `git -v`. Ambos deben mostrar un número de versión.

### 2. Descargar el proyecto
```bash
git clone https://github.com/jdiegodmeza/Expense_tracker.git
cd Expense_tracker
git checkout claude/fase-2
npm install
```
Si ya lo descargaste antes, solo actualízalo:
```bash
cd Expense_tracker
git fetch
git checkout claude/fase-2
git pull
npm install
```

### 3. Arrancar la app
```bash
npm run dev -- --host
```
Verás algo así:
```
  ➜  Local:   https://localhost:5173/
  ➜  Network: https://192.168.1.45:5173/
```
La app se sirve por **HTTPS** con un certificado de prueba (autofirmado). Hace falta HTTPS para que el celular permita las funciones de PWA (Service Worker, instalación) y otras como `crypto.randomUUID`.

### 4. Abrirla en el celular
1. Conecta el celular a **la misma red Wi-Fi** que la computadora.
2. En Chrome del celular, escribe la dirección de **Network** **con `https://`** (ej. `https://192.168.1.45:5173`).
3. **Acepta el certificado** (solo la primera vez):
   1. Chrome muestra **"La conexión no es privada"** (`NET::ERR_CERT_AUTHORITY_INVALID`). Es normal: el certificado lo creó tu propia computadora, no una autoridad reconocida.
   2. Toca **Configuración avanzada** (o **Avanzado**).
   3. Toca **Acceder a 192.168.x.x (sitio no seguro)**.
   4. La app carga. En la barra de direcciones verás "No seguro" tachado en rojo: es esperado en pruebas; la conexión igual va cifrada y la página cuenta como contexto seguro.
   - El certificado se guarda en `node_modules/.vite/basic-ssl` y dura 30 días. Si lo borras o reinstalas, Chrome volverá a preguntar.
4. Abre siempre la misma dirección (IP y puerto); los datos que registres quedan asociados a ella.

> **Límite del certificado de prueba:** con un certificado aceptado a mano, Chrome deja usar la app (incluido `crypto.randomUUID`), pero **no registra el Service Worker**, así que no se puede probar el modo sin conexión ni la instalación como app. Para probar eso:
> - **Codespaces (Opción A):** su dirección `https://…app.github.dev` tiene un certificado válido.
> - **Chrome con una excepción:** en el celular abre `chrome://flags`, busca **"Insecure origins treated as secure"**, actívalo (*Enabled*), escribe `http://192.168.x.x:5173` (tu IP) y toca **Relaunch**. Luego arranca sin HTTPS con `npm run dev:http` y abre esa dirección `http://`.
> - **Versión publicada** en GitHub Pages: tiene HTTPS válido.
5. Si no carga:
   - Revisa que estén en la misma Wi-Fi (no en datos móviles).
   - En Windows, acepta el aviso del **Firewall** para Node.js ("Redes privadas"), o búscalo en *Firewall de Windows › Permitir una aplicación*.
   - Algunas redes (oficinas, hoteles) bloquean la conexión entre equipos: usa la Opción A.

Para detener la app: en la terminal presiona **Ctrl + C**.

---

## Qué probar

### Primer arranque
- [ ] Aparece la pantalla de bienvenida "Mis Finanzas".
- [ ] **Para explorar rápido:** toca **"Probar con datos de ejemplo"**. Se cargan 3 cuentas y ~5 meses de movimientos.
- [ ] **Para probar el asistente:** toca **"Empezar configuración"**.

### Fase 1: Asistente, cuentas y registro

**Asistente (si elegiste "Empezar configuración")**
- [ ] Paso 1: ya existe la cuenta **Efectivo**. Tócala y ponle un saldo.
- [ ] Agrega tu cuenta sueldo (ej. "BCP Sueldo") y una cuenta de ahorro marcando **"Es cuenta de ahorro"**.
- [ ] Paso 2: elige de qué cuenta descuenta la tarjeta de débito y a cuál está vinculado Yape.
- [ ] Paso 3: revisa que la fecha de tu próximo pago sea el último día hábil del mes y elige la cuenta del sueldo.

**Inicio**
- [ ] Ves el saldo de cada cuenta, el **Disponible** y el **Ahorrado**.
- [ ] Con las flechas ‹ › cambias de periodo. El de hoy debe ser **"Dic 2026"** (30/11/2026 – 30/12/2026).
- [ ] El resumen muestra *Ingresos − Gastos = Disponible para ahorrar* y *Ya pasaste a ahorro*.
- [ ] Hay un gráfico de dona por categoría y barras de los últimos 6 periodos.
- [ ] **Ajustar saldo:** toca el enlace bajo una cuenta, escribe un saldo distinto y confirma. El saldo cambia, pero los ingresos y gastos del resumen **no**.

**Registrar (botón + del centro)**
- [ ] Registra un **gasto** con Yape: la cuenta se llena sola con la vinculada a Yape.
- [ ] Cambia el método a **Tarjeta de débito**: la cuenta cambia sola.
- [ ] Elige categoría **Bowling** y verifica que aparezcan sus subcategorías.
- [ ] **Duplicados:** registra de nuevo el mismo monto, fecha y comercio. Debe aparecer el aviso "⚠️ Parece duplicado".
- [ ] Registra una **Transferencia** de tu cuenta sueldo a la de ahorro. Debe decir "Transferencia a ahorro" y en Inicio sumarse a "Ya pasaste a ahorro", **no** a gastos.
- [ ] **Guardar y otro** deja el formulario listo para el siguiente movimiento.

**Historial**
- [ ] Los movimientos aparecen agrupados por día.
- [ ] Busca por texto (ej. "tottus").
- [ ] Usa **Filtros**: tipo, cuenta, categoría, método y "Todos los periodos".
- [ ] Toca un movimiento, cámbialo y guarda. Prueba también **Eliminar**.

**Ajustes**
- [ ] **Cuentas:** agrega, renombra, archiva y reordena (↑ ↓). Una cuenta archivada desaparece de Inicio.
- [ ] **Categorías:** crea una categoría y una subcategoría; archiva una y comprueba que ya no aparece al registrar.
- [ ] **Feriados:** revisa la lista del año, agrega un día no laborable y mira cómo cambian los "Días de pago".
- [ ] **Vista de periodos:** cambia a *Mes calendario* y vuelve a Inicio (el periodo pasa a ser del 1 al 31).

### Fase 2: Registro desde captura o foto

Prepara antes en tu galería: una captura de un **Yape enviado**, una de un **Yape recibido**, una **constancia de transferencia** de tu banco una **foto de una boleta** y una **foto de un voucher de tarjeta** (el papelito que imprime el POS).

1. Toca **+ › 📷 Desde foto › Elegir imagen o tomar foto**.
2. La primera vez descarga el motor de lectura (~5 MB) y tarda un poco más. Las siguientes son más rápidas.
3. Revisa la tarjeta **"Esto es lo que encontré"**:

| Imagen | Qué debería detectar |
|---|---|
| Yape enviado | Monto, fecha, hora, nombre de la persona, método **Yape**, tipo **Gasto** |
| Yape recibido | Igual, pero tipo **Ingreso** |
| Transferencia | Monto transferido (no la comisión), fecha, hora, destinatario, método **Transferencia** |
| Boleta | El **TOTAL** (no el subtotal, IGV ni vuelto), fecha, hora y nombre del comercio |
| Voucher de tarjeta (POS) | El **IMPORTE** (o el TOTAL si hay propina), fecha, hora, comercio, método **Tarjeta de débito**. Si es una anulación, muestra un aviso |

4. Toca **Revisar y guardar →**: el formulario se abre prellenado. Corrige lo necesario y guarda.
5. Sube una captura de un comercio que ya registraste antes: la **categoría debe sugerirse sola**.

**Si la foto salió de lado:** usa **↺ Girar / Girar ↻**; se vuelve a leer sola.

**Nombres aprendidos:** si corriges el comercio en el formulario (ej. "MINIMARKET LA ESQUINA SAC" → "La Esquina") y guardas, la próxima foto de ese comercio ya muestra "La Esquina".

**Si algo sale mal:** abre **"Ver texto leído"**, toca **📋 Copiar texto** y envíalo (puedes borrar datos sensibles como números de operación). Con eso se ajusta el lector para los formatos de tu banco.

### Fase 3: Ahorro, metas y lista de deseos

Necesitas al menos una cuenta marcada como **"Es cuenta de ahorro"** con saldo (con los datos de ejemplo ya tienes "Interbank Ahorro").

- [ ] **Totales:** en **🐷 Ahorro** verás *Ahorrado*, *En metas* y *Sin asignar*. *Ahorrado* debe coincidir con el total ahorrado de Inicio.
- [ ] **Nueva meta:** crea "Bola nueva", objetivo S/ 900, fecha dentro de 6 meses, asignado S/ 300. Debe mostrar 33 %, "Faltan S/ 600.00" y "Necesitas asignar S/ 100.00 por mes (6 meses)".
- [ ] **Límite:** intenta asignar más que tu saldo de ahorro: aparece un error y no deja guardar.
- [ ] **Asignar:** en una meta toca **Asignar** y prueba los botones +S/ 50, +S/ 100, **Completar meta** y **Liberar todo**.
- [ ] **Meta cumplida:** al llegar al 100 % aparece 🎉 y la opción de cerrarla. Las cerradas quedan en "Ver metas cerradas".
- [ ] **Deseo:** en la pestaña **Deseos** crea "Zapatos de bowling", S/ 450, prioridad alta. Los deseos se ordenan por prioridad.
- [ ] **Crear meta desde deseo / Vincular a meta:** el deseo muestra la barra de la meta vinculada.
- [ ] **✔ Comprado:** se abre el formulario de gasto con el monto y la nota. Elige categoría y guarda: el deseo pasa a "comprados" y su meta se cierra.
- [ ] **Deshacer:** en "comprados" toca **Ver gasto** y elimínalo: el deseo vuelve a pendiente.
- [ ] **Inicio:** la tarjeta **Metas de ahorro** muestra el progreso de tus metas abiertas.

### Fase 4: Pagos recurrentes y PIN

Con los datos de ejemplo ya tienes 6 pagos recurrentes (alquiler, bowling, internet, luz, Netflix y federación anual).

- [ ] **Aviso en Inicio:** si algún pago vence en 3 días o menos, aparece un aviso ⏰ arriba y en la tarjeta **Próximos pagos**.
- [ ] **Nuevo pago:** en **Ajustes › Pagos recurrentes › + Nuevo**, crea "Mensualidad de entrenamiento", S/ 180, mensual, día 5, Bowling › Mensualidad, Yape. La cuenta se llena sola según el método.
- [ ] **Anual:** crea "Federación", anual, 15 de marzo. Prueba poner 31 de febrero: debe dar error.
- [ ] **Marcar como pagado:** cambia el monto (ej. la luz) y registra. El pago pasa a la siguiente fecha y el gasto aparece en el Historial con ese monto.
- [ ] **Deshacer:** elimina ese gasto en el Historial: la cuota vuelve a quedar pendiente.
- [ ] **Saltar:** la cuota avanza sin crear ningún movimiento.
- [ ] **Pausar:** en Editar, desmarca *Activo*: pasa a "Pausados" y ya no avisa.
- [ ] **PIN:** en **Ajustes › PIN de bloqueo** actívalo (prueba poner dos PIN distintos: debe dar error). Recarga la página: aparece el teclado. Un PIN incorrecto muestra cuántos intentos quedan; 5 fallos obligan a esperar 30 s.
- [ ] **Volver a la app:** sal de la app más de 1 minuto y vuelve: pide el PIN otra vez.
- [ ] **Desactivar:** pide el PIN actual.

### Fase 5: Instalar y usar sin conexión

Necesitas la app publicada por HTTPS (GitHub Pages o tu servidor con Tailscale; ver el README).

- [ ] **Instalar:** **Ajustes › App › Instalar app** (o menú ⋮ › Instalar app). Aparece el ícono **Finanzas** en la pantalla de inicio y abre sin barra del navegador.
- [ ] **Sin conexión:** activa el modo avión y abre la app desde el ícono: debe cargar con tus datos.
- [ ] **Fotos sin conexión:** con internet, toca **Ajustes › App › Preparar lectura de fotos**. Luego, en modo avión, lee una captura de Yape.
- [ ] **Actualización:** cuando se publique una versión nueva, al abrir la app aparece **"Hay una versión nueva"** › **Actualizar**.
- [ ] **Proteger mis datos:** en Ajustes › App debe decir que el navegador protege tus datos (en la app instalada suele concederse solo).

### Tarjetas de crédito

Con los datos de ejemplo ya tienes la tarjeta **Visa BCP** (línea S/ 6,000, cierre el 20, pago el 15).

- [ ] **Inicio:** aparece *Deuda tarjetas* y la tarjeta con su línea usada y el próximo pago.
- [ ] **Página de la tarjeta:** toca la tarjeta: deuda, disponible, monto a pagar y fecha límite, ciclo actual y compras en cuotas.
- [ ] **Pagar tarjeta:** abre una transferencia prellenada hacia la tarjeta. Al guardar baja la deuda y el resumen dice "Los gastos incluyen S/ … de pagos de tarjeta".
- [ ] **Compra en cuotas:** registra un gasto con método **Tarjeta de crédito** y 3 cuotas: aparece en *Compras en cuotas* con el monto por mes.
- [ ] **No cuenta dos veces:** una compra con tarjeta no sube los *Gastos* del resumen; el pago sí.
- [ ] **Nueva tarjeta:** en Ajustes › Cuentas, tipo *Tarjeta de crédito*: pide línea, día de cierre y último día de pago.

### Empezar de cero
**Ajustes › Datos › Borrar todos los datos.** Vuelve al asistente inicial.

---

## Problemas comunes

| Problema | Solución |
|---|---|
| `npm: command not found` | Instala Node.js y abre una terminal nueva. |
| Windows: *"No se puede cargar el archivo ...npm.ps1 porque la ejecución de scripts está deshabilitada"* | PowerShell bloquea scripts. Opción rápida: usa `npm.cmd` en vez de `npm` (ej. `npm.cmd run dev -- --host`) o abre el **Símbolo del sistema** (cmd) en vez de PowerShell. Solución permanente: en PowerShell ejecuta `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, responde **S** y abre una terminal nueva. |
| El celular no abre la dirección "Network" | Usa `https://` (no `http://`), misma Wi-Fi, permiso del firewall, o usa Codespaces. |
| "La conexión no es privada" | Es el certificado de prueba: **Configuración avanzada › Acceder a … (sitio no seguro)**. Ver Opción B, paso 4. |
| Los cambios nuevos no aparecen | Haz `git pull` en la rama y reinicia `npm run dev -- --host`. En Codespaces, detén la app (Ctrl + C) y ejecuta `git pull` en la terminal. |
| "No se pudo leer la imagen" | La primera lectura necesita internet para descargar los idiomas. Revisa la conexión y vuelve a intentar. |
| La lectura es mala | Usa capturas en vez de fotos; en boletas, buena luz, papel plano y el TOTAL completo. |
| Pantalla en blanco | Recarga la página. Si sigue, envía una captura de la consola (en la computadora: F12 › Console). |

## Pestaña Gastos (análisis)

- [ ] En la barra inferior, **Gastos** abre **Análisis**; la pestaña **Movimientos** es el historial de siempre.
- [ ] Arriba: total gastado, comparación con el periodo anterior, promedio por día, estimado al cierre, días al próximo sueldo y cuánto puedes gastar por día.
- [ ] **Presupuestos:** en Ajustes › Categorías toca **Poner tope**. Al llegar al 80% aparece un aviso en la campana; al 100%, en rojo.
- [ ] Toca una categoría: ves subcategorías, comercios, los últimos 6 periodos y sus movimientos.
- [ ] **Tendencia:** "Por periodo" (6 o 12) y "Ritmo del periodo" (acumulado vs. el periodo anterior).
- [ ] Comercios, métodos de pago, día de la semana, fijos vs. variables y la tarjeta de Bowling.
- Nota: en Análisis las compras con tarjeta de crédito cuentan el día de la compra; en Inicio, cuando pagas la tarjeta.

## Día de pago, primeros pasos y recordatorios

- [ ] Al tocar **Empezar configuración** aparece la tarjeta **Registrar gastos con una foto**: "Descargar ahora" muestra el avance y luego "Lectura de fotos lista". Puedes seguir creando cuentas mientras descarga.
- [ ] En el paso 3 elige **Último día hábil**, **Un día fijo** (prueba 25) o **Quincenal**: cambia "Tu próximo pago".
- [ ] Con quincenal, Inicio muestra periodos como "Dic 2026 · 1ª quincena".
- [ ] Al terminar, Inicio muestra **Primeros pasos**; cada paso se marca solo al hacerlo. La X la oculta; *Ajustes › Mostrar primeros pasos* la vuelve a mostrar.
- [ ] **APK:** *Ajustes › Recordatorios* › activa los avisos (Android pide permiso) › **Enviar un aviso de prueba** debe llegar en 5 segundos aunque cierres la app. Con un pago recurrente que venza pronto, el contador muestra los avisos programados.
- [ ] **Web:** *Ajustes › Recordatorios* explica que los avisos requieren la app de Android.

## Varias fotos a la vez

- [ ] En **Registrar › Desde foto › Galería**, elige 3 o más capturas o fotos. Aparece "Leyendo 1 de N…" y cada fila pasa de "En espera…" a sus datos.
- [ ] Una foto tomada de costado aparece con la etiqueta **enderezada** y sus datos correctos.
- [ ] Si eliges la misma captura dos veces (o una que ya registraste), esa fila dice **Posible duplicado** y empieza sin marcar.
- [ ] Toca **Guardar** sin elegir categorías: las filas incompletas se marcan en rojo y no se guarda nada.
- [ ] Elige las categorías (o usa **Editar** para cambiar monto, fecha, comercio, método o cuenta) y guarda: Historial muestra "Se guardaron N movimientos".
- [ ] **Detener después de esta** deja de leer las que faltan; las ya leídas se pueden guardar.
