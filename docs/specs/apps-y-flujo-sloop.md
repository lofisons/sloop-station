# Spec: m-jolnir sigue a SLOOP, y apps para Linux, Windows y Android

## Objetivo

m-jolnir es un mini DAW para el M-VAVE FM-1 con SLOOP. Sigue las convenciones y pantallas de SLOOP y las hace más
cómodas:
- pantallas más grandes y navegación libre;
- edición táctil en Android, y con ratón y teclado en el escritorio;
- armado en timeline, exportación y un flujo más fácil.

El FM-1 se sigue usando igual que siempre: lo que se hace en el aparato se refleja en m-jolnir, y al revés.

## Requisitos

### Seguir a SLOOP

1. El arreglo tiene siempre las 4 pistas de SLOOP: T1, T2 y T3 (sintes) y DRUMS.
   - Las pistas sintes muestran el motor que les reporta el aparato.
   - Usan los colores del mezclador.
   - No se pueden borrar.
2. Al capturar se elige la pista:
   - mientras dura la captura, las otras tres se silencian en el FM-1 y después vuelven a como estaban;
   - el loop va a su pista.
   - *Lo último* y la toma libre son la mezcla completa (ya sonó): van a la capa «Mezcla», nunca a la pista de un
     sinte, para no sonar encima de lo que la pista ya tiene.
   - Si un silencio no se aplica en el FM-1, los que sí se aplicaron se devuelven y la captura no empieza.
3. Las filas de la vista Sesión son las secciones A–D del FM-1. Lo capturado mientras suena una sección cae en su
   fila; si el FM-1 tiene una sección en cola, la toma que empieza en el siguiente compás es de esa sección.
   - Añadir un loop a la sesión usa la primera celda libre; si no hay, lo dice y no reemplaza nada.
4. Las pistas que no son del FM-1 son *capas extra* (tomas de la mezcla, audio importado).
   - La capa «Mezcla» aparece sola con la primera toma de la mezcla completa.
   - Crear capas a mano (+ Capa) y capturar con destino «Mezcla» está apagado por defecto y se activa en Ajustes.
5. Al abrir un proyecto anterior, sus primeras pistas pasan a ser las del FM-1 y las demás quedan como capas.
   - Su sesión se queda con las filas A–D; las celdas de filas más abajo se descartan (los loops siguen en la
     biblioteca y en el timeline).
6. Lo último que se movió en el FM-1 queda marcado en el panel, con un atajo que lleva a su pestaña, página y pista.
7. Se conserva el diseño visual actual. Explorar otros lenguajes de diseño queda para después.

### Apps

8. **Linux:** app instalable que funciona sin conexión.
   - AppImage, y `.deb` con icono, entrada en el menú y apertura de `.mr` con doble clic.
9. **Windows:** app de 64 bits, portable `.exe` y `.zip`, con su icono.
   - El instalador NSIS se genera donde haya Wine o en Windows.
10. **Android:** APK.
    - USB MIDI con SysEx hacia el FM-1, mediante un plugin nativo, porque el WebView no tiene Web MIDI.
    - Captura del audio USB (permiso de micrófono).
    - Guardar exportaciones y proyectos donde elija el usuario.
    - Abrir `.mr` desde el gestor de archivos, o compartido a la app desde otra (Drive, mensajería).
    - La pantalla no se apaga mientras la app está abierta (una captura no se corta).
    - El permiso `INTERNET` queda declarado porque el WebView lo exige para cargar la app; la app no usa la red.
11. En todas las apps:
    - la app solo puede usar MIDI (con SysEx) y entrada de audio;
    - los enlaces externos se abren fuera;
    - no hay service worker.
12. Nada de GitHub Actions. Las apps se compilan en una máquina propia con `npm run dist:*` (ver `docs/COMPILAR.md`).
13. (0.3.0) El aspecto sigue las convenciones de lofisounds (ver `AGENTS.md`):
    - tema claro u oscuro según el sistema, colores solo por tokens o bandas, esquinas rectas, Geist Mono;
    - cada pista y capa guarda su color como banda (`hue`); un proyecto con colores antiguos toma la banda más cercana;
    - en Android la app va en horizontal (`sensorLandscape`); en una pantalla baja y apaisada el FM-1 y el timeline
      se alternan con una barra lateral.

## Fuera de alcance (por ahora)

- macOS e iOS.
- Firma de código en Windows (no hay certificado) y publicación en Play Store.
