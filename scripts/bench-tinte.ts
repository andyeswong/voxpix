// Lo que cuesta el tinte de la paleta (src/world/tint.ts), sin freno:
// - en la GPU no hay trabajo por cuadro (una tabla de 16 KB si cambia); lo que cuesta es la cara de cada píxel al subirla
//   (fillFace con codes): leer su vóxel y buscar su tono. Aquí, ese recorrido sobre la imagen entera, contra el de leer solo
//   el vóxel (lo que ya hace una paleta con rampas que se mecen);
// - en la CPU (la referencia), frame2DParts de una vista de 384 x 216 con y sin tinte.
//   bun scripts/bench-tinte.ts [lado=256] [vueltas=5]
import { material, type Palette } from '../src/core';
import { bakeWorld } from '../src/world/bake';
import { frame2DParts, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState } from '../src/world/state';
import { WorldView } from '../src/world/view';
import { shownCode, voxelAtKey, tintCode, type PaletteTint } from '../src/world/tint';

const S = Number(process.argv[2] ?? 256), N = Number(process.argv[3] ?? 5);
const pal: Palette = { ramps: [
  { name: 'hierba', colors: ['#1c3a18', '#2c5a24', '#3f7a30', '#5a9a3c', '#7eb84e'] },
  { name: 'tronco', colors: ['#2a1a10', '#6a4a30', '#8a6a50'] },
  { name: 'hojas', colors: ['#14301f', '#1f4a2a', '#2f6b32', '#4f8f3c', '#86b84e'] },
] };
const s = new StaticVoxels(pal, S, S, -4, 40);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const h = 3 + ((x >> 4) & 1) + ((y >> 5) & 1);
  for (let z = 0; z < h; z++) s.set(x, y, z, material(0, 2));
  if (x % 17 === 3 && y % 13 === 5) {
    for (let z = h; z < h + 6; z++) s.set(x, y, z, material(1, 1));
    for (let dz = 0; dz < 4; dz++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < S && y + dy >= 0 && y + dy < S) s.set(x + dx, y + dy, h + 5 + dz, material(2, 2));
  }
}
const state = new WorldState(s, [], null, { seed: 1 });
const b = bakeWorld(new WorldView(state, 0).bakeable(), { topZ: 48, incline: 0.5, sky: true });
const px = b.width * b.height;
const ms = (f: () => void) => { const t: number[] = []; for (let i = 0; i < N; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } t.sort((p, q) => p - q); return `p50 ${t[t.length >> 1]!.toFixed(1)} · máx ${t[t.length - 1]!.toFixed(1)} ms`; };
let sink = 0;
console.log(`imagen ${b.width} x ${b.height} (${(px / 1e6).toFixed(2)} M píxeles)`);
console.log(`leer el vóxel de cada píxel:        ${ms(() => { for (let i = 0; i < px; i++) if (b.face[i]! >= 0) sink += voxelAtKey(b.source, b.pick[i]!); })}`);
console.log(`y además buscar su código (tinte):  ${ms(() => { for (let i = 0; i < px; i++) if (b.face[i]! >= 0) sink += shownCode(pal, voxelAtKey(b.source, b.pick[i]!), b.rgba[i * 4]!, b.rgba[i * 4 + 1]!, b.rgba[i * 4 + 2]!); })}`);
const colors = new Map<number, [number, number, number]>();
for (let r = 0; r < 3; r++) for (let t = 0; t < 5; t++) colors.set(tintCode(r, t), [200, 120 + t * 20, 60]);
const tint: PaletteTint = { colors, mix: 0.6 };
const o: Frame2DOptions = { vx: Math.max(0, (b.width >> 1) - 192), vy: Math.max(0, (b.height >> 1) - 108), vw: 384, vh: 216, time: 0, lights: true, ambient: [0.8, 0.8, 0.8] };
console.log(`CPU frame2DParts 384x216 sin tinte: ${ms(() => { sink += frame2DParts(state, b, o).view[0]!; })}`);
console.log(`CPU frame2DParts 384x216 con tinte: ${ms(() => { sink += frame2DParts(state, b, { ...o, tint }).view[0]!; })}`);
if (sink === -1) console.log(sink);
