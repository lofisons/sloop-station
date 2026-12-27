<img src="brand/icon/sloop-station.png" width="120" alt="SLOOP Station">

# ⛵ SLOOP Station

[English](README.md)

**Una extensión de [SLOOP](https://github.com/isod89/sloop-fm1), el firmware del M-VAVE FM-1, para una pantalla más
grande.** Conecta un FM-1 con SLOOP a un teléfono (Android) o a una computadora (Linux, Windows) y su pantalla pequeña se
vuelve grande: cada pantalla de SLOOP, su osciloscopio, notas en ambos sentidos, el orden de la canción y su exportación a
WAV o MP3.

SLOOP Station es libre y de código abierto (GPL-3.0).

> [!WARNING]
> **Un experimento en etapa temprana.** Algunas funciones pueden no andar bien todavía, y cualquier cosa puede cambiar o romperse antes de las próximas versiones. Guarda una copia de las canciones que te importen y [avísanos](https://github.com/lofisons/sloop-station/issues) si algo falla.

> **Alcance.** SLOOP Station acompaña a SLOOP y nada más: habla el protocolo de su editor, sigue sus pantallas y
> convenciones y crece con él. No busca funcionar con otros firmwares ni con otros dispositivos.

## Qué trae

- **Modo extendido.** Cada pantalla de SLOOP cuando la quieras, desde una fila de teclas como las del FM-1. La app y el
  FM-1 muestran cada uno la pantalla que elegiste, y todo cambia en ambos sentidos: gira una perilla en la app y se mueve
  en el FM-1; gírala en el FM-1 y se mueve (y parpadea) en la app.
- **Las pantallas:**
  - **HOME**: el HOME real de SLOOP. Un osciloscopio dibuja el audio USB del FM-1, con lecturas en sus esquinas (pista,
    motor y preset; BPM; sección o lugar en la canción; nivel), las cuatro perillas que SLOOP muestra para ese motor y un
    teclado.
  - **TRACKS**: la mezcla. Una fila para tocar (FILL, deshacer, rehacer, TAP, BPM), las secciones A–D y una tira por pista
    con nivel, paneo, mute y solo.
  - **NOTES**: un selector de pista, la página PATTERN y el patrón: la batería como 16 carriles × LEN pasos, y cada sinte
    como piano roll. Haz clic o arrastra para pintar golpes y notas (acordes de hasta 4), clic derecho o mantener para el
    nivel GHOST/SOFT/HARD, ligaduras para notas largas, longitud del patrón, ×2 (copia el patrón a continuación), borrar,
    subir o bajar una octava, y oyes cada golpe al ponerlo. Cada cambio se escribe en el FM-1 al instante, y lo que cambias
    en el FM-1 aparece aquí.
  - **SONG**: el orden de la canción de SLOOP. Hasta 16 entradas, cada una con una sección A–D durante 1–64 compases,
    dibujadas en bloques tan anchos como sus compases; repetición, y cambio entre los modos canción y loop. Los cambios se
    guardan en el FM-1; mientras suena, esperan a que pare. **Exportar**: el FM-1 toca la canción, la app graba su audio
    USB, lo recorta, lo normaliza y lo guarda en WAV o MP3 (en Android, donde elijas).
  - Las páginas de sonido por familias: **ENV**, **LFO**, **FX**, **SCALE**, **EDIT**, **ARP**; después **GLO** (ajustes
    globales) y **SAVE** (guardar secciones; herramientas: borrar la secuencia, iniciar el sonido, proyecto nuevo).
- **Notas en ambos sentidos.** El teclado de la app (también las teclas de la computadora: A W S E D F…) y el piano roll
  tocan el FM-1 por MIDI en el canal de la pista. Las teclas del FM-1, y las notas de su secuenciador con GLO › MIDI 2 ›
  OUT = SEQ, se encienden en el teclado de la app y en los nombres de fila del piano roll. Una línea bajo el teclado dice
  por qué no sonaría el FM-1: MIDI IN en CLOCK o en un solo canal, el canal de la pista en OFF, la pista en mute, su nivel
  en 0, otra pista en solo o sincronía externa.
- **Modo aprendizaje.** Señala (o toca) cualquier control y te explica qué hace, en palabras sencillas y con un consejo
  práctico, además de un recorrido de un minuto. Se activa y se apaga en ⚙ Ajustes.
- **Modo demo** con un FM-1 simulado, para probarlo todo sin el dispositivo.
- **Tu idioma.** La interfaz sigue el del dispositivo: español o inglés.
- **Tus colores.** 36 paletas, claras y oscuras, un acento sobre cualquiera, o la tuya con tres colores.
- **Sin proyectos propios.** Manda lo que hay en el FM-1; la app solo guarda sus ajustes, en tu equipo.
- **Libre y de código abierto**, sin cuentas, sin telemetría y sin usar la red.
- **Apps para Linux, Windows y Android** que funcionan sin conexión. También corre en el navegador (Chrome) como PWA.

El FM-1 no recibe audio por USB: suena por su propio conector. La app
puede reproducir el sonido del FM-1 por la computadora (monitor) si quieres oírlo ahí.

## Requisitos

| | |
| --- | --- |
| **FM-1** | Con **SLOOP**: **2.7 o más nuevo** para todo (transporte, secciones, exportar la canción). El orden de la canción necesita SLOOP con el protocolo de respaldo (2.5 o más nuevo, protocolo 6). El audio USB (osciloscopio, exportar) llega desde la 2.3. El firmware de fábrica de M-VAVE no habla este protocolo. |
| **Linux** | x86-64. AppImage (cualquier distribución) o `.deb` (Debian, Ubuntu, Mint…). |
| **Windows** | Windows 10 u 11, de 64 bits. |
| **Android** | Android 6 o más nuevo, con USB host (casi todos) y un cable USB-C OTG al FM-1. |
| **Web** | Chrome o Chromium, si prefieres el navegador (los únicos con **Web MIDI con SysEx**). |

## Instalar

No hace falta instalar nada: corre en Chrome en <https://lofisons.com/sloop-station/app/?lang=es>, con una demo para
probarla sin un FM-1. Los paquetes, cuando se publiquen, estarán en
[Releases](https://github.com/lofisons/sloop-station/releases). Las apps siempre se pueden compilar desde el código ([`docs/BUILDING.md`](docs/BUILDING.md), [`native/README.md`](native/README.md), en inglés); abajo está cómo
instalar lo que compiles.

### Linux

- **AppImage:** descarga `sloop-station-…-linux-x86_64.AppImage`, dale permiso de ejecución y ábrela. Funciona en cualquier
  distribución, sin instalar nada.

  ```bash
  chmod +x sloop-station-*-linux-x86_64.AppImage
  ```

- **.deb:** se instala con su icono en el menú.

  ```bash
  sudo apt install ./sloop-station-*-linux-amd64.deb
  ```

El FM-1 aparece como el dispositivo MIDI «Felucca» y como una entrada de audio USB. Si SLOOP Station no lo encuentra, revisa
que tu usuario esté en el grupo `audio`.

### Windows

- **Instalador (recomendado):** `sloop-station-…-windows-x64-setup.exe`. Se instala solo para tu usuario, sin permisos de
  administrador, y se quita desde *Configuración → Aplicaciones*.
- **Portátil:** `sloop-station-…-windows-x64-portable.exe` se abre sin instalar.
- **.zip:** extráelo donde quieras y abre `SLOOP Station.exe`.

Los paquetes no llevan firma, así que SmartScreen puede avisar la primera vez. Cierra cualquier otro programa que use el FM-1
por MIDI (en Windows un puerto MIDI solo lo puede usar una app a la vez).

### Android

Instala `sloop-station-…-android.apk`. Necesitas permitir *instalar apps desconocidas* a tu navegador o gestor de archivos.
Conecta el FM-1 con un cable OTG; su audio USB se toma solo como entrada (Android pide permiso de «micrófono» la primera
vez: es el audio USB del FM-1). La app gira con el teléfono. Lo que exportas se guarda donde elijas.

### Desde el código, en el navegador

```bash
git clone https://github.com/lofisons/sloop-station.git
```

```bash
cd sloop-station && npm start
```

y abre <http://127.0.0.1:5173/> en Chrome o Chromium. `./bin/sloop-station` hace lo mismo en una ventana de Chromium en modo
app, y `tools/install-linux.sh` lo instala como el comando `sloop-station`, con su entrada en el menú y su icono
(`~/.local`).

### Primeros pasos

1. Conecta el FM-1 por USB y pulsa **Conectar FM-1**. SLOOP Station busca el puerto MIDI «Felucca» (SLOOP conserva ese
   nombre) y la entrada de audio del mismo nombre. O prueba la demo.
2. Elige una pantalla en la fila de teclas. El FM-1 sigue mostrando la suya; lo que cambias en un lado aparece en el otro.
3. En la computadora, elige la entrada de audio del FM-1, y una salida para oírlo, en **⚙ Ajustes**. En Android el FM-1 es
   la entrada automáticamente.
4. Secciones A–D: toca una en TRACKS para que suene en el siguiente compás; guárdalas en SAVE. En el FM-1, mantén **SAVE** y
   pulsa las teclas blancas **1–4** para tocar A–D, o **5–8** para guardar en ellas.
5. Ordena las secciones en **SONG** y exporta la canción.

`?lang=es` (o `?lang=en`) en la dirección fija el idioma.

## Cómo funciona

```
FM-1 (SLOOP) ──USB──┬── MIDI «Felucca» ── SysEx del editor de SLOOP (F0 7D 46 4C …) ⇄ src/protocol/device.js
                    │                     + notas en los canales de las pistas     ⇄ src/ui/keyboard.js, steps.js
                    └── Audio USB «Felucca» (44.1 kHz) → src/audio/input.js → osciloscopio de HOME, nivel, monitor
                                                                             → exportar la canción (WAV, MP3 con LAME)
```

- **Protocolo:** el del editor web oficial de SLOOP
  ([`web/EDITOR_PROTOCOL.md`](https://github.com/isod89/sloop-fm1/blob/main/web/EDITOR_PROTOCOL.md)). Una petición a la vez;
  los giros de una perilla se juntan.
- **Exportar:** la app pone el FM-1 en modo canción, lo arranca, graba su audio USB hasta el final, recorta el silencio,
  normaliza el pico y lo convierte en WAV o MP3.
- **Nada se compila:** módulos de HTML y JS. El único código ajeno al ejecutarse es LAME (lamejs, LGPL-3.0) en `vendor/`, y
  las fuentes Geist.

## Desarrollo

```bash
npm test
```

```bash
npm run e2e
```

```bash
xvfb-run -a npm run e2e:desktop
```

```bash
npm run e2e:android
```

`npm test` prueba el protocolo contra el FM-1 simulado, los codificadores de audio, los adaptadores de escritorio y Android,
y que cada texto tenga su español. `npm run e2e` abre Chromium en modo demo y recorre las pantallas. Los otros dos prueban la
app de escritorio y el lado JS de la de Android. No hay CI: todo se comprueba y se compila en tu equipo.

Cómo compilar las apps: [`docs/BUILDING.md`](docs/BUILDING.md). Con el firmware real y sin un FM-1:
[`docs/EMULATOR.md`](docs/EMULATOR.md). Cómo contribuir: [`CONTRIBUTING.md`](CONTRIBUTING.md). El mapa del código está en el
[README en inglés](README.md#development). Esos documentos están en inglés; los issues pueden ir en español.

El aspecto es Silk, el sistema de diseño de lofisons: un fondo neutro, teclas con cuerpo, líneas finas y un acento. Sus reglas
están en [`docs/DESIGN.md`](docs/DESIGN.md).

## Licencia

GPL-3.0-only, como SLOOP, de donde toma las tablas de parámetros y el protocolo. Puedes usarlo, estudiarlo, cambiarlo y
compartirlo. LAME/lamejs: LGPL-3.0 (`vendor/lame.LICENSE.txt`). Geist, Geist Mono, Geist Pixel y Dela Gothic One: SIL OFL 1.1.
Silk: MIT (`src/design/silk/LICENSE.txt`).

## Créditos

- [SLOOP](https://github.com/isod89/sloop-fm1), el firmware que SLOOP Station extiende, y el protocolo de su editor.
- [fm1-emu](https://github.com/joakimeriksson/fm1-emu), para probar con el firmware real.

SLOOP Station es un proyecto independiente de lofisons: no es un producto de M-VAVE ni de quienes hicieron SLOOP.

[Cambios](CHANGELOG.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md)
