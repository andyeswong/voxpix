// El hielo sobre el agua en reposo (Frame2DOptions.ice, src/world/waterlook.ts): una capa de vista; cuaja desde la orilla,
// con mezcla 0..1 y alcance en vóxeles; no toca el agua del simulador. Aquí, en la CPU; la GPU se compara en el oráculo ("hielo")
import { describe, expect, it } from 'vitest';
import { material, type Palette } from '../src/core';
import { bakeWorld, type Baked } from '../src/world/bake';
import { frame2DParts, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState, shiftGrid } from '../src/world/state';
import { WaterLayer, iceField, iceFieldStats, ICE_CELLS, type WaterGrid } from '../src/world/water';
import { WorldView, type Quarter } from '../src/world/view';
import { ICE_COLORS, ICE_FAR, NO_SHORE, iceLook, isIce, shoreDist2, shoreField, type IceOptions } from '../src/world/waterlook';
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

  it('el campo de distancias (shoreField) decide lo mismo que buscar la orilla, con cualquier mezcla y alcance', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let cells = 0, ice = 0;
    for (const [gw, gh, p] of [[40, 30, 0.02], [64, 64, 0.005], [23, 57, 0.1], [50, 50, 0]] as const) {
      const shore = new Uint8Array(gw * gh).map(() => (rnd() < p ? 1 : 0));
      // (bordes de orilla en un lado, y una isla)
      for (let y = 0; y < gh; y++) shore[y * gw] = p > 0.05 ? 1 : shore[y * gw]!;
      const sh = (j: number) => shore[j] === 1, F = shoreField(gw, gh, sh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const f = F[y * gw + x]!;
        expect(f).toBeLessThanOrEqual(ICE_FAR);
        // (con un radio que cubre toda la rejilla, la búsqueda da la distancia de verdad: el campo, exacta, topada)
        const all = shoreDist2(gw, gh, sh, x, y, Math.max(gw, gh));
        expect([x, y, f]).toEqual([x, y, all >= NO_SHORE ? ICE_FAR : Math.min(ICE_FAR, all)]);
        for (const o of [{ mix: 0.1 }, { mix: 0.5 }, { mix: 1 }, { mix: 1, reach: 32 }, { mix: 0.37, reach: 13 }]) {
          const L = iceLook(o)!, near = shoreDist2(gw, gh, sh, x, y, L.r);
          // (la búsqueda mira un cuadrado de radio r; el campo, todo: da lo mismo o menos, y lo que da de menos está fuera del
          // cuadrado, más lejos de lo que puede helar)
          if (near < NO_SHORE) expect(f).toBeLessThanOrEqual(near);
          for (const bq of [0, 7, 15]) { const a = isIce(L, near, bq); expect([x, y, o.mix, bq, isIce(L, f, bq)]).toEqual([x, y, o.mix, bq, a]); if (a) ice++; }
        }
        cells++;
      }
      if (p === 0) expect([...F].every((v) => v === ICE_FAR)).toBe(true);
    }
    expect(cells).toBeGreaterThan(8000);
    expect(ice).toBeGreaterThan(1000);
  });

  it('el campo se rehace cuando cambia qué es orilla (y solo entonces)', () => {
    const gw = 12, gh = 8, N = gw * gh;
    const w: WaterGrid = { gw, gh, sim: { depth: new Float32Array(N).fill(3), ground: new Float32Array(N), solid: new Uint8Array(N) }, basin: new Uint8Array(N).fill(1), tones: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] };
    for (let y = 0; y < gh; y++) w.sim.solid[y * gw] = 1;
    const a = iceField(w), v0 = a.version, at = (x: number, y: number) => iceField(w).field[y * gw + x]!;
    expect(at(5, 4)).toBe(4 * 25);
    expect(iceField(w).version).toBe(v0);                 // (nada cambió)
    w.sim.depth[4 * gw + 7] = 0;                         // (una celda seca: orilla)
    expect(at(5, 4)).toBe(4 * 4);
    expect(iceField(w).version).toBe(v0 + 1);
    w.sim.depth[4 * gw + 7] = 2.5;                       // (otra profundidad, sigue siendo agua: no cambia)
    expect(at(5, 4)).toBe(4 * 25);
    const v2 = iceField(w).version;
    w.sim.depth[4 * gw + 7] = 1;
    expect(iceField(w).version).toBe(v2);
    w.basin[2 * gw + 5] = 0;                             // (agua que no es de cuenca: orilla)
    expect(at(5, 4)).toBe(4 * 4);
  });

  it('rehecho por recuadros, el campo da lo mismo que rehecho entero en todo lo que puede helar', () => {
    let seed = 11;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const gw = 90, gh = 70, N = gw * gh;
    const w: WaterGrid = { gw, gh, sim: { depth: new Float32Array(N).fill(3), ground: new Float32Array(N), solid: new Uint8Array(N) }, basin: new Uint8Array(N).fill(1), tones: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] };
    for (let y = 0; y < gh; y++) { w.sim.solid[y * gw] = 1; w.sim.solid[y * gw + gw - 1] = 1; }
    iceField(w);
    let partial = 0;
    for (let step = 0; step < 40; step++) {
      // (unas pocas celdas que se secan o se mojan, juntas, en un sitio al azar)
      const cx = Math.floor(rnd() * gw), cy = Math.floor(rnd() * gh);
      for (let k = 0; k < 4; k++) { const x = Math.min(gw - 1, cx + k), i = cy * gw + x; w.sim.depth[i] = w.sim.depth[i]! < 0.04 ? 3 : 0; }
      const got = iceField(w);
      if (got.rect) partial++;
      const fresh = shoreField(gw, gh, (j) => !!w.sim.solid[j] || w.sim.depth[j]! < 0.04 || !w.basin[j]);
      for (let i = 0; i < N; i++) if (fresh[i]! < 4 * ICE_CELLS * ICE_CELLS) expect([step, i, got.field[i]]).toEqual([step, i, fresh[i]]);
      for (let i = 0; i < N; i += 7) for (const o of [{ mix: 1, reach: 32 }, { mix: 0.4 }]) { const L = iceLook(o)!; for (const bq of [0, 15]) expect(isIce(L, got.field[i]!, bq)).toBe(isIce(L, fresh[i]!, bq)); }
    }
    expect(partial).toBeGreaterThan(30);
  });

  it('andando sobre el hielo con un corte que sigue al jugador: el campo no se rehace si el agua no cambia', () => {
    const { state } = pool(), view = new WorldView(state, 0, { cut: true }), b = bakeWorld(view.bakeable(), { topZ: 32, incline: 0.5 });
    const step = (k: number) => {
      // (una caja de corte de 10 x 10 que anda por encima de la poza: esconde el agua de dentro, z 8 > 5)
      const x = 10 + (k % 20), y = 12 + Math.floor(k / 20);
      view.setCut({ x0: x, y0: y, x1: x + 9, y1: y + 9, zTop: 5 });
      return frame2DParts(view.frame(), b, opts(b, { mix: 1, reach: 32 })).view;
    };
    const first = step(0);
    expect(iceCount(first)).toBeGreaterThan(100);
    expect((view.frame().water as unknown as { hidden?: Uint8Array }).hidden).toBeTruthy();
    const s0 = { ...iceFieldStats };
    for (let k = 1; k < 40; k++) step(k);
    expect([iceFieldStats.full - s0.full, iceFieldStats.partial - s0.partial]).toEqual([0, 0]);
    // (solo se miran las cajas que cambiaron, no la rejilla entera en cada cuadro)
    const W = view.frame().water as unknown as WaterGrid;
    expect((iceFieldStats.scanned - s0.scanned) / (iceFieldStats.calls - s0.calls)).toBeLessThan(W.gw * W.gh / 4);
  });

  it('al correrse la ventana, el campo se corre con ella: exacto en lo que puede helar, sin rehacerlo entero', () => {
    // (una rejilla con registro como WaterView: corrimientos y cajas de lo cambiado; lo que entra, pared)
    const gw = 80, gh = 60, N = gw * gh;
    let world = (x: number, y: number) => ((x * 7 + y * 3) % 23 === 0 || (x % 37 < 2) ? 0 : 3);   // agua con islas y canales secos
    let ox = 0, oy = 0, sv = 0;
    const ops: Array<{ v: number; shift: [number, number] | null; box: [number, number, number, number] | null }> = [];
    const w = { gw, gh, sim: { depth: new Float32Array(N), ground: new Float32Array(N), solid: new Uint8Array(N) }, basin: new Uint8Array(N).fill(1), tones: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number, number, number][],
      since(v: number) {
        if (v === sv) return { v, all: false, shift: null, box: null };
        if (!ops.length || ops[0]!.v > v + 1) return { v: sv, all: true, shift: null, box: null };
        let sx = 0, sy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = ops.length - 1; k >= 0 && ops[k]!.v > v; k--) { const o = ops[k]!; if (o.shift) { sx += o.shift[0]; sy += o.shift[1]; continue; } const bb = o.box!; x0 = Math.min(x0, bb[0] - sx); y0 = Math.min(y0, bb[1] - sy); x1 = Math.max(x1, bb[2] - sx); y1 = Math.max(y1, bb[3] - sy); }
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw - 1, x1); y1 = Math.min(gh - 1, y1);
        return { v: sv, all: false, shift: sx || sy ? [sx, sy] as [number, number] : null, box: x0 <= x1 && y0 <= y1 ? [x0, y0, x1, y1] as [number, number, number, number] : null };
      },
      staticSince(v: number) { return this.since(v); }, depthSince(v: number) { return this.since(v); },
    };
    const load = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { w.sim.depth[y * gw + x] = world(x + ox, y + oy); w.sim.solid[y * gw + x] = 0; } ops.push({ v: ++sv, shift: null, box: [x0, y0, x1, y1] }); };
    load(0, 0, gw - 1, gh - 1);
    // (un espejo como el de la GPU: con last, corre su copia y copia los recuadros rehechos; tiene que quedar igual al campo)
    const first = iceField(w as unknown as WaterGrid);
    const mirror = Int32Array.from(first.field);
    let mv = first.version, incremental = 0;
    const sync = (got: ReturnType<typeof iceField>) => {
      if (got.version === mv) return;
      if (got.version === mv + 1 && got.last) {
        if (got.last.shift) shiftGrid(mirror, gw, gh, 1, got.last.shift[0], got.last.shift[1], 0);
        for (const [x0, y0, x1, y1] of got.last.rects) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mirror[y * gw + x] = got.field[y * gw + x]!;
        incremental++;
      } else mirror.set(got.field);
      mv = got.version;
      expect(mirror).toEqual(got.field);
    };
    let fullAxis = 0;
    for (const [dx, dy] of [[4, 0], [0, 6], [-8, 0], [0, -3], [3, -5], [10, 10]] as const) {
      const f0 = iceFieldStats.full;
      // (como WaterView.shift: la copia se corre; lo que entra, pared seca, hasta que se carga)
      ox += dx; oy += dy;
      shiftGrid(w.sim.depth, gw, gh, 1, dx, dy, 0); shiftGrid(w.sim.solid, gw, gh, 1, dx, dy, 1);
      ops.push({ v: ++sv, shift: [dx, dy], box: null });
      const got = iceField(w as unknown as WaterGrid);
      sync(got);
      const fresh = shoreField(gw, gh, (j) => !!w.sim.solid[j] || w.sim.depth[j]! < 0.04 || !w.basin[j]);
      for (let i = 0; i < N; i++) if (fresh[i]! < 4 * ICE_CELLS * ICE_CELLS) expect([dx, dy, i, got.field[i]]).toEqual([dx, dy, i, fresh[i]]);
      // (y se carga lo que entró)
      if (dx > 0) load(gw - dx, 0, gw - 1, gh - 1); if (dx < 0) load(0, 0, -dx - 1, gh - 1);
      if (dy > 0) load(0, gh - dy, gw - 1, gh - 1); if (dy < 0) load(0, 0, gw - 1, -dy - 1);
      const got2 = iceField(w as unknown as WaterGrid);
      sync(got2);
      const fresh2 = shoreField(gw, gh, (j) => !!w.sim.solid[j] || w.sim.depth[j]! < 0.04 || !w.basin[j]);
      for (let i = 0; i < N; i++) if (fresh2[i]! < 4 * ICE_CELLS * ICE_CELLS) expect([dx, dy, 'cargado', i, got2.field[i]]).toEqual([dx, dy, 'cargado', i, fresh2[i]]);
      if (!dx || !dy) fullAxis += iceFieldStats.full - f0;
    }
    // (en un eje, nunca entero; en diagonal, lo cargado por dos lados se junta en una caja que puede ser casi toda la rejilla)
    expect(fullAxis).toBe(0);
    expect(incremental).toBeGreaterThanOrEqual(10);
    world = () => 0;
  });

  it('con un alcance pequeño (r), los recuadros se rehacen con ese margen; pedir más lo rehace entero', () => {
    const gw = 80, gh = 60, N = gw * gh, sv = { v: 0 };
    const ops: Array<{ v: number; shift: [number, number] | null; box: [number, number, number, number] | null }> = [];
    const since = (v: number) => {
      if (v === sv.v) return { v, all: false, shift: null, box: null };
      if (!ops.length || ops[0]!.v > v + 1) return { v: sv.v, all: true, shift: null, box: null };
      let sx = 0, sy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = ops.length - 1; k >= 0 && ops[k]!.v > v; k--) { const o = ops[k]!; if (o.shift) { sx += o.shift[0]; sy += o.shift[1]; continue; } const bb = o.box!; x0 = Math.min(x0, bb[0] - sx); y0 = Math.min(y0, bb[1] - sy); x1 = Math.max(x1, bb[2] - sx); y1 = Math.max(y1, bb[3] - sy); }
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw - 1, x1); y1 = Math.min(gh - 1, y1);
      return { v: sv.v, all: false, shift: sx || sy ? [sx, sy] as [number, number] : null, box: x0 <= x1 && y0 <= y1 ? [x0, y0, x1, y1] as [number, number, number, number] : null };
    };
    const w = { gw, gh, sim: { depth: new Float32Array(N), ground: new Float32Array(N), solid: new Uint8Array(N) }, basin: new Uint8Array(N).fill(1), tones: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number, number, number][], staticSince: since, depthSince: since };
    let ox = 0;
    const world = (x: number, y: number) => ((x * 7 + y * 3) % 19 === 0 || x % 29 < 2 ? 0 : 3);
    const load = (x0: number, x1: number) => { for (let y = 0; y < gh; y++) for (let x = x0; x <= x1; x++) { w.sim.depth[y * gw + x] = world(x + ox, y); w.sim.solid[y * gw + x] = 0; } ops.push({ v: ++sv.v, shift: null, box: [x0, 0, x1, gh - 1] }); };
    load(0, gw - 1);
    const ice = iceLook({ mix: 1, reach: 8 })!;
    expect(ice.r).toBe(5);
    iceField(w as unknown as WaterGrid, ice.r);
    const s0 = { ...iceFieldStats };
    let biggest = 0;
    for (const dx of [4, 6, -3, 8]) {
      ox += dx; shiftGrid(w.sim.depth, gw, gh, 1, dx, 0, 0); shiftGrid(w.sim.solid, gw, gh, 1, dx, 0, 1); ops.push({ v: ++sv.v, shift: [dx, 0], box: null });
      if (dx > 0) load(gw - dx, gw - 1); else load(0, -dx - 1);
      const got = iceField(w as unknown as WaterGrid, ice.r);
      for (const [a0, , a1] of got.last?.rects ?? []) biggest = Math.max(biggest, a1 - a0 + 1);
      const fresh = shoreField(gw, gh, (j) => !!w.sim.solid[j] || w.sim.depth[j]! < 0.04 || !w.basin[j]);
      for (let i = 0; i < N; i++) for (const bq of [0, 9, 15]) expect([dx, i, bq, isIce(ice, got.field[i]!, bq)]).toEqual([dx, i, bq, isIce(ice, fresh[i]!, bq)]);
    }
    expect(iceFieldStats.full - s0.full).toBe(0);
    // (un recuadro: lo que entra más el margen r a cada lado; con 17 serían 34 más)
    expect(biggest).toBeLessThanOrEqual(8 + 2 * ice.r);
    // Pedir un radio mayor del que es exacto: entero, y exacto
    const f1 = iceFieldStats.full, big = iceField(w as unknown as WaterGrid, 17);
    expect(iceFieldStats.full - f1).toBe(1);
    expect(big.field).toEqual(shoreField(gw, gh, (j) => !!w.sim.solid[j] || w.sim.depth[j]! < 0.04 || !w.basin[j]));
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
