// PNG -> RGBA, propio del motor: el mismo resultado en el navegador y en node (el oráculo y las pruebas cargan las
// mismas imágenes que el juego). 8 bits por canal (y 1/2/4 en gris y paleta), color RGBA, RGB, gris, gris con alfa o
// paleta (con tRNS), los cinco filtros, sin entrelazado. Sin premultiplicar.
//
// El inflado de zlib va aparte: decodePNG(bytes, inflate) con uno síncrono (node: zlib.inflateSync), o decodePNGAsync con
// DecompressionStream('deflate'), que tienen los navegadores y node 18+.

export interface UiImage { w: number; h: number; rgba: Uint8ClampedArray }

interface Parsed { w: number; h: number; depth: number; color: number; idat: Uint8Array; plte: Uint8Array | null; trns: Uint8Array | null }

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

function parse(bytes: Uint8Array): Parsed {
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIG[i]) throw new Error('decodePNG: no es un PNG');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8, w = 0, h = 0, depth = 0, color = 0, interlace = 0;
  const idats: Uint8Array[] = [];
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  while (p + 8 <= bytes.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(bytes[p + 4]!, bytes[p + 5]!, bytes[p + 6]!, bytes[p + 7]!);
    const data = bytes.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = data[8]!; color = data[9]!; interlace = data[12]!; }
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (!w || !h) throw new Error('decodePNG: sin IHDR');
  if (interlace) throw new Error('decodePNG: PNG entrelazado (no soportado)');
  if (depth === 16) throw new Error('decodePNG: 16 bits por canal (no soportado)');
  if (![0, 2, 3, 4, 6].includes(color)) throw new Error(`decodePNG: tipo de color ${color}`);
  let n = 0;
  for (const d of idats) n += d.length;
  const idat = new Uint8Array(n);
  n = 0;
  for (const d of idats) { idat.set(d, n); n += d.length; }
  return { w, h, depth, color, idat, plte, trns };
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function unfilter(P: Parsed, raw: Uint8Array): UiImage {
  const { w, h, depth, color } = P, ch = CHANNELS[color]!;
  const bpp = Math.max(1, (ch * depth) >> 3), stride = Math.ceil((w * ch * depth) / 8);
  if (raw.length < h * (stride + 1)) throw new Error('decodePNG: datos cortos');
  const cur = new Uint8Array(stride), prev = new Uint8Array(stride);
  const out = new Uint8ClampedArray(w * h * 4);
  const pal = P.plte, trns = P.trns;
  // (gris y RGB con tRNS: el color que es transparente)
  const tGray = color === 0 && trns && trns.length >= 2 ? (trns[0]! << 8) | trns[1]! : -1;
  const tRGB = color === 2 && trns && trns.length >= 6 ? [(trns[0]! << 8) | trns[1]!, (trns[2]! << 8) | trns[3]!, (trns[4]! << 8) | trns[5]!] : null;
  const maxv = (1 << depth) - 1;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!, row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const x = row[i]!, a = i >= bpp ? cur[i - bpp]! : 0, b = prev[i]!, c = i >= bpp ? prev[i - bpp]! : 0;
      let v: number;
      switch (f) {
        case 0: v = x; break;
        case 1: v = x + a; break;
        case 2: v = x + b; break;
        case 3: v = x + ((a + b) >> 1); break;
        case 4: { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); break; }
        default: throw new Error(`decodePNG: filtro ${f}`);
      }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (depth === 8) {
        const s = x * ch;
        if (color === 6) { out[o] = cur[s]!; out[o + 1] = cur[s + 1]!; out[o + 2] = cur[s + 2]!; out[o + 3] = cur[s + 3]!; }
        else if (color === 2) { out[o] = cur[s]!; out[o + 1] = cur[s + 1]!; out[o + 2] = cur[s + 2]!; out[o + 3] = tRGB && cur[s] === tRGB[0] && cur[s + 1] === tRGB[1] && cur[s + 2] === tRGB[2] ? 0 : 255; }
        else if (color === 4) { out[o] = out[o + 1] = out[o + 2] = cur[s]!; out[o + 3] = cur[s + 1]!; }
        else if (color === 0) { out[o] = out[o + 1] = out[o + 2] = cur[s]!; out[o + 3] = cur[s] === tGray ? 0 : 255; }
        else paletteAt(out, o, cur[s]!, pal, trns);
      } else {
        // 1, 2 o 4 bits: gris o paleta, de izquierda a derecha en cada byte
        const bit = x * depth, v = (cur[bit >> 3]! >> (8 - depth - (bit & 7))) & maxv;
        if (color === 3) paletteAt(out, o, v, pal, trns);
        else { const g = Math.round((v * 255) / maxv); out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = v === tGray ? 0 : 255; }
      }
    }
    prev.set(cur);
  }
  return { w, h, rgba: out };
}

function paletteAt(out: Uint8ClampedArray, o: number, i: number, pal: Uint8Array | null, trns: Uint8Array | null): void {
  if (!pal || i * 3 + 2 >= pal.length) throw new Error('decodePNG: índice fuera de la paleta');
  out[o] = pal[i * 3]!; out[o + 1] = pal[i * 3 + 1]!; out[o + 2] = pal[i * 3 + 2]!; out[o + 3] = trns && i < trns.length ? trns[i]! : 255;
}

// Con un inflado síncrono de zlib (node: `(d) => inflateSync(d)`)
export function decodePNG(bytes: Uint8Array, inflate: (zlib: Uint8Array) => Uint8Array): UiImage {
  const P = parse(bytes);
  return unfilter(P, inflate(P.idat));
}

// Con DecompressionStream('deflate') (zlib): el navegador y node 18+
export async function decodePNGAsync(bytes: Uint8Array): Promise<UiImage> {
  const P = parse(bytes);
  const ds = new DecompressionStream('deflate');
  const raw = new Uint8Array(await new Response(new Blob([P.idat as BlobPart]).stream().pipeThrough(ds)).arrayBuffer());
  return unfilter(P, raw);
}

// Un PNG por URL (navegador; o node con fetch), con el decodificador del motor
export async function loadPNG(url: string): Promise<UiImage> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`loadPNG: ${url}: ${r.status}`);
  return decodePNGAsync(new Uint8Array(await r.arrayBuffer()));
}

// Cualquier imagen que el navegador sepa abrir (JPEG, WebP, GIF...), sin premultiplicar ni convertir el color. Solo en el
// navegador, y su resultado puede variar con el navegador: para el oráculo y las pruebas, PNG con loadPNG
export async function loadImage(url: string): Promise<UiImage> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`loadImage: ${url}: ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height);
  return { w: bmp.width, h: bmp.height, rgba: new Uint8ClampedArray(d.data) };
}
