# Cambios

## 0.3.2

- **Icono nuevo:** el martillo pintado. En escritorio (Linux, Windows, la app web) es un squircle blanco con el
  martillo al 80 % y aire alrededor; en Android es un círculo (icono adaptativo con el martillo dentro de la zona
  segura, icono redondo, monocromo para los iconos temáticos) y la pantalla de inicio lo muestra sobre blanco.
- `tools/icons.py` genera todos los iconos a partir de `packaging/icon/source.png`.

## 0.3.1

- **Instalador para Windows** (`…-windows-x64-setup.exe`): por usuario, sin administrador, en español; menú Inicio,
  acceso directo opcional, `.mr` con doble clic, desinstalador. Se compila en Linux sin Wine.
- **Ondas nuevas**, como las dibuja lofisounds: el contorno de los picos en el color de la pista sobre su tinte, y
  dentro el cuerpo del sonido (RMS), así un golpe y un pad se distinguen; cada toma a su propio volumen máximo; nítidas
  en pantallas de alta densidad.
- **Pulido de la interfaz** (auditoría con las skills de Emil Kowalski, dentro de las reglas de lofisounds):
  - en pantallas táctiles nada que se toque mide menos de 40 px (M/S, −/+, Notas, la rejilla de batería);
  - los diálogos y avisos entran y salen con un fundido corto; con *movimiento reducido*, sin desplazamiento;
  - el foco del teclado se ve en todas las teclas propias; en táctil, el hover ya no se queda pegado;
  - la biblioteca de loops se pliega, y en el teléfono en horizontal empieza plegada;
  - nombres largos (proyecto, capas, loops, sesión) con puntos suspensivos y el nombre entero al pasar el cursor;
  - la sesión ya no ensancha todas sus columnas por un nombre largo;
  - iconos en lugar de símbolos en Pasos y en la sesión;
  - en Pasos en horizontal, más filas a la vista.
- Las apps de escritorio pesan ~60 MB menos (ya no llevan dentro el código de Android).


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
