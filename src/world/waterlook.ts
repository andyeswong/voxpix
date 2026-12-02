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
// primero lo poco hondo (la orilla): con mezcla mix, un píxel es hielo si la profundidad de su celda, en 1/64 de vóxel, más su
// trama (Bayer de 4 x 4, menos de un vóxel) queda por debajo de mix * depth vóxeles. Con mix 1, todo lo de menos de depth
// (4 por defecto). Opaco, de dos colores (el segundo, en 1 de cada 4 píxeles de la trama), con la luz de la superficie y su
// brillo; sin reflejo ni transparencia. La cuenta, en enteros: igual en la CPU (drawWater) y la GPU (FRAG_WATER)
export interface IceOptions { mix: number; depth?: number; colors?: readonly [readonly [number, number, number], readonly [number, number, number]] }
export interface IceLook { k: number; colors: readonly [readonly [number, number, number], readonly [number, number, number]] }
export const ICE_COLORS = [[188, 214, 228], [232, 242, 248]] as const;
// k: el umbral (round(mix * 256) * depth) con el que se compara floor(d * 64) * 4 + bayer * 16; 0: sin hielo
export function iceLook(o: IceOptions | null | undefined): IceLook | null {
  if (!o) return null;
  const k = Math.max(0, Math.min(256, Math.round(o.mix * 256))) * Math.max(1, Math.min(16, Math.round(o.depth ?? 4)));
  return k > 0 ? { k, colors: o.colors ?? ICE_COLORS } : null;
}
export const isIce = (ice: IceLook, d: number, bayer: number): boolean => Math.floor(d * 64) * 4 + bayer * 16 < ice.k;

// Cuánto tapa el agua lo que está `gap` más lejos que su superficie en el mismo píxel (0 nada, 1 todo): por la altura de
// agua que tiene encima. En pasos de 1/64: la misma cuenta, exacta, en la CPU y la GPU
export const CLEAR_BASE = 0.3, CLEAR_STEP = 0.04, CLEAR_MAX = 0.8;
export function seenThrough(gap: number, a: number, f1: number, f2: number): number {
  const down = Math.abs((a * gap) / (f1 - a * f2));
  return Math.floor(Math.min(CLEAR_MAX, CLEAR_BASE + CLEAR_STEP * down) * 64 + 0.5) / 64;
}
