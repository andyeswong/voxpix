// LA INTERFAZ: imágenes, 9-slice, dibujo, texto y controles (botón, pestañas, panel, casilla, barra, tooltip), en modo
// inmediato con memoria. Cada cuadro el juego describe su interfaz con llamadas entre begin y end; los controles
// devuelven su estado (pulsado, encima...). Lo que dura entre cuadros (encima, pulsado, foco) lo guarda Ui por id.
//
// - Las llamadas van a un búfer de órdenes que se reutiliza (nada nuevo por cuadro en el motor). end() compara las órdenes
//   con las del cuadro anterior: si son las mismas no rasteriza nada; si no, rasteriza solo la unión de los recuadros de
//   las que cambiaron (todas las órdenes, recortadas a ese recuadro: el orden de pintado se respeta).
// - Un solo rasterizador (aquí, en TS) pinta la capa (UiLayer: RGBA del tamaño del cuadro). La CPU y la GPU solo la
//   componen encima de todo (Frame2DOptions.ui), con la misma mezcla entera: el mismo byte en las dos por construcción.
// - Unidades: las de la interfaz, por `scale` (entera) píxeles del cuadro. Un píxel de la interfaz es `scale` x `scale`
//   píxeles del mundo; con uiScale se elige la escala para el tamaño de la vista.
import type { UiImage } from './png';
import { glyphOf, eachLine, lineWidth, defaultFont, advanceOf, measure, type BitmapFont } from './font';

export type Color = readonly [number, number, number] | readonly [number, number, number, number];
export interface Nine { image: UiImage; src?: readonly [number, number, number, number]; l: number; t: number; r: number; b: number; center?: 'stretch' | 'tile' }
// Cómo se pinta un recuadro: un relleno y un borde de 1, una imagen (o un recorte) o un 9-slice; con tinte, y el color del
// texto que va encima
export interface Paint { fill?: Color | null; border?: Color | null; image?: UiImage; src?: readonly [number, number, number, number]; nine?: Nine; tint?: Color; text?: Color }
export interface ButtonStyle { normal: Paint; hover?: Paint; pressed?: Paint; disabled?: Paint; selected?: Paint; focus?: Color | null; font?: BitmapFont }
export interface ButtonState { clicked: boolean; hover: boolean; pressed: boolean; focused: boolean }
export interface TextOpts { color?: Color; font?: BitmapFont; width?: number; align?: 'left' | 'center' | 'right'; outline?: Color | null; shadow?: Color | null }
export interface UiInput {
  x: number; y: number;         // el puntero, en píxeles del cuadro
  down: boolean;                // botón (o dedo) abajo
  pressed: boolean;             // bajó en este cuadro
  released: boolean;            // subió en este cuadro
  keys: readonly string[];      // las teclas pulsadas en este cuadro (KeyboardEvent.key: 'Tab', 'Enter', ' ', 'ArrowLeft'...)
  shift?: boolean;
}
export interface UiTheme { panel: Paint; button: ButtonStyle; slot: ButtonStyle; tooltip: Paint; text: Color; font: BitmapFont; barBack: Paint; barFill: Paint }

// La capa de un cuadro (Frame2DOptions.ui): RGBA de w x h (sin premultiplicar). version cambia cuando cambia algo; dirty, el
// recuadro [x0, y0, x1, y1] (inclusivo) que cambió desde la versión anterior (null: nada); bounds, lo que tiene algo
export interface UiLayer { w: number; h: number; rgba: Uint8ClampedArray; version: number; dirty: [number, number, number, number] | null; bounds: [number, number, number, number] | null }

const pack = (c: Color | null | undefined): number => (c ? ((c[0] & 255) << 24 | (c[1] & 255) << 16 | (c[2] & 255) << 8 | ((c[3] ?? 255) & 255)) >>> 0 : 0);

// ---- las órdenes
const OP_RECT = 1, OP_LINE = 2, OP_IMAGE = 3, OP_NINE = 4, OP_TEXT = 5, OP_CLIP = 6, OP_UNCLIP = 7;
const NUMS = 14;                // números por orden
interface Cmds { n: number; num: Float64Array; ref: Array<object | null>; str: Array<string | null>; box: Int32Array }
const cmds = (cap: number): Cmds => ({ n: 0, num: new Float64Array(cap * NUMS), ref: new Array(cap).fill(null), str: new Array(cap).fill(null), box: new Int32Array(cap * 4) });

export class Ui {
  theme: UiTheme;
  scale = 1;
  // El área de la interfaz en sus unidades (el cuadro entre la escala)
  area = { x: 0, y: 0, w: 0, h: 0 };
  // ¿El puntero está sobre algo de la interfaz (un panel, un control)? Lo de este cuadro, al acabar (end); para que el juego
  // no pique el mundo a través de un botón
  wantsPointer = false;
  focus: string | null = null;
  // (para medir y para las pruebas) píxeles rasterizados en el último end
  rastered = 0;
  private cur = cmds(64);
  private prev = cmds(64);
  private layer: UiLayer = { w: 0, h: 0, rgba: new Uint8ClampedArray(0), version: 0, dirty: null, bounds: null };
  private input: UiInput = { x: -1, y: -1, down: false, pressed: false, released: false, keys: [] };
  private active: string | null = null;
  private order: string[] = [];        // los controles enfocables de este cuadro, en orden
  private lastOrder: string[] = [];
  private pointerOver = false;
  private tip: string | null = null;
  private tipFont: BitmapFont | null = null;
  private clipDepth = 0;
  private activate: string | null = null;   // el control que activa el teclado en este cuadro

  constructor(theme?: Partial<UiTheme>) { this.theme = { ...defaultTheme(), ...theme }; }

  // Empieza el cuadro: la entrada de este cuadro, el tamaño del cuadro (píxeles) y la escala entera
  begin(input: UiInput, vw: number, vh: number, scale = 1): void {
    this.input = input;
    this.scale = Math.max(1, Math.floor(scale));
    this.area.w = Math.floor(vw / this.scale); this.area.h = Math.floor(vh / this.scale);
    if (this.layer.w !== vw || this.layer.h !== vh) {
      this.layer = { w: vw, h: vh, rgba: new Uint8ClampedArray(vw * vh * 4), version: this.layer.version + 1, dirty: null, bounds: null };
      this.prev.n = 0;
      this.forceFull = true;
    }
    const t = this.cur; this.cur = this.prev; this.prev = t;
    this.cur.n = 0;
    this.pointerOver = false;
    this.tip = null;
    this.clipDepth = 0;
    // El teclado: el foco se mueve por el orden del cuadro anterior; Enter o espacio activan el que lo tiene
    this.activate = null;
    const ord = this.order; this.order = this.lastOrder; this.lastOrder = ord;
    this.order.length = 0;
    for (const k of input.keys) {
      const L = this.lastOrder;
      if (k === 'Tab' || k === 'ArrowRight' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowUp') {
        if (!L.length) continue;
        const back = k === 'ArrowLeft' || k === 'ArrowUp' || (k === 'Tab' && !!input.shift);
        const i = this.focus ? L.indexOf(this.focus) : -1;
        this.focus = L[i < 0 ? (back ? L.length - 1 : 0) : (i + (back ? L.length - 1 : 1)) % L.length]!;
      } else if ((k === 'Enter' || k === ' ') && this.focus) this.activate = this.focus;
      else if (k === 'Escape') this.focus = null;
    }
    if (input.released && !input.down) { /* el activo se suelta en el control que lo tenga, o al acabar */ }
  }
  private forceFull = false;

  // ---- dibujo (unidades de la interfaz)
  private push(op: number, ref: object | null, str: string | null, x0: number, y0: number, x1: number, y1: number): number {
    let c = this.cur;
    if (c.n * NUMS >= c.num.length) {
      const cap = c.n * 2, g = cmds(cap);
      g.num.set(c.num); g.box.set(c.box); for (let i = 0; i < c.n; i++) { g.ref[i] = c.ref[i]!; g.str[i] = c.str[i]!; }
      g.n = c.n; this.cur = c = g;
    }
    const i = c.n++, o = i * NUMS;
    c.num.fill(0, o, o + NUMS);
    c.num[o] = op; c.ref[i] = ref; c.str[i] = str;
    c.box[i * 4] = x0; c.box[i * 4 + 1] = y0; c.box[i * 4 + 2] = x1; c.box[i * 4 + 3] = y1;
    return o;
  }
  rect(x: number, y: number, w: number, h: number, fill?: Color | null, border?: Color | null): void {
    const s = this.scale;
    if (w <= 0 || h <= 0 || (!fill && !border)) return;
    const o = this.push(OP_RECT, null, null, x * s, y * s, (x + w) * s - 1, (y + h) * s - 1);
    const N = this.cur.num;
    N[o + 1] = x * s; N[o + 2] = y * s; N[o + 3] = w * s; N[o + 4] = h * s; N[o + 5] = pack(fill); N[o + 6] = pack(border); N[o + 7] = s;
  }
  line(x0: number, y0: number, x1: number, y1: number, color: Color): void {
    const s = this.scale;
    const o = this.push(OP_LINE, null, null, Math.min(x0, x1) * s, Math.min(y0, y1) * s, (Math.max(x0, x1) + 1) * s - 1, (Math.max(y0, y1) + 1) * s - 1);
    const N = this.cur.num;
    N[o + 1] = x0; N[o + 2] = y0; N[o + 3] = x1; N[o + 4] = y1; N[o + 5] = pack(color); N[o + 6] = s;
  }
  pixel(x: number, y: number, color: Color): void { this.rect(x, y, 1, 1, color); }
  // Una imagen (o el recorte src de ella) en (x, y), a la escala de la interfaz por `scale`
  image(img: UiImage, x: number, y: number, opts: { src?: readonly [number, number, number, number]; tint?: Color; scale?: number } = {}): void {
    const s = this.scale * Math.max(1, Math.floor(opts.scale ?? 1));
    const [sx, sy, sw, sh] = opts.src ?? [0, 0, img.w, img.h];
    const o = this.push(OP_IMAGE, img, null, x * this.scale, y * this.scale, x * this.scale + sw * s - 1, y * this.scale + sh * s - 1);
    const N = this.cur.num;
    N[o + 1] = x * this.scale; N[o + 2] = y * this.scale; N[o + 3] = sx; N[o + 4] = sy; N[o + 5] = sw; N[o + 6] = sh; N[o + 7] = s; N[o + 8] = pack(opts.tint ?? [255, 255, 255, 255]);
  }
  // Un 9-slice estirado a w x h: las esquinas tal cual, los lados y el centro estirados (o en mosaico)
  nine(n: Nine, x: number, y: number, w: number, h: number, tint?: Color): void {
    const s = this.scale;
    if (w <= 0 || h <= 0) return;
    const [sx, sy, sw, sh] = n.src ?? [0, 0, n.image.w, n.image.h];
    const o = this.push(OP_NINE, n.image, null, x * s, y * s, (x + w) * s - 1, (y + h) * s - 1);
    const N = this.cur.num;
    N[o + 1] = x * s; N[o + 2] = y * s; N[o + 3] = w * s; N[o + 4] = h * s; N[o + 5] = sx; N[o + 6] = sy; N[o + 7] = sw; N[o + 8] = sh;
    N[o + 9] = n.l | (n.t << 8) | (n.r << 16) | (n.b << 24); N[o + 10] = s; N[o + 11] = pack(tint ?? [255, 255, 255, 255]); N[o + 12] = n.center === 'tile' ? 1 : 0;
  }
  // Texto en (x, y) (lo alto de la primera línea). Con width, cortado por palabras y alineado en ese ancho. Devuelve lo que
  // ocupa (unidades de la interfaz)
  text(s: string, x: number, y: number, opts: TextOpts = {}): { w: number; h: number } {
    const f = opts.font ?? this.theme.font, sc = this.scale, m = measure(f, s, opts.width);
    const ext = opts.outline ? 1 : opts.shadow ? 1 : 0;
    const bw = opts.width ?? m.w;
    const x0 = (x - (opts.outline ? 1 : 0)) * sc, y0 = (y - (opts.outline ? 1 : 0)) * sc;
    const o = this.push(OP_TEXT, f, s, x0, y0, (x + Math.max(bw, m.w) + ext) * sc - 1, (y + m.h + ext) * sc - 1);
    const N = this.cur.num;
    N[o + 1] = x * sc; N[o + 2] = y * sc; N[o + 3] = opts.width ?? -1; N[o + 4] = opts.align === 'center' ? 1 : opts.align === 'right' ? 2 : 0;
    N[o + 5] = pack(opts.color ?? this.theme.text); N[o + 6] = pack(opts.outline); N[o + 7] = pack(opts.shadow); N[o + 8] = sc;
    return { w: m.w, h: m.h };
  }
  // Recorta lo que se pinte después (hasta unclip) al recuadro
  clip(x: number, y: number, w: number, h: number): void {
    const s = this.scale;
    const o = this.push(OP_CLIP, null, null, x * s, y * s, (x + w) * s - 1, (y + h) * s - 1);
    const N = this.cur.num;
    N[o + 1] = x * s; N[o + 2] = y * s; N[o + 3] = w * s; N[o + 4] = h * s;
    this.clipDepth++;
  }
  unclip(): void {
    if (!this.clipDepth) return;
    this.clipDepth--;
    this.push(OP_UNCLIP, null, null, 0, 0, -1, -1);
  }
  // Un recuadro con una pintura
  paint(p: Paint, x: number, y: number, w: number, h: number): void {
    // (el relleno debajo, la imagen o el 9-slice, y el borde encima)
    if (p.fill) this.rect(x, y, w, h, p.fill, null);
    if (p.nine) this.nine(p.nine, x, y, w, h, p.tint);
    else if (p.image) this.image(p.image, x, y, { ...(p.src ? { src: p.src } : {}), ...(p.tint ? { tint: p.tint } : {}) });
    if (p.border) this.rect(x, y, w, h, null, p.border);
  }

  // ---- controles
  private inside(x: number, y: number, w: number, h: number): boolean {
    const px = this.input.x / this.scale, py = this.input.y / this.scale;
    return px >= x && py >= y && px < x + w && py < y + h;
  }
  private over(x: number, y: number, w: number, h: number): void { if (this.inside(x, y, w, h)) this.pointerOver = true; }
  panel(x: number, y: number, w: number, h: number, p: Paint = this.theme.panel): void {
    this.over(x, y, w, h);
    this.paint(p, x, y, w, h);
  }
  // Un control que se pulsa: estado y foco. Los dos caminos: el puntero (pulsado al soltar dentro, como un botón de verdad,
  // y así también con el dedo) y el teclado (Enter o espacio con el foco)
  private interact(id: string, x: number, y: number, w: number, h: number, disabled: boolean): ButtonState {
    const inp = this.input, inside = this.inside(x, y, w, h);
    if (inside) this.pointerOver = true;
    if (disabled) { if (this.active === id) this.active = null; return { clicked: false, hover: false, pressed: false, focused: false }; }
    this.order.push(id);
    if (inside && inp.pressed) { this.active = id; this.focus = id; }
    let clicked = false;
    if (this.active === id && inp.released) { clicked = inside; this.active = null; }
    if (this.active === id && !inp.down && !inp.released) this.active = null;
    if (this.activate === id) clicked = true;
    return { clicked, hover: inside && (!inp.down || this.active === id), pressed: this.active === id && inside, focused: this.focus === id };
  }
  button(id: string, x: number, y: number, w: number, h: number, style: ButtonStyle = this.theme.button, label?: string, opts: { disabled?: boolean; selected?: boolean } = {}): ButtonState {
    const st = this.interact(id, x, y, w, h, !!opts.disabled);
    const p = opts.disabled ? style.disabled ?? style.normal : st.pressed ? style.pressed ?? style.hover ?? style.normal : opts.selected ? style.selected ?? style.hover ?? style.normal : st.hover ? style.hover ?? style.normal : style.normal;
    this.paint(p, x, y, w, h);
    if (st.focused && style.focus) this.rect(x - 1, y - 1, w + 2, h + 2, null, style.focus);
    if (label) {
      const f = style.font ?? this.theme.font, m = measure(f, label);
      this.text(label, x, y + Math.floor((h - m.h) / 2) + (st.pressed ? 1 : 0), { font: f, width: w, align: 'center', color: p.text ?? this.theme.text });
    }
    return st;
  }
  // Pestañas en fila desde (x, y), de alto h, cada una del ancho de su texto más el margen: devuelve la seleccionada
  tabs(id: string, x: number, y: number, h: number, labels: readonly string[], selected: number, style: ButtonStyle = this.theme.button, pad = 4): number {
    let cx = x, sel = selected;
    const f = style.font ?? this.theme.font;
    for (let i = 0; i < labels.length; i++) {
      const w = lineWidth(f, labels[i]!) + 2 * pad;
      if (this.button(`${id}#${i}`, cx, y, w, h, style, labels[i], { selected: i === selected }).clicked) sel = i;
      cx += w + 1;
    }
    return sel;
  }
  // Una casilla (de inventario): su pintura, la imagen centrada y la cuenta abajo a la derecha (si es más de 1)
  slot(id: string, x: number, y: number, w: number, h: number, img?: UiImage | null, count = 0, style: ButtonStyle = this.theme.slot, opts: { disabled?: boolean; selected?: boolean } = {}): ButtonState {
    const st = this.button(id, x, y, w, h, style, undefined, opts);
    if (img) this.image(img, x + Math.floor((w - img.w) / 2), y + Math.floor((h - img.h) / 2));
    if (count > 1) {
      const f = style.font ?? this.theme.font, s = String(count), m = measure(f, s);
      this.text(s, x + w - m.w - 1, y + h - m.h - 1, { font: f, color: this.theme.text, outline: [0, 0, 0] });
    }
    return st;
  }
  // Una barra (vida, carga): el fondo y la parte llena, de value / max del ancho
  bar(x: number, y: number, w: number, h: number, value: number, max: number, fill: Paint = this.theme.barFill, back: Paint = this.theme.barBack): void {
    this.paint(back, x, y, w, h);
    const fw = max > 0 ? Math.max(0, Math.min(w, Math.round((w * value) / max))) : 0;
    if (fw > 0) this.paint(fill, x, y, fw, h);
  }
  // Un texto junto al puntero, encima de todo (se pinta en end), metido dentro del área
  tooltip(s: string, font?: BitmapFont): void { this.tip = s; this.tipFont = font ?? null; }

  // ---- el final del cuadro: la capa
  end(): UiLayer {
    while (this.clipDepth) this.unclip();
    if (this.tip) {
      const f = this.tipFont ?? this.theme.font, m = measure(f, this.tip), p = this.theme.tooltip;
      const px = Math.floor(this.input.x / this.scale), py = Math.floor(this.input.y / this.scale);
      const w = m.w + 4, h = m.h + 4;
      const x = Math.max(0, Math.min(this.area.w - w, px + 6)), y = Math.max(0, Math.min(this.area.h - h, py + 8));
      this.paint(p, x, y, w, h);
      this.text(this.tip, x + 2, y + 2, { font: f, color: p.text ?? this.theme.text });
    }
    if (this.input.released && !this.input.down) this.active = null;
    this.wantsPointer = this.pointerOver;
    // Lo que cambió desde el cuadro anterior
    const A = this.prev, B = this.cur, L = this.layer;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (C: Cmds, i: number) => {
      const b = C.box;
      if (b[i * 4 + 2]! < b[i * 4]! || b[i * 4 + 3]! < b[i * 4 + 1]!) {
        // (un unclip sin recuadro: lo que recortaba su clip cambia; todo)
        x0 = 0; y0 = 0; x1 = L.w - 1; y1 = L.h - 1; return;
      }
      x0 = Math.min(x0, b[i * 4]!); y0 = Math.min(y0, b[i * 4 + 1]!); x1 = Math.max(x1, b[i * 4 + 2]!); y1 = Math.max(y1, b[i * 4 + 3]!);
    };
    if (this.forceFull) { x0 = 0; y0 = 0; x1 = L.w - 1; y1 = L.h - 1; this.forceFull = false; }
    else {
      const n = Math.min(A.n, B.n);
      for (let i = 0; i < n; i++) if (!same(A, B, i)) { add(A, i); add(B, i); }
      for (let i = n; i < A.n; i++) add(A, i);
      for (let i = n; i < B.n; i++) add(B, i);
    }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(L.w - 1, x1); y1 = Math.min(L.h - 1, y1);
    this.rastered = 0;
    if (x0 > x1 || y0 > y1) { L.dirty = null; return L; }
    raster(B, L, x0, y0, x1, y1);
    this.rastered = (x1 - x0 + 1) * (y1 - y0 + 1);
    L.version++;
    L.dirty = [x0, y0, x1, y1];
    // Lo que tiene algo: la unión de los recuadros de las órdenes de ahora (recortada al cuadro)
    let b0 = Infinity, b1 = Infinity, b2 = -Infinity, b3 = -Infinity;
    for (let i = 0; i < B.n; i++) {
      const b = B.box;
      if (b[i * 4 + 2]! < b[i * 4]!) continue;
      b0 = Math.min(b0, b[i * 4]!); b1 = Math.min(b1, b[i * 4 + 1]!); b2 = Math.max(b2, b[i * 4 + 2]!); b3 = Math.max(b3, b[i * 4 + 3]!);
    }
    if (b0 > b2) L.bounds = null;
    else {
      const bb = (L.bounds ??= [0, 0, 0, 0]);
      bb[0] = Math.max(0, b0); bb[1] = Math.max(0, b1); bb[2] = Math.min(L.w - 1, b2); bb[3] = Math.min(L.h - 1, b3);
      if (bb[0] > bb[2] || bb[1] > bb[3]) L.bounds = null;
    }
    return L;
  }
}

function same(A: Cmds, B: Cmds, i: number): boolean {
  const o = i * NUMS;
  for (let k = 0; k < NUMS; k++) if (A.num[o + k] !== B.num[o + k]) return false;
  return A.ref[i] === B.ref[i] && A.str[i] === B.str[i];
}

// La escala entera más grande con la que cabe una interfaz de base[0] x base[1] unidades (1 como poco)
export function uiScale(vw: number, vh: number, base: readonly [number, number]): number {
  return Math.max(1, Math.min(Math.floor(vw / base[0]), Math.floor(vh / base[1])));
}
export type Anchor = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
// Un recuadro de w x h pegado a un sitio del área (con margen), en unidades de la interfaz
export function anchor(area: { x?: number; y?: number; w: number; h: number }, where: Anchor, w: number, h: number, margin = 0): { x: number; y: number; w: number; h: number } {
  const ax = area.x ?? 0, ay = area.y ?? 0;
  const col = where.endsWith('left') || where === 'left' ? 0 : where.endsWith('right') || where === 'right' ? 2 : 1;
  const row = where.startsWith('top') ? 0 : where.startsWith('bottom') ? 2 : 1;
  const x = col === 0 ? ax + margin : col === 2 ? ax + area.w - w - margin : ax + Math.floor((area.w - w) / 2);
  const y = row === 0 ? ay + margin : row === 2 ? ay + area.h - h - margin : ay + Math.floor((area.h - h) / 2);
  return { x, y, w, h };
}

export function defaultTheme(): UiTheme {
  const font = defaultFont();
  return {
    font, text: [236, 232, 220],
    panel: { fill: [28, 26, 34, 235], border: [92, 86, 110] },
    button: {
      normal: { fill: [58, 54, 72], border: [110, 102, 130], text: [236, 232, 220] },
      hover: { fill: [74, 70, 92], border: [150, 140, 175], text: [255, 250, 235] },
      pressed: { fill: [40, 37, 52], border: [150, 140, 175], text: [220, 214, 200] },
      disabled: { fill: [44, 42, 50], border: [64, 62, 72], text: [110, 106, 116] },
      selected: { fill: [96, 84, 52], border: [220, 190, 110], text: [255, 240, 200] },
      focus: [255, 214, 102],
    },
    slot: {
      normal: { fill: [36, 34, 44], border: [80, 76, 96] },
      hover: { fill: [50, 48, 62], border: [150, 140, 175] },
      pressed: { fill: [30, 28, 38], border: [150, 140, 175] },
      selected: { fill: [56, 50, 36], border: [220, 190, 110] },
      focus: [255, 214, 102],
    },
    tooltip: { fill: [16, 15, 20, 240], border: [140, 130, 160], text: [240, 236, 224] },
    barBack: { fill: [30, 20, 24], border: [70, 50, 56] },
    barFill: { fill: [196, 60, 60] },
  };
}

// ---- el rasterizador: todas las órdenes, recortadas a [X0, X1] x [Y0, Y1]
function raster(C: Cmds, L: UiLayer, X0: number, Y0: number, X1: number, Y1: number): void {
  const W = L.w, px = L.rgba;
  for (let y = Y0; y <= Y1; y++) px.fill(0, (y * W + X0) * 4, (y * W + X1 + 1) * 4);
  // la pila de recortes (como mucho 16 de hondo)
  const cs = CLIPS;
  let depth = 0;
  let cx0 = X0, cy0 = Y0, cx1 = X1, cy1 = Y1;
  const N = C.num;
  for (let i = 0; i < C.n; i++) {
    const o = i * NUMS, op = N[o]!;
    if (op === OP_CLIP) {
      if (depth < 16) { cs[depth * 4] = cx0; cs[depth * 4 + 1] = cy0; cs[depth * 4 + 2] = cx1; cs[depth * 4 + 3] = cy1; }
      depth++;
      cx0 = Math.max(cx0, N[o + 1]!); cy0 = Math.max(cy0, N[o + 2]!); cx1 = Math.min(cx1, N[o + 1]! + N[o + 3]! - 1); cy1 = Math.min(cy1, N[o + 2]! + N[o + 4]! - 1);
      continue;
    }
    if (op === OP_UNCLIP) {
      if (depth > 0) { depth--; if (depth < 16) { cx0 = cs[depth * 4]!; cy0 = cs[depth * 4 + 1]!; cx1 = cs[depth * 4 + 2]!; cy1 = cs[depth * 4 + 3]!; } }
      continue;
    }
    // (fuera del recorte: nada)
    const b = C.box;
    if (b[i * 4 + 2]! < cx0 || b[i * 4]! > cx1 || b[i * 4 + 3]! < cy0 || b[i * 4 + 1]! > cy1) continue;
    const clip = CLIP; clip[0] = cx0; clip[1] = cy0; clip[2] = cx1; clip[3] = cy1;
    if (op === OP_RECT) drawRect(L, clip, N[o + 1]!, N[o + 2]!, N[o + 3]!, N[o + 4]!, N[o + 5]!, N[o + 6]!, N[o + 7]!);
    else if (op === OP_LINE) drawLine(L, clip, N[o + 1]!, N[o + 2]!, N[o + 3]!, N[o + 4]!, N[o + 5]!, N[o + 6]!);
    else if (op === OP_IMAGE) blit(L, clip, C.ref[i] as UiImage, N[o + 3]!, N[o + 4]!, N[o + 5]!, N[o + 6]!, N[o + 1]!, N[o + 2]!, N[o + 5]! * N[o + 7]!, N[o + 6]! * N[o + 7]!, N[o + 7]!, N[o + 8]!, 0);
    else if (op === OP_NINE) drawNine(L, clip, C.ref[i] as UiImage, N, o);
    else if (op === OP_TEXT) drawText(L, clip, C.ref[i] as BitmapFont, C.str[i]!, N, o);
  }
}
const CLIPS = new Int32Array(64), CLIP = new Int32Array(4);

// Un píxel de color (r, g, b, a) sobre la capa (sin premultiplicar): "encima", con enteros
function put(px: Uint8ClampedArray, q: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return;
  if (a >= 255) { px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = 255; return; }
  const da = px[q + 3]!;
  if (!da) { px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = a; return; }
  const k = da * (255 - a), oa = a * 255 + k, den = oa;
  px[q] = Math.floor((r * a * 255 + px[q]! * k + (den >> 1)) / den);
  px[q + 1] = Math.floor((g * a * 255 + px[q + 1]! * k + (den >> 1)) / den);
  px[q + 2] = Math.floor((b * a * 255 + px[q + 2]! * k + (den >> 1)) / den);
  px[q + 3] = Math.floor((oa + 127) / 255);
}
const R = (c: number) => (c >>> 24) & 255, G = (c: number) => (c >>> 16) & 255, B = (c: number) => (c >>> 8) & 255, A = (c: number) => c & 255;

function fill(L: UiLayer, clip: Int32Array, x0: number, y0: number, x1: number, y1: number, c: number): void {
  const a = Math.max(x0, clip[0]!), b = Math.max(y0, clip[1]!), e = Math.min(x1, clip[2]!), f = Math.min(y1, clip[3]!);
  if (a > e || b > f || !A(c)) return;
  const r = R(c), g = G(c), bl = B(c), al = A(c);
  for (let y = b; y <= f; y++) for (let x = a; x <= e; x++) put(L.rgba, (y * L.w + x) * 4, r, g, bl, al);
}
function drawRect(L: UiLayer, clip: Int32Array, x: number, y: number, w: number, h: number, fc: number, bc: number, s: number): void {
  if (fc) fill(L, clip, x, y, x + w - 1, y + h - 1, fc);
  if (bc) {
    fill(L, clip, x, y, x + w - 1, y + s - 1, bc);
    fill(L, clip, x, y + h - s, x + w - 1, y + h - 1, bc);
    fill(L, clip, x, y + s, x + s - 1, y + h - s - 1, bc);
    fill(L, clip, x + w - s, y + s, x + w - 1, y + h - s - 1, bc);
  }
}
// Bresenham en unidades de la interfaz, cada punto de s x s
function drawLine(L: UiLayer, clip: Int32Array, x0: number, y0: number, x1: number, y1: number, c: number, s: number): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    fill(L, clip, x * s, y * s, x * s + s - 1, y * s + s - 1, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
// El recorte (sx, sy, sw, sh) de img en el recuadro (dx, dy, dw, dh) de la capa, cada texel de s x s; tile: en mosaico
// (si el recuadro es más grande que el recorte por s), si no, estirado al vecino más cercano. tint multiplica
function blit(L: UiLayer, clip: Int32Array, img: UiImage, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, s: number, tint: number, tile: number): void {
  if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
  const a = Math.max(dx, clip[0]!), b = Math.max(dy, clip[1]!), e = Math.min(dx + dw - 1, clip[2]!), f = Math.min(dy + dh - 1, clip[3]!);
  if (a > e || b > f) return;
  const tr = R(tint), tg = G(tint), tb = B(tint), ta = A(tint), plain = tint === 0xffffffff;
  // (columnas y filas del recorte de cada píxel: con el tamaño natural, (p - d) / s; estirado, al más cercano en unidades)
  const unitsW = Math.floor(dw / s), unitsH = Math.floor(dh / s);
  for (let y = b; y <= f; y++) {
    const uy = Math.floor((y - dy) / s);
    const ty = tile ? uy % sh : unitsH === sh ? uy : Math.min(sh - 1, Math.floor((uy * sh) / Math.max(1, unitsH)));
    const row = (sy + ty) * img.w;
    for (let x = a; x <= e; x++) {
      const ux = Math.floor((x - dx) / s);
      const tx = tile ? ux % sw : unitsW === sw ? ux : Math.min(sw - 1, Math.floor((ux * sw) / Math.max(1, unitsW)));
      const q = (row + sx + tx) * 4, al = img.rgba[q + 3]!;
      if (!al) continue;
      if (plain) put(L.rgba, (y * L.w + x) * 4, img.rgba[q]!, img.rgba[q + 1]!, img.rgba[q + 2]!, al);
      else put(L.rgba, (y * L.w + x) * 4, Math.floor((img.rgba[q]! * tr + 127) / 255), Math.floor((img.rgba[q + 1]! * tg + 127) / 255), Math.floor((img.rgba[q + 2]! * tb + 127) / 255), Math.floor((al * ta + 127) / 255));
    }
  }
}
function drawNine(L: UiLayer, clip: Int32Array, img: UiImage, N: Float64Array, o: number): void {
  const x = N[o + 1]!, y = N[o + 2]!, w = N[o + 3]!, h = N[o + 4]!, sx = N[o + 5]!, sy = N[o + 6]!, sw = N[o + 7]!, sh = N[o + 8]!;
  const lt = N[o + 9]!, l = lt & 255, t = (lt >> 8) & 255, r = (lt >> 16) & 255, bt = (lt >>> 24) & 255;
  const s = N[o + 10]!, tint = N[o + 11]!, tile = N[o + 12]!;
  const cw = sw - l - r, ch = sh - t - bt, W = w - (l + r) * s, H = h - (t + bt) * s;
  const xs = [x, x + l * s, x + w - r * s], ys = [y, y + t * s, y + h - bt * s];
  const ws = [l * s, Math.max(0, W), r * s], hs = [t * s, Math.max(0, H), bt * s];
  const sxs = [sx, sx + l, sx + sw - r], sys = [sy, sy + t, sy + sh - bt], sws = [l, cw, r], shs = [t, ch, bt];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) blit(L, clip, img, sxs[i]!, sys[j]!, sws[i]!, shs[j]!, xs[i]!, ys[j]!, ws[i]!, hs[j]!, s, tint, (i === 1 || j === 1) && tile ? 1 : 0);
}
function drawText(L: UiLayer, clip: Int32Array, f: BitmapFont, s: string, N: Float64Array, o: number): void {
  const x = N[o + 1]!, y = N[o + 2]!, width = N[o + 3]!, align = N[o + 4]!, color = N[o + 5]!, outline = N[o + 6]!, shadow = N[o + 7]!, sc = N[o + 8]!;
  const w = width >= 0 ? width : undefined;
  let line = 0;
  eachLine(f, s, w, (a, b) => {
    const lw = lineWidth(f, s, a, b);
    const off = w === undefined ? 0 : align === 1 ? Math.floor((w - lw) / 2) : align === 2 ? w - lw : 0;
    const lx = x + off * sc, ly = y + line * f.lineHeight * sc;
    if (outline) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (ox || oy) glyphs(L, clip, f, s, a, b, lx + ox * sc, ly + oy * sc, sc, outline);
    if (shadow) glyphs(L, clip, f, s, a, b, lx + sc, ly + sc, sc, shadow);
    glyphs(L, clip, f, s, a, b, lx, ly, sc, color);
    line++;
  });
}
function glyphs(L: UiLayer, clip: Int32Array, f: BitmapFont, s: string, a: number, b: number, x: number, y: number, sc: number, color: number): void {
  let cx = x;
  for (let i = a; i < b; i++) {
    const cp = s.codePointAt(i)!;
    if (cp > 0xffff) i++;
    if (cp !== 32) {
      const g = glyphOf(f, cp);
      if (g) blit(L, clip, f.image, g.x, g.y, g.w, g.h, cx + g.ox * sc, y + g.oy * sc, g.w * sc, g.h * sc, sc, color, 0);
    }
    cx += advanceOf(f, cp) * sc;
  }
}

// ---- la capa sobre un cuadro (la CPU; la GPU hace la misma cuenta en su pase final): px es el cuadro de vw x vh
export function applyUi(px: Uint8ClampedArray, L: UiLayer, vw: number, vh: number): void {
  if (!L.bounds || L.w !== vw || L.h !== vh) return;
  const [x0, y0, x1, y1] = L.bounds, u = L.rgba;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const q = (y * vw + x) * 4, a = u[q + 3]!;
    if (!a) continue;
    if (a === 255) { px[q] = u[q]!; px[q + 1] = u[q + 1]!; px[q + 2] = u[q + 2]!; px[q + 3] = 255; continue; }
    px[q] = Math.floor((u[q]! * a + px[q]! * (255 - a) + 127) / 255);
    px[q + 1] = Math.floor((u[q + 1]! * a + px[q + 1]! * (255 - a) + 127) / 255);
    px[q + 2] = Math.floor((u[q + 2]! * a + px[q + 2]! * (255 - a) + 127) / 255);
    px[q + 3] = Math.max(px[q + 3]!, a);
  }
}
