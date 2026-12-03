# VoxPix

**Voxel models to pixel art, in the browser.** You build a model layer by layer or directly in 3D, light it, add
water, and export it as pixel-art sprites. Underneath there is a deterministic renderer and a 2.5D voxel-world
engine (dynamic lighting, water, entities, CPU and GPU compositing) you can build a game on. TypeScript, Vue 3 and
WebGL2. MIT licensed.

**AI-driven.** VoxPix is built by a team of AI agents (Claude Code) directed by a human, and it is made to be driven
by AI agents too: everything the editor does is available, without a mouse, through `window.voxpix`. See
[docs/ia.md](docs/ia.md).

VoxPix es un editor de vóxeles que pinta pixel art. Se modela por capas o sobre el modelo en 3D, se ilumina con
fuentes de luz, se le echa agua y sale en sprites de pixel art: uno por ángulo, en hojas o en PNG. Debajo hay un
núcleo de render determinista y un motor de mundo 2.5D (luz dinámica, agua, entidades y composición por CPU y por
GPU) sobre el que se puede hacer un juego.

La app arranca con una escena de muestra: un rincón medieval de 32 x 32 vóxeles con torre, casa, río, puente,
estanque, árboles y luces (`src/samples/medieval.ts`).

![El editor en 3D con la escena de muestra y la vista previa iluminada](docs/img/editor-3d.png)

<p align="center">
  <img src="docs/img/rotacion-muestra.gif" alt="La escena de muestra girando" height="245">
  <img src="docs/img/rotacion-paisaje-noche.gif" alt="El paisaje de 128 x 128 girando de noche, con sus 11 luces" height="245">
</p>

## AI-driven: hecho por agentes, para agentes

- **Hecho por agentes de IA.** El código, los modelos de ejemplo, las pruebas y la documentación los escriben
  agentes de IA (sesiones de Claude Code) que trabajan como un equipo, cada uno con su papel, bajo la dirección de
  una persona que decide qué se hace y aprueba el arte. Para que no sea solo plausible:
  - cada atajo de la GPU se compara píxel a píxel con la CPU;
  - todo es determinista;
  - se mide antes de optimizar.
- **Para que lo usen agentes.** `window.voxpix` hace sin ratón todo lo que hacen las herramientas. Los formatos son
  texto (`.voxpix.json`, `.px.js`) y las salidas se pueden comprobar midiendo píxeles. Un agente hace un paisaje
  de 128 x 128 en 0,08 s de ediciones.

Más en [docs/ia.md](docs/ia.md).

## Documentación

[docs/](docs/README.md):
- [el editor](docs/editor.md);
- [la API para agentes](docs/api-agentes.md) y [la de mundos](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/api-mundos.md);
- [IA](docs/ia.md);
- [el render](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/render.md);
- [el motor del mundo](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/motor.md) y [el horno en un worker](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/horno-worker.md);
- [la línea de comandos](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/linea-de-comandos.md);
- [las pruebas](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/pruebas.md);
- [los cambios](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/cambios.md): lo último que ha entrado (las plantas de agua con el oleaje y la vista del agente en
  color; antes, un mundo que se genera al andar, el horneado en un worker, la capa de sección, la interfaz para agentes
  y el clima; y antes, mundos de bloques que se pican en partida, caminos
  por niveles, cielo, corte de vista y cola con plazo).

## Capturas

**El editor por capas.** Cada altura z se pinta vista desde arriba, con la capa de debajo en fantasma. La vista
previa de la derecha es el mismo render que se exporta.

![Edición por capas](docs/img/editor-capas.png)

**Lo que sale.** Este paisaje de 128 x 128 está hecho solo con la API para agentes (`scripts/api/paisaje-medieval.js`):
terreno, río, lago, castillo, casas, árboles y 11 luces, exportado de noche y en sus 8 ángulos.

![Paisaje medieval de noche, exportado como PNG](docs/img/paisaje-noche.png)

![El mismo paisaje en 8 ángulos](docs/img/paisaje-8-angulos.png)

**El motor del mundo** (`app/escena.html`). Un escenario generado por semilla, con MAIA andando con su antorcha, luces
dinámicas, sombras y agua. Abajo, el mismo mundo en el modo 2D, compuesto por la GPU, y en el modo vóxel.

![El mundo en el modo 2D](docs/img/mundo-2d.png)

![El mismo mundo en el modo vóxel](docs/img/mundo-voxel.png)

## Empezar

    bun install        # con el lockfile del repo (bun.lock)
    bun run dev        # el editor en http://localhost:5190
    bun run test       # las pruebas (Vitest; ojo: `bun test` es otro programa)
    bun run build      # la app en app/dist (el editor, la demo del mundo y las páginas de prueba)

Hace falta [bun](https://bun.sh) para instalar y Node 20 o posterior para correrlo. El editor funciona en cualquier navegador con WebGL2. Sin WebGL2, todo pasa a la
CPU, que da los mismos píxeles, solo que más despacio.

## El editor (`app/`)

- **Capas y 3D.** Se pinta capa a capa (vista desde arriba) o sobre el modelo en 3D. En 3D, el botón derecho
  gira, el del medio mueve y la rueda acerca.
- **Herramientas:** lápiz, borrar, repintar, cuentagotas, caja, cubo de pintura, fuentes de luz, fluido (verter,
  grifo o llenar hasta un nivel) y espejo.
- **Paleta por rampas** editable:
  - rampas generadas desde un color, con giro de tono como en el pixel art;
  - cada tono con su selector de color;
  - las paletas de la comunidad (PICO-8, Endesga, AAP-64...) o un `.hex`/`.gpl` de Lospec.
- **Vista previa** con giro, elevación, contorno exterior o interior e iluminación con las fuentes del modelo, como
  en el juego.
- **Exportar:** sprites para pxl (N ángulos o capas), el modelo (`.voxpix.json`) y PNG de una vista o de una hoja
  de ángulos, iluminado si la luz está encendida.
- **Lienzo** del tamaño que haga falta (Edición > Tamaño del lienzo; hasta 256 por lado).
- **Render por GPU** (WebGL2) con la misma salida que la CPU. Lo comprueba `app/oraculo-render.html`. La barra de
  estado dice cuál se usa; `?ruta=cpu` fuerza la CPU.

### API para agentes y scripts

`window.voxpix` hace sin ratón lo mismo que las herramientas: pintar, cajas, rellenos, agua, luces, paleta, lienzo,
abrir y guardar, vista y PNG. Cualquier cosa que controle un navegador (la consola, Playwright o CDP) puede
construir modelos con ella. `voxpix.help()` la explica; la referencia está en [docs/api-agentes.md](docs/api-agentes.md)
y `scripts/api/` trae un ejemplo que hace un paisaje medieval de 128 x 128.

`window.voxpixWorld`, en la demo de escenario, construye mundos enteros desde una receta en JSON: generador y semilla,
colores (con líquido que brilla), columnas y muebles como modelos, vegetación, modelos sueltos, luces y efectos. Se ve
en vivo, y sin navegador con `voxpix world receta.json mundo.png`. La referencia está en [docs/api-mundos.md](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/api-mundos.md).

## El motor: voxpix-engine

El render (CPU y GPU), el motor de mundo 2.5D, la línea de comandos (`render`, `export-pxl`, `import-pxl`) y el puente
con pxl están en [voxpix-engine](https://github.com/andyeswong/voxpix-engine). El editor lo usa como dependencia
(`package.json`, fijado a un commit) con el alias `@voxpix` -> `node_modules/voxpix-engine/src`, y lo que exporta lo
carga el motor: el motor es el dueño del formato de los modelos.

Los iconos de la interfaz están dibujados con pxl (`app/icons/icons.px.js`); `bun run icons` los reconstruye con el pxl
del motor.

## Examples

`models/` has the example models (a dwarf miner with animations, block sets of flowers and medieval blocks, hand-held
items, a backpack icon, hand-held lights, a character made from 2D art and a 128 x 128 landscape), each one made from a
script for the editor API or a layer file in this repository. [models/README.md](models/README.md) says what each
one shows and how to regenerate it byte for byte.

## Agradecimientos

- **[SpriteStack](https://spritestack.io/)**: la idea de pasar vóxeles a pixel art apilando capas viene de ahí.
  VoxPix es una implementación propia, no un clon, y no usa su código.
- **[pxl](https://github.com/crsolver/claude-pxl)**, de crsolver (MIT): el formato `.px.js` y su compilador, que van
  dentro de este repo (`vendor/pxl`). Con pxl se dibujan los iconos y se intercambia arte con VoxPix.
- Las paletas que trae el editor son de sus autores, publicadas en [Lospec](https://lospec.com/palette-list): PICO-8
  (Lexaloffle Games), Sweetie 16 (GrafxKid), Endesga 32 y 64 (ENDESGA), Apollo (AdamCYounis), AAP-64 (Adigun A.
  Polack) y Resurrect 64 (Kerrie Lake).
- [Vue](https://vuejs.org/), [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/),
  [Vitest](https://vitest.dev/) y [Zod](https://zod.dev/).

## Licencia

[MIT](LICENSE). `vendor/pxl` conserva su propia licencia MIT (`vendor/pxl/LICENSE`).
