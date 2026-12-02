// El hielo sobre el agua en reposo (Frame2DOptions.ice, src/world/waterlook.ts): una capa de vista; cuaja desde la orilla,
// con mezcla 0..1 y alcance en vóxeles; no toca el agua del simulador. Aquí, en la CPU; la GPU se compara en el oráculo ("hielo")
import { describe, expect, it } from 'vitest';
import { material, type Palette } from '../src/core';
import { bakeWorld, type Baked } from '../src/world/bake';
import { frame2DParts, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState } from '../src/world/state';
import { WaterLayer } from '../src/world/water';
import { WorldView, type Quarter } from '../src/world/view';
import { ICE_COLORS, NO_SHORE, iceLook, isIce, shoreDist2, type IceOptions } from '../src/world/waterlook';
import type { World } from '../src/world/build';

const PAL: Palette = { ramps: [{ name: 'tierra', colors: ['#302010', '#604020'] }] };
const S = 48;
// Una poza de 32 x 32 con el agua a z 8 y el fondo plano a z 4: la misma profundidad de orilla a orilla (un mundo de
// bloques enteros); con slope, el fondo en pendiente (1 de agua en la orilla, 6 en el centro)
// (beach: de x 32 en adelante, suelo seco a la altura del agua: una orilla que no es pared)
let slope = false, beach = false;
const floorAt = (x: number, y: number) => (beach && x >= 32 ? 8 : slope ? 7 - Math.min(5, Math.floor(Math.min(x - 8, 39 - x, y - 8, 39 - y) / 2)) : 4);
function pool() {
  const s = new StaticVoxels(PAL, S, S, 0, 31);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const inside = x >= 8 && y >= 8 && x < 40 && y < 40;
    for (let z = 0; z < (inside ? floorAt(x, y) : 10); z++) s.set(x, y, z, material(0, 1));
  }
  const wet = new Uint8Array(S * S), waterTop = new Int16Array(S * S);
  for (let y = 8; y < 40; y++) for (let x = 8; x < (beach ? 32 : 40); x++) { wet[y * S + x] = 1; waterTop[y * S + x] = 8; }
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
    for (const ice of [{ mix: 0 }, { mix: 0, reach: 32 }]) {
      const p = frame2DParts(view.frame(), b, opts(b, ice));
      expect(p.view).toEqual(ref.view);
      expect(p.total).toEqual(ref.total);
    }
    expect(iceCount(ref.view)).toBe(0);
  });

  it('cuaja desde la orilla con el agua igual de honda en toda la poza, y crece con la mezcla', () => {
    const { water, view, b } = setup();
    expect(water.depthAt(9, 24)).toBe(4);
    expect(water.depthAt(24, 24)).toBe(4);
    let last = 0;
    for (const mix of [0.25, 0.5, 0.75, 1]) {
      const v = frame2DParts(view.frame(), b, opts(b, { mix })).view, n = iceCount(v);
      expect(n).toBeGreaterThan(last);
      last = n;
    }
    const half = frame2DParts(view.frame(), b, opts(b, { mix: 0.5 })).view, full = frame2DParts(view.frame(), b, opts(b, { mix: 1, reach: 32 })).view;
    const at = (v: Uint8ClampedArray, i: number) => `${v[i * 4]},${v[i * 4 + 1]},${v[i * 4 + 2]}`;
    // (a 0,5 x 8 = 4 vóxeles de la orilla: la orilla sí, el centro, a 16, no. Con 32, todo)
    expect(iceColors.has(at(half, surfacePx(b, 24, 24)))).toBe(false);
    expect(iceColors.has(at(full, surfacePx(b, 24, 24)))).toBe(true);
    let shore = 0;
    for (const y of [12, 20, 28, 36]) if (iceColors.has(at(half, surfacePx(b, 9, y)))) shore++;
    expect(shore).toBe(4);
  });

  it('con el fondo en pendiente también va por la orilla, no por lo hondo', () => {
    slope = true;
    try {
      const { view, b } = setup();
      const v = frame2DParts(view.frame(), b, opts(b, { mix: 0.5 })).view, at = (i: number) => `${v[i * 4]},${v[i * 4 + 1]},${v[i * 4 + 2]}`;
      expect(iceColors.has(at(surfacePx(b, 9, 20)))).toBe(true);
      expect(iceColors.has(at(surfacePx(b, 24, 24)))).toBe(false);
    } finally { slope = false; }
  });

  it('una orilla de suelo seco (no pared) también cuenta', () => {
    beach = true;
    try {
      const { water, view, b } = setup();
      expect(water.depthAt(31, 20)).toBe(4);
      expect(water.depthAt(33, 20)).toBe(0);
      const v = frame2DParts(view.frame(), b, opts(b, { mix: 0.5 })).view, at = (i: number) => `${v[i * 4]},${v[i * 4 + 1]},${v[i * 4 + 2]}`;
      // (a 31, la playa está a 2; la pared más cercana, a 22)
      for (const y of [16, 20, 24]) expect([y, iceColors.has(at(surfacePx(b, 30, y)))]).toEqual([y, true]);
    } finally { beach = false; }
  });

  it('la distancia a la orilla y el umbral, en enteros', () => {
    // (una rejilla de 7 x 7 con orilla solo en la celda (0, 3))
    const sh = (j: number) => j === 3 * 7;
    expect(shoreDist2(7, 7, sh, 1, 3, 3)).toBe(4);
    expect(shoreDist2(7, 7, sh, 3, 3, 3)).toBe(36);
    expect(shoreDist2(7, 7, sh, 3, 4, 3)).toBe(40);
    expect(shoreDist2(7, 7, sh, 5, 3, 3)).toBe(NO_SHORE);
    const ice = iceLook({ mix: 0.5 })!;
    expect([ice.t, ice.r]).toEqual([128 * 8, 3]);
    // (mix * reach + 1 = 5 vóxeles: a 4, sí; a 5, no; la trama quita menos de uno)
    expect(isIce(ice, 16, 0)).toBe(true);
    expect(isIce(ice, 25, 0)).toBe(false);
    expect(isIce(ice, 16, 15)).toBe(true);
    expect(isIce(ice, 20, 15)).toBe(false);
    expect(isIce(ice, NO_SHORE, 0)).toBe(false);
    expect(iceLook({ mix: 0 })).toBeNull();
    expect(iceLook({ mix: 2, reach: 99 })!.t).toBe(256 * 32);
  });

  it('no toca el agua del simulador', () => {
    const { water, view, b } = setup();
    const before = water.exportState();
    frame2DParts(view.frame(), b, opts(b, { mix: 1, reach: 32 }));
    expect(water.exportState()).toEqual(before);
  });

  it('sus colores, opacos (lo de debajo no se ve) y con la luz de la superficie', () => {
    const { view, b } = setup();
    const colors = [[10, 20, 30], [40, 50, 60]] as const;
    const v = frame2DParts(view.frame(), b, opts(b, { mix: 1, reach: 32, colors })).view;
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
      expect(iceCount(frame2DParts(view.frame(), b, opts(b, { mix: 1, reach: 32 })).view)).toBeGreaterThan(300);
      expect(iceCount(frame2DParts(view.frame(), b, opts(b, null)).view)).toBe(0);
    });
  }
});
