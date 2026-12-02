import type { SunLook } from './sunlight';
import type { ClimateTable } from './climate';
import type { WaveTile } from './waves';

// Lo que el cuadro le pide al agua al pintarla (drawWater y FRAG_WATER): además de lo de siempre
export interface WaterLook {
  // Por píxel de la vista: 1 donde lo que quedó es una planta de agua (MaterialProps.aquatic), que se ve a través del agua
  clear?: Uint8Array | null;
  // El sol sobre la superficie (sunlight.ts): amount, cuánto lleva cada píxel de la vista, que aquí se completa
  sun?: { look: SunLook; table: ClimateTable; amount: Float32Array } | null;
  waves?: WaveTile | null;      // el rizado del viento y la lluvia (waves.ts)
  ice?: IceLook | null;         // el hielo sobre el agua quieta (iceK)
}

// EL HIELO: una capa de vista sobre el agua en reposo (la de cuenca, WaterLayer.basin), sin tocar el agua del simulador. Cuaja
// desde la orilla: con mezcla mix, un píxel de una celda de cuenca es hielo si alguna celda de orilla (pared, seca o con agua
// que no es de cuenca) está a menos de mix * reach + 1 vóxeles (de centro a centro; la celda pegada a la orilla está a 2), con
// una trama (Bayer de 4 x 4, menos de un vóxel) en el frente. Subiendo mix, el frente avanza hacia dentro; con mix 1, reach
// vóxeles desde la orilla (8 por defecto). Opaco, de dos colores (el segundo, en 1 de cada 4 píxeles de la trama), con la luz
// de la superficie y su brillo; sin reflejo ni transparencia. La cuenta, en enteros: igual en la CPU (drawWater) y la GPU
// (FRAG_WATER)
export interface IceOptions { mix: number; reach?: number; colors?: readonly [readonly [number, number, number], readonly [number, number, number]] }
// t: mix * reach en 1/256 de vóxel; r: hasta cuántas celdas se busca la orilla
export interface IceLook { t: number; r: number; colors: readonly [readonly [number, number, number], readonly [number, number, number]] }
export const ICE_COLORS = [[188, 214, 228], [232, 242, 248]] as const;
export const ICE_REACH = 8, ICE_REACH_MAX = 32;
export function iceLook(o: IceOptions | null | undefined): IceLook | null {
  if (!o) return null;
  const t = Math.max(0, Math.min(256, Math.round(o.mix * 256))) * Math.max(1, Math.min(ICE_REACH_MAX, Math.round(o.reach ?? ICE_REACH)));
  return t > 0 ? { t, r: Math.ceil((t / 256 + 1) / 2), colors: o.colors ?? ICE_COLORS } : null;
}
// La distancia al cuadrado (en vóxeles: 4 * celdas²) de la celda (gx, gy) a la celda de orilla más cercana a r celdas o menos
// (las de fuera de la rejilla no cuentan); NO_SHORE si no hay
export const NO_SHORE = 1 << 20;
export function shoreDist2(gw: number, gh: number, shore: (j: number) => boolean, gx: number, gy: number, r: number): number {
  let best = NO_SHORE;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = gx + dx, y = gy + dy;
    if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
    const q = 4 * (dx * dx + dy * dy);
    if (q < best && shore(y * gw + x)) best = q;
  }
  return best;
}
// EL CAMPO DE DISTANCIAS: para cada celda, lo mismo que shoreDist2 con el alcance más grande (y más allá), sin buscar por
// píxel: la distancia euclídea al cuadrado exacta a la celda de orilla más cercana (Felzenszwalb, dos pasadas), en vóxeles (4 *
// celdas²) y topada en ICE_FAR (más lejos nunca es hielo: ice.t + 256 llega como mucho a 8448, y 8448² < ICE_FAR * 65536). Da lo
// mismo que shoreDist2 en todo lo que isIce distingue: la orilla más cercana que puede helar está siempre dentro del radio r
export const ICE_FAR = 4096;
const BIG = 1e20;
export function shoreField(gw: number, gh: number, shore: (j: number) => boolean, out: Int32Array = new Int32Array(gw * gh)): Int32Array {
  const g = new Float64Array(gw * gh), n = Math.max(gw, gh), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  // (en una dimensión: la envolvente inferior de las parábolas (q - p)² + f(p))
  const edt = (len: number): void => {
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      if (f[q]! >= BIG) continue;
      if (f[v[k]!]! >= BIG) { v[k] = q; continue; }
      let sx = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (k > 0 && sx <= z[k]!) { k--; sx = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!); }
      k++; v[k] = q; z[k] = sx; z[k + 1] = Infinity;
    }
    if (f[v[0]!]! >= BIG && k === 0) { for (let q = 0; q < len; q++) d[q] = BIG; return; }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1]! < q) k++; const t = q - v[k]!; d[q] = t * t + f[v[k]!]!; }
  };
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) f[x] = shore(y * gw + x) ? 0 : BIG;
    edt(gw);
    for (let x = 0; x < gw; x++) g[y * gw + x] = d[x]!;
  }
  for (let x = 0; x < gw; x++) {
    for (let y = 0; y < gh; y++) f[y] = g[y * gw + x]!;
    edt(gh);
    for (let y = 0; y < gh; y++) { const q = d[y]!; out[y * gw + x] = q >= BIG ? ICE_FAR : Math.min(ICE_FAR, 4 * q); }
  }
  return out;
}

// ¿Es hielo un píxel con esa distancia a la orilla (shoreDist2 o shoreField) y ese valor de la trama (0..15)?
export function isIce(ice: IceLook, dist2: number, bayer: number): boolean {
  const lim = ice.t - bayer * 16 + 256;
  return dist2 < Math.min(NO_SHORE, ICE_FAR) && lim > 0 && dist2 * 65536 < lim * lim;
}

// Cuánto tapa el agua lo que está `gap` más lejos que su superficie en el mismo píxel (0 nada, 1 todo): por la altura de
// agua que tiene encima. En pasos de 1/64: la misma cuenta, exacta, en la CPU y la GPU
export const CLEAR_BASE = 0.3, CLEAR_STEP = 0.04, CLEAR_MAX = 0.8;
export function seenThrough(gap: number, a: number, f1: number, f2: number): number {
  const down = Math.abs((a * gap) / (f1 - a * f2));
  return Math.floor(Math.min(CLEAR_MAX, CLEAR_BASE + CLEAR_STEP * down) * 64 + 0.5) / 64;
}
