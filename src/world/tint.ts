// EL TINTE DE LA PALETA: los colores de la paleta que se ven en la imagen horneada, llevados hacia otro color al componer,
// sin rehornear. Sirve para lo que cambia despacio con el tiempo (la hierba que se seca, las copas que se ponen rojas):
// quien lo usa da, por código de color, el color destino, y una mezcla 0..1; cambiarlo cada cuadro cuesta poco.
//
// El código de un color es rampa * MAX_TONES + tono: el color que SE VE en el píxel, ya con el sombreado del horneado
// (toneFor sube o baja el tono de la cara según la luz y la oclusión, y el contorno interior pinta el tono 0). Así cada
// tono de una rampa puede ir a un color distinto (los claros de una copa a rosa y los oscuros a verde, p. ej.).
// El código de un píxel se saca de su vóxel (Baked.pick: la rampa) y de su color horneado (cuál de los tonos de la rampa
// es). Un píxel sin vóxel (fondo, contorno exterior) o con un color que no es de su rampa (contorno de color fijo) no se
// tiñe. Si dos tonos de una rampa tienen el mismo color, cuenta el más bajo.
//
// La mezcla va en 1/256 y la cuenta en enteros, igual en la CPU (frame2d.ts) y en la GPU (FRAG_SCENE):
//   c' = floor((c * 256 + (destino - c) * k + 128) / 256), con k = round(mezcla * 256) (0..256)
// Se aplica al color antes de la luz, de la nieve y de lo mojado: lo teñido se alumbra y se nieva como lo demás.
// No se tiñen las entidades, el agua ni la superficie de delante del velo del corte (SectionCut.ghost).
import { KEY_OFF, KEY_SPAN, MAX_RAMPS, MAX_TONES, rgbOf, rampOf, type Palette } from '../core';
import type { StaticVoxels } from './state';

export interface PaletteTint {
  colors: ReadonlyMap<number, readonly [number, number, number]>;   // código (rampa * MAX_TONES + tono) -> color destino 0..255
  mix: number;                                                       // 0..1, para todos
}

export const TINT_CODES = MAX_RAMPS * MAX_TONES;
export const tintCode = (ramp: number, tone: number): number => ramp * MAX_TONES + tone;
// La mezcla en 1/256 (0..256)
export const tintK = (mix: number): number => Math.max(0, Math.min(256, Math.round(mix * 256)));

// Lo que sale de un tinte por código: r, g, b destino y k (0: sin tinte). Se guarda por objeto: quien cambia el tinte en
// cada cuadro da un objeto nuevo
const tables = new WeakMap<PaletteTint, Float32Array>();
export function tintTable(t: PaletteTint): Float32Array {
  let tab = tables.get(t);
  if (tab) return tab;
  tab = new Float32Array(TINT_CODES * 4);
  const k = tintK(t.mix);
  if (k > 0) for (const [code, c] of t.colors) {
    if (!(code >= 0 && code < TINT_CODES)) continue;
    tab[code * 4] = clamp8(c[0]); tab[code * 4 + 1] = clamp8(c[1]); tab[code * 4 + 2] = clamp8(c[2]); tab[code * 4 + 3] = k;
  }
  tables.set(t, tab);
  return tab;
}
const clamp8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

// Un tinte para los tonos de una rampa: colors[i] es el destino del tono i (los que falten, sin tinte)
export function rampTint(ramp: number, colors: ReadonlyArray<readonly [number, number, number] | null | undefined>): Array<[number, readonly [number, number, number]]> {
  const out: Array<[number, readonly [number, number, number]]> = [];
  colors.forEach((c, i) => { if (c && i < MAX_TONES) out.push([tintCode(ramp, i), c]); });
  return out;
}

// Los colores de la paleta empaquetados (r << 16 | g << 8 | b), por código; -1 donde no hay tono
const packed = new WeakMap<Palette, Int32Array>();
function packedOf(p: Palette): Int32Array {
  let t = packed.get(p);
  if (t) return t;
  t = new Int32Array(TINT_CODES).fill(-1);
  for (let r = 0; r < p.ramps.length && r < MAX_RAMPS; r++) {
    const cs = rampOf(p, r).colors;
    for (let i = 0; i < cs.length && i < MAX_TONES; i++) { const c = rgbOf(cs[i]!); t[r * MAX_TONES + i] = (c[0] << 16) | (c[1] << 8) | c[2]; }
  }
  packed.set(p, t);
  return t;
}

// El código del color que se ve en un píxel: el de la rampa de su vóxel (valor v de la rejilla) que tiene ese color, o -1
export function shownCode(p: Palette, v: number, r: number, g: number, b: number): number {
  if (!v) return -1;
  const ramp = Math.floor((v - 1) / MAX_TONES);
  if (ramp >= MAX_RAMPS) return -1;
  const t = packedOf(p), c = (r << 16) | (g << 8) | b, o = ramp * MAX_TONES;
  for (let i = 0; i < MAX_TONES; i++) { const x = t[o + i]!; if (x === c) return o + i; if (x < 0) break; }
  return -1;
}

// El valor del vóxel de una clave (Baked.pick); 0 si no hay
export function voxelAtKey(s: Pick<StaticVoxels, 'get'>, k: number): number {
  if (Number.isNaN(k)) return 0;
  const r = Math.floor(k / KEY_SPAN);
  return s.get(Math.floor(r / KEY_SPAN) - KEY_OFF, (r % KEY_SPAN) - KEY_OFF, (k % KEY_SPAN) - KEY_OFF);
}

// Tiñe el color de px[i..i + 2] con el código code (de shownCode) y la tabla de tintTable
export function tintPixel(px: Uint8ClampedArray, i: number, tab: Float32Array, code: number): void {
  if (code < 0) return;
  const k = tab[code * 4 + 3]!;
  if (!k) return;
  for (let ch = 0; ch < 3; ch++) { const c = px[i + ch]!; px[i + ch] = Math.floor((c * 256 + (tab[code * 4 + ch]! - c) * k + 128) / 256); }
}
