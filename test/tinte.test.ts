// El tinte de la paleta (Frame2DOptions.tint, src/world/tint.ts): por código del color que se ve (rampa * 16 + tono), un
// color destino y una mezcla, al componer y sin rehornear. Aquí, en la CPU (frame2DParts); la GPU se compara en el
// oráculo (escenas "tinte de la paleta")
import { describe, expect, it } from 'vitest';
import { material, rgbOf, type Palette } from '../src/core';
import { bakeWorld, type Baked } from '../src/world/bake';
import { frame2DParts, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState } from '../src/world/state';
import { WorldView, type Quarter } from '../src/world/view';
import { Weather } from '../src/world/weather';
import { SNOW_COLOR, SNOW_MIX } from '../src/world/precipitation';
import { sectionLayer, sectionAt } from '../src/world/section';
import { rampTint, shownCode, tintCode, tintK, tintTable, voxelAtKey, type PaletteTint } from '../src/world/tint';

const PAL: Palette = { ramps: [
  { name: 'hierba', colors: ['#1c3a18', '#2c5a24', '#3f7a30', '#5a9a3c', '#7eb84e'] },
  { name: 'tronco', colors: ['#2a1a10', '#6a4a30', '#8a6a50'] },
] };
const S = 64;
// Un prado con troncos y una losa en el aire: caras de arriba y de lado, en sombra y al sol (varios tonos por rampa)
function setup(q: Quarter = 0, outline: 'none' | 'both' = 'none') {
  const s = new StaticVoxels(PAL, S, S, -4, 31);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const h = 2 + ((x >> 4) & 1);
    for (let z = 0; z < h; z++) s.set(x, y, z, material(0, 2));
    if (x % 11 < 2 && y % 9 < 2) for (let z = h; z < h + 4 + ((x + y) % 5); z++) s.set(x, y, z, material(1, 1));
    if (x >= 20 && x < 34 && y >= 40 && y < 46) for (let z = 9; z < 11; z++) s.set(x, y, z, material(0, 3));
  }
  const state = new WorldState(s, [], null, { seed: 1 }), view = new WorldView(state, q);
  return { state, b: bakeWorld(view.bakeable(), { topZ: 24, incline: 0.5, sky: true, outline, ...(outline === 'both' ? { outlineColor: '#0a0b0d' } : {}) }) };
}
const opts = (b: Baked, tint: PaletteTint | null, extra: Partial<Frame2DOptions> = {}): Frame2DOptions =>
  ({ vx: 0, vy: 0, vw: b.width, vh: b.height, time: 0, lights: true, ambient: [0.8, 0.8, 0.8], tint, ...extra });
const view = (state: WorldState, b: Baked, tint: PaletteTint | null, extra: Partial<Frame2DOptions> = {}) => frame2DParts(state, b, opts(b, tint, extra)).view;
// El código que se ve en el píxel i del horneado
const codeAt = (b: Baked, i: number) => shownCode(PAL, voxelAtKey(b.source, b.pick[i]!), b.rgba[i * 4]!, b.rgba[i * 4 + 1]!, b.rgba[i * 4 + 2]!);
const mixed = (c: number, t: number, k: number) => Math.floor((c * 256 + (t - c) * k + 128) / 256);
// Destinos distintos por tono para las dos rampas
const TARGET = (code: number): [number, number, number] => [(code * 37) & 255, (code * 91 + 40) & 255, (code * 53 + 90) & 255];
const allCodes = (): Map<number, [number, number, number]> => {
  const m = new Map<number, [number, number, number]>();
  PAL.ramps.forEach((r, ramp) => r.colors.forEach((_, t) => m.set(tintCode(ramp, t), TARGET(tintCode(ramp, t)))));
  return m;
};

describe('tinte de la paleta', () => {
  it('sin tinte, con mezcla 0 o con un mapa vacío: el cuadro de siempre, byte a byte', () => {
    const { state, b } = setup();
    const ref = view(state, b, null);
    expect(view(state, b, { colors: allCodes(), mix: 0 })).toEqual(ref);
    expect(view(state, b, { colors: new Map(), mix: 1 })).toEqual(ref);
  });

  for (const q of [0, 1, 2, 3] as Quarter[]) {
    it(`cada píxel va al destino de SU código, el del tono que se ve (giro ${q})`, () => {
      const { state, b } = setup(q);
      const ref = view(state, b, null), got = view(state, b, { colors: allCodes(), mix: 1 });
      const seen = new Set<number>();
      let n = 0;
      for (let i = 0; i < b.width * b.height; i++) {
        if (b.depth[i] === Infinity) { expect(got.slice(i * 4, i * 4 + 4)).toEqual(ref.slice(i * 4, i * 4 + 4)); continue; }
        const c = codeAt(b, i);
        expect(c).toBeGreaterThanOrEqual(0);
        seen.add(c); n++;
        expect([i, ...got.slice(i * 4, i * 4 + 3)]).toEqual([i, ...TARGET(c)]);
      }
      expect(n).toBeGreaterThan(1000);
      // (el sombreado del horneado da más de un tono por rampa: el tinte va por tono, no por material)
      expect([...seen].filter((c) => c < 16).length).toBeGreaterThanOrEqual(3);
      expect([...seen].filter((c) => c >= 16).length).toBeGreaterThanOrEqual(2);
    });
  }

  it('la mezcla en 1/256, con la cuenta en enteros; solo los códigos del mapa', () => {
    const { state, b } = setup();
    const ref = view(state, b, null);
    const colors = new Map(rampTint(0, [[200, 40, 40], null, [250, 150, 60], [255, 120, 180], [255, 255, 255]]));
    for (const mix of [0.1, 0.5, 0.77, 1]) {
      const got = view(state, b, { colors, mix }), k = tintK(mix);
      let tinted = 0;
      for (let i = 0; i < b.width * b.height; i++) {
        if (b.depth[i] === Infinity) continue;
        const c = codeAt(b, i), t = colors.get(c);
        const want = t ? [0, 1, 2].map((ch) => mixed(ref[i * 4 + ch]!, t[ch]!, k)) : [...ref.slice(i * 4, i * 4 + 3)];
        if (t) tinted++;
        expect([i, ...got.slice(i * 4, i * 4 + 3)]).toEqual([i, ...want]);
      }
      expect(tinted).toBeGreaterThan(500);
    }
  });

  it('no rehornea: la imagen horneada y lo publicado no cambian', () => {
    const { state, b } = setup();
    const rgba = b.rgba.slice(), serial = b.published.serial, version = b.version;
    view(state, b, { colors: allCodes(), mix: 0.6 });
    expect(b.rgba).toEqual(rgba);
    expect([b.published.serial, b.version]).toEqual([serial, version]);
  });

  it('la tabla: un objeto de tinte nuevo, una tabla nueva; códigos fuera de rango y mezclas fuera de 0..1, recortados', () => {
    const t1: PaletteTint = { colors: new Map([[3, [10, 20, 30]], [5000, [1, 1, 1]], [-1, [1, 1, 1]]]), mix: 2 };
    const tab = tintTable(t1);
    expect(tintTable(t1)).toBe(tab);
    expect([...tab.slice(12, 16)]).toEqual([10, 20, 30, 256]);
    expect(tab.reduce((a, v) => a + v, 0)).toBe(10 + 20 + 30 + 256);
    expect(tintK(-1)).toBe(0);
    expect(tintTable({ colors: t1.colors, mix: 0.5 })).not.toBe(tab);
  });

  it('la nieve y lo mojado van encima de lo teñido', () => {
    const { state, b } = setup();
    const w = new Weather({ seed: 3, levels: {} });
    w.importState({ ...w.exportState(), snow: 1, wet: 0 });
    const weather = { weather: w, tick: 0, cover: true };
    const tint: PaletteTint = { colors: allCodes(), mix: 1 };
    const plain = view(state, b, tint), snowy = view(state, b, tint, { weather }), noTint = view(state, b, null, { weather }), ref = view(state, b, null);
    let snowed = 0;
    for (let i = 0; i < b.width * b.height; i++) {
      if (b.depth[i] === Infinity) continue;
      // donde nieva sin tinte, nieva con tinte, sobre el color teñido
      if (noTint[i * 4] === ref[i * 4] && noTint[i * 4 + 1] === ref[i * 4 + 1] && noTint[i * 4 + 2] === ref[i * 4 + 2]) continue;
      snowed++;
      const want = [0, 1, 2].map((ch) => Math.floor(plain[i * 4 + ch]! + (SNOW_COLOR[ch]! - plain[i * 4 + ch]!) * SNOW_MIX + 0.5));
      expect([i, ...snowy.slice(i * 4, i * 4 + 3)]).toEqual([i, ...want]);
    }
    expect(snowed).toBeGreaterThan(200);
  });

  it('con la capa del corte: lo de la capa se tiñe por su vóxel', () => {
    const { state, b } = setup();
    const cut = { x0: 15, x1: 40, y0: 30, y1: 50, zMin: 5, depth: 40 };
    const L = sectionLayer(b, cut)!;
    expect(L).toBeTruthy();
    const got = view(state, b, { colors: allCodes(), mix: 1 }, { section: cut });
    let inLayer = 0;
    for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) {
      const si = sectionAt(L, x, y), i = y * b.width + x;
      if (si < 0 || L.depth[si] === Infinity || Number.isNaN(L.pick[si]!)) continue;
      const c = shownCode(PAL, voxelAtKey(b.source, L.pick[si]!), L.rgba[si * 4]!, L.rgba[si * 4 + 1]!, L.rgba[si * 4 + 2]!);
      if (c < 0) continue;
      inLayer++;
      expect([x, y, ...got.slice(i * 4, i * 4 + 3)]).toEqual([x, y, ...TARGET(c)]);
    }
    expect(inLayer).toBeGreaterThan(50);
  });

  it('el contorno de color fijo no se tiñe (no es un color de su rampa)', () => {
    const { state, b } = setup(0, 'both');
    const ref = view(state, b, null), got = view(state, b, { colors: allCodes(), mix: 1 });
    const line = rgbOf('#0a0b0d');
    let lines = 0;
    for (let i = 0; i < b.width * b.height; i++) {
      if (b.rgba[i * 4] !== line[0] || b.rgba[i * 4 + 1] !== line[1] || b.rgba[i * 4 + 2] !== line[2] || !b.rgba[i * 4 + 3]) continue;
      lines++;
      expect([i, ...got.slice(i * 4, i * 4 + 3)]).toEqual([i, ...ref.slice(i * 4, i * 4 + 3)]);
    }
    expect(lines).toBeGreaterThan(50);
  });
});
