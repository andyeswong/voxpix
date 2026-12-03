// EL VELO DE CARGA: lo que tapa la parte de la imagen horneada que aún no está (trozos sin generar, o generados y sin
// hornear), para que no se vea el negro de lo que falta. El motor sabe qué falta y lo da por baldosas de la imagen
// (veilMask); el velo (Veil) lleva, por baldosa, cuánto tapa (0..255) y lo abre en unos cuadros al quedar lista; al
// componer (Frame2DOptions.veil), la CPU y la GPU lo pintan igual, con la textura, el color y la deriva que dé el juego.
//
// El estado va por trozo de vóxeles del horneado (Baked.veilState): 0 listo, 1 sin generar, 2 sin hornear.
// - Quien carga los trozos lo apunta (markVeil). LiveWindow lo hace sola: lo que entra al correrse la ventana entra
//   como sin generar (lo corre shiftBakedJob con la imagen), y al escribirse un trozo pasa a sin hornear.
// - Un trozo sin hornear queda listo cuando no le queda nada por pintar: ni cambios sin encolar ni un recuadro suyo en
//   la cola (las luces y el cielo no cuentan: lo que tapa el velo es el negro, no la luz). Lo editado (picar) no pasa
//   nunca por aquí: ya estaba listo.
// Nada lee el reloj: el velo abre por cuadros (Veil.step), y a 6x abre igual de cuadros, más lento en tiempo real.
import { CHUNK } from './state';
import { RECT_TOKENS, type Baked } from './bake';
import type { Entity } from './state';

export const VEIL_TILE = 16;
export const VEIL_READY = 0, VEIL_MISSING = 1, VEIL_UNBAKED = 2;

export interface VeilState { st: Uint8Array; serial: number }

// El estado de un horneado (se crea la primera vez, todo listo)
export function veilState(b: Baked): VeilState {
  const n = b.source.cols * b.source.rows;
  let v = b.veilState;
  if (!v || v.st.length !== n) v = b.veilState = { st: new Uint8Array(n), serial: (v?.serial ?? 0) + 1 };
  return v;
}

// Apunta el estado de unos trozos (índices de b.source). only: solo los que están en ese estado (p. ej. de sin generar a
// sin hornear, sin tocar los que ya estaban listos)
export function markVeil(b: Baked, chunks: Iterable<number>, state: 0 | 1 | 2, only?: 0 | 1 | 2): void {
  const v = veilState(b);
  let any = false;
  for (const c of chunks) {
    if (c < 0 || c >= v.st.length) continue;
    if (only !== undefined && v.st[c] !== only) continue;
    if (v.st[c] !== state) { v.st[c] = state; any = true; }
  }
  if (any) v.serial++;
}
export function markVeilAll(b: Baked, state: 0 | 1 | 2): void {
  const v = veilState(b);
  v.st.fill(state);
  v.serial++;
}

export interface VeilMask {
  tile: number;
  cols: number; rows: number;
  cover: Uint8Array;            // por baldosa: 0 lista, 1 sin generar, 2 sin hornear (si las dos, 1)
  serial: number;               // cambia cuando cambia cover
  any: boolean;                 // ¿alguna baldosa tapada?
}

interface MaskCache {
  mask: VeilMask;
  key: Float64Array;            // lo que se miró la última vez para resolver los estados
  coverKey: Float64Array;       // y para las baldosas (el estado y los corrimientos)
  pend: Uint8Array;             // (de paso) los trozos con un recuadro en la cola
  // La altura de lo que hay en cada trozo (su recuadro de pantalla), con la versión de datos con la que se midió: solo se
  // vuelve a medir si el trozo cambió (con miles de trozos por hornear, medirla cada vez era casi todo el coste)
  zTop: Int16Array;
  zVer: Float64Array;
  zShifts: number;              // los corrimientos con los que va la caché de alturas (se corre con los trozos)
  // Lo aplicado a las baldosas por trozo (su estado y su altura): cuántos trozos sin generar (n1) y sin hornear (n2) tapan
  // cada baldosa. Al cambiar un trozo se quita lo suyo de antes y se pone lo de ahora. Va por índice de trozo y en la
  // posición de ese índice: tras un corrimiento sigue cuadrando (lo aplicado a un índice es lo de su recuadro de ahora), y
  // lo que cambió de estado en cada índice se pone al día como cualquier cambio
  applied: Uint8Array;
  appliedZ: Int16Array;
  n1: Uint16Array;
  n2: Uint16Array;
}
const masks = new WeakMap<Baked, MaskCache>();

// La máscara de un horneado, por baldosas de VEIL_TILE píxeles de la imagen. Los estados se resuelven solo si cambió algo
// de lo que miran (el estado, lo publicado, la cola, un corrimiento), y las baldosas se rehacen solo si
// cambió algún estado o la altura de un trozo que falta: un cuadro sin cambios no recorre nada ni pide memoria
export function veilMask(b: Baked): VeilMask {
  const cols = Math.ceil(b.width / VEIL_TILE), rows = Math.ceil(b.height / VEIL_TILE), s = b.source, N = s.cols * s.rows;
  let m = masks.get(b);
  if (!m || m.mask.cols !== cols || m.mask.rows !== rows || m.pend.length !== N) {
    m = { mask: { tile: VEIL_TILE, cols, rows, cover: new Uint8Array(cols * rows), serial: 0, any: false }, key: new Float64Array(7).fill(NaN), coverKey: new Float64Array(2).fill(NaN),
      pend: new Uint8Array(N), zTop: new Int16Array(N), zVer: new Float64Array(N).fill(-1), zShifts: b.shifts ?? 0,
      applied: new Uint8Array(N), appliedZ: new Int16Array(N), n1: new Uint16Array(cols * rows), n2: new Uint16Array(cols * rows) };
    masks.set(b, m);
  }
  const v = b.veilState;
  const mask = m.mask, cover = mask.cover;
  if (!v) { if (mask.any) { cover.fill(0); mask.any = false; mask.serial++; } m.coverKey.fill(NaN); return mask; }
  const st = v.st, k = m.key, zVer = m.zVer, dv = s.dataVersions;
  // La caché de alturas va por trozo: al correrse la ventana, se corre con ellos (dataVersions también se corre). Sin esto,
  // en el cuadro del corrimiento se volvían a medir todos los que faltan (con ~6000, el máximo de Veil.step: ~4,5 ms a 1x)
  if (m.zShifts !== (b.shifts ?? 0)) {
    const ls = b.lastShift, sh = b.shifts ?? 0;
    if (sh === m.zShifts + 1 && ls) {
      const tx = Math.round(ls.dx / CHUNK), ty = Math.round(ls.dy / CHUNK), C = s.cols, R = s.rows, zTop = m.zTop;
      const ys = ty > 0 ? 1 : -1, xs = tx > 0 ? 1 : -1;
      for (let cy = ys > 0 ? 0 : R - 1; cy >= 0 && cy < R; cy += ys) for (let cx = xs > 0 ? 0 : C - 1; cx >= 0 && cx < C; cx += xs) {
        const ox = cx + tx, oy = cy + ty, c = cy * C + cx;
        if (ox >= 0 && oy >= 0 && ox < C && oy < R) { zTop[c] = zTop[oy * C + ox]!; zVer[c] = zVer[oy * C + ox]!; } else zVer[c] = -1;
      }
    } else zVer.fill(-1);
    m.zShifts = sh;
  }
  // 1) Los sin hornear sin nada por pintar quedan listos (y si a alguno que falta le cambiaron los datos, su altura)
  let heights = false;
  // (el reloj de los vóxeles no: escribir no deja listo nada; lo deja publicar, encolar (version, la cola) o correrse)
  const k0 = v.serial, k1 = 0, k2 = b.published.serial, k3 = b.version, k4 = b.pendingPlans?.size ?? 0, k5 = b.shifts ?? 0, k6 = b.rebakeEpoch ?? 0;
  if (!(k[0] === k0 && k[1] === k1 && k[2] === k2 && k[3] === k3 && k[4] === k4 && k[5] === k5 && k[6] === k6)) {
    k[1] = k1; k[2] = k2; k[3] = k3; k[4] = k4; k[5] = k5; k[6] = k6;
    let unbaked = false;
    for (let c = 0; c < N; c++) if (st[c] === VEIL_UNBAKED) { unbaked = true; if (zVer[c] !== dv[c]) heights = true; }
    if (unbaked) {
      const pend = m.pend;
      pend.fill(0);
      const mg = (b.options.smooth ?? 0.6) > 0 ? 3 : 1;
      for (const [t, plans] of b.pendingPlans ?? []) {
        if (!RECT_TOKENS.has(t)) continue;
        for (const p of plans) {
          // (el núcleo del plan, sin el margen que le sumó chunkRect: el recuadro de un vecino no lo retiene)
          const cx0 = Math.max(0, Math.floor(Math.min(p.X1, p.X0 + mg) / CHUNK)), cx1 = Math.min(s.cols - 1, Math.floor(Math.max(p.X0, p.X1 - mg) / CHUNK));
          const cy0 = Math.max(0, Math.floor(Math.min(p.Y1, p.Y0 + mg) / CHUNK)), cy1 = Math.min(s.rows - 1, Math.floor(Math.max(p.Y0, p.Y1 - mg) / CHUNK));
          for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) pend[cy * s.cols + cx] = 1;
        }
      }
      let any = false;
      for (let c = 0; c < N; c++) {
        if (st[c] !== VEIL_UNBAKED || pend[c] || s.changedAfter(c, b.version)) continue;
        st[c] = VEIL_READY; any = true;
      }
      if (any) v.serial++;
    }
    k[0] = v.serial;
  }
  // 2) Las baldosas: el recuadro de pantalla de cada trozo que falta (como chunkRect: el trozo con su altura; uno sin
  // generar no tiene altura, va hasta topZ). Solo lo de los trozos que cambiaron
  const ck = m.coverKey;
  if (!heights && ck[0] === v.serial && ck[1] === (b.shifts ?? 0)) return mask;
  ck[0] = v.serial; ck[1] = b.shifts ?? 0;
  const { applied, appliedZ, n1, n2, zTop } = m;
  const a = b.options.oblique?.y ?? 1, O = b.options.originY, W = b.width, H = b.height;
  // (suma d a las cuentas de las baldosas del recuadro del trozo c con estado sc y altura Z1, y pone al día su cover)
  const apply = (c: number, sc: number, Z1: number, d: number) => {
    const cx = c % s.cols, cy = (c - cx) / s.cols;
    const X0 = cx * CHUNK, X1 = Math.min(s.width, X0 + CHUNK) - 1, Y0 = cy * CHUNK, Y1 = Math.min(s.depth, Y0 + CHUNK) - 1;
    const px0 = Math.max(0, X0 - 1), px1 = Math.min(W - 1, X1 + 1);
    const py0 = Math.max(0, Math.floor(O - a * (Y1 + 1) - Z1) - 1), py1 = Math.min(H - 1, Math.ceil(O - a * Y0 - s.zMin) + 1);
    if (px0 > px1 || py0 > py1) return;
    const n = sc === VEIL_MISSING ? n1 : n2;
    const tx0 = Math.floor(px0 / VEIL_TILE), tx1 = Math.floor(px1 / VEIL_TILE), ty0 = Math.floor(py0 / VEIL_TILE), ty1 = Math.floor(py1 / VEIL_TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = ty * cols + tx;
      n[i] = n[i]! + d;
      cover[i] = n1[i] ? VEIL_MISSING : n2[i] ? VEIL_UNBAKED : 0;
    }
  };
  let changed = false;
  for (let c = 0; c < N; c++) {
    const sc = st[c]!;
    let Z1 = b.topZ;
    if (sc === VEIL_UNBAKED) {
      if (zVer[c] !== dv[c]) {
        const cx = c % s.cols, cy = (c - cx) / s.cols, X0 = cx * CHUNK, Y0 = cy * CHUNK;
        const X1 = Math.min(s.width, X0 + CHUNK) - 1, Y1 = Math.min(s.depth, Y0 + CHUNK) - 1;
        let z = s.zMin;
        for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const h = s.height[y * s.width + x]!; if (h > z) z = h; }
        zTop[c] = z; zVer[c] = dv[c]!;
      }
      Z1 = zTop[c]!;
    }
    const was = applied[c]!;
    if (was === sc && (!sc || appliedZ[c] === Z1)) continue;
    if (was) apply(c, was, appliedZ[c]!, -1);
    if (sc) apply(c, sc, Z1, 1);
    applied[c] = sc; appliedZ[c] = Z1;
    changed = true;
  }
  if (changed) {
    let any = false;
    for (let i = 0; i < cover.length; i++) if (cover[i]) { any = true; break; }
    if (any || mask.any) mask.serial++;
    mask.any = any;
  }
  return mask;
}

// El velo de una vista: por baldosa, cuánto tapa (255 tapada, 0 abierta). step(b) una vez por cuadro: lo tapado sube
// a 255 de golpe y lo que queda listo baja a 0 en openFrames cuadros. Sigue a la imagen al correrse la ventana (y su
// textura también: origin). Sin memoria nueva por cuadro (solo al cambiar el tamaño de la imagen)
export class Veil {
  amount = new Uint8Array(0);
  cols = 0; rows = 0;
  // Lo que se corrió la imagen desde el principio (píxeles): la textura del velo va pegada al mundo
  origin: [number, number] = [0, 0];
  // Cambia cuando cambia amount (para subirla a la GPU solo entonces); any: alguna baldosa con algo
  version = 0;
  any = false;
  private of: Baked | null = null;
  private shifts = 0;
  constructor(public openFrames: number) {}
  step(b: Baked): void {
    const m = veilMask(b), n = m.cols * m.rows;
    let fresh = false;
    if (b !== this.of || m.cols !== this.cols || m.rows !== this.rows) {
      if (this.amount.length !== n) this.amount = new Uint8Array(n);
      this.cols = m.cols; this.rows = m.rows; this.of = b; this.shifts = b.shifts ?? 0;
      fresh = true;
    }
    const A = this.amount, cover = m.cover, cols = this.cols, rows = this.rows;
    let changed = fresh;
    const sh = b.shifts ?? 0;
    if (!fresh && sh !== this.shifts) {
      const ls = b.lastShift;
      if (sh === this.shifts + 1 && ls) {
        // pixel nuevo (x, y) = viejo (x + dx, y - rows): por baldosas, lo mismo redondeado
        const dx = Math.round(ls.dx / VEIL_TILE), dy = Math.round(ls.rows / VEIL_TILE);
        this.origin[0] += ls.dx; this.origin[1] -= ls.rows;
        // (en el orden que no pisa lo que aún hay que leer)
        const ys = dy > 0 ? -1 : 1, xs = dx < 0 ? -1 : 1;
        for (let j = ys > 0 ? 0 : rows - 1; j >= 0 && j < rows; j += ys) for (let i = xs > 0 ? 0 : cols - 1; i >= 0 && i < cols; i += xs) {
          const si = i + dx, sj = j - dy;
          A[j * cols + i] = si >= 0 && si < cols && sj >= 0 && sj < rows ? A[sj * cols + si]! : 255;
        }
      } else fresh = true;
      this.shifts = sh;
      changed = true;
    }
    const d = Math.max(1, Math.ceil(255 / Math.max(1, this.openFrames)));
    let any = false;
    for (let i = 0; i < n; i++) {
      const a = A[i]!;
      const t = cover[i] ? 255 : fresh ? 0 : a > d ? a - d : 0;
      if (t !== a) { A[i] = t; changed = true; }
      if (t) any = true;
    }
    this.any = any;
    if (changed) this.version++;
  }
}

// Lo que pinta el velo al componer (Frame2DOptions.veil)
export interface VeilFrame {
  veil: Veil;
  color: readonly [number, number, number];             // 0..255: multiplica el rgb de la textura
  // La textura de la nube (se repite): el alfa es la densidad (lo más denso es lo último en abrirse) y el rgb su tono.
  // Sin textura, color liso con trama de Bayer
  texture?: { w: number; h: number; rgba: Uint8Array | Uint8ClampedArray } | null;
  offset?: readonly [number, number];                   // la deriva (píxeles enteros), sumada a Veil.origin
}

export const VEIL_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

// El desplazamiento de la textura de un cuadro: (origin + offset) en [0, w) x [0, h)
export function veilTexOffset(f: VeilFrame): [number, number] {
  const w = f.texture ? f.texture.w : 4, h = f.texture ? f.texture.h : 4;
  const ox = f.veil.origin[0] + Math.round(f.offset?.[0] ?? 0), oy = f.veil.origin[1] + Math.round(f.offset?.[1] ?? 0);
  return [ox - w * Math.floor(ox / w), oy - h * Math.floor(oy / h)];
}

// Cuánto tapa el velo en el píxel (X, Y) de la imagen (0..255): lo de su baldosa, o la bilineal entera entre los centros
// de las baldosas si es más. Una baldosa tapada es velo hasta su mismo borde (la bilineal sola bajaba a la mitad en el borde
// con una lista, y asomaba lo de debajo); el borde blando sale solo hacia fuera, sobre las listas
export function veilCoverAt(v: Veil, X: number, Y: number): number {
  const cols = v.cols, rows = v.rows, A = v.amount;
  const px = 2 * X + 1 - VEIL_TILE, py = 2 * Y + 1 - VEIL_TILE, S = 2 * VEIL_TILE;
  const i0 = Math.floor(px / S), j0 = Math.floor(py / S), fx = px - S * i0, fy = py - S * j0;
  const ia = Math.min(cols - 1, Math.max(0, i0)), ib = Math.min(cols - 1, Math.max(0, i0 + 1));
  const ja = Math.min(rows - 1, Math.max(0, j0)), jb = Math.min(rows - 1, Math.max(0, j0 + 1));
  const s = A[ja * cols + ia]! * (S - fx) * (S - fy) + A[ja * cols + ib]! * fx * (S - fy) + A[jb * cols + ia]! * (S - fx) * fy + A[jb * cols + ib]! * fx * fy;
  const own = A[Math.min(rows - 1, Math.max(0, Math.floor(Y / VEIL_TILE))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(X / VEIL_TILE)))]!;
  return Math.max(own, Math.floor(s / (S * S)));
}

// Los huecos del velo: las entidades con overVeil, por su silueta (el alfa de su sprite), las tape algo o no
export const MAX_VEIL_HOLES = 4;
export interface VeilHole { x: number; y: number; w: number; h: number; rgba: Uint8ClampedArray; e: Entity }

// El velo sobre el cuadro de la CPU (px: vw x vh, fila 0 arriba): encima de todo, salvo los huecos
export function applyVeil(px: Uint8ClampedArray, f: VeilFrame, o: { vx: number; vy: number; vw: number; vh: number }, holes: readonly VeilHole[]): void {
  const v = f.veil;
  if (!v.any || !v.cols) return;
  const [ox, oy] = veilTexOffset(f);
  const tex = f.texture ?? null, tw = tex ? tex.w : 4, th = tex ? tex.h : 4;
  const cr = f.color[0], cg = f.color[1], cb = f.color[2];
  for (let sy = 0; sy < o.vh; sy++) {
    const Y = sy + o.vy;
    for (let sx = 0; sx < o.vw; sx++) {
      const X = sx + o.vx;
      const c = veilCoverAt(v, X, Y);
      if (!c) continue;
      let u = X + ox, w = Y + oy;
      u -= tw * Math.floor(u / tw); w -= th * Math.floor(w / th);
      let r = 255, g = 255, bl = 255, t: number;
      if (tex) { const q = (w * tw + u) * 4; r = tex.rgba[q]!; g = tex.rgba[q + 1]!; bl = tex.rgba[q + 2]!; t = tex.rgba[q + 3]!; }
      else t = VEIL_BAYER[w * 4 + u]! * 16 + 8;
      if (c <= 255 - t) continue;
      let hole = false;
      for (const hl of holes) {
        const i = sx - hl.x, j = sy - hl.y;
        if (i >= 0 && j >= 0 && i < hl.w && j < hl.h && hl.rgba[(j * hl.w + i) * 4 + 3]) { hole = true; break; }
      }
      if (hole) continue;
      const q = (sy * o.vw + sx) * 4;
      px[q] = Math.floor((r * cr + 127) / 255); px[q + 1] = Math.floor((g * cg + 127) / 255); px[q + 2] = Math.floor((bl * cb + 127) / 255); px[q + 3] = 255;
    }
  }
}
