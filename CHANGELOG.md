# Cambios

## 0.3.0

- **El aspecto de lofisounds.** Blanco y negro, claro u oscuro según el sistema; esquinas rectas, líneas finas,
  Geist Mono (incluida en la app, funciona sin red). Teclas, avisos y diálogos con el `ui.css` de lofisounds;
  iconos en lugar de símbolos; la luz de estado es un LED.
- **Bandas de color.** Cada pista y cada capa tiene su banda (T1 brasa, T2 turquesa, T3 violeta, DRUMS el
  amarillo del martillo); los proyectos guardados con colores antiguos toman la banda más cercana.
- **Perillas de lofisounds.** Marcas, recorrido y aguja con su geometría; Escape devuelve el valor mientras arrastras.
- **Android en horizontal.** La app gira con el teléfono pero se queda en horizontal: barra a la izquierda para
  cambiar entre el FM-1 y el timeline, cabecera compacta con las teclas de captura en icono.
- Sin conexión: el service worker guarda todos los archivos de la app (una prueba vigila que no falte ninguno).
- `AGENTS.md`, la skill de lofisounds en `.agents/skills` y `tools/lofisounds.mjs` para traer versiones nuevas.

## 0.2.0

- Apps para Linux (AppImage, deb), Windows (portable, zip) y Android (APK firmado).
- Las cuatro pistas de SLOOP como carriles fijos, captura por pista, secciones A–D como filas de la sesión.
- Marca del último control movido en el FM-1.

## 0.1.0

- Primera versión: controles espejo, pasos, captura de loops, timeline, sesión y exportación WAV/MP3.
