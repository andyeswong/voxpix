// El hielo sobre el agua en reposo (Frame2DOptions.ice, src/world/waterlook.ts): una capa de vista; cuaja primero lo poco
// hondo, con mezcla 0..1; no toca el agua del simulador. Aquí, en la CPU; la GPU se compara en el oráculo ("hielo")
import { describe, expect, it } from 'vitest';
import { material, type Palette } from '../src/core';
import { bakeWorld, type Baked } from '../src/world/bake';
import { frame2DParts, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState } from '../src/world/state';
import { WaterLayer } from '../src/world/water';
import { WorldView, type Quarter } from '../src/world/view';
import { ICE_COLORS, iceLook, isIce, type IceOptions } from '../src/world/waterlook';
import type { World } from '../src/world/build';

const PAL: Palette = { ramps: [{ name: 'tierra', colors: ['#302010', '#604020'] }] };
const S = 48;
// Una poza de 32 x 32 con el agua a z 8 y el fondo en pendiente: 1 de agua en la orilla, 6 en el centro
const floorAt = (x: number, y: number) => 7 - Math.min(5, Math.floor(Math.min(x - 8, 39 - x, y - 8, 39 - y) / 2));
function pool() {
  const s = new StaticVoxels(PAL, S, S, 0, 31);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const inside = x >= 8 && y >= 8 && x < 40 && y < 40;
    for (let z = 0; z < (inside ? floorAt(x, y) : 10); z++) s.set(x, y, z, material(0, 1));
  }
  const wet = new Uint8Array(S * S), waterTop = new Int16Array(S * S);
  for (let y = 8; y < 40; y++) for (let x = 8; x < 40; x++) { wet[y * S + x] = 1; waterTop[y * S + x] = 8; }
  const world = { model: s, lights: [], width: S, depth: S, wet, waterTop, fountain: null } as unknown as World;
  const water = new WaterLayer(world, { wallAbove: 9 }), state = new WorldState(s, [], water, { seed: 1 });
  return { s, state, water };
}
function setup(q: Quarter = 0) {
  const { state, water } = pool(), view = new WorldView(state, q), b = bakeWorld(view.bakeable(), { topZ: 32, incline: 0.5 });
  return { state, water, view, b };
}
const opts = (b: Baked, ice: IceOptions | null): Frame2DOptions => ({ vx: 0, vy: 0, vw: b.width, vh: b.height, time: 0, lights: true, ambient: [0.8, 0.8, 0.8], ice });
const iceColors = new Set(ICE_COLORS.map((c) => c.join()));
const iceCount = (v: Uint8ClampedArray) => { let n = 0; for (let i = 0; i < v.length; i += 4) if (iceColors.has(`${v[i]},${v[i + 1]},${v[i + 2]}`)) n++; return n; };
// El píxel de la vista donde se ve la superficie del agua de la columna (x, y) del mundo sin girar
const surfacePx = (b: Baked, x: number, y: number) => { const p = b.cam.project(x, y + 0.5, 8); return Math.floor(p[1]) * b.width + Math.floor(p[0]); };

describe('hielo sobre el agua en reposo', () => {
  it('sin hielo o con mezcla 0: el cuadro de siempre, byte a byte (color y luz)', () => {
    const { view, b } = setup();
    const ref = frame2DParts(view.frame(), b, opts(b, null));
    for (const ice of [{ mix: 0 }, { mix: 0, depth: 16 }]) {
      const p = frame2DParts(view.frame(), b, opts(b, ice));
      expect(p.view).toEqual(ref.view);
      expect(p.total).toEqual(ref.total);
    }
    expect(iceCount(ref.view)).toBe(0);
  });

  it('cuaja primero lo poco hondo: la orilla antes que el centro, y crece con la mezcla', () => {
    const { water, view, b } = setup();
    expect(water.depthAt(9, 24)).toBeLessThan(2);
    expect(water.depthAt(24, 24)).toBeGreaterThan(5);
    let last = 0;
    for (const mix of [0.25, 0.5, 0.75, 1]) {
      const v = frame2DParts(view.frame(), b, opts(b, { mix, depth: 8 })).view, n = iceCount(v);
      expect(n).toBeGreaterThan(last);
      last = n;
    }
    const half = frame2DParts(view.frame(), b, opts(b, { mix: 0.5 })).view, full = frame2DParts(view.frame(), b, opts(b, { mix: 1, depth: 16 })).view;
    const at = (v: Uint8ClampedArray, i: number) => `${v[i * 4]},${v[i * 4 + 1]},${v[i * 4 + 2]}`;
    // (a 0,5 x 4 = 2 vóxeles: la orilla, de 1, sí; el centro, de 6, no. Con 16, todo)
    expect(iceColors.has(at(half, surfacePx(b, 24, 24)))).toBe(false);
    expect(iceColors.has(at(full, surfacePx(b, 24, 24)))).toBe(true);
    let shore = 0;
    for (const y of [12, 20, 28, 36]) if (iceColors.has(at(half, surfacePx(b, 9, y)))) shore++;
    expect(shore).toBeGreaterThanOrEqual(3);
  });

  it('el umbral, en enteros: profundidad en 1/64 más la trama contra mezcla * profundidad', () => {
    const ice = iceLook({ mix: 0.5 })!;
    expect(ice.k).toBe(128 * 4);
    expect(isIce(ice, 1.0, 0)).toBe(true);
    expect(isIce(ice, 1.99, 0)).toBe(true);
    expect(isIce(ice, 2.0, 0)).toBe(false);
    expect(isIce(ice, 1.5, 15)).toBe(false);
    expect(iceLook({ mix: 0 })).toBeNull();
    expect(iceLook({ mix: 2, depth: 99 })!.k).toBe(256 * 16);
  });

  it('no toca el agua del simulador', () => {
    const { water, view, b } = setup();
    const before = water.exportState();
    frame2DParts(view.frame(), b, opts(b, { mix: 1, depth: 16 }));
    expect(water.exportState()).toEqual(before);
  });

  it('sus colores, opacos (lo de debajo no se ve) y con la luz de la superficie', () => {
    const { view, b } = setup();
    const colors = [[10, 20, 30], [40, 50, 60]] as const;
    const v = frame2DParts(view.frame(), b, opts(b, { mix: 1, depth: 16, colors })).view;
    const set = new Set(colors.map((c) => c.join()));
    let n = 0, second = 0;
    for (let i = 0; i < v.length; i += 4) { const c = `${v[i]},${v[i + 1]},${v[i + 2]}`; if (set.has(c)) { n++; if (c === '40,50,60') second++; } }
    expect(n).toBeGreaterThan(300);
    // (el segundo color, en 4 de cada 16 de la trama)
    expect(second / n).toBeGreaterThan(0.2);
    expect(second / n).toBeLessThan(0.3);
  });

  for (const q of [1, 2, 3] as Quarter[]) {
    it(`en la vista girada (giro ${q}) también`, () => {
      const { view, b } = setup(q);
      expect(iceCount(frame2DParts(view.frame(), b, opts(b, { mix: 1, depth: 16 })).view)).toBeGreaterThan(300);
      expect(iceCount(frame2DParts(view.frame(), b, opts(b, null)).view)).toBe(0);
    });
  }
});
