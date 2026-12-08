# Probar con el emulador (sin FM-1)

[fm1-emu](https://github.com/joakimeriksson/fm1-emu) ejecuta el firmware real del FM-1 (en este caso SLOOP) en la
laptop. m-jolnir lo usa de dos formas.

## 1. Compilar el emulador

```bash
git clone https://github.com/joakimeriksson/fm1-emu.git
```

```bash
sudo apt install libasound2-dev libx11-dev libxkbcommon-dev pkg-config
```

```bash
cd fm1-emu && cargo build --release -p fm1-live
```

El firmware: `sloop-X.Y.Z.fwsc` de [sloop-fm1](https://github.com/isod89/sloop-fm1) (carpeta de releases/firmware).

## 2. Usar m-jolnir con el emulador como si fuera un FM-1

```bash
./target/release/fm1-live --fwsc sloop.fwsc --usb
```

Con `--usb` el emulador crea en Linux un puerto MIDI "Felucca (emu)". Abre m-jolnir (`./bin/m-jolnir`), pulsa
**Conectar FM-1** y elígelo. Las perillas, pasos, secciones y transporte funcionan igual que con el aparato. El audio
USB del emulador no aparece como tarjeta de sonido, así que la captura de loops se prueba en modo demo o con el FM-1.

## 3. Verificación automática del protocolo

```bash
node tools/emu-check.mjs --emu path/to/fm1-live --fwsc path/to/sloop.fwsc
```

Arranca el emulador sin ventana, le manda por USB unas 150 peticiones construidas con `src/protocol/sysex.js`
(INFO, WATCH, TRACK, TRACK_DUMP, DUMP, DESC de cada parámetro, SET, TRACK_PARAM, TRACK_MIX, TRACK_STEP, DRUM_STEP,
LIVE play/mute, CLOCK OUT, notas) y lee las respuestas con los mismos parsers que usa la app. Comprueba además:

- que los descriptores del propio firmware coinciden con las tablas que trae m-jolnir (`param-tables.js`);
- que con CLOCK OUT llegan START y 24 ticks por negra al tempo pedido;
- que el audio USB grabado (`FM1_USB_WAV`) no está en silencio.

Con SLOOP 2.8.5: `147/147 checks passed against FELUCCA SLOOP 2.8.5`. Añade `-v` para ver cada comprobación.
