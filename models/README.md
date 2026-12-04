# Example models

Every model here is an example of how to build voxel art with VoxPix, and each one is made from source that lives
in this repository: either a script for the editor API (`window.voxpix`, see [docs/api-agentes.md](../docs/api-agentes.md))
or a layer file (`.px.js`) for the command line (`import-pxl --stack`, see
[docs/linea-de-comandos.md](https://github.com/andyeswong/voxpix-engine/blob/HEAD/docs/linea-de-comandos.md)). They are deterministic: running the source again gives
the same file, byte for byte.

| Example | What it is | What it shows | Size (voxels) | Source |
|---|---|---|---|---|
| `enano/enano.voxpix.json`, `enano/enano-b.voxpix.json` | A dwarf miner with a pickaxe, in two variants (A: two-layer gold helmet; B: one-layer iron helmet with a narrow gold band) | A character built only with the API: palette ramps (one emissive, the head lamp), animation clips (`quieto` 2 frames, `andar` 5, `atacar` 4) with a rig of moving parts, a variant switch, `vp.save()` to a version 3 `.voxpix.json` | 6 x 6 x 14 (A), 6 x 6 x 13 (B) | `scripts/enano.js` |
| `enano-buscavetas/enano-buscavetas.voxpix.json`, `enano-buscavetas/enano-buscavetas-sin-mochila.voxpix.json` | A dwarf prospector with a big backpack: green hood, red beard with two braids, green tunic, harness, belt with pouches, boots; on the back a canvas sack, a bedroll, a pickaxe and a brass lantern | A character whose collision body and gear come apart by ramp name: the body (every ramp not named `mochila...`) fits 6 x 6 in every frame of every clip, and the backpack ramps (one emissive, the lantern) sit behind and beside it; tones painted one step above the colour meant to show, because the renderer darkens the face towards the camera. Same clips as the miner (`quieto`, `andar`, `atacar`), with the backpack as a rig part that bobs when walking. The file without the backpack comes from the same script | body 6 x 5 x 15; with the backpack 8 x 7 x 15 | `scripts/enano-buscavetas.js` |
| `mundo-exterior/*.voxpix.json` (17) | Small outdoor props for a block world (1 block = 8 voxels): barrel, crate, sack, bucket, coiled rope, stacked planks, anvil on a stump, street lamp, rune stone, banner, sign, wheelbarrow, mine cart (empty and full), rail track, mine frame, glowing ore | One model per prop, all sharing one palette (the block ramps of a world, plus brass, rope, cloth and two emissive ramps: a warm lamp light and a lavender rune); textures from a position hash, so they are deterministic; tones painted for how the renderer shades each face. The rail track tiles along y and the cart's wheels sit on its rails. Made by several agents in parallel, one page of the editor each | from 4 x 4 x 5 (bucket) to 16 x 3 x 16 (mine frame); each one's size is in the test | `scripts/mundo-exterior/<id>.js` |
| `mundo-interior/*.voxpix.json` (11) | Furniture and indoor props for the same world: table with two stools in front, bed, chest of drawers, shelf with clay pots, round rug, wall candle, workbench with hanging tools, rune forge, cauldron on a tripod, bookcase, washstand | The same method as the outdoor props, made by six agents in parallel: one shared palette (the outdoor one, with ramps for coal, flame, water, clay, linen, cream and book covers appended at the end, so no index moves); emissive only where it burns (candle, forge, cauldron fire) and the lavender rune only on the forge | from 3 x 2 x 6 (candle) to 12 x 4 x 16 (bookcase); each one's size is in the test | `scripts/mundo-interior/<id>.js` |
| `construcciones/*.voxpix.json` (13) | Buildings for a block world, voxel by voxel: thatched hut, two-storey timber-framed house, round tower, smithy, barn with its yard, gatehouse, stone arch, wall section, stone bridge, wooden bridge, gallery entrance with track, stone stairs with lamps, well | Models meant to be cut into 8 x 8 x 8 block pieces (voxpix-engine `world/structure`): sizes in multiples of 8, walls only in the border cells, the inside in whole empty cells, a free cell for the door (at least 8 x 16) with the frames in the cells beside it, steps of one cell. Same palette as the indoor props plus whitewash and golden thatch, appended at the end. Made by six agents in parallel after a first one fixed the scale | from 16 x 16 x 24 (well) to 48 x 48 x 40 (barn) and 32 x 32 x 64 (tower); each one's size is in the test | `scripts/construcciones/<id>.js` |
| `flores/flores.voxset.json` | Three flower blocks: red, yellow, white | A block set (`newSet`, `addBlock`, `saveSet`) with ramps of material `follaje`: blocks that are not solid and let light through | 3 blocks of 8 x 8 x 8 | `scripts/flores.js` |
| `medieval/medieval.voxset.json` | Twelve medieval blocks: iron and gold ore, cobblestone, planks, sand, workbench, furnace (off and lit), chest (closed and open), ladder, bone | Block textures painted with a deterministic hash (ore specks, plank seams, cobblestone courses), an emissive ramp (the lit furnace), non-solid blocks (ladder, bone), and ramps meant to be appended to another set's palette | 12 blocks of 8 x 8 x 8 | `scripts/bloques-medievales.js` |
| `objetos/objetos.voxset.json` | Hand-held items: a stick, wooden/stone/iron pickaxes and swords, iron and gold ingots | Items kept in a block set so their icons come from `iconSheet`, with a grip point per item (`OBJETOS_GRIP`) for holding them in a hand | 9 items in cubes of 8 x 8 x 8 | `scripts/objetos.js` |
| `corazones/corazones.voxset.json` | Life hearts for a health bar: full, half and empty | A 6 x 5 heart on a thin slab, red with a highlight at the top left; the half one red on the left and the hollow on the right; the empty one all hollow (the set's outline draws it). The hollow is a mid grey-brown, 3:1 or more against a dark background (the world at night or in a cave), and the highlight is 2-3 pixels at 8 px. Seen from the front (`iconSheet` with `yaw: 0, elevation: 20, cell: 8`, and `scale: 2` for 16 px), so it fits 8 px with its outline and the half one reads apart from the full one at 8 px; measured on the icons | 6 x 2 x 5 in a cube of 8 | `scripts/corazones.js` |
| `mochila/mochila.voxset.json` | A leather backpack, for an inventory icon | A model designed so that its oblique 16 px icon looks like a flat drawing: a thin slab (the top face barely shows), big blocks of colour, no overhangs, tones chosen for how the renderer shades each face; measured on the icon itself | 8 x 2 x 8 in a cube of 8 | `scripts/mochila.js` |
| `luces/linterna.json`, `luces/antorcha.json`, `luces/linterna-neon.json` | Hand-held lights: a slate flashlight, a torch, a neon flashlight | A layer file with three stacks (`linterna_zNN`, `antorcha_zNN`, `linterna-neon_zNN`) and emissive ramps, grip at the origin | 3 x 9 x 3, 3 x 3 x 11, 3 x 9 x 3 | `luces/luces_capas.px.js` |
| `maia/maia.json`, `maia/walk/maia_walk_0..7.json` | A character turned into voxels from approved 2D art (front and back), and her 8 walk frames | Giving volume to pixel art layer by layer (each layer a horizontal cut); walk frames generated from the model (`walkFrames`) | 19 x 17 x 32 | `maia/maia_capas.px.js`, `scripts/maia-walk.ts` |
| `paisaje/medieval_capas.px.js` | A 128 x 128 medieval landscape: hills, river, lake, castle, houses, bridge, trees | A whole landscape written as code in a layer file (no saved model: the layer file is the source) | 128 x 128 x 30, 102,776 voxels | itself; the same landscape with the editor API is `scripts/api/paisaje-medieval.js` |

## Regenerating them

### From an editor script (`scripts/*.js`)

The scripts run in the editor page and return the file as an object.

1. `bun run dev` and open the editor (http://localhost:5190). Reload the page before each script: the scripts
   declare top-level constants.
2. Run the script in the page:
   - by hand, paste it in the browser console;
   - from a tool (CDP, Playwright), evaluate its source with `awaitPromise: true` and `returnByValue: true`.
   For the dwarf, `scripts/enano.js` returns a promise. Set `window.__enanoVariante = 'B'` first for variant B (unset
   for A).
   For the prospector, `scripts/enano-buscavetas.js` returns the file; set `window.__enanoSinMochila = true` first for
   the one without the backpack.
3. The file is `JSON.stringify(result)`, with no trailing newline. In the console, `copy(JSON.stringify(result))`
   puts it on the clipboard (`result` being the value the script returned, e.g. `$_`).
4. Compare: write it over the model and run `git diff --exit-code models/<example>/`. It must show no change.

| Script | Writes |
|---|---|
| `scripts/enano.js` | `enano/enano.voxpix.json` (variant A), `enano/enano-b.voxpix.json` (variant B) |
| `scripts/enano-buscavetas.js` | `enano-buscavetas/enano-buscavetas.voxpix.json`, `enano-buscavetas/enano-buscavetas-sin-mochila.voxpix.json` (with `window.__enanoSinMochila = true`) |
| `scripts/mundo-exterior/<id>.js` | `mundo-exterior/<id>.voxpix.json`; `vagoneta.js` with `window.__vagonetaLlena = true` writes `vagoneta-llena` |
| `scripts/mundo-interior/<id>.js` | `mundo-interior/<id>.voxpix.json` |
| `scripts/construcciones/<id>.js` | `construcciones/<id>.voxpix.json` |
| `scripts/flores.js` | `flores/flores.voxset.json` |
| `scripts/bloques-medievales.js` | `medieval/medieval.voxset.json` |
| `scripts/objetos.js` | `objetos/objetos.voxset.json` |
| `scripts/mochila.js` | `mochila/mochila.voxset.json` |
| `scripts/corazones.js` | `corazones/corazones.voxset.json` |

The block scripts also export their palette ramps and a function that adds their blocks to a set that is already
open (`floresBlocks`, `medievalBlocks`, `objetosBlocks`, `mochilaBlocks`, `corazonesBlocks`), to merge them into another set. Their
ramps go at the end of that set's palette, so no existing index moves.

### From a layer file (`.px.js`)

    bun run voxpix import-pxl models/luces/luces_capas.px.js --stack linterna /tmp/linterna.json
    bun run voxpix import-pxl models/luces/luces_capas.px.js --stack antorcha /tmp/antorcha.json
    bun run voxpix import-pxl models/luces/luces_capas.px.js --stack linterna-neon /tmp/linterna-neon.json
    bun run voxpix import-pxl models/maia/maia_capas.px.js --stack maia /tmp/maia.json
    cmp /tmp/linterna.json models/luces/linterna.json      # and the same for the others: no output means identical

    bunx tsx --tsconfig tsconfig.runtime.json scripts/maia-walk.ts    # rewrites models/maia/walk/
    git diff --exit-code models/maia/walk/

    bun run voxpix import-pxl models/paisaje/medieval_capas.px.js --stack paisaje /tmp/paisaje.json
    # prints "102776 vóxeles desde las capas paisaje_zNN"

Checked on 2026-11-16: every file above regenerates byte for byte.

## Tests

`test/enano.test.ts`, `test/flores.test.ts`, `test/bloques-medievales.test.ts`, `test/objetos-mano.test.ts`,
`test/mochila.test.ts` and `test/corazones.test.ts` load these files and check what each example promises (ids, which
blocks are solid or emissive, boxes, clips, grips, the backpack's flap and buckle, the hearts' halves read at 8 px).
Those live in the engine repository, [VoxPix Engine](https://github.com/andyeswong/voxpix-engine), with the files.
`test/enano-buscavetas.test.ts`, here, checks the prospector: clips, the body within 6 x 6 and 15 high in every
frame, the backpack behind and beside it with an emissive lantern, and the file without the backpack being the same
body frame by frame.
`test/mundo-exterior.test.ts`, here, checks the outdoor props: each one's exact size, centred, the shared palette,
where the light and the rune go, the lamp hanging clear of its post, and the cart on the rails of a track that tiles.
`test/mundo-interior.test.ts` checks the indoor ones: sizes, the palette extending the outdoor one, where the flame
and the rune go, and that the candle's flame and the forge's fire and rune face the front.
`test/construcciones.test.ts` checks the buildings: sizes in multiples of 8, the palette, where the flame and the
light go, a free 8 x 16 passage in the front row of cells, the empty inside cells of the ones you walk into, and the free cells
you cross the bridges by (and the river runs under the stone one).
