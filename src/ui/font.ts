// FUENTES DE MAPA DE BITS para la interfaz: una imagen con los glifos y una tabla (punto de código -> recuadro, avance y
// desplazamiento). Nítidas a cualquier escala entera. Dos de serie, dibujadas aquí: la 5x7 (por defecto) y la 3x5, las
// dos con mayúsculas, minúsculas, dígitos, signos, acentos, ñ, ü, ¿ y ¡. Otras: de una hoja PNG + tabla (fontFromSheet), o
// rasterizando una TTF/WOFF del navegador una vez (rasterizeFont; ver ui/load.ts) y guardándola como hoja.
import type { UiImage } from './png';

export interface Glyph { x: number; y: number; w: number; h: number; adv: number; ox: number; oy: number }
export interface BitmapFont {
  image: UiImage;               // los glifos (blancos con su alfa en las de serie: el color del texto los tiñe)
  glyphs: Map<number, Glyph>;   // por punto de código; oy: desde lo alto de la línea
  lineHeight: number;           // de una línea a la siguiente
  ascent: number;               // de lo alto de la línea a la base de las letras
  space: number;                // avance del espacio
  fallback: number;             // el glifo de lo que no está ('?')
}

// Una hoja de glifos guardada (PNG + esto), p. ej. de rasterizeFont
export interface FontSheet { lineHeight: number; ascent: number; space: number; glyphs: Record<string, Omit<Glyph, never>> }
export function fontFromSheet(image: UiImage, sheet: FontSheet): BitmapFont {
  const glyphs = new Map<number, Glyph>();
  for (const [k, g] of Object.entries(sheet.glyphs)) glyphs.set(Number(k), { ...g });
  return { image, glyphs, lineHeight: sheet.lineHeight, ascent: sheet.ascent, space: sheet.space, fallback: 63 };
}
export function fontToSheet(f: BitmapFont): FontSheet {
  const glyphs: Record<string, Glyph> = {};
  for (const [k, g] of f.glyphs) glyphs[String(k)] = { ...g };
  return { lineHeight: f.lineHeight, ascent: f.ascent, space: f.space, glyphs };
}

// ---- las de serie. Cada glifo: sus filas ("#" tinta) y la fila de la primera, contada desde lo alto de las mayúsculas
// (negativa: por encima, los acentos). Las marcas de los acentos se componen sobre la letra
type Def = { rows: string[]; top: number };
interface Spec { cap: number; xTop: number; defs: Record<string, Def>; marks: { acute: string[]; tilde: string[]; dia: string[] }; dotless: string[]; space: number }

const r = (s: string, top = 0): Def => ({ rows: s.split('/'), top });

// 3x5: las mayúsculas, dígitos y signos de la de pxl (vendor/pxl/src/core/font.ts), y minúsculas de altura 4
const F35: Spec = {
  cap: 5, xTop: 1, space: 3,
  defs: {
    A: r('###/#.#/###/#.#/#.#'), B: r('##./#.#/##./#.#/##.'), C: r('###/#../#../#../###'), D: r('##./#.#/#.#/#.#/##.'),
    E: r('###/#../##./#../###'), F: r('###/#../##./#../#..'), G: r('###/#../#.#/#.#/###'), H: r('#.#/#.#/###/#.#/#.#'),
    I: r('###/.#./.#./.#./###'), J: r('..#/..#/..#/#.#/###'), K: r('#.#/#.#/##./#.#/#.#'), L: r('#../#../#../#../###'),
    M: r('#.#/###/###/#.#/#.#'), N: r('##./#.#/#.#/#.#/#.#'), O: r('###/#.#/#.#/#.#/###'), P: r('###/#.#/###/#../#..'),
    Q: r('###/#.#/#.#/###/..#'), R: r('##./#.#/##./#.#/#.#'), S: r('###/#../###/..#/###'), T: r('###/.#./.#./.#./.#.'),
    U: r('#.#/#.#/#.#/#.#/###'), V: r('#.#/#.#/#.#/#.#/.#.'), W: r('#.#/#.#/###/###/#.#'), X: r('#.#/#.#/.#./#.#/#.#'),
    Y: r('#.#/#.#/###/.#./.#.'), Z: r('###/..#/.#./#../###'),
    a: r('.##/#.#/#.#/.##', 1), b: r('#../##./#.#/#.#/##.'), c: r('.##/#../#../.##', 1), d: r('..#/.##/#.#/#.#/.##'),
    e: r('.#./###/#../.##', 1), f: r('.##/#../###/#../#..'), g: r('.##/#.#/.##/..#/##.', 1), h: r('#../##./#.#/#.#/#.#'),
    i: r('#/./#/#/#'), j: r('.#/../.#/.#/.#/#.'), k: r('#../#.#/##./#.#/#.#'), l: r('#./#./#./#./.#'),
    m: r('##./###/#.#/#.#', 1), n: r('##./#.#/#.#/#.#', 1), o: r('.#./#.#/#.#/.#.', 1), p: r('##./#.#/#.#/##./#..', 1),
    q: r('.##/#.#/#.#/.##/..#', 1), r: r('#.#/##./#../#..', 1), s: r('.##/#../..#/##.', 1), t: r('.#./###/.#./.#./..#'),
    u: r('#.#/#.#/#.#/.##', 1), v: r('#.#/#.#/#.#/.#.', 1), w: r('#.#/#.#/###/#.#', 1), x: r('#.#/.#./.#./#.#', 1),
    y: r('#.#/#.#/.##/..#/##.', 1), z: r('###/..#/#../###', 1),
    '0': r('###/#.#/#.#/#.#/###'), '1': r('##./.#./.#./.#./###'), '2': r('###/..#/###/#../###'), '3': r('###/..#/.##/..#/###'),
    '4': r('#.#/#.#/###/..#/..#'), '5': r('###/#../###/..#/###'), '6': r('###/#../###/#.#/###'), '7': r('###/..#/..#/.#./.#.'),
    '8': r('###/#.#/###/#.#/###'), '9': r('###/#.#/###/..#/###'),
    '.': r('#', 4), ',': r('.#/#.', 4), '!': r('#/#/#/./#'), '?': r('###/..#/.##/.../.#.'), ':': r('#/./#', 1), ';': r('.#/../.#/#.', 1),
    "'": r('#/#'), '"': r('#.#/#.#'), '-': r('###', 2), '+': r('.#./###/.#.', 1), '/': r('..#/..#/.#./#../#..'),
    '(': r('.#/#./#./#./.#'), ')': r('#./.#/.#/.#/#.'), '=': r('###/.../###', 1), '%': r('#.#/..#/.#./#../#.#'),
    '#': r('#.#/###/#.#/###/#.#'), '*': r('#.#/.#./#.#', 1), _: r('###', 4), '<': r('..#/.#./#../.#./..#'),
    '>': r('#../.#./..#/.#./#..'), '&': r('.#./#.#/.#./#.#/.##'), '$': r('.##/##./.#./.##/##.'), '@': r('###/#.#/#.#/#../###'),
    '[': r('##/#./#./#./##'), ']': r('##/.#/.#/.#/##'), '|': r('#/#/#/#/#'),
    '¿': r('.#./.../##./#../###'), '¡': r('#/./#/#/#'),
  },
  marks: { acute: ['.#', '#.'], tilde: ['.##', '##.'], dia: ['#.#'] },
  dotless: ['#', '#', '#'],
};

// 5x7, con minúsculas de altura 5 y descendentes de 1 o 2 filas
const F57: Spec = {
  cap: 7, xTop: 2, space: 4,
  defs: {
    A: r('.###./#...#/#...#/#####/#...#/#...#/#...#'), B: r('####./#...#/#...#/####./#...#/#...#/####.'),
    C: r('.###./#...#/#..../#..../#..../#...#/.###.'), D: r('###../#..#./#...#/#...#/#...#/#..#./###..'),
    E: r('#####/#..../#..../####./#..../#..../#####'), F: r('#####/#..../#..../####./#..../#..../#....'),
    G: r('.###./#...#/#..../#.###/#...#/#...#/.####'), H: r('#...#/#...#/#...#/#####/#...#/#...#/#...#'),
    I: r('###/.#./.#./.#./.#./.#./###'), J: r('..###/...#./...#./...#./...#./#..#./.##..'),
    K: r('#...#/#..#./#.#../##.../#.#../#..#./#...#'), L: r('#..../#..../#..../#..../#..../#..../#####'),
    M: r('#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#'), N: r('#...#/#...#/##..#/#.#.#/#..##/#...#/#...#'),
    O: r('.###./#...#/#...#/#...#/#...#/#...#/.###.'), P: r('####./#...#/#...#/####./#..../#..../#....'),
    Q: r('.###./#...#/#...#/#...#/#.#.#/#..#./.##.#'), R: r('####./#...#/#...#/####./#.#../#..#./#...#'),
    S: r('.####/#..../#..../.###./....#/....#/####.'), T: r('#####/..#../..#../..#../..#../..#../..#..'),
    U: r('#...#/#...#/#...#/#...#/#...#/#...#/.###.'), V: r('#...#/#...#/#...#/#...#/#...#/.#.#./..#..'),
    W: r('#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.'), X: r('#...#/#...#/.#.#./..#../.#.#./#...#/#...#'),
    Y: r('#...#/#...#/#...#/.#.#./..#../..#../..#..'), Z: r('#####/....#/...#./..#../.#.../#..../#####'),
    a: r('.###./....#/.####/#...#/.####', 2), b: r('#..../#..../####./#...#/#...#/#...#/####.'),
    c: r('.###./#..../#..../#...#/.###.', 2), d: r('....#/....#/.####/#...#/#...#/#...#/.####'),
    e: r('.###./#...#/#####/#..../.###.', 2), f: r('..##/.#../####/.#../.#../.#../.#..'),
    g: r('.####/#...#/#...#/.####/....#/.###.', 2), h: r('#..../#..../####./#...#/#...#/#...#/#...#'),
    i: r('.#./.../##./.#./.#./.#./###'), j: r('..#/.../.##/..#/..#/..#/#.#/.#.'),
    k: r('#.../#.../#..#/#.#./##../#.#./#..#'), l: r('##./.#./.#./.#./.#./.#./###'),
    m: r('##.#./#.#.#/#.#.#/#...#/#...#', 2), n: r('####./#...#/#...#/#...#/#...#', 2),
    o: r('.###./#...#/#...#/#...#/.###.', 2), p: r('####./#...#/#...#/####./#..../#....', 2),
    q: r('.####/#...#/#...#/.####/....#/....#', 2), r: r('#.##/##../#.../#.../#...', 2),
    s: r('.####/#..../.###./....#/####.', 2), t: r('.#../.#../###./.#../.#../.#.#/..#.'),
    u: r('#...#/#...#/#...#/#...#/.####', 2), v: r('#...#/#...#/#...#/.#.#./..#..', 2),
    w: r('#...#/#...#/#.#.#/#.#.#/.#.#.', 2), x: r('#...#/.#.#./..#../.#.#./#...#', 2),
    y: r('#...#/#...#/#...#/.####/....#/.###.', 2), z: r('#####/...#./..#../.#.../#####', 2),
    '0': r('.###./#...#/#..##/#.#.#/##..#/#...#/.###.'), '1': r('.#./##./.#./.#./.#./.#./###'),
    '2': r('.###./#...#/....#/...#./..#../.#.../#####'), '3': r('#####/...#./..#../...#./....#/#...#/.###.'),
    '4': r('...#./..##./.#.#./#..#./#####/...#./...#.'), '5': r('#####/#..../####./....#/....#/#...#/.###.'),
    '6': r('..##./.#.../#..../####./#...#/#...#/.###.'), '7': r('#####/....#/...#./..#../.#.../.#.../.#...'),
    '8': r('.###./#...#/#...#/.###./#...#/#...#/.###.'), '9': r('.###./#...#/#...#/.####/....#/...#./.##..'),
    '.': r('#', 6), ',': r('.#/.#/#.', 5), '!': r('#/#/#/#/#/./#'), '?': r('.###./#...#/....#/...#./..#../...../..#..'),
    ':': r('#/./././#', 2), ';': r('.#/../../.#/.#/#.', 2), "'": r('#/#/#'), '"': r('#.#/#.#/#.#'), '-': r('####', 3),
    '+': r('..#../..#../#####/..#../..#..', 1), '/': r('....#/...#./...#./..#../.#.../.#.../#....'),
    '(': r('..#/.#./#../#../#../.#./..#'), ')': r('#../.#./..#/..#/..#/.#./#..'), '=': r('#####/...../#####', 2),
    '%': r('##..#/##..#/...#./..#../.#.../#..##/#..##'), '#': r('.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.'),
    '*': r('..#../#.#.#/.###./#.#.#/..#..', 1), _: r('#####', 6), '<': r('...#/..#./.#../#.../.#../..#./...#'),
    '>': r('#.../.#../..#./...#/..#./.#../#...'), '&': r('.##../#..#./#.#../.#.../#.#.#/#..#./.##.#'),
    '$': r('..#../.####/#.#../.###./..#.#/####./..#..'), '@': r('.###./#...#/#.###/#.#.#/#.###/#..../.###.'),
    '[': r('###/#../#../#../#../#../###'), ']': r('###/..#/..#/..#/..#/..#/###'), '|': r('#/#/#/#/#/#/#'),
    '¿': r('..#../...../..#../.#.../#..../#...#/.###.'), '¡': r('#/./#/#/#/#/#'),
  },
  marks: { acute: ['..##', '.#..'], tilde: ['.##.#', '#.##.'], dia: ['#.#'] },
  dotless: ['##.', '.#.', '.#.', '.#.', '###'],
};

// Las letras con acento: la base y su marca
const ACCENTED: Record<string, [string, 'acute' | 'tilde' | 'dia']> = {
  'á': ['a', 'acute'], 'é': ['e', 'acute'], 'í': ['ı', 'acute'], 'ó': ['o', 'acute'], 'ú': ['u', 'acute'], 'ñ': ['n', 'tilde'], 'ü': ['u', 'dia'],
  'Á': ['A', 'acute'], 'É': ['E', 'acute'], 'Í': ['I', 'acute'], 'Ó': ['O', 'acute'], 'Ú': ['U', 'acute'], 'Ñ': ['N', 'tilde'], 'Ü': ['U', 'dia'],
};

function trim(rows: string[]): { rows: string[]; left: number } {
  const w = Math.max(...rows.map((s) => s.length));
  let l = 0, rr = w - 1;
  while (l < w && rows.every((s) => (s[l] ?? '.') !== '#')) l++;
  while (rr > l && rows.every((s) => (s[rr] ?? '.') !== '#')) rr--;
  if (l >= w) return { rows: rows.map(() => ''), left: 0 };
  return { rows: rows.map((s) => s.padEnd(w, '.').slice(l, rr + 1)), left: l };
}

function build(sp: Spec): BitmapFont {
  const defs: Record<string, Def> = { ...sp.defs, 'ı': { rows: sp.dotless, top: sp.cap - sp.dotless.length } };
  // Las acentuadas: la marca centrada sobre la letra, con una fila libre (en las mayúsculas, encima de todo)
  for (const [ch, [base, mk]] of Object.entries(ACCENTED)) {
    const b = defs[base]!, m = sp.marks[mk];
    const bw = Math.max(...b.rows.map((s) => s.length)), mw = Math.max(...m.map((s) => s.length));
    const pad = Math.max(0, Math.floor((bw - mw + 1) / 2));
    const upper = base === base.toUpperCase() && base !== 'ı';
    const mTop = upper ? -m.length - 1 : b.top - m.length - 1;
    const rows: string[] = [];
    for (let y = mTop; y < b.top + b.rows.length; y++) {
      if (y >= b.top) rows.push(b.rows[y - b.top]!.padEnd(bw, '.'));
      else if (y - mTop < m.length) rows.push(('.'.repeat(pad) + m[y - mTop]!).padEnd(bw, '.').slice(0, Math.max(bw, pad + mw)));
      else rows.push('.'.repeat(bw));
    }
    defs[ch] = { rows, top: mTop };
  }
  // Lo de más arriba (las mayúsculas acentuadas) y lo de más abajo (las descendentes)
  let minTop = 0, maxBot = sp.cap;
  for (const d of Object.values(defs)) { minTop = Math.min(minTop, d.top); maxBot = Math.max(maxBot, d.top + d.rows.length); }
  const ascent = sp.cap - minTop, lineHeight = maxBot - minTop + 1;
  // La hoja: los glifos en una fila, separados por una columna
  const list = Object.entries(defs).filter(([k]) => k !== 'ı').map(([k, d]) => ({ k, d, t: trim(d.rows) }));
  let W = 0;
  for (const g of list) W += (g.t.rows[0]?.length ?? 0) + 1;
  const H = maxBot - minTop;
  const rgba = new Uint8ClampedArray(Math.max(1, W) * H * 4);
  const glyphs = new Map<number, Glyph>();
  let x = 0;
  for (const { k, d, t } of list) {
    const w = t.rows[0]?.length ?? 0, h = d.rows.length, y0 = d.top - minTop;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (t.rows[j]![i] === '#') {
      const o = ((y0 + j) * W + x + i) * 4;
      rgba[o] = rgba[o + 1] = rgba[o + 2] = rgba[o + 3] = 255;
    }
    glyphs.set(k.codePointAt(0)!, { x, y: y0, w, h, adv: w + 1, ox: 0, oy: y0 });
    x += w + 1;
  }
  return { image: { w: Math.max(1, W), h: H, rgba }, glyphs, lineHeight, ascent, space: sp.space, fallback: 63 };
}

let f57: BitmapFont | null = null, f35: BitmapFont | null = null;
// La de por defecto: 5x7 (legible también en vertical)
export function defaultFont(): BitmapFont { return (f57 ??= build(F57)); }
// La pequeña: 3x5 (la de pxl, con minúsculas y acentos)
export function smallFont(): BitmapFont { return (f35 ??= build(F35)); }

export function glyphOf(f: BitmapFont, cp: number): Glyph | null {
  return f.glyphs.get(cp) ?? f.glyphs.get(f.fallback) ?? null;
}
// El avance de un carácter (el espacio, el de la fuente)
export function advanceOf(f: BitmapFont, cp: number): number {
  if (cp === 32) return f.space;
  const g = glyphOf(f, cp);
  return g ? g.adv : f.space;
}

// El ancho de una línea (sin saltos), sin el hueco del final
export function lineWidth(f: BitmapFont, s: string, from = 0, to = s.length): number {
  let w = 0, last = 0;
  for (let i = from; i < to; i++) {
    const cp = s.codePointAt(i)!;
    if (cp > 0xffff) i++;
    const a = advanceOf(f, cp);
    w += a;
    last = cp === 32 ? 0 : a - (glyphOf(f, cp)?.w ?? a);
  }
  return Math.max(0, w - last);
}

// Recorre las líneas de s (por los saltos y, con width, cortando por palabras): fn(desde, hasta) por línea. Sin memoria
export function eachLine(f: BitmapFont, s: string, width: number | undefined, fn: (from: number, to: number) => void): void {
  let start = 0;
  const n = s.length;
  while (start <= n) {
    let end = s.indexOf('\n', start);
    if (end < 0) end = n;
    if (width === undefined || lineWidth(f, s, start, end) <= width) { fn(start, end); }
    else {
      // por palabras: lo más largo que quepa; una palabra sola más ancha, cortada por letras
      let a = start;
      while (a < end) {
        let b = a, lastSpace = -1;
        while (b < end) {
          const nb = b + (s.codePointAt(b)! > 0xffff ? 2 : 1);
          if (lineWidth(f, s, a, nb) > width) break;
          if (s[b] === ' ') lastSpace = b;
          b = nb;
        }
        if (b >= end) { fn(a, end); break; }
        if (lastSpace > a) { fn(a, lastSpace); a = lastSpace + 1; }
        else { const cut = Math.max(b, a + 1); fn(a, cut); a = cut; }
        while (a < end && s[a] === ' ') a++;
      }
    }
    if (end >= n) break;
    start = end + 1;
  }
}

// Lo que ocupa un texto: el ancho de su línea más ancha y el alto de sus líneas
export function measure(f: BitmapFont, s: string, width?: number): { w: number; h: number; lines: number } {
  let w = 0, lines = 0;
  eachLine(f, s, width, (a, b) => { w = Math.max(w, lineWidth(f, s, a, b)); lines++; });
  return { w, h: lines ? lines * f.lineHeight - 1 : 0, lines };
}
// Las líneas de un texto cortado a un ancho
export function wrap(f: BitmapFont, s: string, width: number): string[] {
  const out: string[] = [];
  eachLine(f, s, width, (a, b) => out.push(s.slice(a, b)));
  return out;
}
