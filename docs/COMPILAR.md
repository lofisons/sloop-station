# Compilar las apps

m-jolnir es una sola app web (módulos ES, sin empaquetador) dentro de dos envoltorios:

- **Escritorio** (`desktop/`, Electron). Sirve los archivos por `app://` (un contexto seguro, sin servidor local) y
  solo concede MIDI con SysEx y entrada de audio.
- **Android** (`android/`, Capacitor 7). El WebView de Android no tiene Web MIDI, así que dos plugins nativos lo
  suplen:
  - `MidiBridge` hace el USB MIDI con `android.media.midi`, y `src/platform/android-midi.js` le da a la página la
    forma de Web MIDI;
  - `HostFiles` guarda con el selector del sistema y abre los `.mr`.

Todo se compila en una máquina propia, con los comandos de abajo. No se usan GitHub Actions ni otro CI.

## Requisitos

| Para | Hace falta |
| --- | --- |
| Todo | Node.js 22 y `npm ci` |
| Linux (AppImage, .deb) | Linux x86-64 |
| Windows (portable, .zip) | Linux o Windows. No hace falta Wine: el icono y la versión del `.exe` se escriben en JS (`packaging/after-pack.cjs`). |
| Windows (instalador NSIS) | Linux o Windows. Sin Wine: `tools/build-win-installer.mjs` compila `packaging/installer.nsi` con el `makensis` de NSIS |
| Android (APK) | JDK 21 y el Android SDK (platform 35, build-tools 35); `ANDROID_HOME` apuntando al SDK |

## Escritorio

```bash
npm ci
```

```bash
npm run dist:linux
```

```bash
npm run dist:win
```

Los paquetes quedan en `dist/`:

- `m-jolnir-<versión>-linux-x86_64.AppImage`
- `m-jolnir-<versión>-linux-amd64.deb`
- `m-jolnir-<versión>-windows-x64-portable.exe`
- `m-jolnir-<versión>-windows-x64.zip`

`npm run dist:win-installer` genera además el instalador, `m-jolnir-<versión>-windows-x64-setup.exe`: empaqueta la
app (`dist/win-unpacked`) y la compila con NSIS (`packaging/installer.nsi`), que escribe el desinstalador él mismo.
El instalador de NSIS de electron-builder necesita Wine para eso; este no. Usa el `makensis` que electron-builder
guarda en su caché (lo descarga la primera vez). Con `--no-pack` reutiliza un `dist/win-unpacked` ya hecho.

Para probar sin empaquetar, `npm run desktop`.

La prueba de punta a punta abre Electron, comprueba:
- que la página carga desde `app://`;
- que MIDI con SysEx se concede y la cámara no;
- que se abre un `.mr` pasado por línea de comandos;
- que el demo captura un loop.

Con `--exe` corre sobre el binario ya empaquetado:

```bash
xvfb-run -a npm run e2e:desktop
```

```bash
xvfb-run -a node tests/e2e/desktop.mjs --exe dist/linux-unpacked/m-jolnir
```

## Android

```bash
npm run dist:android-debug
```

deja `android/app/build/outputs/apk/debug/app-debug.apk`, firmado con la clave de depuración.

Para una versión firmada, guarda la clave fuera del repositorio. La misma clave sirve para todas las actualizaciones:
Android no deja instalar encima una versión firmada con otra.

```bash
keytool -genkeypair -v -keystore ~/m-jolnir-release.jks -alias mjolnir -keyalg RSA -keysize 4096 -validity 10000
```

```bash
MJOLNIR_KEYSTORE=~/m-jolnir-release.jks MJOLNIR_KEYSTORE_PASSWORD='…' npm run dist:android
```

deja `android/app/build/outputs/apk/release/app-release.apk`. Sin esas variables, el APK de release queda sin firmar.

`npm run android:sync` copia la app web a `build/www` y de ahí al proyecto Android. Hazlo después de cada cambio en
`src/`, antes de abrir `android/` en Android Studio.

## Versiones

La versión se cambia en tres sitios:
- `package.json` → `version`;
- `android/app/build.gradle` → `versionName`;
- `android/app/build.gradle` → `versionCode`, que sube en 1 con cada APK publicado.

## Iconos

Todos salen de un cuadro, `packaging/icon/source.png` (el martillo sobre blanco):

```bash
python3 tools/icons.py
```

Necesita Pillow (`pip install pillow`). Escribe el squircle de escritorio (`packaging/icon/icon-1024.png`,
`packaging/icon.ico`, `assets/icon-*.png`, `assets/icon.svg`), el icono enmascarable de la app web y los de Android
(círculo: adaptativo con el martillo dentro de la zona segura y aire de sobra, redondo, monocromo para los iconos
temáticos, y la pantalla de inicio). Cómo deja el aire alrededor está explicado al principio del script.

