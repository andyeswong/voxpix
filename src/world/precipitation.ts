// La lluvia y la nieve del clima en el cuadro: gotas y copos que caen inclinados por el viento hasta lo primero que hay en
// su columna (solo donde hay cielo de verdad encima), como puntos de efectos (los pinta quien pinta los efectos, igual en la
// CPU y la GPU); y lo que dejan: nieve sobre las caras de arriba y lo mojado, más oscuro. Todo sale del tick y de la semilla:
// no hay partículas guardadas, y no cambia ningún vóxel.
import { FX_STRIDE, innerGapFor, MAX_RAMPS, MAX_TONES, rampMaterial, rampOf, rgbOf, type FxSource, type Palette } from '../core';
import type { Baked } from './bake';
import { secIdx, sectionAt, sectionBorderAt, type SectionLayer } from './section';
import { CHUNK, shiftGrid, type StaticVoxels } from './state';
import { hash30, HASH_ONE } from '../worldgen/noise';
import { rateTicks, viewOffset, type ClimateTable, type LeafFall, type WeatherFrame } from './climate';

export const FALL_MAX = 350;                         // gotas o copos como mucho (WeatherFrame.fall.max)
const RAIN = { speed: 230, height: 80, drift: 70, colors: [[154, 180, 216], [122, 148, 188]], points: 3, gap: 1.6 } as const;
const SNOW = { speed: 16, height: 64, drift: 12, colors: [[255, 255, 255], [228, 236, 246]], points: 1, gap: 0 } as const;
// Las hojas: caen despacio (vóxeles por segundo), las lleva el viento (vóxeles por segundo con viento 1), se mecen a los lados
// (flutter vóxeles, hz vueltas por segundo) y giran (flip: se ven de canto, un punto, o planas, dos). Cada columna del borde
// de una copa suelta una con probabilidad chance * densidad cada vuelta de life * rest segundos, y vive life. Cada punto es
// de size x size píxeles (de canto 2 x 2, planas 3 x 2), y se pinta front vóxeles más cerca de la cámara de donde está
// (LeafFall.front): por delante de la copa y el tronco de su árbol
export const LEAF_MAX = 160;
export const LEAF_FRONT = 4;
const GOLDEN = 0.6180339887498949;
const LEAF = { speed: 4, drift: 9, flutter: 1.2, hz: 0.6, flip: 1.3, life: 3.2, rest: 1.25, chance: 0.38, size: 2 } as const;

const SNAP = 16;
interface View { vx: number; vy: number; vw: number; vh: number; weather?: WeatherFrame | null }
// El búfer de puntos de cada horneado, que se reutiliza de un cuadro al siguiente
class Points implements FxSource {
  // packed0: todos los del paso (all); packed, count: los de este cuadro (con un corte, sin los que caen en él)
  packed0 = new Float32Array(1024 * FX_STRIDE);
  all = 0;
  packed = this.packed0;
  count = 0;
  private cutBuf = new Float32Array(0);
  private at = new Float64Array(0);
  // Cambia cuando cambian los puntos de este cuadro (FxSource.serial): al rehacerlos o al quitar los de otro corte
  serial = 0;
  private selSec: SectionLayer | null | undefined = undefined;
  private selAll = -1;
  // De qué salieron
  tick = NaN; vx = 0; vy = 0; vw = 0; vh = 0; rev = 0; max = 0; Kx = 0; Ky = 0;
  weather: WeatherFrame['weather'] | null = null;
  solid: WeatherFrame['solid'] = undefined;
  cam: WeatherFrame['camera'] = null;
  // El aspecto: por lluvia y nieve, los dos colores y si llevan luz propia
  // (y las hojas: sus dos colores, o -1 si van con los de su copa, glow, densidad, tope y adelanto)
  readonly look = new Float64Array(24);
  private static readonly tmp = new Float64Array(24);
  private static fill(out: Float64Array, f: NonNullable<WeatherFrame['fall']>): void {
    for (let k = 0; k < 2; k++) {
      const l = k ? f.snow : f.rain, c = l?.colors ?? (k ? SNOW : RAIN).colors;
      for (let i = 0; i < 2; i++) for (let ch = 0; ch < 3; ch++) out[k * 7 + i * 3 + ch] = c[i]![ch]!;
      out[k * 7 + 6] = l?.glow ? 1 : 0;
    }
    const lf = f.leaves, lc = lf?.colors;
    for (let i = 0; i < 2; i++) for (let ch = 0; ch < 3; ch++) out[14 + i * 3 + ch] = lc ? lc[i]![ch]! : -1;
    out[20] = lf?.glow ? 1 : 0; out[21] = lf ? leafDensity(lf) : 0; out[22] = lf ? leafMax(lf) : 0; out[23] = lf ? leafFront(lf) : 0;
  }
  sameLook(f: NonNullable<WeatherFrame['fall']>): boolean { const t = Points.tmp; Points.fill(t, f); for (let i = 0; i < 24; i++) if (t[i] !== this.look[i]) return false; return true; }
  setLook(f: NonNullable<WeatherFrame['fall']>): void { Points.fill(this.look, f); }
  room(n: number): void { if (n * FX_STRIDE > this.packed0.length) { const grown = new Float32Array(n * 2 * FX_STRIDE); grown.set(this.packed0); this.packed0 = grown; } }
  // Los de este cuadro: con un corte, sin los puntos cuyo píxel es de lo que sustituye o de su borde dibujado
  select(b: Baked, sec: SectionLayer | null, fresh: boolean): void {
    const d = this.packed0, n = this.all;
    if (!fresh && sec === this.selSec && n === this.selAll) return;
    this.serial++; this.selSec = sec; this.selAll = n;
    if (!sec) { this.packed = d; this.count = n; return; }
    if (this.at.length < n * 3) { this.at = new Float64Array(n * 6); this.cutBuf = new Float32Array(n * 2 * FX_STRIDE); }
    const at = this.at, out = this.cutBuf;
    b.cam.projectMany(d, n, FX_STRIDE, at);
    let w = 0;
    for (let k = 0; k < n; k++) {
      const sx = Math.floor(at[k * 3]!), sy = Math.floor(at[k * 3 + 1]!), j = sy - sec.y;
      if (sx >= sec.x && j >= 0 && sx < sec.x + sec.w && j < sec.h && (sec.mask[secIdx(sec, sx, j)] === 1 || sectionBorderAt(sec, sx, sy))) continue;
      for (let c = 0, q = k * FX_STRIDE; c < FX_STRIDE; c++) out[w++] = d[q + c]!;
    }
    this.packed = out; this.count = w / FX_STRIDE;
  }
}
const buffers = new WeakMap<Baked, Points>();

// Los puntos de lo que cae en un cuadro, en ejes de la vista (null sin lluvia ni nieve). Vale hasta la llamada siguiente con
// el mismo horneado. sec: la capa del corte de este cuadro: en los píxeles que sustituye y en su borde dibujado no cae nada
export function fallSource(b: Baked, o: View, sec: SectionLayer | null): FxSource | null {
  const f = o.weather;
  if (!f?.fall) return null;
  // A 30 veces por segundo (WeatherFrame.rate), y para un recuadro que va de 16 en 16 píxeles: mientras no cambian, los puntos son los mismos
  // (los de fuera de la vista los quita quien pinta; un vóxel que cambia lo nota el paso siguiente)
  const step = rateTicks(f.rate?.fall ?? 30), tick = Math.floor(f.tick / step) * step;
  const l = f.weather.levels(tick), leaves = f.fall.leaves && leafDensity(f.fall.leaves) > 0 && leafMax(f.fall.leaves) > 0 ? f.fall.leaves : null;
  if (l.rain <= 0 && l.snow <= 0 && !leaves) return null;
  const vx = Math.floor(o.vx / SNAP) * SNAP, vy = Math.floor(o.vy / SNAP) * SNAP, v: View = { vx, vy, vw: o.vw + SNAP, vh: o.vh + SNAP };
  const max = Math.max(0, Math.min(2000, Math.floor(f.fall.max ?? FALL_MAX)));
  let out = buffers.get(b);
  if (!out) buffers.set(b, (out = new Points()));
  if (!max && !leaves) { out.count = 0; out.all = 0; out.tick = NaN; out.serial++; return out; }
  const [Kx, Ky] = viewOffset(f);
  if (out.tick === tick && out.vx === vx && out.vy === vy && out.vw === v.vw && out.vh === v.vh && out.rev === f.weather.revision && out.weather === f.weather && out.max === max && out.Kx === Kx && out.Ky === Ky && out.solid === f.solid && out.cam === (f.camera ?? null) && out.sameLook(f.fall)) { out.select(b, sec, false); return out; }
  out.tick = tick; out.vx = vx; out.vy = vy; out.vw = v.vw; out.vh = v.vh; out.rev = f.weather.revision; out.weather = f.weather; out.max = max; out.Kx = Kx; out.Ky = Ky; out.solid = f.solid; out.cam = f.camera ?? null;
  out.setLook(f.fall);
  out.all = 0;
  // (el tope es del conjunto: se reparte según lo que cae de cada cosa, así con las dos a la vez no se dobla)
  const sum = l.rain + l.snow, share = Math.min(1, 1 / sum);
  if (l.rain > 0 && max) fall(b, v, f, tick, Kx, Ky, RAIN, l.rain * share, max, 1, out);
  if (l.snow > 0 && max) fall(b, v, f, tick, Kx, Ky, SNOW, l.snow * share, max, 2, out);
  if (leaves) leafFall(b, v, f, tick, Kx, Ky, leaves, out);
  out.select(b, sec, true);
  return out;
}

// (sin crear nada por gota: lo que sale de los ruidos son enteros, y las alturas también)
function fall(b: Baked, o: View, f: WeatherFrame, tick: number, Kx: number, Ky: number, k: typeof RAIN | typeof SNOW, level: number, max: number, kind: number, out: Points): void {
  const s = f.solid ?? b.source, cam = f.camera ?? null, a = b.options.oblique?.y ?? 1, O = b.options.originY;
  // (el giro de la vista al mundo como cuentas, sin crear nada por gota)
  const turn = f.solid && cam ? cam : null, [tx, ty] = turn ? turn.pointToWorld(0, 0) : [0, 0], [ux, uy] = turn ? turn.dirToWorld(1, 0) : [1, 0], [wxx, wyy] = turn ? turn.dirToWorld(0, 1) : [0, 1];
  const ax = tx!, ay = ty!, bx = ux!, by = uy!, cx_ = wxx!, cy_ = wyy!, sw = s.width, sd = s.depth, heights = s.height, turned = !!turn;
  // Lo que se ve: las columnas de la vista y las filas cuyo suelo o cuyo aire cae en ella
  const lo = (O - (o.vy + o.vh) - s.zMax - 1) / a, hi = (O - o.vy - s.zMin) / a;
  // El lado de la casilla: una gota por casilla, sin pasar del tope (y en pasos, para que no cambie al moverse la vista)
  const cell = Math.max(8, Math.ceil(Math.sqrt(((o.vw + 64) * (hi - lo + 32)) / max) / 4) * 4);
  const w = f.weather, lv = w.levels(tick), wind = cam ? cam.dirToView(lv.wind[0], lv.wind[1]) : lv.wind;
  const sx = wind[0]! * k.drift / k.speed * (kind === 2 ? 1.6 : 1), sy = wind[1]! * k.drift / k.speed * (kind === 2 ? 1.6 : 1);   // cuánto se va de lado por vóxel que baja
  const period = k.height / k.speed, secs = tick / 60, seed = (w.seed ^ (kind * 0x3d4d51cb)) | 0;
  const mx = Math.abs(sx) * k.height, cx0 = Math.floor((o.vx - 8 - mx + Kx) / cell), cx1 = Math.floor((o.vx + o.vw + 8 + mx + Kx) / cell);
  const cy0 = Math.floor((lo + Ky) / cell), cy1 = Math.floor((hi + Ky) / cell);
  const wantH = level * HASH_ONE;
  out.room(out.all + max * k.points);
  const d = out.packed0, look = out.look, glow = look[(kind - 1) * 7 + 6]!;
  let q = out.all * FX_STRIDE, n = 0;
  for (let cy = cy0; cy <= cy1 && n < max; cy++) for (let cx = cx0; cx <= cx1 && n < max; cx++) {
    const phase = hash30(cx, cy, seed) / HASH_ONE + secs / period, lap = Math.floor(phase), t = phase - lap;
    const h1 = hash30(cx + lap * 7919, cy, seed + 1);
    if (h1 >= wantH) continue;
    // Donde acaba: un sitio de la casilla, otro en cada vuelta
    const lx = (cx + hash30(cx, cy + lap * 7919, seed + 2) / HASH_ONE) * cell - Kx, ly = (cy + hash30(cx, cy + lap * 104729, seed + 3) / HASH_ONE) * cell - Ky;
    const down = (1 - t) * k.height;                                // lo que le falta por bajar
    const wob = kind === 2 ? Math.sin(secs * 1.7 + h1 / HASH_ONE * 40) * Math.min(3, down * 0.2) : 0;
    const c = (kind - 1) * 7 + ((h1 >> 8) & 1) * 3;
    let ground = 0, drawn = false;
    // (p -1: la columna donde acaba; después, cada punto, que tiene que estar por encima de todo lo de la suya: bajo un techo, no)
    for (let p = -1; p < k.points; p++) {
      const up = p < 0 ? 0 : down + p * k.gap, x = p < 0 ? lx : lx - sx * up + wob, y = ly - sy * up, z = ground + up;
      if (p >= 0) { const py = O - a * y - z; if (x < o.vx - 1 || py < o.vy - 2 || x >= o.vx + o.vw + 1 || py >= o.vy + o.vh + 2) continue; }
      let gx = Math.floor(x), gy = Math.floor(y);
      if (turned) { const px = gx + 0.5, py = gy + 0.5; gx = Math.floor(ax + px * bx + py * cx_); gy = Math.floor(ay + px * by + py * cy_); }
      const inside = gx >= 0 && gy >= 0 && gx < sw && gy < sd;
      if (p < 0) { if (!inside) break; ground = heights[gy * sw + gx]!; continue; }
      if (inside && z < heights[gy * sw + gx]!) continue;
      d[q] = x; d[q + 1] = y; d[q + 2] = z; d[q + 3] = look[c]!; d[q + 4] = look[c + 1]!; d[q + 5] = look[c + 2]!; d[q + 6] = 1; d[q + 7] = glow; d[q + 8] = 1;
      q += FX_STRIDE;
      drawn = true;
    }
    if (drawn) n++;
  }
  out.all = q / FX_STRIDE;
}

const leafDensity = (l: LeafFall): number => Math.max(0, Math.min(1, l.density));
const leafMax = (l: LeafFall): number => Math.max(0, Math.min(2000, Math.floor(l.max ?? LEAF_MAX)));
const leafFront = (l: LeafFall): number => Math.max(0, Math.min(64, l.front ?? LEAF_FRONT));
// Por paleta: 1 en los valores de las rampas que son copa, el color de cada valor (r, g, b), y de cada valor los dos tonos
// más claros de su rampa (light, light2: el color de las hojas que no lo traen dado, que resalten contra la copa)
interface LeafTable { canopy: Uint8Array; rgb: Uint8Array; light: Uint16Array; light2: Uint16Array; any: boolean }
const leafTables = new WeakMap<Palette, LeafTable>();
function leafTable(p: Palette): LeafTable {
  let t = leafTables.get(p);
  if (t) return t;
  const n = MAX_RAMPS * MAX_TONES + 1;
  t = { canopy: new Uint8Array(n), rgb: new Uint8Array(n * 3), light: new Uint16Array(n), light2: new Uint16Array(n), any: false };
  p.ramps.forEach((r, i) => {
    const cs = rampOf(p, i).colors, lum: number[] = [];
    for (let k = 0; k < MAX_TONES; k++) { const c = rgbOf(cs[Math.min(k, cs.length - 1)]!), v = i * MAX_TONES + k + 1; t!.rgb[v * 3] = c[0]; t!.rgb[v * 3 + 1] = c[1]; t!.rgb[v * 3 + 2] = c[2]; lum.push(c[0] * 299 + c[1] * 587 + c[2] * 114); }
    // (los tonos de la rampa, del más claro al más oscuro; con un solo tono, los dos el mismo)
    const used = Math.min(MAX_TONES, Math.max(1, cs.length)), order = [...Array(used).keys()].sort((x, y) => lum[y]! - lum[x]! || y - x);
    const l1 = i * MAX_TONES + order[0]! + 1, l2 = i * MAX_TONES + order[Math.min(1, used - 1)]! + 1;
    t!.light.fill(l1, i * MAX_TONES + 1, (i + 1) * MAX_TONES + 1); t!.light2.fill(l2, i * MAX_TONES + 1, (i + 1) * MAX_TONES + 1);
    if (rampMaterial(r).canopy) { t!.canopy.fill(1, i * MAX_TONES + 1, (i + 1) * MAX_TONES + 1); t!.any = true; }
  });
  leafTables.set(p, t);
  return t;
}

// Por mundo, en cada trozo de columnas (CHUNK x CHUNK), lo que no cambia mientras no cambie el trozo: el suelo de cada columna
// (floor: la z de lo primero que no es copa ni aire bajando desde lo más alto; zMin - 1 si no hay en 64), y las columnas del
// borde de una copa: su vóxel más alto es copa y el de alguna de sus 4 vecinas no (o se sale del mundo) (cols, índices
// y * width + x), con lo de abajo de su copa (zb: lo que es copa sin hueco desde arriba) y hacia dónde da al exterior (out:
// bits 1 +x, 2 -x, 4 +y, 8 -y, en el mundo). Se vuelve a mirar si el trozo o uno de sus 4 vecinos cambió (sus versiones, nv)
// (y, por columna con copa, su fase y su número al azar, de los ruidos de su columna en el mundo: se guardan con la semilla y el
// origen con que se sacaron, y se rehacen si cambian)
// (cand: las hojas candidatas de una ventana de LEAF_EPOCH segundos: columna y vuelta de las que sueltan y están vivas en algún
// momento de ella, con lo que no cambia en su vuelta; se rehace al cambiar de ventana o de semilla, origen, giro o densidad)
// (p: la probabilidad con que se sacaron, y g, el número de cada una: con p mayor que la de ahora valen, filtrando g < la de
// ahora; así, aclarar más o menos no las rehace mientras no baje de p / 4)
interface LeafCand { epoch: number; key: string; p: number; n: number; g: Float64Array; li: Int32Array; lap: Float64Array; lx: Float64Array; ly: Float64Array; z0: Float64Array; u: Float64Array; h1: Int32Array; v0: Int32Array }
// (zlo, zhi: lo más bajo de abajo de sus copas y lo más alto de arriba, para saber cuánto de él cae en la vista)
// (edges: cuántas de cols dan al exterior (out no 0): las que sueltan hojas; las del borde del trozo van en cols aunque no den)
interface CanopyChunk { ver: number; nv: [number, number, number, number]; cols: Int32Array; zb: Int16Array; out: Uint8Array; edges: number; zlo: number; zhi: number; floor: Int16Array; ph: Float64Array; r0: Float64Array; key: [number, number, number]; cand: LeafCand | null }
// (shifted: el corrimiento de s con que están las fichas: si la ventana se corrió, se corren con ella como sus versiones y sus
// índices de columna se rehacen; lo que entra, sin ficha. Antes se rehacían todas tras cada corrimiento)
const canopyChunks = new WeakMap<StaticVoxels, { recs: Array<CanopyChunk | null>; tab: Uint8Array; shifted: [number, number] }>();
function followShift(s: StaticVoxels, m: { recs: Array<CanopyChunk | null>; shifted: [number, number] }): void {
  const dx = s.shiftedChunks[0] - m.shifted[0], dy = s.shiftedChunks[1] - m.shifted[1];
  if (!dx && !dy) return;
  m.shifted = [s.shiftedChunks[0], s.shiftedChunks[1]];
  const C = Math.ceil(s.width / CHUNK), R = Math.ceil(s.depth / CHUNK), D = dx * CHUNK + dy * CHUNK * s.width;
  shiftGrid(m.recs as unknown as Parameters<typeof shiftGrid>[0], C, R, 1, dx, dy, null);
  // (sus ruidos y candidatas siguen valiendo: van anclados a la esquina del trozo en el mundo, CanopyChunk.key, y sus puntos,
  // a la esquina en la ventana)
  for (const r of m.recs) if (r) for (let i = 0; i < r.cols.length; i++) r.cols[i] = r.cols[i]! - D;
}
const NO_FLOOR = -32768;
function canopyChunk(s: StaticVoxels, tab: Uint8Array, c: number): CanopyChunk {
  let m = canopyChunks.get(s);
  if (!m || m.tab !== tab) canopyChunks.set(s, (m = { recs: new Array<CanopyChunk | null>(s.versions.length).fill(null), tab, shifted: [s.shiftedChunks[0], s.shiftedChunks[1]] }));
  else followShift(s, m);
  let r = m.recs[c];
  // (dataVersions: sube solo si cambian sus vóxeles; versions sube además en el borde de cada corrimiento, y con ella cada
  // corrimiento rehacía las fichas del borde, que no cambian)
  const cols = Math.ceil(s.width / CHUNK), rows = Math.ceil(s.depth / CHUNK), cx = c % cols, cy = (c - cx) / cols, V = s.dataVersions;
  const n0 = cx + 1 < cols ? V[c + 1]! : -1, n1 = cx > 0 ? V[c - 1]! : -1, n2 = cy + 1 < rows ? V[c + cols]! : -1, n3 = cy > 0 ? V[c - cols]! : -1;
  if (r && r.ver === V[c] && r.nv[0] === n0 && r.nv[1] === n1 && r.nv[2] === n2 && r.nv[3] === n3) return r;
  const X = cx * CHUNK, Y = cy * CHUNK, X1 = Math.min(X + CHUNK, s.width) - 1, Y1 = Math.min(Y + CHUNK, s.depth) - 1;
  // (¿es copa lo más alto de la columna (x, y)? fuera del mundo, no; y hacia dónde da al exterior)
  const top = (x: number, y: number): boolean => { if (x < 0 || y < 0 || x >= s.width || y >= s.depth) return false; const h = s.height[y * s.width + x]!; return h > s.zMin && !!tab[s.get(x, y, h - 1)]; };
  const outOf = (x: number, y: number): number => (top(x + 1, y) ? 0 : 1) | (top(x - 1, y) ? 0 : 2) | (top(x, y + 1) ? 0 : 4) | (top(x, y - 1) ? 0 : 8);
  if (r && r.ver === V[c]) {
    // Cambió un vecino: solo puede cambiar hacia dónde dan al exterior las columnas del borde del trozo (que van en la lista
    // aunque no den, con out 0)
    leafStats.edges++;
    let e = 0;
    for (let li = 0; li < r.cols.length; li++) { const c0 = r.cols[li]!, x = c0 % s.width, y = (c0 - x) / s.width; if (x === X || y === Y || x === X1 || y === Y1) r.out[li] = outOf(x, y); if (r.out[li]) e++; }
    r.edges = e;
    r.nv = [n0, n1, n2, n3]; r.cand = null;
    return r;
  }
  leafStats.rebuilt++;
  const got: number[] = [], zbs: number[] = [], outs: number[] = [];
  let zlo = Infinity, zhi = -Infinity;
  for (let y = Y; y <= Y1; y++) for (let x = X; x <= X1; x++) {
    const h = s.height[y * s.width + x]!;
    if (h <= s.zMin || !tab[s.get(x, y, h - 1)]) continue;
    const o = outOf(x, y);
    if (!o && x !== X && y !== Y && x !== X1 && y !== Y1) continue;
    let zb = h - 1;
    for (let k = 0; zb > s.zMin && k < 32 && tab[s.get(x, y, zb - 1)]; k++) zb--;
    got.push(y * s.width + x); zbs.push(zb); outs.push(o); zlo = Math.min(zlo, zb); zhi = Math.max(zhi, h);
  }
  // (el suelo de cada columna, cuando se pide: floorAt)
  r = { ver: V[c]!, nv: [n0, n1, n2, n3], cols: Int32Array.from(got), zb: Int16Array.from(zbs), out: Uint8Array.from(outs), edges: outs.filter((o) => o).length, zlo, zhi, floor: new Int16Array(CHUNK * CHUNK).fill(NO_FLOOR), ph: new Float64Array(got.length), r0: new Float64Array(got.length), key: [NaN, NaN, NaN], cand: null };
  m.recs[c] = r;
  return r;
}
// El suelo de la columna (x, y) del trozo de r (esquina X, Y): lo primero que no es copa ni aire bajando desde lo más alto
// (zMin - 1 si no hay en 64). Se saca la primera vez que se pide y se guarda en la ficha
function floorAt(s: StaticVoxels, tab: Uint8Array, r: CanopyChunk, X: number, Y: number, x: number, y: number): number {
  const i = (y - Y) * CHUNK + x - X, f = r.floor[i]!;
  if (f !== NO_FLOOR) return f;
  let fl = s.height[y * s.width + x]! - 1;
  for (let k = 0; fl >= s.zMin && k < 64; k++, fl--) { const vv = s.get(x, y, fl); if (vv && !tab[vv]) break; }
  if (fl < s.zMin) fl = s.zMin - 1;
  r.floor[i] = fl;
  return fl;
}

// Las hojas que caen. Cada columna del borde de una copa (el vóxel más alto es de una rampa canopy y el de una vecina no)
// suelta, en cada vuelta de life * rest segundos, una hoja con probabilidad chance * densidad. Nace por fuera de la copa, en
// la columna vecina de uno de sus lados de fuera que no da la espalda a la cámara (hacia +y de la vista; las de detrás no se
// verían), a una altura entre lo de abajo y lo de arriba de la copa; baja a LEAF.speed llevada por el viento y meciéndose;
// se ve donde su vóxel está vacío y hasta que llega al suelo: lo primero de su columna que no es copa ni aire, bajando desde
// arriba. Un punto de canto o dos de plano, a un lado. Todo sale del tick, la
// semilla y lo alto de las columnas, con los ruidos anclados al mundo (la columna más el origen de la ventana). Solo se
// recorren las columnas con copa de los trozos que pueden dar algo a la vista (canopyChunk): lo que cuesta va con las
// copas, no con la vista
// Las candidatas de un trozo en la ventana de tiempo epoch: por columna con copa, las vueltas que se solapan con la ventana y en
// las que suelta (la sucesión de razón áurea desde su número al azar), con lo que no cambia en su vuelta: el punto de la
// columna donde nace (en la vista), su prisa (u), su ruido de color (h1) y el vóxel de su copa. Mismas cuentas que si se
// sacaran en cada paso: lo que sale es lo mismo
let LEAF_EPOCH = 0.5;
// (por mundo: los trozos que se recorren con una vista y lo que se espera de ellos; ver leafFall)
const NO_I = new Int32Array(0), NO_F = new Float64Array(0);
const visits = new WeakMap<StaticVoxels, { key: string; tab: Uint8Array; vers: Int32Array; list: Int32Array; expect: number }>();
const DIRX = [1, -1, 0, 0], DIRY = [0, 0, 1, -1];
// (para probar: otra ventana; muy pequeña, cada paso saca sus candidatas, que es lo mismo que sin ellas)
export function setLeafEpoch(sec: number): void { LEAF_EPOCH = sec; }
function leafCandidates(rec: CanopyChunk, X0: number, Y0: number, epoch: number, key: string, sw: number, keyX: number, keyY: number, seed: number, period: number, wantP: number,
  turned: boolean, ax: number, ay: number, bx: number, by: number, cx_: number, cy_: number, s: StaticVoxels, heights: Int16Array): LeafCand {
  const s0 = epoch * LEAF_EPOCH, s1 = s0 + LEAF_EPOCH, list = rec.cols, L: number[] = [], lis: number[] = [], G: number[] = [];
  // (los lados de fuera de cada columna que no dan la espalda a la cámara: su dirección en la vista no va hacia +y)
  const ok = (o: number): number => { let m = 0; for (let d = 0; d < 4; d++) if (o & (1 << d)) { const wx = DIRX[d]!, wy = DIRY[d]!; if ((turned ? wx * cx_ + wy * cy_ : wy) <= 0) m |= 1 << d; } return m; };
  for (let li = 0; li < list.length; li++) {
    if (!ok(rec.out[li]!)) continue;
    const ph = rec.ph[li]!;
    // (la vuelta lap está viva de (lap - ph) * period a eso más life: las que se solapan con [s0, s1])
    const a = Math.floor(ph + (s0 - LEAF.life) / period), z = Math.floor(ph + s1 / period);
    for (let lap = a; lap <= z; lap++) {
      const g = rec.r0[li]! + lap * GOLDEN, gf = g - Math.floor(g);
      if (gf >= wantP) continue;
      lis.push(li); L.push(lap); G.push(gf);
    }
  }
  const n = lis.length;
  // (sin ninguna, sin crear nada: con el tope aclarando, la mayoría de los trozos)
  if (!n) return { epoch, key, p: wantP, n, g: NO_F, li: NO_I, lap: NO_F, lx: NO_F, ly: NO_F, z0: NO_F, u: NO_F, h1: NO_I, v0: NO_I };
  const C: LeafCand = { epoch, key, p: wantP, n, g: Float64Array.from(G), li: Int32Array.from(lis), lap: Float64Array.from(L), lx: new Float64Array(n), ly: new Float64Array(n), z0: new Float64Array(n), u: new Float64Array(n), h1: new Int32Array(n), v0: new Int32Array(n) };
  for (let k = 0; k < n; k++) {
    const li = lis[k]!, lap = L[k]!, c0 = list[li]!, sx0 = c0 % sw, sy0 = (c0 - sx0) / sw, hx = sx0 + keyX, hy = sy0 + keyY;
    C.h1[k] = hash30(hx + lap * 7919, hy, seed + 1);
    // De dónde sale: un punto al azar de la columna vecina de uno de sus lados de fuera (de los que se ven), en la vista, y una
    // altura entre lo de abajo de su copa y lo de arriba
    const m = ok(rec.out[li]!), bits = (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
    let pick = hash30(hx, hy + lap * 6007, seed + 6) % bits, d = 0;
    for (; d < 4; d++) if (m & (1 << d) && pick-- === 0) break;
    const fx = hash30(hx, hy + lap * 7919, seed + 2) / HASH_ONE, fy = hash30(hx, hy + lap * 104729, seed + 3) / HASH_ONE;
    const px = sx0 + DIRX[d]! + fx, py = sy0 + DIRY[d]! + fy;
    // (en la ventana, desde la esquina del trozo: siguen valiendo al correrse; a la vista, en cada paso)
    C.lx[k] = px - X0; C.ly[k] = py - Y0;
    const zb = rec.zb[li]!;
    C.z0[k] = zb + (heights[c0]! - zb) * (hash30(hx + lap * 2971, hy, seed + 7) / HASH_ONE);
    C.v0[k] = s.get(sx0, sy0, heights[c0]! - 1);
    C.u[k] = hash30(hx, hy + lap * 3571, seed + 4) / HASH_ONE;
  }
  return C;
}

// (para medir: lo acumulado de las llamadas que generan hojas: cuántas, trozos con copa y columnas recorridos, hojas que
// salen y milisegundos)
// (thin: lo que se aclararon en la última llamada para no pasar del tope, 1 si nada)
// (rebuilt: fichas de trozo rehechas; edges: las que solo miraron su borde porque cambió un vecino; lists: las veces que se
// rehizo la lista de trozos de la vista)
export const leafStats = { calls: 0, chunks: 0, columns: 0, leaves: 0, ms: 0, rebuilt: 0, edges: 0, lists: 0, thin: 1 };
function leafFall(b: Baked, o: View, f: WeatherFrame, tick: number, Kx: number, Ky: number, lf: LeafFall, out: Points): void {
  const s = f.solid ?? b.source, tab = leafTable(s.palette);
  if (!tab.any) return;
  const t0 = performance.now();
  leafStats.calls++;
  const cam = f.camera ?? null, a = b.options.oblique?.y ?? 1, O = b.options.originY;
  const turn = f.solid && cam ? cam : null, [tx, ty] = turn ? turn.pointToWorld(0, 0) : [0, 0], [ux, uy] = turn ? turn.dirToWorld(1, 0) : [1, 0], [wxx, wyy] = turn ? turn.dirToWorld(0, 1) : [0, 1];
  const ax = tx!, ay = ty!, bx = ux!, by = uy!, cx_ = wxx!, cy_ = wyy!, sw = s.width, sdep = s.depth, heights = s.height, turned = !!turn;
  const wcols = Math.ceil(sw / CHUNK);
  // La vista y el mundo: de un punto de la vista, su columna del mundo; y al revés, de una columna del mundo, el píxel de la
  // vista cuyo centro cae en ella (un giro de 90°: la inversa es la traspuesta)
  const toWorld = (x: number, y: number): [number, number] => turned ? [Math.floor(ax + (Math.floor(x) + 0.5) * bx + (Math.floor(y) + 0.5) * cx_), Math.floor(ay + (Math.floor(x) + 0.5) * by + (Math.floor(y) + 0.5) * cy_)] : [Math.floor(x), Math.floor(y)];
  // Se ve un punto si su vóxel está vacío y no ha llegado al suelo de su columna (lo primero que no es copa ni aire, bajando
  // desde lo más alto). (Sin crear nada por punto: la columna con cuentas sueltas, y el trozo de la lista ya guardada)
  const m0 = canopyChunks.get(s);
  if (m0) followShift(s, m0);
  const recs = m0?.tab === tab.canopy ? m0.recs : null, vers = s.dataVersions;
  const seen = (x: number, y: number, z: number): boolean => {
    let gx = Math.floor(x), gy = Math.floor(y);
    if (turned) { const px = gx + 0.5, py = gy + 0.5; gx = Math.floor(ax + px * bx + py * cx_); gy = Math.floor(ay + px * by + py * cy_); }
    if (gx < 0 || gy < 0 || gx >= sw || gy >= sdep) return false;
    const zi = Math.floor(z);
    if (zi < s.zMin || (zi <= s.zMax && s.get(gx, gy, zi))) return false;
    const kx = Math.floor(gx / CHUNK), ky = Math.floor(gy / CHUNK), c = ky * wcols + kx;
    let rec = recs ? recs[c] : null;
    if (!rec || rec.ver !== vers[c]) rec = canopyChunk(s, tab.canopy, c);
    return zi > floorAt(s, tab.canopy, rec, kx * CHUNK, ky * CHUNK, gx, gy);
  };
  const w = f.weather, lv = w.levels(tick), wind = cam ? cam.dirToView(lv.wind[0], lv.wind[1]) : lv.wind;
  const vxw = wind[0]! * LEAF.drift, vyw = wind[1]! * LEAF.drift, secs = tick / 60, period = LEAF.life * LEAF.rest, seed = (w.seed ^ 0x5bd1e995) | 0;
  const max = leafMax(lf);
  let wantP = Math.min(1, leafDensity(lf) * LEAF.chance);
  // (el adelanto: front vóxeles hacia la cámara por la recta de su píxel, -y y +a z: el mismo píxel, más cerca)
  const fy = -leafFront(lf), fz = leafFront(lf) * a, size = LEAF.size;
  // (los ruidos van por columna del mundo: con los vóxeles del mundo, más el origen de la ventana; si no, por columna de la vista
  // más su desplazamiento)
  const [ox, oy] = f.origin ?? [0, 0], keyX = turned ? ox : Kx, keyY = turned ? oy : Ky;
  // (lo que hace distintas las candidatas además de la ventana: la densidad y el giro)
  // (lo que hace distintas las candidatas además de la ventana y su p: el giro)
  const ckey = `${LEAF_EPOCH}|${turned ? [ax, ay, bx, by, cx_, cy_].join() : ''}`;
  // Qué parte (0..1) de un trozo del mundo (su esquina X, Y; sus copas de z0 a z1) cae en la vista: su recuadro en la imagen.
  // Con margen (mx en x, my en la y del mundo), 1 si lo toca y 0 si no
  const inView = (X: number, Y: number, z0: number, z1: number, mgx = 0, mgy = 0): number => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const wx = X + (k & 1) * CHUNK, wy = Y + (k >> 1) * CHUNK;
      const vx = turned ? (wx - ax) * bx + (wy - ay) * by : wx, vy = turned ? (wx - ax) * cx_ + (wy - ay) * cy_ : wy;
      x0 = Math.min(x0, vx); x1 = Math.max(x1, vx); y0 = Math.min(y0, vy); y1 = Math.max(y1, vy);
    }
    const sx0 = x0 - mgx, sx1 = x1 + mgx, sy0 = O - a * (y1 + mgy) - z1, sy1 = O - a * (y0 - mgy) - z0;
    const ox = Math.min(sx1, o.vx + o.vw) - Math.max(sx0, o.vx), oy = Math.min(sy1, o.vy + o.vh) - Math.max(sy0, o.vy);
    if (mgx || mgy) return ox <= -4 || oy <= -4 ? 0 : 1;
    return ox <= 0 || oy <= 0 ? 0 : (ox * oy) / ((sx1 - sx0) * (sy1 - sy0));
  };
  // Lo que puede dar algo a la vista: las columnas de la vista, más lo que lleva el viento en una vida, y las filas cuyo aire
  // cae en ella; en el mundo, los trozos que tocan ese recuadro
  const mx = Math.abs(vxw) * LEAF.life + LEAF.flutter + 2, my = Math.abs(vyw) * LEAF.life + 2;
  const lo = (O - (o.vy + o.vh) - s.zMax - 1) / a - my, hi = (O - o.vy - s.zMin) / a + my;
  const k0 = toWorld(o.vx - mx, lo), k1 = toWorld(o.vx + o.vw + mx, hi);
  const gx0 = Math.max(0, Math.min(k0[0], k1[0])), gx1 = Math.min(sw - 1, Math.max(k0[0], k1[0])), gy0 = Math.max(0, Math.min(k0[1], k1[1])), gy1 = Math.min(sdep - 1, Math.max(k0[1], k1[1]));
  // El tope, repartido por toda la vista: las hojas que se esperan en ella (por trozo, sus columnas del borde por lo que de
  // él cae en la vista, por wantP y por la parte de cada vuelta que una hoja vive); si pasan del tope, se aclaran por igual
  // (wantP más baja, en cuartos de octava hacia abajo: no cambia con cada paso de la vista, y las que quedan son de las de
  // antes). Si no, el recorrido llenaba el tope con los primeros trozos y el resto de la vista se quedaba sin ninguna
  // (y los trozos que se recorren: los que tienen copa y, con lo que una hoja baja y lo que el viento la lleva en su vida,
  // pueden dar algo a la vista; las filas posibles van de zMin a zMax, pero sus copas están a una altura)
  // (se guardan con la vista, los márgenes redondeados hacia arriba (más trozos que no dan nada: lo mismo), el giro y las
  // versiones de los trozos y sus vecinos: mientras no cambian, no se vuelven a mirar)
  const qmx = Math.ceil(mx / 4) * 4, qmy = Math.ceil(my / 4) * 4, fallZ = LEAF.speed * 1.25 * LEAF.life + 1;
  const kx0 = Math.max(0, Math.floor(gx0 / CHUNK) - 1), kx1 = Math.min(wcols - 1, Math.floor(gx1 / CHUNK) + 1), ky0 = Math.max(0, Math.floor(gy0 / CHUNK) - 1), ky1 = Math.min(Math.ceil(sdep / CHUNK) - 1, Math.floor(gy1 / CHUNK) + 1);
  const vkey = `${o.vx},${o.vy},${o.vw},${o.vh},${qmx},${qmy},${a},${O},${turned ? [ax, ay, bx, by, cx_, cy_].join() : ''},${gx0},${gx1},${gy0},${gy1}`;
  let vc = visits.get(s);
  let same = !!vc && vc.key === vkey && vc.tab === tab.canopy;
  if (same) { const sv = vc!.vers; for (let ky = ky0, i = 0; ky <= ky1 && same; ky++) for (let kx = kx0; kx <= kx1; kx++, i++) if (sv[i] !== vers[ky * wcols + kx]) { same = false; break; } }
  if (!same) {
    const list: number[] = [], sv: number[] = [];
    let e = 0;
    for (let ky = Math.floor(gy0 / CHUNK); ky <= Math.floor(gy1 / CHUNK); ky++) for (let kx = Math.floor(gx0 / CHUNK); kx <= Math.floor(gx1 / CHUNK); kx++) {
      const rec = canopyChunk(s, tab.canopy, ky * wcols + kx);
      if (!rec.cols.length || !inView(kx * CHUNK, ky * CHUNK, rec.zlo - fallZ, rec.zhi, qmx, qmy)) continue;
      list.push(ky * wcols + kx);
      e += rec.edges * inView(kx * CHUNK, ky * CHUNK, rec.zlo, rec.zhi);
    }
    for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) sv.push(vers[ky * wcols + kx]!);
    leafStats.lists++;
    visits.set(s, (vc = { key: vkey, tab: tab.canopy, vers: Int32Array.from(sv), list: Int32Array.from(list), expect: e }));
  }
  const visit = vc!.list;
  let expect = vc!.expect;
  expect *= wantP * LEAF.life / period;
  // (las candidatas, con la octava de arriba: pc)
  let pc = wantP;
  if (expect > max) { const q = max > 0 ? Math.floor(Math.log2(max / expect) * 4) / 4 : -Infinity; wantP *= 2 ** q; pc *= 2 ** Math.ceil(q); }
  leafStats.thin = expect > max ? max / expect : 1;
  out.room(out.all + max * 2);
  const d = out.packed0, look = out.look, glow = look[20]!, own = look[14]! >= 0;
  let q = out.all * FX_STRIDE, n = 0;
  for (let vi = 0; vi < visit.length && n < max; vi++) {
    const c = visit[vi]!, rec = canopyChunk(s, tab.canopy, c), list = rec.cols, X0 = (c % wcols) * CHUNK, Y0 = Math.floor(c / wcols) * CHUNK;
    leafStats.chunks++;
    // (los ruidos van por columna del mundo: la ficha guarda la esquina del trozo en el mundo con que se sacaron)
    if (rec.key[0] !== seed || rec.key[1] !== X0 + keyX || rec.key[2] !== Y0 + keyY) {
      for (let li = 0; li < list.length; li++) { const c0 = list[li]!, sx0 = c0 % sw, sy0 = (c0 - sx0) / sw; rec.ph[li] = hash30(sx0 + keyX, sy0 + keyY, seed) / HASH_ONE; rec.r0[li] = hash30(sx0 + keyX, sy0 + keyY, seed + 5) / HASH_ONE; }
      rec.key = [seed, X0 + keyX, Y0 + keyY];
      rec.cand = null;
    }
    // Las candidatas de esta ventana de tiempo (se rehacen al cambiar de ventana: el recorrido de todas las columnas, una vez
    // cada LEAF_EPOCH segundos y no en cada paso)
    const epoch = Math.floor(secs / LEAF_EPOCH);
    let C = rec.cand;
    if (!C || C.epoch !== epoch || C.key !== ckey || C.p < wantP || C.p > wantP * 4) { C = rec.cand = leafCandidates(rec, X0, Y0, epoch, ckey, sw, keyX, keyY, seed, period, pc, turned, ax, ay, bx, by, cx_, cy_, s, heights); leafStats.columns += list.length; }
    for (let k = 0; k < C.n && n < max; k++) {
      // Su fase: viva si es la vuelta de la candidata y le queda vida
      if (C.g[k]! >= wantP) continue;
      const li = C.li[k]!, lap = C.lap[k]!, phase = rec.ph[li]! + secs / period;
      if (Math.floor(phase) !== lap) continue;
      const t = (phase - lap) * period;
      if (t >= LEAF.life) continue;
      const h1 = C.h1[k]!, v0 = C.v0[k]!, u = C.u[k]!, wx = X0 + C.lx[k]!, wy = Y0 + C.ly[k]!;
      const lx = turned ? (wx - ax) * bx + (wy - ay) * by : wx, ly = turned ? (wx - ax) * cx_ + (wy - ay) * cy_ : wy;
      // Su movimiento: baja (con su propia prisa) desde donde nace, el viento la lleva, se mece a un lado y gira
      const z = C.z0[k]! - LEAF.speed * (0.75 + 0.5 * u) * t;
      const ph = u * 6.283, sway = LEAF.flutter * Math.sin(6.283 * LEAF.hz * t + ph);
      const x = lx + vxw * t + sway, y = ly + vyw * t;
      const py = O - a * y - z;
      if (x < o.vx - 2 || py < o.vy - 2 || x >= o.vx + o.vw + 1 || py >= o.vy + o.vh + 2) continue;
      if (!seen(x, y, z)) continue;
      // El color: el suyo (dos, por la semilla) o los dos tonos más claros de la rampa de su copa
      const pick = (h1 >> 9) & 1;
      let r: number, gg: number, bb: number;
      if (own) { r = look[14 + pick * 3]!; gg = look[15 + pick * 3]!; bb = look[16 + pick * 3]!; }
      else { const vv = pick ? tab.light2[v0]! : tab.light[v0]!; r = tab.rgb[vv * 3]!; gg = tab.rgb[vv * 3 + 1]!; bb = tab.rgb[vv * 3 + 2]!; }
      const flat = Math.abs(Math.cos(6.283 * LEAF.flip * t + ph * 1.7)) > 0.4;
      for (let p = 0; p < (flat && seen(x + 1, y, z) ? 2 : 1); p++) {
        d[q] = x + p; d[q + 1] = y + fy; d[q + 2] = z + fz; d[q + 3] = r; d[q + 4] = gg; d[q + 5] = bb; d[q + 6] = size; d[q + 7] = glow; d[q + 8] = 1;
        q += FX_STRIDE;
      }
      n++;
    }
  }
  out.all = q / FX_STRIDE;
  leafStats.leaves += n;
  leafStats.ms += performance.now() - t0;
}

// ---- lo que dejan
export const SNOW_COLOR = [232, 238, 246] as const;
export const SNOW_MIX = 7 / 8;
export const WET_TOP = 0.34, WET_SIDE = 0.18;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// La nieve (en dieciseisavos de trama) y lo que quita lo mojado a las caras de arriba y a las demás (en 1/256), o null.
// row: la fila de la trama de la fila 0 de la imagen (0..3). La trama va por filas de la imagen, no por la y del mundo: con
// incline 0,5 cada fila salta 2 en y, y por la y solo se usaban dos filas de la Bayer, las dos con los umbrales bajos en las
// mismas columnas (a rayas verticales mientras cuaja). Anclada al mundo: la fila de un punto es a * y + z (rowP) con la y del
// plano del mundo girado (la de la vista más K), que no cambia al correrse la ventana ni al girar
// gap: con un horneado con contorno interior (outline 'both'), su salto de profundidad en float32; si no, 0. Ese contorno se
// pinta en el píxel de detrás de un salto, que guarda su cara (la de arriba del suelo): sin mirarlo, la nieve lo punteaba
export interface CoverLook { snow: number; wetTop: number; wetSide: number; row: number; gap: number }
export function coverLook(b: Baked, f: WeatherFrame | null | undefined): CoverLook | null {
  if (!f?.cover || !b.sky) return null;
  const c = f.weather.cover, q = (v: number) => Math.floor(v * 256 + 0.5) / 256;
  const snow = Math.floor(c.snow * 16 + 0.5), wetTop = q(c.wet * WET_TOP), wetSide = q(c.wet * WET_SIDE);
  if (!snow && !wetTop) return null;
  // (la fila sy de la imagen es O - sy - 0,5 = a * vy + z; más a * Ky, la del mundo. Entero por cuadro: igual en CPU y GPU)
  const a = b.options.oblique?.y ?? 1, K = Math.floor(b.options.originY + a * viewOffset(f)[1] + 0.5);
  const gap = b.options.outline === 'both' ? Math.fround(b.options.innerGap ?? innerGapFor(b.options)) : 0;
  return { snow, wetTop, wetSide, row: ((K % 4) + 4) % 4, gap };
}
// (bare: de una rampa que no toma nieve, MaterialProps.snow)
// Pinta la nieve y lo mojado sobre el color de un píxel de lo quieto (px[i..i + 2]): su cara, su cielo (0..5), y su columna
// y su fila en la imagen horneada. La misma cuenta, con enteros, que la GPU (FRAG_SCENE)
// (line: el píxel es contorno interior, coverLine: se moja, pero no toma nieve)
export function applyCover(px: Uint8ClampedArray, i: number, c: CoverLook, t: ClimateTable, face: number, sky: number, x: number, sy: number, bare = false, line = false): void {
  if (face < 0 || face === 5 || sky <= 0) return;
  const wet = (face === 4 ? c.wetTop : c.wetSide) * (sky / 5);
  if (wet > 0) { const k = 1 - Math.floor(wet * 256 + 0.5) / 256; for (let ch = 0; ch < 3; ch++) px[i + ch] = Math.floor(px[i + ch]! * k + 0.5); }
  if (face !== 4 || !c.snow || bare || line) return;
  const bx = (x + t.kx) & 3, by = (c.row - sy) & 3;
  if (BAYER[by * 4 + bx]! >= c.snow - (5 - sky) * 4) return;
  for (let ch = 0; ch < 3; ch++) px[i + ch] = Math.floor(px[i + ch]! + (SNOW_COLOR[ch]! - px[i + ch]!) * SNOW_MIX + 0.5);
}
// ¿Es contorno interior el píxel (sx, sy) de la imagen, de profundidad d? La regla del render (finishRender): algún vecino
// de los 4 más cerca que d - gap. Cada vecino con la profundidad que se ve en él (la de la capa del corte si la sustituye).
// La resta en float32, como la GPU (FRAG_SCENE): en un empate exacto puede no coincidir con el horneado (que restó en
// double), pero la CPU y la GPU, siempre
export function coverLine(b: Baked, sec: SectionLayer | null, sx: number, sy: number, d: number, gap: number): boolean {
  const lim = Math.fround(d - gap), W = b.width, i = sy * W + sx, D = b.depth;
  if (!sec) {
    return (sy > 0 && D[i - W]! < lim) || (sx > 0 && D[i - 1]! < lim) || (sx < W - 1 && D[i + 1]! < lim) || (sy < b.height - 1 && D[i + W]! < lim);
  }
  const at = (nx: number, ny: number): number => { const si = sectionAt(sec, nx, ny); return si >= 0 ? sec.depth[si]! : D[ny * W + nx]!; };
  return (sy > 0 && at(sx, sy - 1) < lim) || (sx > 0 && at(sx - 1, sy) < lim) || (sx < W - 1 && at(sx + 1, sy) < lim) || (sy < b.height - 1 && at(sx, sy + 1) < lim);
}
// Lo de dentro de un corte no lleva nieve ni se moja, salvo que su cielo sea el del mundo sin cortar (SectionCut.worldSky)
export const coverInCut = (sec: SectionLayer | null): boolean => !!sec?.box?.worldSky;
