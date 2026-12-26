# Security

## Reporting a vulnerability

Please report it privately, through GitHub's private vulnerability reporting on
[lofisons/sloop-station](https://github.com/lofisons/sloop-station/security/advisories/new) (the repository's *Security* tab →
*Report a vulnerability*). Do not open a public issue for it.

Say what is affected (desktop, Android, browser; version), how to reproduce it, and what it lets an attacker do.
The conversation stays private until a fix is released.

Fixes go into the latest release only.

## What the app touches

- **MIDI:** the FM-1's MIDI port ("Felucca"), with SysEx: SLOOP's editor protocol (reading and changing parameters,
  steps, the song order in the settings backup object) and MIDI notes on the tracks' channels.
- **Audio:** the FM-1's USB audio as an input (the oscilloscope, the level, the monitor, the song's export), and the
  output the user picks to hear it. Nothing is sent back to the FM-1 as audio.
- **Files:** a song's export, saved where the user chooses.
- **Local storage:** the app's own settings, in IndexedDB (the theme, in localStorage). No projects, no accounts.
- **Network:** none, besides loading the app itself (in the browser version, from where it is served; the service
  worker caches it for offline use). No telemetry, no update checks, no third-party requests. The Android app
  declares the `INTERNET` permission only because the WebView needs it to load the app.

The desktop app (Electron) serves its files over `app://` and grants only MIDI with SysEx, audio input and the choice
of an audio output; external links open in the system's browser.

## En español

Para avisar de una vulnerabilidad usa
[el formulario privado de GitHub](https://github.com/lofisons/sloop-station/security/advisories/new). No abras un issue
público. Di qué parte falla (escritorio, Android, navegador; versión), cómo repetirlo y qué permite hacer. Las correcciones
van en la última versión. La app habla con el puerto MIDI del FM-1, escucha su audio USB, guarda la canción donde elijas y sus
ajustes en tu equipo. No tiene cuentas ni telemetría, y no usa la red salvo para cargarse a sí misma en el navegador.
