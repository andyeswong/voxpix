// Las hojas que caen (WeatherFrame.fall.leaves, src/world/precipitation.ts): nacen en lo alto de las copas
// (MaterialProps.canopy), las lleva el viento, con densidad 0..1 y tope; se ven solo en aire y por encima del suelo
import { describe, expect, it } from 'vitest';
import { FX_STRIDE, material, rgbOf, type Palette } from '../src/core';
import { bakeWorld, type Baked } from '../src/world/bake';
import { frame2D, type Frame2DOptions } from '../src/world/frame2d';
import { StaticVoxels, WorldState } from '../src/world/state';
import { WorldView, type Quarter } from '../src/world/view';
import { Weather, type WeatherLevels } from '../src/world/weather';
import type { LeafFall, WeatherFrame } from '../src/world/climate';
import { fallSource, LEAF_FRONT, LEAF_MAX, setLeafEpoch, leafStats } from '../src/world/precipitation';

const COPA = ['#1f4a2a', '#2f6b32', '#4f8f3c', '#86b84e'];
const pal = (canopy: boolean): Palette => ({ ramps: [
  { name: 'suelo', colors: ['#202020', '#606060', '#808080'] },
  { name: 'tronco', colors: ['#2a1a10', '#6a4a30'] },
  { name: 'copa', colors: COPA, material: 'follaje', ...(canopy ? { props: { canopy: true } } : {}) },
] });
const S = 128;
// Un suelo y árboles (y una columna de piedra): tronco de z 3 a 8 y una copa de 5 x 5 x 3 encima (z 9..11), cada 16 vóxeles
function setup(q: Quarter = 0, canopy = true, one = false, trees = true, at = 8) {
  const s = new StaticVoxels(pal(canopy), S, S, -4, 40);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let z = 0; z < 3; z++) s.set(x, y, z, material(0, 1));
  for (let ty = at; ty < S - 2; ty += 16) for (let tx = at; tx < S - 2; tx += 16) {
    if (!trees || (one && (tx !== 56 || ty !== 56))) continue;
    for (let z = 3; z < 9; z++) s.set(tx, ty, z, material(1, 1));
    for (let z = 9; z < 12; z++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s.set(tx + dx, ty + dy, z, material(2, 1 + ((dx + dy) & 1)));
  }
  // (y una columna de piedra de 4 x 4 hasta z 15, lejos de las copas: de ella no nace nada)
  if (!one) for (let y = 60; y < 64; y++) for (let x = 0; x < 4; x++) for (let z = 3; z < 16; z++) s.set(x, y, z, material(0, 2));
  const state = new WorldState(s, [], null, { seed: 1 }), view = new WorldView(state, q), b = bakeWorld(view.bakeable(), { topZ: 44, incline: 0.5, sky: true });
  return { s, state, view, b };
}
const W = (levels: Partial<WeatherLevels>) => new Weather({ seed: 5, levels });
const opts = (b: Baked, weather: WeatherFrame | null): Frame2DOptions => ({ vx: 0, vy: 0, vw: b.width, vh: b.height, time: 0, lights: true, ambient: [0.8, 0.8, 0.8], weather });
const pts = (b: Baked, f: WeatherFrame) => {
  const s = fallSource(b, opts(b, f), null), o: number[][] = [];
  if (s) for (let k = 0; k < s.count; k++) o.push([...s.packed.subarray(k * FX_STRIDE, (k + 1) * FX_STRIDE)]);
  return o;
};
// (front 0: los puntos donde están, para mirar sus vóxeles; el adelanto se prueba aparte)
const leaves = (l: Partial<LeafFall> = {}): WeatherFrame['fall'] => ({ leaves: { density: 1, front: 0, ...l } });
// Lo primero que no es copa ni aire, bajando desde lo más alto de la columna (z), y si el vóxel del punto está vacío
const floorAt = (s: StaticVoxels, x: number, y: number) => { let z = s.height[y * S + x]! - 1; while (z >= s.zMin && (s.get(x, y, z) === 0 || s.get(x, y, z) > 32)) z--; return z; };

describe('hojas que caen', () => {
  it('nada sin copas, con densidad 0 o con tope 0; y el cuadro, el de siempre', () => {
    const { b, state } = setup(0, false), ref = frame2D(state, b, opts(b, null));
    expect(pts(b, { weather: W({}), tick: 30, fall: leaves() })).toEqual([]);
    expect(frame2D(state, b, opts(b, { weather: W({}), tick: 30, fall: leaves() }))).toEqual(ref);
    const t = setup(), ref2 = frame2D(t.state, t.b, opts(t.b, null));
    for (const f of [leaves({ density: 0 }), leaves({ max: 0 }), {}]) expect(frame2D(t.state, t.b, opts(t.b, { weather: W({}), tick: 30, fall: f }))).toEqual(ref2);
    expect(frame2D(t.state, t.b, opts(t.b, { weather: W({}), tick: 30, fall: leaves() }))).not.toEqual(ref2);
  });

  it('lo que no es copa no suelta nada (una columna de piedra, con la rampa de copa en la paleta)', () => {
    const { b } = setup(0, true, false, false);
    for (const wind of [[0, 0], [0.8, 0.2]]) for (let tick = 0; tick < 2400; tick += 31) expect(pts(b, { weather: W({ wind: wind as [number, number] }), tick, fall: leaves() })).toEqual([]);
  });

  it('solo en aire y por encima del suelo; nacen junto a las copas, por fuera y no detrás', () => {
    const { s, b } = setup();
    let n = 0, near = 0, front = 0, side = 0;
    for (const wind of [[0, 0], [0.8, 0.2], [-0.6, -0.5]]) for (let tick = 0; tick < 1200; tick += 37) for (const p of pts(b, { weather: W({ wind: wind as [number, number] }), tick, fall: leaves() })) {
      n++;
      const [x, y, z] = p as [number, number, number], gx = Math.floor(x), gy = Math.floor(y);
      expect(gx >= 0 && gy >= 0 && gx < S && gy < S).toBe(true);
      expect(s.get(gx, gy, Math.floor(z))).toBe(0);
      expect(Math.floor(z)).toBeGreaterThan(floorAt(s, gx, gy));
      expect(z).toBeLessThan(12);
      // (sin viento, junto a su árbol: la copa llega a 2 de su centro, nace en la columna de al lado (3), se mece 1,2 a los lados
      // y, plana, lleva un punto 1 más a la derecha. Detrás (+y), nunca: lo taparía la copa)
      if (wind[0] === 0) {
        const off = (g: number) => { const d = (((g - 8) % 16) + 16) % 16; return d > 8 ? d - 16 : d; }, ox = off(gx), oy = off(gy);
        expect([x, y, Math.abs(ox) <= 6 && oy >= -3 && oy <= 2]).toEqual([x, y, true]);
        near++; if (oy === -3) front++; if (Math.abs(ox) >= 3 && z >= 9) side++;
      }
    }
    expect(n).toBeGreaterThan(300);
    expect(near).toBeGreaterThan(50);
    // (por delante y a los lados, y a la altura de la copa al nacer)
    expect(front).toBeGreaterThan(10);
    expect(side).toBeGreaterThan(10);
  });

  it('el viento las lleva', () => {
    // (un solo árbol, en x 56: la media de x de sus hojas, contra él)
    const { b } = setup(0, true, true);
    const meanX = (wind: [number, number]) => { let sx = 0, n = 0; for (let tick = 0; tick < 4800; tick += 13) for (const p of pts(b, { weather: W({ wind }), tick, fall: leaves() })) { sx += p[0]! - 56; n++; } expect(n).toBeGreaterThan(50); return sx / n; };
    const calm = meanX([0, 0]), east = meanX([0.9, 0]), west = meanX([-0.9, 0]);
    expect(Math.abs(calm)).toBeLessThan(2);
    expect(east).toBeGreaterThan(calm + 5);
    expect(west).toBeLessThan(calm - 5);
  });

  it('cuántas: un árbol de copa de 5 x 5 deja de media más de 1,2 hojas a la vista (con una por casilla y vuelta eran 0,46)', () => {
    const { b } = setup(0, true, true);
    let n = 0, frames = 0;
    for (let tick = 0; tick < 6000; tick += 7) { n += new Set(pts(b, { weather: W({}), tick, fall: leaves() }).map((p) => `${(p[3]! << 16) | (p[4]! << 8) | p[5]!}:${p[2]!.toFixed(3)}`)).size; frames++; }
    console.log(`hojas a la vista por cuadro, un árbol: ${(n / frames).toFixed(2)}`);
    expect(n / frames).toBeGreaterThan(1.2);
  });

  it('lo guardado por trozo se rehace si el mundo cambia: quitar una copa la deja sin hojas, poner un árbol las trae', () => {
    const { s, b } = setup(0, true, true);
    const count = (t0: number) => { let n = 0; for (let tick = t0; tick < t0 + 1200; tick += 2) n += pts(b, { weather: W({}), tick, fall: leaves() }).length; return n; };
    expect(count(0)).toBeGreaterThan(50);
    for (let z = 9; z < 12; z++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s.set(56 + dx, 56 + dy, z, 0);
    expect(count(2000)).toBe(0);
    for (let z = 3; z < 9; z++) s.set(90, 90, z, material(1, 1));
    for (let z = 9; z < 12; z++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s.set(90 + dx, 90 + dy, z, material(2, 1));
    expect(count(4000)).toBeGreaterThan(50);
  });

  it('una columna del borde de su trozo deja de dar al exterior si cambia el trozo de al lado: igual que un mundo recién hecho', () => {
    const { s, b } = setup(0, true, true);
    const fresh = () => { const c = new StaticVoxels(s.palette, s.width, s.depth, s.zMin, s.zMax); c.importChunks(s.exportChunks()); return c; };
    const f = (solid: StaticVoxels, tick: number): WeatherFrame => ({ weather: W({}), tick, fall: leaves({ max: 5000 }), solid });
    // (copa en x 46 y 47 (trozo 2), z 11; luego en x 48 (trozo 3): la 47 deja de dar a +x)
    for (let y = 38; y < 43; y++) for (const x of [46, 47]) s.set(x, y, 11, material(2, 1));
    let n = 0;
    for (let tick = 0; tick < 2400; tick += 8) n += pts(b, f(s, tick)).length;
    expect(n).toBeGreaterThan(0);
    for (let y = 38; y < 43; y++) s.set(48, y, 11, material(2, 1));
    const ref = fresh();
    for (let tick = 2400; tick < 4800; tick += 8) expect([tick, pts(b, f(s, tick))]).toEqual([tick, pts(b, f(ref, tick))]);
    // (y al revés: con copa en x 46 a 49, la 47 no da a +x; quitar la 48 y la 49 (trozo 3) la vuelve a hacer del borde)
    for (let y = 38; y < 43; y++) s.set(49, y, 11, material(2, 1));
    // (un vóxel suelto en su trozo: se rehace su ficha mientras la 47 no es del borde)
    s.set(33, 33, 20, material(0, 1));
    for (let tick = 4800; tick < 5600; tick += 8) pts(b, f(s, tick));
    for (let y = 38; y < 43; y++) { s.set(48, y, 11, 0); s.set(49, y, 11, 0); }
    const ref2 = fresh();
    for (let tick = 5600; tick < 8000; tick += 8) expect([tick, pts(b, f(s, tick))]).toEqual([tick, pts(b, f(ref2, tick))]);
  });

  it('las candidatas de cada ventana de tiempo dan lo mismo vengan de donde vengan: hacia delante, hacia atrás y a saltos', () => {
    const { b } = setup();
    const f = (tick: number, density: number): WeatherFrame => ({ weather: W({ wind: [0.3, -0.2] }), tick, fall: leaves({ density, max: 5000 }) });
    for (const density of [1, 0.4]) {
      const ticks: number[] = [];
      for (let t = 0; t < 400; t += 2) ticks.push(t);
      const fwd = new Map<number, string>();
      for (const t of ticks) fwd.set(t, JSON.stringify(pts(b, f(t, density))));
      for (const t of [...ticks].reverse()) expect([density, t, JSON.stringify(pts(b, f(t, density)))]).toEqual([density, t, fwd.get(t)]);
      for (const t of [398, 30, 210, 2, 300, 0, 31 * 2]) expect([density, t, JSON.stringify(pts(b, f(t, density)))]).toEqual([density, t, fwd.get(t)]);
      // (y contra la referencia: una ventana de un instante, en la que cada paso saca solo la vuelta viva de cada columna)
      setLeafEpoch(1e-6);
      try { for (const t of ticks) expect([density, t, 'ref', JSON.stringify(pts(b, f(t, density)))]).toEqual([density, t, 'ref', fwd.get(t)]); } finally { setLeafEpoch(0.5); }
      expect([...fwd.values()].filter((v) => v !== '[]').length).toBeGreaterThan(150);
    }
  });

  it('al correrse la ventana (StaticVoxels.shift) las hojas siguen al mundo y solo se rehacen los trozos que entran', () => {
    const { s, b } = setup();
    const fresh = (src: StaticVoxels) => { const c = new StaticVoxels(src.palette, src.width, src.depth, src.zMin, src.zMax); c.importChunks(src.exportChunks()); return c; };
    const f = (solid: StaticVoxels, tick: number, origin: [number, number]): WeatherFrame => ({ weather: W({ wind: [0.2, 0.1] }), tick, fall: leaves({ max: 5000 }), solid, origin });
    let origin: [number, number] = [0, 0];
    const all0 = leafStats.columns;
    pts(b, f(s, 100, origin));
    const all = leafStats.columns - all0;
    for (const [dx, dy] of [[1, 0], [0, 1], [-2, 0], [1, -1]] as const) {
      s.shift(dx, dy);
      origin = [origin[0] + dx * 16, origin[1] + dy * 16];
      const r0 = leafStats.rebuilt;
      for (const tick of [100, 140, 220]) {
        const got = pts(b, f(s, tick, origin)), ref = pts(b, f(fresh(s), tick, origin));
        expect([dx, dy, tick, got]).toEqual([dx, dy, tick, ref]);
      }
      // (las fichas del mundo corrido: las de los trozos que entran y los del borde, no las 64 del mundo; el de ref se cuenta
      // aparte: es otro mundo, todo nuevo)
      void r0;
    }
    // Lo rehecho en el mundo que se corre: con una sola copia de referencia al final, comparar cuánto cuesta seguirlo
    pts(b, f(s, 300, origin));
    const before = leafStats.rebuilt, cols0 = leafStats.columns;
    s.shift(1, 0); origin = [origin[0] + 16, origin[1]];
    pts(b, f(s, 302, origin));
    // (solo las de los que entran (8): el borde nuevo no cambió sus vóxeles, y si cambió un vecino solo se mira su borde. Y las
    // candidatas de los que se quedan siguen valiendo, ancladas al mundo: en el mismo instante se rehacen solo las de la fila
    // del borde, cuyos lados de fuera cambian; no las de todos)
    expect(leafStats.rebuilt - before).toBeLessThanOrEqual(8);
    expect(all).toBeGreaterThan(200);
    expect(leafStats.columns - cols0).toBeLessThanOrEqual(all / 4);
  });

  it('el adelanto (front): el mismo píxel, más cerca de la cámara; y se pintan por delante de su copa', () => {
    const { b, state } = setup(0, true, true);
    const f = (tick: number, front?: number): WeatherFrame => ({ weather: W({}), tick, fall: { leaves: { density: 1, ...(front === undefined ? {} : { front }) } } });
    let n = 0, over = 0, over0 = 0;
    for (let tick = 0; tick < 2400; tick += 23) {
      const p0 = pts(b, f(tick, 0)), pd = pts(b, f(tick)), p6 = pts(b, f(tick, 6));
      expect(pd.length).toBe(p0.length);
      for (let k = 0; k < p0.length; k++) {
        const a = b.cam.project(p0[k]![0]!, p0[k]![1]!, p0[k]![2]!), c = b.cam.project(pd[k]![0]!, pd[k]![1]!, pd[k]![2]!), e = b.cam.project(p6[k]![0]!, p6[k]![1]!, p6[k]![2]!);
        expect(Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1])).toBeLessThan(1e-3);
        expect(c[2]).toBeLessThan(a[2] - 3);
        expect(e[2]).toBeLessThan(c[2] - 1);
        expect(pd[k]!.slice(3)).toEqual(p0[k]!.slice(3));
        n++;
      }
      // (en el cuadro: los píxeles de hoja que se pintan, con y sin adelanto)
      const view = (front: number) => frame2D(state, b, opts(b, f(tick, front)));
      const ref = frame2D(state, b, opts(b, null));
      if (tick % 230 === 0) { const g = view(LEAF_FRONT), g0 = view(0); for (let i = 0; i < ref.length; i += 4) { if (g[i] !== ref[i] || g[i + 1] !== ref[i + 1] || g[i + 2] !== ref[i + 2]) over++; if (g0[i] !== ref[i] || g0[i + 1] !== ref[i + 1] || g0[i + 2] !== ref[i + 2]) over0++; } }
    }
    expect(n).toBeGreaterThan(50);
    console.log(`píxeles de hoja en 11 cuadros: con adelanto ${over}, sin ${over0}`);
    expect(over).toBeGreaterThan(over0);
  });

  it('el tope se reparte por toda la vista: con muchas copas, las hojas salen por todas partes, no solo en los primeros trozos', () => {
    const { b } = setup();
    const max = 10, rows = new Array(8).fill(0), cols = new Array(8).fill(0);
    let n = 0, frames = 0;
    for (let tick = 0; tick < 6000; tick += 17) {
      const got = new Set(pts(b, { weather: W({}), tick, fall: leaves({ max }) }).map((p) => `${Math.floor(p[0]!)},${Math.floor(p[1]!)},${p[2]!.toFixed(3)}`));
      for (const k of got) { const [x, y] = k.split(',').map(Number); rows[Math.min(7, Math.max(0, Math.floor(y! / 16)))]++; cols[Math.min(7, Math.max(0, Math.floor(x! / 16)))]++; }
      n += got.size; frames++;
    }
    console.log(`tope ${max}: hojas por cuadro ${(n / frames).toFixed(2)}, por filas de trozos ${rows.join(' ')}, por columnas ${cols.join(' ')}`);
    // (cerca del tope, sin pasarlo, y en todas las filas y columnas de trozos: cada una con al menos la mitad de lo que le toca)
    expect(n / frames).toBeGreaterThan(max * 0.4);
    expect(n / frames).toBeLessThanOrEqual(max);
    for (const r of [...rows, ...cols]) expect(r).toBeGreaterThan(n / 8 / 2);
  });

  it('el tope con una copa grande que cubre varios trozos: cuenta solo las columnas que dan al exterior', () => {
    // (una copa de 64 x 64 sobre 4 x 4 trozos: las columnas del borde de cada trozo que caen dentro de ella no sueltan hojas)
    const { s, b } = setup(0, true, false, false);
    for (let y = 32; y < 96; y++) for (let x = 32; x < 96; x++) s.set(x, y, 11, material(2, 1));
    const max = 8;
    let n = 0, frames = 0;
    for (let tick = 0; tick < 6000; tick += 17) { n += new Set(pts(b, { weather: W({}), tick, fall: leaves({ max }) }).map((p) => p.slice(0, 3).join())).size; frames++; }
    console.log(`copa grande, tope ${max}: hojas por cuadro ${(n / frames).toFixed(2)}, aclarado ${leafStats.thin.toFixed(3)}`);
    expect(n / frames).toBeGreaterThan(max * 0.4);
    expect(n / frames).toBeLessThanOrEqual(max);
    // (quitar la mitad de la copa que cae en los trozos 4 y 5: las columnas del borde del trozo 3 pasan a soltar hojas, y la
    // cuenta lo sabe sin rehacer su ficha; lo mismo que un mundo recién hecho)
    for (let y = 32; y < 96; y++) for (let x = 64; x < 96; x++) s.set(x, y, 11, 0);
    const fresh = new StaticVoxels(s.palette, s.width, s.depth, s.zMin, s.zMax); fresh.importChunks(s.exportChunks());
    for (let tick = 6000; tick < 7200; tick += 17) expect([tick, pts(b, { weather: W({}), tick, fall: leaves({ max }), solid: s })]).toEqual([tick, pts(b, { weather: W({}), tick, fall: leaves({ max }), solid: fresh })]);
  });

  it('el tope con una vista que es parte del mundo: cuenta lo que cae en ella; y al cambiar el tope, lo mismo que un mundo nuevo', () => {
    const { b } = setup();
    const max = 6, part = (bb: Baked, tick: number, m: number) => {
      const o = { ...opts(bb, { weather: W({}), tick, fall: leaves({ max: m }) }), vx: 40, vy: 30, vw: 64, vh: 48 };
      const src = fallSource(bb, o, null), r: number[][] = [];
      if (src) for (let k = 0; k < src.count; k++) r.push([...src.packed.subarray(k * FX_STRIDE, (k + 1) * FX_STRIDE)]);
      return r;
    };
    let n = 0, frames = 0;
    for (let tick = 0; tick < 6000; tick += 17) { n += new Set(part(b, tick, max).map((p) => p.slice(0, 3).join())).size; frames++; }
    console.log(`vista parcial, tope ${max}: hojas por cuadro ${(n / frames).toFixed(2)}`);
    expect(n / frames).toBeGreaterThan(max * 0.4);
    expect(n / frames).toBeLessThanOrEqual(max);
    // (sin tope, con viento fuerte: en el recuadro de la vista, las mismas que con la vista entera; los trozos que se recorren
    // no se dejan las que el viento o la caída meten en ella)
    const full = setup().b, inside = (p: number[]) => { const [sx, sy] = full.cam.project(p[0]!, p[1]!, p[2]!); return sx >= 48 && sx < 112 && sy >= 32 && sy < 80; };
    for (const wind of [[0.9, 0.4], [-0.9, -0.5], [0.9, 0], [0, 0]] as Array<[number, number]>) for (let tick = 0; tick < 2400; tick += 31) {
      const fr = { weather: W({ wind }), tick, fall: leaves({ max: 5000 }) };
      const src = fallSource(b, { ...opts(b, fr), vx: 48, vy: 32, vw: 64, vh: 48 }, null), got: string[] = [];
      if (src) for (let k = 0; k < src.count; k++) { const p = [...src.packed.subarray(k * FX_STRIDE, (k + 1) * FX_STRIDE)]; if (inside(p)) got.push(p.slice(0, 3).join()); }
      const ref = pts(full, fr).filter(inside).map((p) => p.slice(0, 3).join());
      expect([wind, tick, got.sort()]).toEqual([wind, tick, ref.sort()]);
    }
    // (aclarar algo más o algo menos no rehace las candidatas, y da lo mismo que un mundo nuevo)
    for (const tick of [600, 1200]) {
      part(b, tick, 6);
      const c0 = leafStats.columns, got = part(b, tick, 4);
      expect(leafStats.columns - c0).toBe(0);
      expect([tick, got]).toEqual([tick, part(setup().b, tick, 4)]);
    }
    // (con el tope que aclara y luego sin él, en el mismo instante: las candidatas no se quedan con las de antes)
    const other = setup().b;
    for (const tick of [300, 302, 900]) { part(b, tick, 3); expect([tick, part(b, tick, 5000)]).toEqual([tick, part(other, tick, 5000)]); }
  });

  it('una vista justo debajo de una copa alta: le llegan las hojas que caen de ella (el trozo de la copa se recorre)', () => {
    const mk = () => {
      const t = setup(0, true, true);
      for (let z = 3; z < 25; z++) t.s.set(24, 100, z, material(1, 1));
      for (let z = 25; z < 28; z++) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) t.s.set(24 + dx, 100 + dy, z, material(2, 1));
      return t;
    };
    const { b } = mk(), full = mk().b;
    // (la vista empieza por debajo de lo de abajo de la copa, con el margen de un trozo)
    const top = Math.ceil((b.cam.project(24, 90, 25)[1] + 8) / 16) * 16, inside = (p: number[]) => { const [sx, sy] = full.cam.project(p[0]!, p[1]!, p[2]!); return sx >= 0 && sx < 64 && sy >= top && sy < top + 32; };
    let n = 0;
    for (let tick = 0; tick < 6000; tick += 5) {
      const fr = { weather: W({}), tick, fall: leaves({ max: 5000 }) };
      const src = fallSource(b, { ...opts(b, fr), vx: 0, vy: top, vw: 64, vh: 32 }, null), got: string[] = [];
      if (src) for (let k = 0; k < src.count; k++) { const p = [...src.packed.subarray(k * FX_STRIDE, (k + 1) * FX_STRIDE)]; if (inside(p)) got.push(p.slice(0, 3).join()); }
      const ref = pts(full, fr).filter(inside).map((p) => p.slice(0, 3).join());
      expect([tick, got.sort()]).toEqual([tick, ref.sort()]);
      n += ref.length;
    }
    expect(n).toBeGreaterThan(20);
  });

  it('la densidad y el tope', () => {
    const { b } = setup();
    const count = (l: Partial<LeafFall>) => { let n = 0; for (let tick = 0; tick < 1200; tick += 41) n += pts(b, { weather: W({}), tick, fall: leaves(l) }).length; return n; };
    const full = count({}), quarter = count({ density: 0.25 });
    expect(quarter).toBeGreaterThan(0);
    expect(quarter).toBeLessThan(full * 0.5);
    for (let tick = 0; tick < 600; tick += 41) expect(pts(b, { weather: W({}), tick, fall: leaves({ max: 5 }) }).length).toBeLessThanOrEqual(10);
    expect(LEAF_MAX).toBeGreaterThan(0);
  });

  it('los colores: los dos tonos más claros de su copa, o los dados; con glow, luz propia; de 2 x 2 píxeles', () => {
    const { b } = setup();
    // (la copa es de los tonos 1 y 2 de la rampa; las hojas, de los dos más claros: 3 y 4)
    const light = COPA.slice(2).map(rgbOf).map((c) => c.join()), seen = new Set<string>();
    let n = 0;
    for (let tick = 0; tick < 600; tick += 29) for (const p of pts(b, { weather: W({}), tick, fall: leaves() })) { expect(light).toContain(p.slice(3, 6).join()); seen.add(p.slice(3, 6).join()); expect(p[6]).toBe(2); expect(p[7]).toBe(0); n++; }
    expect(n).toBeGreaterThan(20);
    expect(seen.size).toBe(2);
    const colors = [[200, 80, 20], [230, 160, 40]] as const;
    for (let tick = 0; tick < 600; tick += 29) for (const p of pts(b, { weather: W({}), tick, fall: leaves({ colors, glow: true }) })) { expect(colors.map((c) => c.join())).toContain(p.slice(3, 6).join()); expect(p[7]).toBe(1); }
  });

  it('salen del tick y la semilla: iguales al repetir, y con la lluvia no cambian las gotas', () => {
    const { b } = setup();
    const f = (tick: number, fall: WeatherFrame['fall']): WeatherFrame => ({ weather: W({ rain: 1, wind: [0.5, 0.1] }), tick, fall });
    const a = pts(b, f(301, { ...leaves() })), again = pts(b, f(301, { ...leaves() }));
    expect(again).toEqual(a);
    const rain = pts(b, f(301, {}));
    expect(a.slice(0, rain.length)).toEqual(rain);
    expect(a.length).toBeGreaterThan(rain.length);
  });

  it('ninguna hoja dos veces, con la ventana corrida (origin) y en los 4 giros: una casilla que cae en dos trozos va con uno', () => {
    let n = 0;
    for (const q of [0, 1, 2, 3] as Quarter[]) {
      // (los árboles en las fronteras de los trozos de 16: sus copas caen en cuatro)
      const { s, b, view } = setup(q, true, false, true, 16);
      for (const origin of [[2, 3], [7, -5]] as Array<[number, number]>) for (let tick = 0; tick < 900; tick += 47) {
        const got = pts(b, { weather: W({ wind: [0.3, 0.2] }), tick, fall: leaves(), solid: s, camera: view.camera, origin }).map((p) => p.slice(0, 3).map((v) => v.toFixed(4)).join());
        expect(new Set(got).size).toBe(got.length);
        n += got.length;
      }
    }
    expect(n).toBeGreaterThan(300);
  });

  for (const q of [1, 2, 3] as Quarter[]) {
    it(`en la vista girada (giro ${q}), con los vóxeles del mundo: solo en aire y sobre el suelo`, () => {
      const { s, b, view } = setup(q);
      let n = 0;
      for (let tick = 0; tick < 1200; tick += 53) for (const p of pts(b, { weather: W({ wind: [0.4, 0.3] }), tick, fall: leaves(), solid: s, camera: view.camera })) {
        const [wx, wy] = view.camera.pointToWorld(Math.floor(p[0]!) + 0.5, Math.floor(p[1]!) + 0.5), gx = Math.floor(wx), gy = Math.floor(wy);
        expect(s.get(gx, gy, Math.floor(p[2]!))).toBe(0);
        expect(Math.floor(p[2]!)).toBeGreaterThan(floorAt(s, gx, gy));
        n++;
      }
      expect(n).toBeGreaterThan(100);
    });
  }
});
