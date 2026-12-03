// La interfaz del motor (src/ui): el decodificador PNG, las fuentes de serie, el rasterizador (rectángulos, imágenes,
// 9-slice, texto, recortes), los controles con entrada simulada (ratón, toque y teclado) y que una interfaz quieta no
// rasteriza ni cambia nada (la GPU solo sube lo que cambia: version y dirty). Lo de la GPU, en el oráculo ("interfaz")
import { describe, it, expect } from 'vitest';
import { deflateSync, inflateSync } from 'node:zlib';
import { encodePNG } from '../src/core/png';
import { decodePNG, decodePNGAsync, type UiImage } from '../src/ui/png';
import { defaultFont, smallFont, measure, wrap, lineWidth, glyphOf, fontToSheet, fontFromSheet } from '../src/ui/font';
import { Ui, uiScale, anchor, applyUi, type UiInput } from '../src/ui/ui';

const inflate = (d: Uint8Array) => new Uint8Array(inflateSync(d));

// Un PNG hecho a mano: color, profundidad, paleta y tRNS, y cada fila con su filtro (aplicado aquí)
function pngOf(w: number, h: number, color: number, depth: number, rows: number[][], filters: number[], plte?: number[], trns?: number[]): Uint8Array {
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color]!, bpp = Math.max(1, (ch * depth) >> 3), stride = Math.ceil((w * ch * depth) / 8);
  const raw: number[] = [];
  let prev = new Array(stride).fill(0);
  for (let y = 0; y < h; y++) {
    const cur = rows[y]!, f = filters[y % filters.length]!;
    raw.push(f);
    for (let i = 0; i < stride; i++) {
      const x = cur[i]!, a = i >= bpp ? cur[i - bpp]! : 0, b = prev[i]!, c = i >= bpp ? prev[i - bpp]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw.push((x - pred) & 255);
    }
    prev = cur;
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    return out;                                       // (sin CRC: decodePNG no lo mira)
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = depth; ihdr[9] = color;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)];
  if (plte) parts.push(chunk('PLTE', new Uint8Array(plte)));
  if (trns) parts.push(chunk('tRNS', new Uint8Array(trns)));
  const z = new Uint8Array(deflateSync(new Uint8Array(raw)));
  parts.push(chunk('IDAT', z.subarray(0, 5)), chunk('IDAT', z.subarray(5)), chunk('IEND', new Uint8Array(0)));
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; }
  return out;
}
const px = (im: UiImage, x: number, y: number) => Array.from(im.rgba.subarray((y * im.w + x) * 4, (y * im.w + x) * 4 + 4));
const inp = (o: Partial<UiInput> = {}): UiInput => ({ x: -10, y: -10, down: false, pressed: false, released: false, keys: [], ...o });

describe('interfaz: PNG', () => {
  it('decodePNG: lo de encodePNG, byte a byte; y lo mismo por DecompressionStream', async () => {
    const w = 13, h = 7, rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 37 + 11) & 255;
    const png = encodePNG(w, h, rgba);
    const a = decodePNG(png, inflate), b = await decodePNGAsync(png);
    expect([a.w, a.h]).toEqual([w, h]);
    expect(Array.from(a.rgba)).toEqual(Array.from(rgba));
    expect(Array.from(b.rgba)).toEqual(Array.from(rgba));
  });

  it('los cinco filtros, RGB con tRNS, gris (1, 2, 4 y 8 bits), gris con alfa y paleta con tRNS, en IDAT partidos', () => {
    const w = 5, h = 5, F = [0, 1, 2, 3, 4];
    // Un RGBA grande al azar con Paeth y media (empates de Paeth: a + b = 2c)
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 24;
    const bigRows = Array.from({ length: 40 }, () => Array.from({ length: 40 * 4 }, rnd));
    const big = decodePNG(pngOf(40, 40, 6, 8, bigRows, [4, 3, 4, 1, 2]), inflate);
    for (let y = 0; y < 40; y++) expect(Array.from(big.rgba.subarray(y * 160, y * 160 + 160))).toEqual(bigRows[y]);
    // RGBA y RGB con todos los filtros
    const rgbaRows = Array.from({ length: h }, (_, y) => Array.from({ length: w * 4 }, (_, i) => (y * 53 + i * 29 + 7) & 255));
    const a = decodePNG(pngOf(w, h, 6, 8, rgbaRows, F), inflate);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) expect(px(a, x, y)).toEqual(rgbaRows[y]!.slice(x * 4, x * 4 + 4));
    const rgbRows = Array.from({ length: h }, (_, y) => Array.from({ length: w * 3 }, (_, i) => (y * 31 + i * 17) & 255));
    rgbRows[2]!.splice(3, 3, 10, 20, 30);
    const b = decodePNG(pngOf(w, h, 2, 8, rgbRows, F, undefined, [0, 10, 0, 20, 0, 30]), inflate);
    expect(px(b, 1, 2)).toEqual([10, 20, 30, 0]);
    expect(px(b, 0, 0)).toEqual([...rgbRows[0]!.slice(0, 3), 255]);
    // gris de 1, 2, 4 bits (los valores escalados a 0..255) y 8 bits
    for (const depth of [1, 2, 4]) {
      const max = (1 << depth) - 1, vals = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x + y * 2) % (max + 1)));
      const rows = vals.map((v) => { const out = new Array(Math.ceil((w * depth) / 8)).fill(0); v.forEach((q, x) => { const bit = x * depth; out[bit >> 3] |= q << (8 - depth - (bit & 7)); }); return out; });
      const g = decodePNG(pngOf(w, h, 0, depth, rows, F), inflate);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.round((vals[y]![x]! * 255) / max); expect(px(g, x, y)).toEqual([v, v, v, 255]); }
    }
    const ga = decodePNG(pngOf(w, h, 4, 8, Array.from({ length: h }, (_, y) => Array.from({ length: w * 2 }, (_, i) => (y * 9 + i * 23) & 255)), F), inflate);
    expect(px(ga, 2, 3)).toEqual([(3 * 9 + 4 * 23) & 255, (3 * 9 + 4 * 23) & 255, (3 * 9 + 4 * 23) & 255, (3 * 9 + 5 * 23) & 255]);
    // paleta de 4 bits con alfa en los dos primeros
    const plte = [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9];
    const idx = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x + y) % 4));
    const prow = idx.map((v) => { const out = new Array(Math.ceil(w / 2)).fill(0); v.forEach((q, x) => { out[x >> 1] |= q << (x & 1 ? 0 : 4); }); return out; });
    const pal = decodePNG(pngOf(w, h, 3, 4, prow, F, plte, [0, 128]), inflate);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = idx[y]![x]!; expect(px(pal, x, y)).toEqual([plte[i * 3], plte[i * 3 + 1], plte[i * 3 + 2], i === 0 ? 0 : i === 1 ? 128 : 255]); }
    // lo que no se soporta: un error claro
    const bad = pngOf(1, 1, 6, 8, [[1, 2, 3, 4]], [0]); bad[8 + 8 + 12] = 1;   // entrelazado
    expect(() => decodePNG(bad, inflate)).toThrow(/entrelazado/);
  });
});

describe('interfaz: fuentes', () => {
  const SPANISH = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZabcdefghijklmnñopqrstuvwxyz0123456789áéíóúüÁÉÍÓÚÜ¿?¡!.,;:-+()/%';
  it('las dos de serie tienen todo (minúsculas, acentos, ñ, ü, ¿, ¡), y los acentos van encima de su letra', () => {
    for (const f of [defaultFont(), smallFont()]) {
      for (const ch of SPANISH) expect([ch, f.glyphs.has(ch.codePointAt(0)!)]).toEqual([ch, true]);
      for (const [acc, base] of [['á', 'a'], ['ñ', 'n'], ['Á', 'A'], ['Ü', 'U'], ['í', 'i']] as const) {
        const g = glyphOf(f, acc.codePointAt(0)!)!, b = glyphOf(f, base.codePointAt(0)!)!;
        expect(g.oy).toBeLessThan(b.oy);
        expect(g.oy + g.h).toBe(b.oy + b.h);
      }
      // ningún glifo se sale de la línea
      for (const g of f.glyphs.values()) { expect(g.oy).toBeGreaterThanOrEqual(0); expect(g.oy + g.h).toBeLessThan(f.lineHeight); }
      // lo que no está: '?'
      expect(glyphOf(f, 0x4e2d)).toBe(glyphOf(f, 63));
    }
    expect(defaultFont().ascent).toBeGreaterThan(smallFont().ascent);
  });

  it('medir y cortar por palabras; una palabra más ancha que la línea, por letras; y la hoja guardada da la misma fuente', () => {
    const f = defaultFont();
    expect(lineWidth(f, 'ab')).toBe(glyphOf(f, 97)!.adv + glyphOf(f, 98)!.w);
    const s = 'una línea larga de texto para cortar';
    const lines = wrap(f, s, 60);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(lineWidth(f, l)).toBeLessThanOrEqual(60);
    expect(lines.join(' ')).toBe(s);
    expect(wrap(f, 'aaaaaaaaaaaaaaaaaaaa', 30).every((l) => lineWidth(f, l) <= 30)).toBe(true);
    expect(measure(f, 'a\nb\nc').lines).toBe(3);
    expect(measure(f, 'a\nb').h).toBe(2 * f.lineHeight - 1);
    const back = fontFromSheet(f.image, JSON.parse(JSON.stringify(fontToSheet(f))));
    expect(lineWidth(back, s)).toBe(lineWidth(f, s));
    expect(back.glyphs.get(241)).toEqual(f.glyphs.get(241));
  });
});

// Un cuadro de la interfaz: lo que dibuje fn, con esa entrada
function frame(ui: Ui, input: UiInput, fn: (ui: Ui) => void, vw = 160, vh = 90, scale = 1) {
  ui.begin(input, vw, vh, scale);
  fn(ui);
  return ui.end();
}

describe('interfaz: rasterizador', () => {
  it('rectángulo con borde, línea, imagen con tinte y a escala, recorte, texto con contorno; a escala 2, cada punto 2 x 2', () => {
    const ui = new Ui();
    const img: UiImage = { w: 2, h: 2, rgba: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 0]) };
    const L = frame(ui, inp(), (u) => {
      u.rect(2, 2, 6, 4, [10, 20, 30], [200, 100, 50]);
      u.line(20, 2, 24, 6, [9, 9, 9]);
      u.image(img, 30, 2, { tint: [255, 128, 255], scale: 2 });
      u.clip(40, 2, 3, 3); u.rect(38, 0, 10, 10, [1, 2, 3]); u.unclip();
      u.text('Añ', 50, 2, { color: [255, 255, 255], outline: [0, 0, 0] });
    });
    const at = (x: number, y: number) => Array.from(L.rgba.subarray((y * L.w + x) * 4, (y * L.w + x) * 4 + 4));
    expect(at(2, 2)).toEqual([200, 100, 50, 255]);
    expect(at(4, 4)).toEqual([10, 20, 30, 255]);
    expect(at(22, 4)).toEqual([9, 9, 9, 255]);
    expect(at(30, 2)).toEqual([255, 0, 0, 255]);
    expect(at(31, 3)).toEqual([255, 0, 0, 255]);
    expect(at(32, 2)).toEqual([0, 128, 0, 255]);
    expect(at(30, 4)).toEqual([0, 0, 255, 255]);
    expect(at(31, 5)).toEqual([0, 0, 255, 255]);
    expect(at(32, 4)[3]).toBe(0);                     // (el texel transparente)
    expect(at(34, 2)[3]).toBe(0);
    expect(at(40, 2)).toEqual([1, 2, 3, 255]);
    expect(at(39, 2)[3]).toBe(0);
    expect(at(43, 2)[3]).toBe(0);
    // el texto: algún píxel blanco y su contorno negro alrededor
    let white = 0, black = 0;
    for (let y = 0; y < 20; y++) for (let x = 48; x < 70; x++) { const p = at(x, y); if (p[3] === 255 && p[0] === 255) white++; if (p[3] === 255 && p[0] === 0) black++; }
    expect(white).toBeGreaterThan(10);
    expect(black).toBeGreaterThan(white);
    // a escala 2, cada píxel de la interfaz son 2 x 2
    const u2 = new Ui();
    const L2 = frame(u2, inp(), (u) => u.rect(1, 1, 2, 1, [7, 7, 7]), 40, 20, 2);
    const on = (x: number, y: number) => L2.rgba[(y * L2.w + x) * 4 + 3];
    expect([on(1, 2), on(2, 2), on(5, 3), on(6, 2), on(2, 4)]).toEqual([0, 255, 255, 0, 0]);
  });

  it('9-slice: las esquinas tal cual, los lados estirados o en mosaico', () => {
    // 5 x 5: esquinas de 2 (rojo), lados (verde, con un punto azul en el de arriba), centro (gris)
    const w = 5, rgba = new Uint8ClampedArray(w * w * 4);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const corner = (x < 2 || x > 2) && (y < 2 || y > 2), center = x === 2 && y === 2;
      const c = corner ? [255, 0, 0] : center ? [128, 128, 128] : [0, 255, 0];
      if (y === 0 && x === 2) c.splice(0, 3, 0, 0, 255);
      rgba.set([...c, 255], (y * w + x) * 4);
    }
    const n = { image: { w, h: w, rgba }, l: 2, t: 2, r: 2, b: 2 };
    const ui = new Ui();
    const L = frame(ui, inp(), (u) => u.nine(n, 10, 10, 12, 9));
    const at = (x: number, y: number) => Array.from(L.rgba.subarray((y * L.w + x) * 4, (y * L.w + x) * 4 + 3));
    expect([at(10, 10), at(11, 11), at(20, 10), at(21, 18), at(10, 17)]).toEqual([[255, 0, 0], [255, 0, 0], [255, 0, 0], [255, 0, 0], [255, 0, 0]]);
    for (let x = 12; x < 20; x++) expect(at(x, 10)).toEqual([0, 0, 255]);
    expect(at(15, 14)).toEqual([128, 128, 128]);
    expect(at(10, 14)).toEqual([0, 255, 0]);
    // Un centro de 2 (rojo, azul): estirado a 8, cuatro y cuatro; en mosaico, alternos
    const w2 = 6, rgba2 = new Uint8ClampedArray(w2 * w2 * 4);
    for (let y = 0; y < w2; y++) for (let x = 0; x < w2; x++) rgba2.set(x === 2 ? [255, 0, 0, 255] : x === 3 ? [0, 0, 255, 255] : [9, 9, 9, 255], (y * w2 + x) * 4);
    const n2 = { image: { w: w2, h: w2, rgba: rgba2 }, l: 2, t: 2, r: 2, b: 2 };
    const S = frame(new Ui(), inp(), (u) => u.nine(n2, 0, 0, 12, 6)), T = frame(new Ui(), inp(), (u) => u.nine({ ...n2, center: 'tile' }, 0, 0, 12, 6));
    const row = (L: typeof S) => Array.from({ length: 8 }, (_, i) => L.rgba[(3 * L.w + 2 + i) * 4]);
    expect(row(S)).toEqual([255, 255, 255, 255, 0, 0, 0, 0]);
    expect(row(T)).toEqual([255, 0, 255, 0, 255, 0, 255, 0]);
    // y en vertical (el mismo, girado)
    const rgba3 = new Uint8ClampedArray(w2 * w2 * 4);
    for (let y = 0; y < w2; y++) for (let x = 0; x < w2; x++) rgba3.set(y === 2 ? [255, 0, 0, 255] : y === 3 ? [0, 0, 255, 255] : [9, 9, 9, 255], (y * w2 + x) * 4);
    const n3 = { image: { w: w2, h: w2, rgba: rgba3 }, l: 2, t: 2, r: 2, b: 2 };
    const S3 = frame(new Ui(), inp(), (u) => u.nine(n3, 0, 0, 6, 12)), T3 = frame(new Ui(), inp(), (u) => u.nine({ ...n3, center: 'tile' }, 0, 0, 6, 12));
    const col = (L: typeof S) => Array.from({ length: 8 }, (_, i) => L.rgba[((2 + i) * L.w + 3) * 4]);
    expect(col(S3)).toEqual([255, 255, 255, 255, 0, 0, 0, 0]);
    expect(col(T3)).toEqual([255, 0, 255, 0, 255, 0, 255, 0]);
  });

  it('una interfaz quieta no rasteriza ni cambia la capa (la GPU no sube nada); un tooltip que sigue al puntero, solo su recuadro; y lo rasterizado por partes es lo de entero', () => {
    const ui = new Ui();
    const draw = (u: Ui) => {
      u.panel(4, 4, 100, 60);
      u.text('Hola, señor', 8, 8);
      const b = u.button('ok', 8, 30, 40, 14, undefined, 'Vale');
      if (b.hover) u.tooltip('Aceptar');
      u.bar(60, 30, 40, 6, 7, 10);
    };
    frame(ui, inp(), draw);
    const L1 = frame(ui, inp(), draw), v1 = L1.version;
    for (let k = 0; k < 5; k++) {
      const L = frame(ui, inp(), draw);
      expect(L.version).toBe(v1);
      expect(L.dirty).toBe(null);
      expect(ui.rastered).toBe(0);
    }
    // el puntero sobre el botón, moviéndose: cambia el botón (encima) y aparece el tooltip; luego solo el tooltip
    frame(ui, inp({ x: 20, y: 34 }), draw);
    const before = ui.rastered;
    const L2 = frame(ui, inp({ x: 22, y: 35 }), draw);
    expect(L2.version).toBe(v1 + 2);
    expect(ui.rastered).toBeGreaterThan(0);
    expect(ui.rastered).toBeLessThan(L2.w * L2.h / 4);
    expect(ui.rastered).toBeLessThanOrEqual(before);
    // un texto que cambia sin cambiar de ancho, y una orden que desaparece (el tooltip, al salir el puntero): se repintan
    const word = (t: string) => (u: Ui) => { draw(u); u.text(t, 8, 18); };
    frame(ui, inp(), word('abc'));
    const La = Array.from(frame(ui, inp(), word('abc')).rgba);
    const Lb = frame(ui, inp(), word('abd'));
    expect(ui.rastered).toBeGreaterThan(0);
    expect(Array.from(Lb.rgba)).not.toEqual(La);
    frame(ui, inp({ x: 22, y: 35 }), draw);
    const gone = frame(ui, inp(), draw), clean = frame(new Ui(), inp(), draw);
    expect(Array.from(gone.rgba)).toEqual(Array.from(clean.rgba));
    frame(ui, inp({ x: 20, y: 34 }), draw);
    frame(ui, inp({ x: 22, y: 35 }), draw);
    // por partes = de una vez
    const fresh = new Ui();
    const F = frame(fresh, inp({ x: 22, y: 35 }), draw);
    frame(fresh, inp({ x: 22, y: 35 }), draw);
    expect(Array.from(L2.rgba)).toEqual(Array.from(F.rgba));
  });
});

describe('interfaz: controles y entrada', () => {
  it('botón: pulsado al soltar dentro (ratón y dedo), no al soltar fuera; desactivado, nada; wantsPointer', () => {
    const ui = new Ui();
    let clicks = 0;
    const draw = (u: Ui) => { if (u.button('b', 10, 10, 30, 12, undefined, 'Sí').clicked) clicks++; u.button('off', 50, 10, 30, 12, undefined, 'No', { disabled: true }); };
    frame(ui, inp({ x: 15, y: 15 }), draw);
    expect(ui.wantsPointer).toBe(true);
    frame(ui, inp({ x: 15, y: 15, down: true, pressed: true }), draw);
    expect(clicks).toBe(0);
    frame(ui, inp({ x: 16, y: 15, released: true }), draw);
    expect(clicks).toBe(1);
    // fuera al soltar: no
    frame(ui, inp({ x: 15, y: 15, down: true, pressed: true }), draw);
    frame(ui, inp({ x: 100, y: 60, released: true }), draw);
    expect(clicks).toBe(1);
    expect(ui.wantsPointer).toBe(false);
    // el dedo: baja y sube en el mismo cuadro (un toque corto)
    frame(ui, inp({ x: 20, y: 18, down: false, pressed: true, released: true }), draw);
    expect(clicks).toBe(2);
    // desactivado
    let off = 0;
    for (const e of [inp({ x: 60, y: 15, down: true, pressed: true }), inp({ x: 60, y: 15, released: true })]) frame(ui, e, (u) => { if (u.button('off', 50, 10, 30, 12, undefined, 'No', { disabled: true }).clicked) off++; });
    expect(off).toBe(0);
  });

  it('teclado: Tab y flechas mueven el foco por el orden de los controles; Enter y espacio pulsan el que lo tiene; Escape lo quita', () => {
    const ui = new Ui();
    const hits: string[] = [];
    const draw = (u: Ui) => { for (const id of ['a', 'b', 'c']) if (u.button(id, 10 + (id.charCodeAt(0) - 97) * 30, 10, 25, 12, undefined, id).clicked) hits.push(id); };
    frame(ui, inp(), draw);
    frame(ui, inp({ keys: ['Tab'] }), draw);
    expect(ui.focus).toBe('a');
    frame(ui, inp({ keys: ['Tab', 'ArrowRight'] }), draw);
    expect(ui.focus).toBe('c');
    frame(ui, inp({ keys: ['Enter'] }), draw);
    frame(ui, inp({ keys: ['Tab', ' '] }), draw);
    expect(hits).toEqual(['c', 'a']);
    frame(ui, inp({ keys: ['Tab'], shift: true }), draw);
    expect(ui.focus).toBe('c');
    frame(ui, inp({ keys: ['Escape'] }), draw);
    expect(ui.focus).toBe(null);
  });

  it('pestañas, casilla con cuenta, tooltip dentro del área; anclas y escala', () => {
    const ui = new Ui();
    let sel = 0;
    const draw = (u: Ui) => { sel = u.tabs('t', 4, 4, 12, ['Uno', 'Dos', 'Tres'], sel); u.slot('s', 4, 30, 18, 18, null, 12); u.tooltip('un texto que no cabe a la derecha'); };
    frame(ui, inp(), draw);
    // la segunda pestaña: la x de su centro
    const f = defaultFont(), w0 = lineWidth(f, 'Uno') + 8, x1 = 4 + w0 + 1 + 5;
    frame(ui, inp({ x: x1, y: 8, down: true, pressed: true }), draw);
    frame(ui, inp({ x: x1, y: 8, released: true }), draw);
    expect(sel).toBe(1);
    // el tooltip, entero dentro del área aunque el puntero esté en la esquina de abajo a la derecha: tantos píxeles suyos
    // (su fondo) como en medio
    const tipPx = (L: { w: number; h: number; rgba: Uint8ClampedArray }) => { let n = 0; for (let i = 0; i < L.w * L.h; i++) if (L.rgba[i * 4] === 16 && L.rgba[i * 4 + 1] === 15 && L.rgba[i * 4 + 2] === 20) n++; return n; };
    const mid = tipPx(frame(new Ui(), inp({ x: 40, y: 60 }), (u) => u.tooltip('un texto que no cabe a la derecha')));
    const corner = tipPx(frame(new Ui(), inp({ x: 158, y: 88 }), (u) => u.tooltip('un texto que no cabe a la derecha')));
    expect(mid).toBeGreaterThan(100);
    expect(corner).toBe(mid);
    expect(uiScale(1152, 648, [320, 180])).toBe(3);
    expect(uiScale(1080, 1920, [320, 180])).toBe(3);
    expect(uiScale(100, 100, [320, 180])).toBe(1);
    expect(anchor({ w: 100, h: 50 }, 'bottom-right', 20, 10, 2)).toEqual({ x: 78, y: 38, w: 20, h: 10 });
    expect(anchor({ w: 100, h: 50 }, 'center', 20, 10)).toEqual({ x: 40, y: 20, w: 20, h: 10 });
    expect(anchor({ w: 100, h: 50 }, 'top', 20, 10, 3)).toEqual({ x: 40, y: 3, w: 20, h: 10 });
  });

  it('applyUi: encima de todo, con la mezcla entera; sin nada, el cuadro igual', () => {
    const ui = new Ui();
    const L = frame(ui, inp(), (u) => { u.rect(0, 0, 2, 1, [200, 100, 0, 255]); u.rect(2, 0, 1, 1, [255, 255, 255, 128]); }, 4, 2);
    const fr = new Uint8ClampedArray(4 * 2 * 4).fill(50);
    applyUi(fr, L, 4, 2);
    expect(Array.from(fr.subarray(0, 4))).toEqual([200, 100, 0, 255]);
    expect(Array.from(fr.subarray(8, 12))).toEqual([Math.floor((255 * 128 + 50 * 127 + 127) / 255), Math.floor((255 * 128 + 50 * 127 + 127) / 255), Math.floor((255 * 128 + 50 * 127 + 127) / 255), 128]);
    expect(Array.from(fr.subarray(12, 16))).toEqual([50, 50, 50, 50]);
    const empty = frame(new Ui(), inp(), () => {}, 4, 2), g = new Uint8ClampedArray(32).fill(9);
    applyUi(g, empty, 4, 2);
    expect(Array.from(g)).toEqual(new Array(32).fill(9));
  });
});
