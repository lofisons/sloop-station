# 🔨 m-jolnir

**El sidekick del M-VAVE FM-1 con [SLOOP](https://github.com/isod89/sloop-fm1).** Conecta tu FM-1 al teléfono
(Android) o a la laptop (Linux) y la pantallita del aparato se vuelve una pantalla grande:

- **Controles espejo, en los dos sentidos.** Las 4 pistas (mezcla, pan, mute, solo), todas las páginas de sonido
  de la pista elegida (ENV, LFO, FX, EDIT 1/2, ARP, PATTERN…), las globales (BPM, MASTER, DELAY, DRUMS…),
  el transporte y las secciones A–D. Mueves una perilla en la app y se mueve en el FM-1; la giras en el FM-1 y
  se mueve (y parpadea) en la app.
- **Componer a mano.** El patrón entero de la pista: la batería como 16 carriles × LEN pasos, los sintes como un
  piano roll. Clic o arrastra para pintar golpes y notas (acordes de hasta 4), clic derecho / mantener pulsado para el
  nivel GHOST/SOFT/HARD, *⁀ Ligar* para notas largas, largo del patrón (− / +), *×2* (copia el patrón detrás de sí
  mismo), *Borrar todo*, octava ▲/▼ y 🔊 para oír cada golpe al ponerlo. Todo se escribe en el FM-1 al momento (y lo
  que cambies en el aparato aparece aquí), así que suena, se captura y se exporta como cualquier loop.
- **Captura de loops sincronizada.** SLOOP 2.3+ manda su audio por el mismo cable USB. m-jolnir lo graba sin parar
  y corta loops **exactos al compás**: *Capturar* (los próximos N compases), *Lo último* (los N compases que
  acaban de sonar: captura retroactiva) o *Toma libre*. "Auto" mide el largo del patrón.
- **Las 4 pistas del FM-1, por separado.** El arreglo tiene siempre las pistas de SLOOP: T1, T2, T3 (sintes, con el
  motor que tengan en el aparato) y DRUMS. Eliges cuál capturar; mientras graba, m-jolnir silencia las otras tres en
  el FM-1 y luego las deja como estaban, así cada pista queda en su propio loop. *Lo último* y la toma libre graban
  la mezcla (ya sonó). Las *capas extra* (tomas de la mezcla, audio importado) se activan en ⚙ Ajustes.
- **Timeline para armar el beat.** Arrastra los loops a sus pistas, estíralos (se repiten), muévelos,
  divídelos, duplícalos, silencia/solo por pista, región de loop, deshacer/rehacer.
- **Sesión (lanzador de loops).** Una cuadrícula como la vista Session de un DAW: cada columna es una pista del
  FM-1, cada fila una de sus secciones A–D (lo que capturas mientras suena la B cae en la fila B). Toca un loop y entra en el próximo compás; lanza una fila entera; *Grabar al arreglo*
  convierte lo que vas lanzando en clips del timeline. Para probar combinaciones antes de arreglar.
- **Modo aprendizaje.** Pasa el cursor (o toca) cualquier control y te explica qué hace en palabras sencillas
  (qué es una envolvente, un LFO, un arpegiador, el swing…) con un tip práctico; además un recorrido guiado de
  1 minuto. Se enciende y apaga en ⚙ Ajustes.
- **Exportar a MP3** (o WAV) en un toque. En Android se abre el menú de compartir.
- **Modo demo** con un FM-1 simulado, para probar todo sin el aparato.
- **Apps para Linux, Windows y Android**, que funcionan sin conexión y guardan tus proyectos en el dispositivo; `.mr`
  para pasarlos del teléfono a la laptop y viceversa. También corre en el navegador (Chrome) como PWA.
- **Lo último que moviste en el FM-1** queda marcado en el panel, con un atajo a su página.

## Requisitos

| | |
| --- | --- |
| **FM-1** | Con **SLOOP 2.7 o más nuevo** para todo (transporte, secciones, LIVE). Con 2.3–2.6 funcionan los controles, pasos y captura (el audio USB llega desde 2.3). El firmware de fábrica de M-VAVE no habla este protocolo. |
| **Linux** | x86-64. AppImage (cualquier distribución) o `.deb` (Debian, Ubuntu, Mint…). |
| **Windows** | Windows 10 u 11 de 64 bits. |
| **Android** | Android 6 o más nuevo, con USB host (casi todos) y un cable USB-C OTG al FM-1. |
| **Web** | Si prefieres el navegador: Chrome o Chromium (los únicos con **Web MIDI con SysEx**). |

## Instalar

Las versiones listas para instalar están en [Releases](https://github.com/lofisons/m-jolnir/releases).

### Linux

- **AppImage:** descarga `m-jolnir-…-linux-x86_64.AppImage`, dale permiso de ejecución y ábrelo. Funciona en cualquier
  distribución, sin instalar nada.

  ```bash
  chmod +x m-jolnir-*-linux-x86_64.AppImage
  ```

- **.deb:** se instala con su icono en el menú, y los archivos `.mr` se abren con m-jolnir al hacer doble clic.

  ```bash
  sudo apt install ./m-jolnir-*-linux-amd64.deb
  ```

El FM-1 aparece como dispositivo MIDI "Felucca" y como entrada de audio USB. Si m-jolnir no lo encuentra, revisa que
tu usuario esté en el grupo `audio`.

### Windows

- **Instalador (recomendado):** `m-jolnir-…-windows-x64-setup.exe`. Se instala solo para tu usuario (no pide
  administrador), deja m-jolnir en el menú Inicio (y en el escritorio si quieres), abre los `.mr` con doble clic y se
  desinstala desde *Configuración → Aplicaciones*. Tus proyectos no se borran al desinstalar.
- **Portable:** `m-jolnir-…-windows-x64-portable.exe` se abre sin instalar.
- **.zip:** descomprímelo donde quieras y abre `m-jolnir.exe`.

Al no estar firmado, Windows SmartScreen puede avisar la primera vez: *Más información → Ejecutar de todas formas*.
Cierra cualquier otro programa que use el FM-1 por MIDI (en Windows un puerto MIDI solo lo puede usar una app a la vez).

### Android

Instala `m-jolnir-…-android.apk`. Hace falta permitir *instalar apps de origen desconocido* para tu navegador o gestor
de archivos. Conecta el FM-1 con un cable OTG; la primera captura pide permiso para el "micrófono", que es el audio
USB del FM-1. Los `.mr` se abren desde el gestor de archivos, y las exportaciones se guardan donde elijas.
La app va en horizontal (gira con el teléfono, pero no se pone en vertical): el FM-1 y el timeline quedan uno al
lado del otro, con una barra a la izquierda para cambiar entre ellos.

### En el navegador (sin instalar)

```bash
git clone https://github.com/lofisons/m-jolnir.git
```

```bash
cd m-jolnir && npm start
```

y abre <http://127.0.0.1:5173/> en Chrome o Chromium. `./bin/m-jolnir` hace lo mismo en una ventana de Chromium en
modo app.

### Primeros pasos

1. Conecta el FM-1 por USB y pulsa **Conectar FM-1**. m-jolnir busca el puerto MIDI "Felucca" (SLOOP conserva ese
   nombre) y la entrada de audio del mismo nombre.
2. Recomendado: en **⚙ Ajustes** activa *Reloj MIDI del FM-1 (CLOCK OUT)* — equivale a GLO › MIDI 3 › CLOCK = OUT —
   y los cortes serán exactos. Sin reloj, m-jolnir estima el compás con el estado LIVE (indicador "estimado").
3. Arma un loop en el FM-1 como siempre. Elige la **Pista** (T1, T2, T3 o DRUMS), los **Compases** (o *Auto*) y
   pulsa **Capturar**. Si el FM-1 está parado, m-jolnir le da PLAY y graba desde el primer compás.
4. Cada captura cae en la biblioteca **Loops**, en su casilla de la Sesión (pista × sección que sonaba) y, si lo
   dejas activado, al final de su pista del timeline. Captura las otras pistas, cambia de sección (A–D) y repite.
   En el FM-1 las secciones se tocan con **SAVE mantenido + teclas blancas 1–4** y se guardan con **SAVE + 5–8**;
   en m-jolnir, con los botones A–D (mantener pulsado = guardar).
5. **Exportar MP3**.

Si los loops capturados quedan corridos unos milisegundos (depende del sistema de audio), ajusta
*Compensación de latencia* en ⚙ Ajustes.

### Como artifact de Claude

m-jolnir también abre como artifact de Claude, pero ahí **solo en modo demo**: el artifact corre en un marco aislado
sin acceso a MIDI ni al audio USB, así que no puede ver tu FM-1. Exporta MP3; el proyecto se guarda como `.mr.json`
(Claude no deja bajar archivos `.mr`; se abre igual en la app) y no hay WAV.

## Archivos `.mr`

Un proyecto completo (timeline + loops) en un solo archivo, para pasarlo del teléfono a la laptop: *Proyectos →
Guardar archivo .mr*. Se abre con *Abrir archivo…*, arrastrándolo a la ventana o, con la app instalada en Chrome,
con doble clic (también lee los `.mjolnir` antiguos).

## Atajos

| Tecla | Acción |
| --- | --- |
| Espacio | Reproducir / parar el timeline |
| Supr / Retroceso | Borrar el clip elegido |
| Ctrl+D | Duplicar el clip |
| S | Dividir el clip en el cabezal |
| Ctrl+Z / Ctrl+Shift+Z | Deshacer / rehacer |
| Perillas | Arrastrar (Shift = fino), rueda, flechas, doble clic = valor por defecto |

## Cómo funciona

```
FM-1 (SLOOP) ──USB──┬── MIDI "Felucca" ── SysEx del editor de SLOOP (F0 7D 46 4C …) ⇄ src/protocol/device.js
                    │                     + reloj MIDI (CLOCK OUT)                    → src/sync/barclock.js
                    └── audio USB "Felucca" (44.1 kHz) ── AudioWorklet → búfer circular → src/audio/capture.js
                                                                                          ↓ loops al compás
                                     timeline (src/model/project.js, src/ui/timeline.js) → mezcla → MP3 (LAME)
```

- **Protocolo:** el mismo que usa el editor web oficial de SLOOP
  ([`web/EDITOR_PROTOCOL.md`](https://github.com/isod89/sloop-fm1/blob/main/web/EDITOR_PROTOCOL.md)): `WATCH 3` + `PING`
  para recibir los cambios del aparato (`CHANGED`, `TRACK_CHANGED`, `RELOAD`, `STEP_CHANGED`), `SET`/`TRACK_PARAM`/
  `TRACK_MIX` para moverlo, `TRACK_STEP`/`DRUM_STEP` para los pasos y `LIVE` (op 0 cada 125 ms) para transporte,
  secciones, medidores y posición. Una petición a la vez; los giros de perilla se agrupan.
- **Sincronía:** con CLOCK OUT, el START y los 24 ticks por negra del FM-1 dan el compás exacto (los tiempos MIDI se
  pasan al reloj de audio con `getOutputTimestamp`). Sin él, la posición de los pasos del estado LIVE, suavizada.
- **Captura:** se graba todo continuamente (75 s de búfer) con número de muestra absoluto, así que un loop es solo
  "corta de la muestra X a la Y". La longitud sale del tempo: un loop de 2 compases a 90 BPM dura exactamente
  5,333 s y se repite sin saltos.
- **Nada se compila:** HTML + módulos JS. El único tercero es LAME (lamejs, LGPL-3.0) en `vendor/`.

## Desarrollo

```bash
npm test
```

```bash
npm run e2e
```

`npm test` prueba el protocolo contra el FM-1 simulado (`src/protocol/mock.js`), el modelo del timeline, el búfer,
la sincronía y los codificadores WAV/MP3. `npm run e2e` abre Chromium (Playwright) en modo demo y recorre conectar →
perillas en los dos sentidos → captura → pasos → timeline → exportar WAV y MP3 → recargar.

`npm run e2e:desktop` (bajo un display; `xvfb-run -a` en un servidor) abre la app de escritorio y comprueba permisos,
apertura de `.mr` y captura. Cómo compilar las apps de Linux, Windows y Android: [`docs/COMPILAR.md`](docs/COMPILAR.md).

Para probar con el firmware de verdad sin un FM-1: el emulador [fm1-emu](https://github.com/joakimeriksson/fm1-emu)
con `fm1-live --fwsc sloop.fwsc --usb` crea en Linux un dispositivo MIDI "Felucca (emu)" al que m-jolnir se conecta
como a uno real (ver [`docs/EMULADOR.md`](docs/EMULADOR.md)).

```
src/
  protocol/   sysex.js (tramas, codificaciones), params.js (páginas, formatos), device.js (el FM-1), mock.js (demo)
  midi/       access.js (Web MIDI, busca "Felucca"), framer.js (bytes → mensajes MIDI)
  platform/   android-midi.js, android-host.js (Web MIDI y archivos en la app de Android)
  sync/       barclock.js (dónde empieza cada compás)
  audio/      capture*.js, ring.js, player.js, render.js, wav.js, mp3-worker.js, mock-synth.js
  model/      project.js (pistas, clips, segmentos), bands.js (el color de cada pista y capa)
  store/      db.js (IndexedDB)
  lofisounds/ el tema, la escala, los colores, ui.css y la geometría de lofisounds (copiados, ver abajo)
  ui/         device-panel.js, steps.js, timeline.js, session.js, learn.js, knob.js, dom.js
desktop/      la app de escritorio (Electron): main.cjs, preload.cjs, paths.cjs
android/      la app de Android (Capacitor): plugins MidiBridge (USB MIDI) y HostFiles (guardar/abrir)
```

### Diseño: lofisounds

El aspecto sigue las convenciones de [lofisounds](https://github.com/lofisons/lofisounds), la librería de
lofisons: blanco y negro (claro u oscuro según el sistema), esquinas rectas, Geist Mono, líneas finas, y el color
solo para decir "esta cosa" (cada pista y cada capa tiene su banda; DRUMS lleva el amarillo del martillo). Las
perillas se dibujan con su geometría y cambian mientras giras; Escape devuelve una perilla a donde estaba.

lofisounds es React; m-jolnir es JavaScript sin compilar, así que toma sus hojas (`ui.css` dibuja por `data-slot`),
su tema y su geometría, y no sus componentes. Para traer una versión nueva:

```bash
node tools/lofisounds.mjs ../lofisounds
```

Las reglas para un agente que cambie la app están en [`AGENTS.md`](AGENTS.md).

## Licencia

GPL-3.0 (como SLOOP, del que toma las tablas de parámetros y el protocolo). LAME/lamejs: LGPL-3.0
(`vendor/lame.LICENSE.txt`). Geist y Geist Mono: SIL OFL 1.1 (`vendor/fonts`). m-jolnir no es un producto de M-VAVE ni de los autores de SLOOP.
