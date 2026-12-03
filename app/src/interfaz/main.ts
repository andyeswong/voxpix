// La interfaz del motor (src/ui) sobre un mundo: el ejemplo de src/samples/interfaz.ts. El cuadro es de (ancho / zoom) x
// (alto / zoom) píxeles; la interfaz, a la escala entera que quepa (uiScale).
//   ?w=1152&h=648 (o 1080x1920, vertical): el tamaño del lienzo en la página   ?zoom=3   ?ruta=cpu
//   ?medir=1: mide la interfaz quieta y con un tooltip que sigue al puntero (en window.__interfaz)
import { fbm } from '../../../src/worldgen/noise';
import { material } from '@core/index';
import { StaticVoxels, WorldState } from '../../../src/world/state';
import { bakeWorld } from '../../../src/world/bake';
import type { Frame2DOptions } from '../../../src/world/frame2d';
import { createCompositor } from '../../../src/view/compositor';
import { Ui, uiScale, type UiInput } from '../../../src/ui/ui';
import { attachInput } from '../../../src/ui/input';
import { sampleUi, sampleState } from '../../../src/samples/interfaz';

const q = new URLSearchParams(location.search);
const CW = Number(q.get('w') ?? 1152), CH = Number(q.get('h') ?? 648), Z = Number(q.get('zoom') ?? 3);
const VW = Math.floor(CW / Z), VH = Math.floor(CH / Z);
const canvas = document.getElementById('view') as HTMLCanvasElement;
canvas.width = VW; canvas.height = VH;
canvas.style.width = `${VW * Z}px`; canvas.style.height = `${VH * Z}px`;
const compositor = createCompositor(canvas, { prefer: q.get('ruta') === 'cpu' ? 'cpu' : 'gpu' });

// Un terreno de bancales para que haya algo detrás
const W = Math.max(VW, 192), D = Math.max(VH * 2, 160), TOPZ = 47;
const PAL = { ramps: [
  { name: 'tierra', colors: ['#2a1e1a', '#4a3428', '#6b4c36', '#8c6a4a'] },
  { name: 'hierba', colors: ['#1d3a22', '#2f5a2e', '#4a7f3a', '#78a84c'] },
] };
const solid = new StaticVoxels(PAL, W, D, 0, TOPZ);
for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) {
  const top = (3 + Math.floor(fbm(Math.floor(x / 4) / 9, Math.floor(y / 4) / 9, 5) * 5)) * 4;
  for (let z = 0; z < top; z++) solid.set(x, y, z, z === top - 1 ? material(1, 2) : material(0, 1 + ((z >> 2) & 1)));
}
const state = new WorldState(solid, [], null);
const baked = bakeWorld({ model: solid, lights: [], width: W, depth: D }, { topZ: TOPZ, incline: 0.5, outline: 'both' });
const vx = Math.max(0, Math.floor((baked.width - VW) / 2)), vy = Math.max(0, Math.floor((baked.height - VH) / 2));
const opts: Frame2DOptions = { vx, vy, vw: VW, vh: VH, time: 0, lights: true, ambient: [1, 0.97, 0.92] };

const ui = new Ui(), S = sampleState(), input = attachInput(canvas, () => [VW, VH]);
const scale = uiScale(VW, VH, [180, 150]);
document.body.dataset.scale = String(scale);

function draw(inp: UiInput): void {
  ui.begin(inp, VW, VH, scale);
  sampleUi(ui, S);
  opts.ui = ui.end();
  compositor.frame(state, baked, opts);
}

if (q.get('medir') === '1') {
  // Cuadros sueltos tras calentar: la interfaz (begin, ejemplo y end) y lo que sube la GPU, quieta y con el tooltip
  const gpu = (compositor as unknown as { gpu?: { uiUploaded: number } }).gpu;
  const quiet: UiInput = { x: -1, y: -1, down: false, pressed: false, released: false, keys: [] };
  const pct = (a: number[], p: number) => { const v = [...a].sort((x, y) => x - y); return +v[Math.min(v.length - 1, Math.floor(p * v.length))]!.toFixed(3); };
  const run = (name: string, inpOf: (k: number) => UiInput, withUi = true) => {
    const ms: number[] = [], frame: number[] = [], rast: number[] = [];
    for (let k = 0; k < 60; k++) { draw(inpOf(k)); if (!withUi) opts.ui = null; }
    const up0 = gpu?.uiUploaded ?? 0;
    for (let k = 0; k < 300; k++) {
      const a = performance.now();
      if (withUi) { ui.begin(inpOf(k + 60), VW, VH, scale); sampleUi(ui, S); opts.ui = ui.end(); } else opts.ui = null;
      const b = performance.now();
      compositor.frame(state, baked, opts);
      ms.push(b - a); frame.push(performance.now() - b); rast.push(ui.rastered);
    }
    return { name, uiMs: { p50: pct(ms, 0.5), p95: pct(ms, 0.95), max: pct(ms, 1) }, frameMs: { p50: pct(frame, 0.5), p95: pct(frame, 0.95) },
      rasterPx: { media: Math.round(rast.reduce((u, v) => u + v, 0) / rast.length), max: Math.max(...rast) }, subidosPx: (gpu?.uiUploaded ?? 0) - up0, cuadro: VW * VH };
  };
  const results = [run('quieta', () => quiet)];
  // Busca un punto sobre una casilla (con tooltip): el primero del cuadro donde wantsPointer y el tooltip cambian algo
  let hx = -1, hy = -1;
  for (let y = 0; y < VH && hx < 0; y += 2) for (let x = 0; x < VW && hx < 0; x += 2) {
    ui.begin({ ...quiet, x, y }, VW, VH, scale); sampleUi(ui, S); ui.end();
    if ((ui as unknown as { tip: string | null }).tip) { hx = x; hy = y; }
  }
  results.push(run('tooltip', (k) => ({ ...quiet, x: hx + (k % 6), y: hy + ((k >> 1) % 4) })));
  results.push(run('sin interfaz', () => quiet, false));
  (window as unknown as { __interfaz: unknown }).__interfaz = { vw: VW, vh: VH, scale, ruta: compositor.kind, hover: [hx, hy], results };
} else {
  const loop = () => { draw(input.frame()); requestAnimationFrame(loop); };
  loop();
}
