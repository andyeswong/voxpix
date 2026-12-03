// Un cuadro del modo 2D del juego a partir del ESTADO DEL MUNDO: lo estático horneado (una vez por nivel), y
// encima, con la misma cámara, prueba de profundidad y luz: las entidades, el agua y las gotas.
import { render, camera, lightField3D, rgbOf, spotFactor, facingOf, materialsOf, type MaterialTable, type PointLight3D, type Rendered, type Spot } from '../core';
import { resolveLight } from './lightutil';
import { buildLayers, applyLayers, type LightLayers } from '../lighting/shade';
import { lightView, worldPointAt, unprojector, rowP, worldYAt, skyAmbient, SKY_RAYS, type Baked } from './bake';
import { key, unkey, DIR_VECTORS, type VoxelSource } from '../core';
import type { WorldLight } from './build';
import type { RenderState, Entity } from './state';
import { withEffectLights, drawEffectsLayer, drawEffects } from './effects';
import { climateTable, type ClimateTable, type WeatherFrame } from './climate';
import { fallSource, coverLook, applyCover, coverInCut, coverLine, type CoverLook } from './precipitation';
import { waveTile } from './waves';
import { sunLook, sunAmount, sunQ, type SunLook, type SunField } from './sunlight';
import { swaySources, swayTable, aquaticMask, bareOf, SWAY_FILL } from './sway';
import { tintTable, shownCode, voxelAtKey, tintPixel, type PaletteTint } from './tint';
import { iceLook, type IceOptions } from './waterlook';
import { applyVeil, MAX_VEIL_HOLES, type VeilFrame, type VeilHole } from './veil';
import { applyUi, type UiLayer } from '../ui/ui';
import { sectionLayer, secIdx, sectionAt, windowBorderSpans, type SectionCut, type SectionLayer } from './section';

export interface Frame2DOptions {
  vx: number; vy: number; vw: number; vh: number;      // ventana de la imagen horneada
  time: number;
  lights: boolean;
  ambient: readonly [number, number, number];
  // La luz ambiente donde no se ve el cielo (cuevas, túneles, bajo techo). Con un horneado con cielo (bakeWorld con
  // { sky: true }), cada píxel del escenario recibe de cave (sin cielo) a ambient (todo el cielo); sin el campo, o sin
  // cielo horneado, ambient en todas partes, como siempre. Las entidades, el de sus pies (entitySky)
  cave?: readonly [number, number, number] | null;
  bob?: (e: Entity) => number;                          // saltito al andar (píxeles)
  // El color de donde no hay nada (0..255; por defecto BACKGROUND). 'transparent': ahí el cuadro sale con alfa 0 (y
  // color 0), en la CPU y en la GPU, para que el juego pinte detrás del lienzo lo que quiera (un cielo, estrellas).
  // Lo que se pinte encima (entidades, agua, efectos, gotas, resalte, silueta) sale opaco. null no es transparente:
  // es el de por defecto (DayCycle.background da null en las claves sin fondo)
  background?: readonly [number, number, number] | 'transparent' | null;
  outline?: 'none' | 'outer' | 'both';                 // contorno de las entidades (por defecto, ninguno)
  outlineColor?: string;                                // su color fijo (si no, el tono 0 de la rampa vecina)
  // 'bajo': para la CPU de reserva con muchas entidades. Sin sombras de verdad de las entidades (solo las de
  // contacto), sin reflejo en el agua, y cada entidad con la luz del suelo bajo sus pies en vez de su luz por cara.
  // Por defecto, 'completo' (y la GPU siempre es completo)
  detail?: 'completo' | 'bajo';
  // Tope de luces por entidad: solo las N más cercanas (de las que llegan) alumbran a cada una. Sin tope, todas.
  entityLightCap?: number;
  // Resaltar un objeto ESTÁTICO del escenario horneado (la fuente, un adorno): un aro de `width` píxeles de `color`
  // (0..255), con luz propia, alrededor de lo que se ve de los vóxeles de la caja (ejes del horneado: para una vista
  // girada, WorldView.viewBox). Sin rehornear; las entidades que pasan por delante lo tapan. El pulso, quien llama
  // (cambiando el color en cada cuadro). null o sin campo: nada.
  highlight?: Highlight | null;
  // Silueta a través de lo que tapa: donde una entidad queda detrás del escenario (una pared, una columna), se pinta su
  // silueta de `color` (0..255) en trama de damero y con luz propia. Así no se pierde a nadie detrás de una pared. La
  // trama va por píxel de la imagen horneada (no se mueve con la cámara). null o sin campo: nada
  xray?: { color: readonly [number, number, number] } | null;
  // Niebla por altura: lo que se ve por debajo de focusZ (la altura de lo que sigue la cámara) se mezcla hacia `color`
  // (0..255), para que se note la altura en la vista oblicua (una torre y una zanja de un bloque no se dibujan igual).
  // null, sin campo o strength 0: nada (el cuadro de siempre, byte a byte). Ver HeightFog
  fog?: HeightFog | null;
  // Corte al componer (section.ts): una caja de la imagen horneada que se trata como aire al componer, para ver de
  // perfil lo que hay detrás de la fila del objetivo sin rehornear. null o sin campo: nada (el cuadro de siempre)
  section?: SectionCut | null;
  // La capa ya hecha (SectionPainter.layer(): la sección pintada por franjas, por delante). Si está, manda sobre section
  sectionLayer?: SectionLayer | null;
  // El clima (weather.ts): el viento mece lo que se mece (MaterialProps.sway). null o sin campo: el cuadro de siempre
  weather?: WeatherFrame | null;
  // El tinte de la paleta (tint.ts): por código de color que se ve, un color destino y una mezcla. Al componer, sin
  // rehornear; antes de la luz, la nieve y lo mojado. null o sin campo: el cuadro de siempre
  tint?: PaletteTint | null;
  // El hielo sobre el agua en reposo (waterlook.ts, IceOptions): cuaja primero lo poco hondo, con mezcla 0..1. Solo vista
  ice?: IceOptions | null;
  // El velo de carga (veil.ts): tapa lo que falta de la imagen (sin generar o sin hornear) con la nube del juego, encima
  // de todo salvo las entidades con overVeil. null o sin campo: el cuadro de siempre, byte a byte
  veil?: VeilFrame | null;
  // La interfaz (ui/ui.ts: Ui.end), encima de todo, también del velo: una capa del tamaño de la vista (vw x vh). null o sin
  // campo: el cuadro de siempre, byte a byte
  ui?: UiLayer | null;
}

// La capa de sección de unas opciones (o null), guardada por horneado: se rehace si cambia la caja o la imagen
// (un rehorneado publica un recuadro nuevo)
const sectionCache = new WeakMap<Baked, { key: string; layer: SectionLayer | null }>();
export function sectionFor(b: Baked, o: Frame2DOptions): SectionLayer | null {
  if (o.sectionLayer !== undefined) return o.sectionLayer;
  if (!o.section) return null;
  const c = o.section, key = `${c.x0},${c.x1},${c.y0},${c.y1},${c.zMin},${c.depth ?? ''},${c.window ? c.window.key : ''},${c.worldSky ? 'mundo' : ''},${c.fill === null ? 'sin' : c.fill ?? ''},${c.ghost ? `velo${Math.ceil(c.ghost.z)}${c.ghost.keepFacing ? 'f' : ''}` : ''}:${b.published.serial}:${b.version}`;
  const hit = sectionCache.get(b);
  if (hit && hit.key === key) {
    // (alpha no cambia lo pintado: solo se apunta la de este cuadro)
    if (hit.layer?.ghost && c.ghost) hit.layer.ghost.alpha = c.ghost.alpha;
    return hit.layer;
  }
  const layer = sectionLayer(b, c);
  sectionCache.set(b, { key, layer });
  return layer;
}
// La capa tal como entra en la escena: con ghost (SectionCut.ghost), en los píxeles que lo llevan va la segunda
// superficie (lo de detrás del vóxel semitransparente) en vez de la de delante; el velo de la de delante se pone al
// final (applyGhost). Sin ghost, la capa misma. Se guarda por capa
const sceneCache = new WeakMap<SectionLayer, SectionLayer>();
export function sceneLayer(sec: SectionLayer | null): SectionLayer | null {
  const g = sec?.ghost;
  if (!sec || !g) return sec;
  let m = sceneCache.get(sec);
  if (m) return m;
  const rgba = sec.rgba.slice(), depth = sec.depth.slice(), face = sec.face.slice(), pick = sec.pick.slice();
  const sky = sec.sky ? sec.sky.slice() : null, wy = sec.wy.slice(), back = sec.back.slice();
  for (let j = 0; j < sec.h; j++) for (let i = 0; i < sec.w; i++) {
    const q = secIdx(sec, sec.x + i, j);
    if (sec.mask[q] !== 1 || !g.on[q]) continue;
    rgba[q * 4] = g.rgba[q * 4]!; rgba[q * 4 + 1] = g.rgba[q * 4 + 1]!; rgba[q * 4 + 2] = g.rgba[q * 4 + 2]!; rgba[q * 4 + 3] = g.rgba[q * 4 + 3]!;
    depth[q] = g.depth[q]!; face[q] = g.face[q]!; pick[q] = g.pick[q]!; wy[q] = g.wy[q]!; back[q] = g.back[q]!;
    if (sky && g.sky) sky[q] = g.sky[q]!;
  }
  m = { ...sec, rgba, depth, face, pick, sky, wy, back, ghost: null };
  sceneCache.set(sec, m);
  return m;
}
// El índice en la capa del píxel (sx, sy) de la imagen horneada si se sustituye; -1 si no
const secIndex = (sec: SectionLayer | null, sx: number, sy: number): number => (sec ? sectionAt(sec, sx, sy) : -1);

// La z de cada píxel es la del punto que se ve en él (escenario, entidad o agua), sacada de su profundidad y su fila
// (como worldPointAt): sin hornear nada, y sin caché, así que focusZ puede cambiar en cada cuadro. Las gotas y los
// efectos toman la de lo que tienen detrás. Un píxel con
// z >= focusZ - start queda igual; de ahí a focusZ - full, la mezcla sube en línea hasta strength; más abajo, strength.
// El fondo (sin nada) no se toca. start se toma como 0 si es negativo (lo de encima del foco nunca se toca), y full,
// como start si es menor
export interface HeightFog {
  focusZ: number;
  start: number;
  full: number;
  color: readonly [number, number, number];
  strength: number;                                     // 0..1
}

export interface Highlight {
  box: readonly [number, number, number, number, number, number];
  color: readonly [number, number, number];
  width?: number;
}

// La máscara del aro de un resalte: en el recuadro de pantalla del objeto, 1 donde va el aro (fuera de los píxeles del
// objeto y a `width` o menos de ellos, en 4 vecinos). Se guarda por horneado, caja y anchura, y se rehace si el
// horneado publica algo nuevo (un rehorneado)
const hlCache = new WeakMap<Baked, { key: string; rect: [number, number, number, number]; mask: Uint8Array }>();
export function highlightMask(b: Baked, h: Highlight): { rect: [number, number, number, number]; mask: Uint8Array } | null {
  const w = Math.max(1, Math.min(4, Math.round(h.width ?? 1)));
  const k = `${h.box.join(',')}|${w}|${b.published.serial}|${b.version}`;
  const hit = hlCache.get(b);
  if (hit && hit.key === k) return hit;
  const [x0, y0, z0, x1, y1, z1] = h.box;
  const lo = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], hi = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
  let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
  for (const x of [lo[0]!, hi[0]! + 1]) for (const y of [lo[1]!, hi[1]! + 1]) for (const z of [lo[2]!, hi[2]! + 1]) {
    const [sx, sy] = b.cam.project(x, y, z);
    sx0 = Math.min(sx0, sx); sx1 = Math.max(sx1, sx); sy0 = Math.min(sy0, sy); sy1 = Math.max(sy1, sy);
  }
  const rx = Math.max(0, Math.floor(sx0) - w - 1), ry = Math.max(0, Math.floor(sy0) - w - 1);
  const rw = Math.min(b.width, Math.ceil(sx1) + w + 2) - rx, rh = Math.min(b.height, Math.ceil(sy1) + w + 2) - ry;
  if (rw <= 0 || rh <= 0) return null;
  let obj = new Uint8Array(rw * rh);
  for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
    const kk = b.pick[(ry + j) * b.width + rx + i]!;
    if (Number.isNaN(kk)) continue;
    const [x, y, z] = unkey(kk);
    if (x >= lo[0]! && x <= hi[0]! && y >= lo[1]! && y <= hi[1]! && z >= lo[2]! && z <= hi[2]!) obj[j * rw + i] = 1;
  }
  const inside = obj;
  for (let n = 0; n < w; n++) {
    const next = obj.slice();
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
      if (obj[j * rw + i]) continue;
      if ((i > 0 && obj[j * rw + i - 1]) || (i < rw - 1 && obj[j * rw + i + 1]) || (j > 0 && obj[(j - 1) * rw + i]) || (j < rh - 1 && obj[(j + 1) * rw + i])) next[j * rw + i] = 1;
    }
    obj = next;
  }
  // Solo el contorno EXTERIOR: lo que se alcanza desde el borde del recuadro sin cruzar el objeto (el interior de un
  // pilón, con el agua, no lleva aro)
  const outside = new Uint8Array(rw * rh), stack: number[] = [];
  const seed = (p: number) => { if (!inside[p] && !outside[p]) { outside[p] = 1; stack.push(p); } };
  for (let i = 0; i < rw; i++) { seed(i); seed((rh - 1) * rw + i); }
  for (let j = 0; j < rh; j++) { seed(j * rw); seed(j * rw + rw - 1); }
  while (stack.length) {
    const p = stack.pop()!, i = p % rw, j = (p - i) / rw;
    if (i > 0) seed(p - 1); if (i < rw - 1) seed(p + 1); if (j > 0) seed(p - rw); if (j < rh - 1) seed(p + rw);
  }
  const mask = new Uint8Array(rw * rh);
  for (let p = 0; p < mask.length; p++) mask[p] = obj[p] && !inside[p] && outside[p] ? 1 : 0;
  const out = { key: k, rect: [rx, ry, rw, rh] as [number, number, number, number], mask };
  hlCache.set(b, out);
  return out;
}

// Lienzo del render de una entidad y dónde caen sus pies
export const EW = 48, EH = 72;
const EOX = 24, EOY = 60;
// El render de una entidad no cambia mientras no cambie su modelo, su giro ni la proyección: se guarda. Con tope
// (los menos usados se sueltan): con giros libres, cada ángulo nuevo es un render nuevo y la caché crecía sin fin
// (medido en un juego: 220 MB por partida antes de llevar los giros a 8 rumbos).
export const MAX_ENTITY_RENDERS = 1024;
const entityCache = new WeakMap<object, Map<string, Rendered>>();
const entityLru = new Map<string, [object, string]>();      // en orden de uso: el primero es el más viejo
function cacheTouch(model: object, ck: string, id: string): void {
  entityLru.delete(id);
  entityLru.set(id, [model, ck]);
  if (entityLru.size <= MAX_ENTITY_RENDERS) return;
  const [oldId, [m, k]] = entityLru.entries().next().value!;
  entityLru.delete(oldId);
  entityCache.get(m)?.delete(k);
}
// Cuántos renders de entidad hay guardados (para medir)
export const entityRenderCount = (): number => entityLru.size;

export function frame2D(state: RenderState, b: Baked, o: Frame2DOptions): Uint8ClampedArray {
  const { view, total, depth, sun } = frame2DParts(state, b, o);
  const out = total ? applyLayers(view, shadeLayers(total, o, b, depth, sun)) : view;
  if (o.fog) applyFog(out, depth, b, o);
  if (o.background === 'transparent') clearTransparent(out);
  if (o.section || o.sectionLayer) { applyGhost(out, depth, state, b, o); drawSectionBorder(out, sectionFor(b, o), o); }
  if (o.veil?.veil.any) applyVeil(out, o.veil, o, veilHoles(state, b, o));
  if (o.ui) applyUi(out, o.ui, o.vw, o.vh);
  return out;
}

// Los huecos del velo de carga: las entidades con overVeil que caen en la vista (como mucho MAX_VEIL_HOLES, en el orden
// de la lista), con su sprite en coordenadas de la vista. Lo mismo en la CPU y la GPU
// (la lista y sus fichas se reutilizan: nada nuevo por cuadro)
const holeList: VeilHole[] = [];
const holePool: VeilHole[] = [];
export function veilHoles(state: RenderState, b: Baked, o: Frame2DOptions): VeilHole[] {
  holeList.length = 0;
  for (const e of state.entities) {
    if (!e.overVeil) continue;
    const d = entitySprite(b, e, o);
    if (!onView(d, o)) continue;
    const h = holePool[holeList.length] ??= { x: 0, y: 0, w: 0, h: 0, rgba: d.img.rgba, e };
    h.x = d.offX - o.vx; h.y = d.offY - o.vy; h.w = d.img.width; h.h = d.img.height; h.rgba = d.img.rgba; h.e = e;
    holeList.push(h);
    if (holeList.length >= MAX_VEIL_HOLES) break;
  }
  return holeList;
}

// La mezcla del velo (SectionGhost.alpha) en pasos de 1/256, como la niebla: la misma cuenta, exacta, en la CPU y la GPU
export function ghostMix(alpha: number): number {
  return Math.min(256, Math.max(0, Math.floor(alpha * 256 + 0.5))) / 256;
}

// El velo de los vóxeles semitransparentes de la sección (SectionCut.ghost) sobre el cuadro ya acabado (con luz y
// niebla; px es la vista) y la profundidad de lo que quedó en cada píxel (frame2DParts.depth). En cada píxel con ghost
// donde lo que quedó no está delante del vóxel: el color de la superficie de delante con su propia luz (la de un píxel
// sustituido: su cielo, las luces y las sombras de las entidades) y su propia niebla, mezclado con alpha. Donde el cuadro no tenía nada (fondo
// transparente), el color del velo con alfa = alpha. Lo mismo que hace el compositor de la GPU en su último paso
export function applyGhost(px: Uint8ClampedArray, depth: Float32Array, state: RenderState, b: Baked, o: Frame2DOptions): void {
  const sec = o.section || o.sectionLayer ? sectionFor(b, o) : null, g = sec?.ghost;
  if (!sec || !g) return;
  const k = ghostMix(g.alpha);
  if (k <= 0) return;
  const { vx, vy, vw, vh } = o;
  const view = new Uint8ClampedArray(vw * vh * 4), fd = new Float32Array(vw * vh).fill(Infinity);
  const total = o.lights ? new Float32Array(vw * vh * 3) : null;
  const sk = total && o.cave && b.sky && sec.sky ? skyAmbient(o.ambient, o.cave) : null;
  const base = sk ? new Float32Array(vw * vh * 3) : null;
  const at: number[] = [], clim = total ? climateTable(b, o) : null, sun = clim ? sunLook(b, o.weather) : null, un = unprojector(b);
  const sunS = sun ? new Float32Array(vw * vh) : null;
  for (let j = 0; j < sec.h; j++) for (let i = 0; i < sec.w; i++) {
    const q = secIdx(sec, sec.x + i, j);
    if (sec.mask[q] !== 1 || !g.on[q]) continue;
    const x = sec.x + i - vx, y = sec.y + j - vy;
    if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
    const t = y * vw + x;
    if (!(depth[t]! >= sec.depth[q]! - 0.5)) continue;                // algo quedó delante del vóxel: sin velo
    view[t * 4] = sec.rgba[q * 4]!; view[t * 4 + 1] = sec.rgba[q * 4 + 1]!; view[t * 4 + 2] = sec.rgba[q * 4 + 2]!; view[t * 4 + 3] = 255;
    fd[t] = sec.depth[q]!;
    if (total) for (let c = 0; c < 3; c++) {
      const v = sk ? sk[sec.sky![q]! * 3 + c]! : o.ambient[c]!;
      total[t * 3 + c] = v;
      if (base) base[t * 3 + c] = v;
    }
    if (sunS && sec.sky) sunS[t] = sunOf(sun!, clim!, sec.face[q]!, sec.sky[q]!, sec.x + i, worldYAt(un, rowP(un, sec.y + j), sec.depth[q]!));
    at.push(t);
  }
  if (!at.length) return;
  let lit: Uint8ClampedArray = view;
  if (total) {
    // (la misma luz que un píxel sustituido de la capa: las fijas como las dinámicas, y las sombras de las entidades)
    const st = withEffectLights(state);
    for (const bl of b.lights) addDynamicLight(b, bl.light, total, o, sec, true, true);
    for (const l of st.lights) if (l.baked === false) addDynamicLight(b, l, total, o, sec, true, true);
    if (o.detail !== 'bajo') for (const e of shadowCasters(st, b, o)) castShadow(st, b, e, total, o, sec, true);
    for (const e of st.entities) { const d = entitySprite(b, e, o); if (onView(d, o)) contactShadow(d, total, o, sunS); }
    lit = applyLayers(view, layersWith(total, o, base, sunS ? { amount: sunS, color: sun!.color } : null));
  }
  if (o.fog) applyFog(lit, fd, b, o);
  for (const t of at) {
    const i = t * 4;
    if (!px[i + 3]) { px[i] = lit[i]!; px[i + 1] = lit[i + 1]!; px[i + 2] = lit[i + 2]!; px[i + 3] = Math.floor(k * 255 + 0.5); continue; }
    px[i] = Math.floor(px[i]! + (lit[i]! - px[i]!) * k + 0.5);
    px[i + 1] = Math.floor(px[i + 1]! + (lit[i + 1]! - px[i + 1]!) * k + 0.5);
    px[i + 2] = Math.floor(px[i + 2]! + (lit[i + 2]! - px[i + 2]!) * k + 0.5);
  }
}

// El borde de la ventana del corte (section.ts, withBorder), si lo lleva: su color tal cual sobre el cuadro ya acabado,
// en los píxeles de borde que caen en el recuadro de la capa. Lo mismo que hace el compositor de la GPU al final
export function drawSectionBorder(px: Uint8ClampedArray, sec: SectionLayer | null, o: Pick<Frame2DOptions, 'vx' | 'vy' | 'vw' | 'vh'>): void {
  const win = sec?.window, bd = win?.border;
  if (!sec || !win || !bd) return;
  const c = rgbOf(bd.color), sp: number[] = [];
  const x0 = Math.max(sec.x, o.vx), x1 = Math.min(sec.x + sec.w, o.vx + o.vw) - 1;
  for (let sy = Math.max(sec.y, win.y0, o.vy), e = Math.min(sec.y + sec.h - 1, win.y1, o.vy + o.vh - 1); sy <= e; sy++) {
    sp.length = 0;
    windowBorderSpans(win, sy, sp);
    for (let k = 0; k < sp.length; k += 2) for (let gx = Math.max(x0, sp[k]!), g1 = Math.min(x1, sp[k + 1]!); gx <= g1; gx++) {
      const t = ((sy - o.vy) * o.vw + gx - o.vx) * 4;
      px[t] = c[0]; px[t + 1] = c[1]; px[t + 2] = c[2]; px[t + 3] = 255;
    }
  }
}

// Con fondo transparente: lo que quedó con alfa 0 sale con color 0 (la luz le suma algo; la GPU hace lo mismo)
export function clearTransparent(px: Uint8ClampedArray): void {
  for (let i = 3; i < px.length; i += 4) if (!px[i]) { px[i - 3] = 0; px[i - 2] = 0; px[i - 1] = 0; }
}

// Los parámetros de la niebla listos para el pase por píxel (los mismos en la GPU): z0 = donde empieza, inv = 1 / el
// tramo hasta el máximo (Infinity si no hay tramo), y la fuerza. null si no hace nada
export function fogParams(f: HeightFog | null | undefined): { z0: number; inv: number; strength: number } | null {
  if (!f || !(f.strength > 0)) return null;
  const start = Math.max(0, f.start), full = Math.max(start, f.full);
  return { z0: f.focusZ - start, inv: full > start ? 1 / (full - start) : Infinity, strength: Math.min(1, f.strength) };
}

// La mezcla de un píxel a z (la misma fórmula en la GPU), en pasos de 1/256: así la mezcla del color es exacta en
// float32 y la CPU y la GPU dan el mismo byte también en los empates (un suelo a z entera con un foco entero cae justo
// en .5 muy a menudo, y el error de la z en float32 lo mandaba a un lado o al otro)
export function fogMix(p: { z0: number; inv: number; strength: number }, z: number): number {
  if (!(z < p.z0)) return 0;
  return Math.floor(p.strength * Math.min(1, (p.z0 - z) * p.inv) * 256 + 0.5) / 256;
}

// La niebla por altura sobre el cuadro ya con luz (rgba de la vista) con la profundidad de cada píxel de la vista
// (frame2DParts.depth). Un pase por píxel: por fila, z = zr + kd * profundidad
export function applyFog(px: Uint8ClampedArray, depth: Float32Array, b: Baked, o: Frame2DOptions): void {
  const p = fogParams(o.fog);
  if (!p) return;
  const [fr, fg, fb] = o.fog!.color;
  const u = unprojector(b), kd = u.a / u.den;
  for (let y = 0; y < o.vh; y++) {
    const P = rowP(u, o.vy + y), zr = P - u.a * P * u.f2 / u.den;
    for (let x = 0, t = y * o.vw; x < o.vw; x++, t++) {
      const d = depth[t]!;
      if (d === Infinity) continue;
      const k = fogMix(p, zr + kd * d);
      if (k <= 0) continue;
      const i = t * 4;
      px[i] = Math.floor(px[i]! + (fr - px[i]!) * k + 0.5);
      px[i + 1] = Math.floor(px[i + 1]! + (fg - px[i + 1]!) * k + 0.5);
      px[i + 2] = Math.floor(px[i + 2]! + (fb - px[i + 2]!) * k + 0.5);
    }
  }
}

// Las capas de luz (MULTIPLY y ADD) de la luz por píxel de la vista. Con cielo (b.sky y o.cave), el ambiente de cada
// píxel es el de su cielo (skyAmbient): lo que queda por debajo no lo levanta el de fuera. depth (frame2DParts.depth):
// con ghost en la sección hace falta para saber qué queda delante del vóxel semitransparente (ahí el cielo es el de la
// superficie de delante, como sin ghost; sin ella, siempre el de la segunda)
// sun (frame2DParts.sun): el sol de cada píxel, que va en lo plano (en el ambiente y en la luz a la vez)
export function shadeLayers(total: Float32Array, o: Frame2DOptions, b?: Baked, depth?: Float32Array, sun?: SunField | null): LightLayers {
  return layersWith(total, o, b && o.cave && b.sky ? skyBase(b, o, skyAmbient(o.ambient, o.cave), depth) : null, sun ?? null);
}
function layersWith(total: Float32Array, o: Frame2DOptions, base: Float32Array | null, sun: SunField | null): LightLayers {
  if (sun) {
    const b2 = new Float32Array(total.length), t2 = new Float32Array(total.length), [r, g, bl] = sun.color, n = total.length / 3;
    for (let t = 0; t < n; t++) {
      const s = sunQ(sun.amount[t]!), i = t * 3;
      b2[i] = (base ? base[i]! : o.ambient[0]) + r * s; b2[i + 1] = (base ? base[i + 1]! : o.ambient[1]) + g * s; b2[i + 2] = (base ? base[i + 2]! : o.ambient[2]) + bl * s;
      t2[i] = total[i]! + r * s; t2[i + 1] = total[i + 1]! + g * s; t2[i + 2] = total[i + 2]! + bl * s;
    }
    base = b2; total = t2;
  }
  return buildLayers({ cell: 1, cols: o.vw, rows: o.vh, ambient: o.ambient, total, ...(base ? { base } : {}) }, { x: 0, y: 0, width: o.vw, height: o.vh }, { steps: 8, softGlow: true });
}
function skyBase(b: Baked, o: Frame2DOptions, t: Float32Array, depth?: Float32Array): Float32Array {
  const front = o.section || o.sectionLayer ? sectionFor(b, o) : null, sec = sceneLayer(front), g = depth ? front?.ghost : null;
  const out = new Float32Array(o.vw * o.vh * 3), sky = b.sky!;
  for (let y = 0; y < o.vh; y++) for (let x = 0; x < o.vw; x++) {
    const gx = o.vx + x, gy = o.vy + y, si = sec ? secIndex(sec, gx, gy) : -1;
    // (lo que quedó delante de un vóxel con ghost: el cielo de la superficie de delante)
    const fs = g && si >= 0 && front!.mask[si] === 1 && g.on[si] && depth![y * o.vw + x]! < front!.depth[si]! - 0.5 ? front! : sec;
    const k = si >= 0 && fs!.sky ? fs!.sky[si]! : gx >= 0 && gy >= 0 && gx < b.width && gy < b.height ? sky[gy * b.width + gx]! : SKY_RAYS, i = (y * o.vw + x) * 3;
    out[i] = t[k * 3]!; out[i + 1] = t[k * 3 + 1]!; out[i + 2] = t[k * 3 + 2]!;
  }
  return out;
}

const sunOf = (s: SunLook, t: ClimateTable, face: number, sky: number, x: number, wy: number): number => (face < 0 || sky <= 0 ? 0 : s.faces[face]! * sunAmount(t, x, wy, sky));
// Lo quieto de un cuadro antes de las entidades: la imagen horneada con el corte, y la luz que le llega
interface StaticParts { view: Uint8ClampedArray; total: Float32Array | null; depth: Float32Array; sun: Float32Array | null }
function staticParts(state: RenderState, b: Baked, o: Frame2DOptions, sec: SectionLayer | null, meteo: { cover: CoverLook | null; sun: SunLook | null; table: ClimateTable } | null): StaticParts {
  const { vx, vy, vw, vh, ambient } = o;
  const view = new Uint8ClampedArray(vw * vh * 4);
  const depthBuf = new Float32Array(vw * vh).fill(Infinity);
  // La vista puede salirse de la imagen horneada (una pantalla en vertical, más alta que el nivel): lo de fuera es
  // fondo, sin profundidad. Solo se copia lo que cae dentro.
  const cx0 = Math.max(0, vx), cx1 = Math.min(b.width, vx + vw);
  for (let y = 0; y < vh; y++) {
    const sy = vy + y;
    if (sy < 0 || sy >= b.height || cx0 >= cx1) continue;
    depthBuf.set(b.depth.subarray(sy * b.width + cx0, sy * b.width + cx1), y * vw + cx0 - vx);
    view.set(b.rgba.subarray((sy * b.width + cx0) * 4, (sy * b.width + cx1) * 4), (y * vw + cx0 - vx) * 4);
  }
  if (o.background !== 'transparent') {
    const bg = o.background ?? BACKGROUND;
    for (let i = 3; i < view.length; i += 4) if (!view[i]) { view[i - 3] = bg[0]; view[i - 2] = bg[1]; view[i - 1] = bg[2]; view[i] = 255; }
  } else for (let i = 3; i < view.length; i += 4) if (!view[i]) { view[i - 3] = 0; view[i - 2] = 0; view[i - 1] = 0; }
  // El corte al componer: lo de detrás de la caja en los píxeles cuya primera superficie estaba en ella
  if (sec) {
    const bg = o.background === 'transparent' ? null : o.background ?? BACKGROUND;
    for (let j = 0; j < sec.h; j++) for (let i = 0; i < sec.w; i++) {
      const q = secIdx(sec, sec.x + i, j);
      if (!sec.mask[q]) continue;
      const x = sec.x + i - vx, y = sec.y + j - vy;
      if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
      const t = y * vw + x;
      depthBuf[t] = sec.depth[q]!;
      if (sec.rgba[q * 4 + 3]) { view[t * 4] = sec.rgba[q * 4]!; view[t * 4 + 1] = sec.rgba[q * 4 + 1]!; view[t * 4 + 2] = sec.rgba[q * 4 + 2]!; view[t * 4 + 3] = 255; }
      else if (bg) { view[t * 4] = bg[0]; view[t * 4 + 1] = bg[1]; view[t * 4 + 2] = bg[2]; view[t * 4 + 3] = 255; }
      else { view[t * 4] = 0; view[t * 4 + 1] = 0; view[t * 4 + 2] = 0; view[t * 4 + 3] = 0; }
    }
  }
  // El tinte de la paleta, sobre el color de lo quieto (el de la capa del corte donde la sustituye)
  if (o.tint) {
    const tab = tintTable(o.tint), pal = b.source.palette;
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      const t = y * vw + x, gx = vx + x, gy = vy + y;
      if (gx < 0 || gy < 0 || gx >= b.width || gy >= b.height || depthBuf[t] === Infinity) continue;
      const si = secIndex(sec, gx, gy), k = si >= 0 ? sec!.pick[si]! : b.pick[gy * b.width + gx]!;
      if (Number.isNaN(k)) continue;
      tintPixel(view, t * 4, tab, shownCode(pal, voxelAtKey(b.source, k), view[t * 4]!, view[t * 4 + 1]!, view[t * 4 + 2]!));
    }
  }
  // La nieve y lo mojado, sobre el color
  if (meteo?.cover) {
    const inCut = coverInCut(sec), st = swayTable(b.source.palette), bare = st?.anyBare ? st : null;
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      const t = y * vw + x, gx = vx + x, gy = vy + y;
      if (gx < 0 || gy < 0 || gx >= b.width || gy >= b.height || depthBuf[t] === Infinity) continue;
      const si = secIndex(sec, gx, gy), q = gy * b.width + gx;
      if (si >= 0 && sec!.mask[si] === 1 && !inCut) continue;
      const face = si >= 0 ? sec!.face[si]! : b.face[q]!, c = meteo.cover;
      // (el contorno interior, solo si haría falta: cara de arriba, con nieve y con 'both')
      const line = face === 4 && c.snow > 0 && c.gap > 0 && coverLine(b, sec, gx, gy, depthBuf[t]!, c.gap);
      applyCover(view, t * 4, c, meteo.table, face, si >= 0 && sec!.sky ? sec!.sky[si]! : b.sky![q]!, gx, gy, !!bare && bareOf(bare, b.source, si >= 0 ? sec!.pick[si]! : b.pick[q]!), line);
    }
  }
  const total = o.lights ? lightView(b, vx, vy, vw, vh, ambient, o.time, o.cave) : null;
  if (total && sec) {
    // En la sección no hay luz horneada: su ambiente (con su cielo) y las luces fijas como las dinámicas (sin sombras)
    const sk = o.cave && b.sky && sec.sky ? skyAmbient(ambient, o.cave) : null;
    for (let j = 0; j < sec.h; j++) for (let i = 0; i < sec.w; i++) {
      const q = secIdx(sec, sec.x + i, j);
      if (!sec.mask[q]) continue;
      const x = sec.x + i - vx, y = sec.y + j - vy;
      if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
      const t = (y * vw + x) * 3;
      if (sec.mask[q] === 2) {
        // Borde: guarda su luz horneada (su vóxel es el mismo); solo cambia el ambiente por el de su cielo con el corte
        if (sk) { const k0 = b.sky![(sec.y + j) * b.width + sec.x + i]!, k = sec.sky![q]!; for (let c = 0; c < 3; c++) total[t + c] = total[t + c]! - sk[k0 * 3 + c]! + sk[k * 3 + c]!; }
        continue;
      }
      if (sk) { const k = sec.sky![q]!; total[t] = sk[k * 3]!; total[t + 1] = sk[k * 3 + 1]!; total[t + 2] = sk[k * 3 + 2]!; }
      else { total[t] = ambient[0]; total[t + 1] = ambient[1]; total[t + 2] = ambient[2]; }
    }
    for (const bl of b.lights) addDynamicLight(b, bl.light, total, o, sec, true);
  }
  const sunS = total && meteo?.sun ? new Float32Array(vw * vh) : null;
  if (sunS) {
    const u = unprojector(b);
    for (let y = 0; y < vh; y++) for (let x = 0, P = rowP(u, vy + y); x < vw; x++) {
      const t = y * vw + x, gx = vx + x, gy = vy + y;
      if (gx < 0 || gy < 0 || gx >= b.width || gy >= b.height || depthBuf[t] === Infinity) continue;
      const si = secIndex(sec, gx, gy), q = gy * b.width + gx;
      sunS[t] = sunOf(meteo!.sun!, meteo!.table, si >= 0 ? sec!.face[si]! : b.face[q]!, si >= 0 && sec!.sky ? sec!.sky[si]! : b.sky![q]!, gx, worldYAt(u, P, depthBuf[t]!));
    }
  }
  if (total) {
    // Luces dinámicas (las añadidas en partida): por cuadro, en su radio
    for (const l of state.lights) if (l.baked === false) addDynamicLight(b, l, total, o, sec);
    // Sombras de las entidades: lo que su cuerpo tapa de cada luz (solo las MAX_CASTERS más cercanas al centro)
    if (o.detail !== 'bajo') for (const e of shadowCasters(state, b, o)) castShadow(state, b, e, total, o, sec);
  }
  return { view, total, depth: depthBuf, sun: sunS };
}
// Cada píxel de la vista, de la columna de la imagen que dice from (swaySources), en lo compuesto desde x0 con ancho w
function gather(p: StaticParts, from: Int32Array, x0: number, w: number, vw: number, vh: number): StaticParts {
  const view = new Uint8ClampedArray(vw * vh * 4), depth = new Float32Array(vw * vh), total = p.total ? new Float32Array(vw * vh * 3) : null, sun = p.sun ? new Float32Array(vw * vh) : null;
  for (let t = 0; t < vw * vh; t++) {
    const q = Math.floor(t / vw) * w + from[t]! - x0;
    for (let c = 0; c < 4; c++) view[t * 4 + c] = p.view[q * 4 + c]!;
    depth[t] = p.depth[q]!;
    if (sun) sun[t] = p.sun![q]!;
    if (total) for (let c = 0; c < 3; c++) total[t * 3 + c] = p.total![q * 3 + c]!;
  }
  return { view, total, depth, sun };
}

// El cuadro antes de la luz: el color de cada píxel y la luz que le llega (null sin luces). El compositor de la GPU
// hace lo mismo; la prueba del oráculo compara los dos.
export function frame2DParts(state: RenderState, b: Baked, o: Frame2DOptions): { view: Uint8ClampedArray; total: Float32Array | null; depth: Float32Array; sun: SunField | null } {
  state = withEffectLights(state);
  const { vx, vy, vw, vh, ambient } = o;
  // (con ghost, en sus píxeles entra la segunda superficie: el velo de la de delante va al final, applyGhost)
  const front = o.section || o.sectionLayer ? sectionFor(b, o) : null, sec = sceneLayer(front);
  // El viento: de qué columna de la imagen sale cada píxel. Lo quieto se compone con un margen a los lados y se recoge
  // (lo que flota se mece con el rizado del agua: la baldosa antes que el vaivén)
  const clim = climateTable(b, o), waves = clim && state.water ? waveTile(b, o.weather, clim) : null;
  const from = clim ? swaySources(b, sec, front?.ghost?.on ?? null, clim, vx, vy, vw, vh, waves) : null;
  const sun = clim && o.lights ? sunLook(b, o.weather) : null;
  const cover = clim ? coverLook(b, o.weather) : null;
  let fixed = staticParts(state, b, from ? { ...o, vx: vx - SWAY_FILL, vw: vw + 2 * SWAY_FILL } : o, sec, cover || sun ? { cover, sun, table: clim! } : null);
  if (from) fixed = gather(fixed, from, vx - SWAY_FILL, vw + 2 * SWAY_FILL, vw, vh);
  const { view, depth: depthBuf, total, sun: sunS } = fixed;
  // Las plantas de agua, que se ven a través de ella (donde no las tape una entidad)
  const clear = state.water ? aquaticMask(b, sec, front?.ghost?.on ?? null, from, vx, vy, vw, vh) : null;
  // Las entidades: primero todas las sombras de contacto (en el suelo), después, en cada píxel, la entidad más
  // cercana a la cámara, y esa tapa el escenario si está delante. Es lo mismo que hace la GPU con su z-buffer.
  const sprites = state.entities.map((e) => entitySprite(b, e, o)).filter((d) => onView(d, o));
  // Con detalle bajo, cada entidad toma de una vez la luz del suelo bajo sus pies (antes de las sombras de contacto),
  // en vez de su luz por cara: con una multitud, esa es la que no cabe en la CPU
  const low = o.detail === 'bajo';
  const feetLight = low && total ? sprites.map((d) => {
    const x = Math.min(vw - 1, Math.max(0, d.fx - vx)), y = Math.min(vh - 1, Math.max(0, d.fy - vy)), q = (y * vw + x) * 3;
    return [total[q]!, total[q + 1]!, total[q + 2]!] as const;
  }) : [];
  if (total) for (const d of sprites) contactShadow(d, total, o, sunS);
  // El resalte: el aro con su color y luz propia (después de las sombras de contacto, antes de las entidades)
  const hl = o.highlight ? highlightMask(b, o.highlight) : null;
  if (hl) {
    const [rx, ry, rw, rh] = hl.rect, c = o.highlight!.color;
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
      if (!hl.mask[j * rw + i]) continue;
      const x = rx + i - vx, y = ry + j - vy;
      if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
      const t = y * vw + x;
      view[t * 4] = c[0]; view[t * 4 + 1] = c[1]; view[t * 4 + 2] = c[2]; view[t * 4 + 3] = 255;
      if (total) total.fill(EMISSIVE_LIGHT, t * 3, t * 3 + 3);
      if (clear) clear[t] = 0;
      if (sunS) sunS[t] = 0;
    }
  }
  // La profundidad de cada píxel de entidad se calcula en float32 y se compara por la misma clave que el z-buffer de
  // la GPU (entityDepthKey): así, en un casi empate, las dos rutas eligen la misma entidad
  const entDepth = new Float32Array(vw * vh).fill(Infinity), entKey = new Float32Array(vw * vh).fill(Infinity);
  const entOf = new Int32Array(vw * vh).fill(-1), entPx = new Int32Array(vw * vh);
  const range = entityDepthRange(sprites);
  sprites.forEach((d, k) => {
    const dOff = Math.fround(d.dOff);
    for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) {
      const s = j * EW + i;
      if (!d.img.rgba[s * 4 + 3]) continue;
      const sx = i + d.offX - vx, sy = j + d.offY - vy;
      if (sx < 0 || sy < 0 || sx >= vw || sy >= vh) continue;
      const t = sy * vw + sx, dd = Math.fround(d.img.depth[s]! + dOff), key = entityDepthKey(dd, range);
      if (key < entKey[t]!) { entKey[t] = key; entDepth[t] = dd; entOf[t] = k; entPx[t] = s; }
    }
  });
  const esun = sunS ? sprites.map((d) => sun!.entity * entitySun(b, d, clim!)) : null;
  const etotals = total && !low ? sprites.map((d) => entityLight(state, d, o, b)) : [];
  const xr = o.xray?.color;
  for (let t = 0; t < vw * vh; t++) {
    const k = entOf[t]!;
    if (k < 0) continue;
    if (entDepth[t]! >= depthBuf[t]! - 0.5) {                         // lo que hay delante la tapa
      // Silueta solo si lo de delante está claramente delante (XRAY_MARGIN): el suelo en el que se hunde un pie no cuenta
      if (xr && entDepth[t]! > depthBuf[t]! + XRAY_MARGIN && (((t % vw) + vx + Math.floor(t / vw) + vy) & 1) === 0) {
        if (clear) clear[t] = 0;
        if (sunS) sunS[t] = 0;
        view[t * 4] = xr[0]; view[t * 4 + 1] = xr[1]; view[t * 4 + 2] = xr[2]; view[t * 4 + 3] = 255;
        if (total) total.fill(EMISSIVE_LIGHT, t * 3, t * 3 + 3);
      }
      continue;
    }
    const d = sprites[k]!, s = entPx[t]!;
    if (clear) clear[t] = 0;
    if (sunS) sunS[t] = (d.e.tint && !Number.isNaN(d.img.pickKey?.[s] ?? NaN)) || emissiveMask(d)?.[s] ? 0 : esun![k]!;
    depthBuf[t] = entDepth[t]!;
    view[t * 4] = d.img.rgba[s * 4]!; view[t * 4 + 1] = d.img.rgba[s * 4 + 1]!; view[t * 4 + 2] = d.img.rgba[s * 4 + 2]!; view[t * 4 + 3] = 255;
    const et = etotals[k], fl = feetLight[k];
    const tint = d.e.tint;
    if (tint && !Number.isNaN(d.img.pickKey?.[s] ?? NaN)) {
      // Tinte plano (Entity.tint): el vóxel, de ese color y con luz propia; el contorno (sin vóxel) se queda
      view[t * 4] = Math.round(tint[0] * 255); view[t * 4 + 1] = Math.round(tint[1] * 255); view[t * 4 + 2] = Math.round(tint[2] * 255);
      if (total) total.fill(EMISSIVE_LIGHT, t * 3, t * 3 + 3);
    } else if (total && et) { total[t * 3] = et[s * 3]!; total[t * 3 + 1] = et[s * 3 + 1]!; total[t * 3 + 2] = et[s * 3 + 2]!; }
    else if (total && fl) {
      if (emissiveMask(d)?.[s]) total.fill(EMISSIVE_LIGHT, t * 3, t * 3 + 3);
      else { total[t * 3] = fl[0]; total[t * 3 + 1] = fl[1]; total[t * 3 + 2] = fl[2]; }
    }
  }

  // El agua (tapa lo sumergido), los efectos y las gotas
  const ice = state.water ? iceLook(o.ice) : null;
  state.water?.draw(b, view, depthBuf, total, vx, vy, vw, vh, ambient, o.time, state.lights, o.detail !== 'bajo', sec?.box ?? null, clear || waves || sun || ice ? { clear, waves, sun: sunS ? { look: sun!, table: clim!, amount: sunS } : null, ice } : null);
  if (state.effects) drawEffectsLayer(state.effects, b, view, depthBuf, total, vx, vy, vw, vh, sunS);
  const falling = fallSource(b, o, front);
  if (falling) drawEffects(falling, b, view, depthBuf, total, vx, vy, vw, vh);
  const drop = dropLook(state, ambient);
  // La niebla toma la profundidad de antes de las gotas (en la GPU, las gotas no la escriben): una gota se funde con
  // lo que tiene detrás. Y el velo del ghost, lo mismo
  const depth = drop && (o.fog || front?.ghost) ? depthBuf.slice() : depthBuf;
  const before = drop && sunS ? depthBuf.slice() : null;
  if (drop) state.drops.draw(b, view, depthBuf, total, vx, vy, vw, vh, drop.color, drop.light);
  // (una gota lleva su luz: sin sol. Las gotas escriben la profundidad: donde cambió, hay una)
  if (before) for (let t = 0; t < before.length; t++) if (before[t] !== depthBuf[t]) sunS![t] = 0;
  return { view, total, depth, sun: sunS ? { amount: sunS, color: sun!.color } : null };
}

export const BACKGROUND = [13, 12, 18] as const;

// El color de las gotas (el tono claro del agua) y su luz
export function dropLook(state: RenderState, ambient: readonly [number, number, number]): { color: [number, number, number]; light: [number, number, number] } | null {
  const wr = state.palette.ramps.find((r) => r.name === 'agua');
  return wr ? { color: rgbOf(wr.colors[4] ?? wr.colors[0]!), light: [ambient[0] * 1.7, ambient[1] * 1.7, ambient[2] * 1.8] } : null;
}

// Las entidades que dan sombra de verdad (con su cuerpo) en un cuadro: como mucho MAX_CASTERS. Primero las de
// castsShadow 'always' (el personaje), y el resto de los huecos, las true de pies más cercanos al centro de la vista;
// las demás solo llevan la de contacto. En el orden de la lista de entidades.
export const MAX_CASTERS = 8;
// Una entidad cuyo modelo no tiene vóxeles no tiene cuerpo que dé sombra: se avisa una vez por modelo
const emptyWarned = new WeakSet<object>();
function emptyBody(e: Entity): boolean {
  if (!occupancy(e.model, e.yaw).empty) return false;
  if (!emptyWarned.has(e.model)) { emptyWarned.add(e.model); console.warn(`[voxpix] la entidad ${String(e.id)} tiene un modelo sin vóxeles: no da sombra`); }
  return true;
}

export function shadowCasters(state: RenderState, b: Baked, o: Frame2DOptions): Entity[] {
  const cx = o.vx + o.vw / 2, cy = o.vy + o.vh / 2;
  const cand = state.entities.map((e, i) => {
    const [sx, sy] = b.cam.project(Math.round(e.x) + 0.5, Math.round(e.y), e.z);
    return { e, i, d: (sx - cx) ** 2 + (sy - cy) ** 2 };
  }).filter((c) => c.e.castsShadow && !emptyBody(c.e));
  if (cand.length <= MAX_CASTERS) return cand.map((c) => c.e);
  const rank = (c: typeof cand[number]) => (c.e.castsShadow === 'always' ? 0 : 1);
  return cand.sort((a, c) => rank(a) - rank(c) || a.d - c.d || a.i - c.i).slice(0, MAX_CASTERS).sort((a, c) => a.i - c.i).map((c) => c.e);
}

// Lo que hace falta para pintar una entidad: su render (de la caché), dónde cae su lienzo en la imagen horneada,
// cuánto se suma a su profundidad y su sombra de contacto (centro y radio vertical). Lo comparten la CPU y la GPU.
export interface EntitySprite {
  e: Entity;
  img: Rendered;
  key: string;                   // qué render es (modelo y giro): la GPU lo usa para su atlas
  offX: number; offY: number; dOff: number;
  fx: number; fy: number; sry: number;
  X: number; Y: number; Z: number; bob: number;
  ro: ReturnType<typeof entityRenderOptions>;
}
// Lo de antes más su luz por píxel (null sin luces), calculada en la CPU
export interface EntityDraw extends EntitySprite { etotal: Float32Array | null }

const spriteIds = new WeakMap<object, number>();
let nextSpriteId = 1;

// Una entidad del mundo con la misma cámara que el escenario. Su profundidad se pasa a la del mundo.
export function entitySprite(b: Baked, e: Entity, o: Frame2DOptions): EntitySprite {
  const a = b.options.oblique?.y ?? 1;
  const X = Math.round(e.x), Y = Math.round(e.y), Z = e.z;
  const bob = o.bob ? o.bob(e) : 0;
  // Sombra de contacto bajo los pies (la de las luces la hace castShadow con el cuerpo de verdad)
  const feet = b.cam.project(X + 0.5, Y, Z);
  const fx = Math.floor(feet[0]), fy = Math.floor(feet[1]);
  const sry = Math.max(1.2, 2.5 * a);
  const lo = entityRenderOptions(b, e, o);
  let cache = entityCache.get(e.model);
  if (!cache) entityCache.set(e.model, (cache = new Map()));
  const ck = `${e.yaw}|${lo.oblique.y}|${lo.oblique.z}|${lo.pick}|${lo.outline}|${o.outlineColor ?? ''}`;
  let img = cache.get(ck);
  if (!img) { img = withOutlineDepth(render(e.model, lo)); cache.set(ck, img); }
  let mid = spriteIds.get(e.model);
  if (!mid) spriteIds.set(e.model, (mid = nextSpriteId++));
  cacheTouch(e.model, ck, `${mid}|${ck}`);
  const offX = X - EOX, offY = Math.round(b.options.originY - a * Y - Z) - EOY - bob;
  const dOff = Y * b.cam.fwd[1] + Z * b.cam.fwd[2];
  return { e, img, key: `${mid}|${ck}`, offX, offY, dOff, fx, fy, sry, X, Y, Z, bob, ro: lo };
}

// Para precalentar (Compositor.prewarm): una entidad de paso con ese modelo y giro, en el origen. Sus campos de
// mundo no cuentan para el sprite (solo el modelo, el giro y la proyección).
export const HEADINGS = [0, 45, 90, 135, 180, 225, 270, 315] as const;
export function warmEntity(model: VoxelSource, yaw: number): Entity {
  return { id: -1, modelId: -1, model, x: 0, y: 0, z: 0, yaw, castsShadow: false, rampOffset: 0 };
}

function entityRenderOptions(b: Baked, e: Entity, o: Frame2DOptions) {
  return { width: EW, height: EH, originX: EOX, originY: EOY, pivot: [0.5, 0, 0] as [number, number, number], yaw: e.yaw,
    oblique: b.options.oblique ?? { y: 1, z: 1 }, flat: true, outline: o.outline ?? 'none', ...(o.outlineColor ? { outlineColor: o.outlineColor } : {}), pick: o.lights };
}

// ¿Cae algo de su lienzo (o de su sombra de contacto) en la vista?
// Una entidad sin vóxeles no se pinta (ni su sombra de contacto): no hay nada que ver
export function onView(d: EntitySprite, o: Frame2DOptions): boolean {
  if (occupancy(d.e.model, 0).empty) return false;
  return d.offX + EW > o.vx && d.offX < o.vx + o.vw && d.offY + EH > o.vy && d.offY < o.vy + o.vh + 8;
}

// La luz por píxel de una entidad, iluminada por cara con las fuentes del mundo (en los ejes de su modelo, sin girar)
// Las luces del mundo en los ejes del modelo de una entidad (sin girar), con su índice en state.lights
function entityLocalLights(state: RenderState, d: EntitySprite, o: Frame2DOptions): Array<PointLight3D & { index: number }> {
  const { e, X, Y, Z, bob } = d;
  const c = Math.cos((e.yaw * Math.PI) / 180), sn = Math.sin((e.yaw * Math.PI) / 180);
  return state.lights.map((l, index) => {
    const p = resolveLight(l, o.time);
    const dx = l.x - (X + 0.5), dy = l.y - Y;
    // el cono del foco, girado a los ejes del modelo igual que la posición
    const spot = p.spot && { ...p.spot, dir: [p.spot.dir[0] * c + p.spot.dir[1] * sn, -p.spot.dir[0] * sn + p.spot.dir[1] * c, p.spot.dir[2]] as [number, number, number] };
    return { index, x: dx * c + dy * sn + 0.5, y: -dx * sn + dy * c, z: l.z - bob - Z, radius: p.radius, color: p.color, intensity: p.intensity, spot };
  });
}

// Qué luces alumbran a una entidad, con tope: las N que mejor la alcanzan (menor distancia menos radio; en un empate,
// la primera). Devuelve sus índices en state.lights, o null si no hay tope. La GPU recibe lo mismo como máscara por
// entidad, así las dos rutas eligen igual. `radii`: el radio de cada luz, calculado una vez por cuadro (con una
// multitud, resolver las luces por entidad costaba más que dibujarlas).
export function entityLightPick(state: RenderState, d: EntitySprite, o: Frame2DOptions, radii?: readonly number[]): number[] | null {
  const cap = o.entityLightCap;
  if (cap === undefined) return null;
  const ex = d.X + 0.5, ey = d.Y, ez = d.Z + d.bob;
  const best: number[] = [], score: number[] = [];
  const lights = state.lights;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i]!;
    const dx = l.x - ex, dy = l.y - ey, dz = l.z - ez;
    const m = Math.sqrt(dx * dx + dy * dy + dz * dz) - (radii ? radii[i]! : resolveLight(l, o.time).radius);
    // insertar en orden (son pocas)
    let k = best.length;
    while (k > 0 && score[k - 1]! > m) k--;
    if (k >= cap) continue;
    best.splice(k, 0, i); score.splice(k, 0, m);
    if (best.length > cap) { best.pop(); score.pop(); }
  }
  return best.sort((a, b) => a - b);
}

// El cielo de los pies de una entidad (0..SKY_RAYS): con cielo horneado y cave, el del píxel de sus pies en la imagen
// horneada; si no, SKY_RAYS (todo el cielo: ambient). Lo usan la CPU (entityLight) y la GPU (aSky)
export function entitySky(b: Baked, d: EntitySprite, o: Frame2DOptions): number {
  if (!o.cave || !b.sky) return SKY_RAYS;
  const x = d.fx, y = d.fy;
  return x >= 0 && y >= 0 && x < b.width && y < b.height ? b.sky[y * b.width + x]! : SKY_RAYS;
}
// Su luz ambiente: la de ese nivel (skyAmbient, la tabla que usa también la GPU), o ambient
function entityAmbient(b: Baked | undefined, d: EntitySprite, o: Frame2DOptions): readonly [number, number, number] {
  if (!b || !o.cave || !b.sky) return o.ambient;
  const t = skyAmbient(o.ambient, o.cave), k = entitySky(b, d, o);
  return [t[k * 3]!, t[k * 3 + 1]!, t[k * 3 + 2]!];
}

// Cuánto sol le llega a una entidad (0 sin sol): el cielo del píxel de sus pies y las nubes
export function entitySun(b: Baked, d: EntitySprite, t: ClimateTable): number {
  const inside = d.fx >= 0 && d.fy >= 0 && d.fx < b.width && d.fy < b.height;
  return Math.fround(sunAmount(t, d.X, d.Y, inside && b.sky ? b.sky[d.fy * b.width + d.fx]! : SKY_RAYS));
}

export function entityLight(state: RenderState, d: EntitySprite, o: Frame2DOptions, b?: Baked): Float32Array {
  const pick = entityLightPick(state, d, o);
  const lights: PointLight3D[] = entityLocalLights(state, d, o)
    .filter((l) => Math.hypot(l.x, l.y) < l.radius + 20 && (!pick || pick.includes(l.index)));
  const { e } = d;
  // Las entidades se iluminan como sólidas, en la CPU y en la GPU: los materiales (follaje, vidrio) son del escenario
  const total = lightField3D(e.model, d.img, camera(d.ro), lights, entityAmbient(b, d, o), { floor: false, materials: false });
  // Lo emisivo lleva su propia luz: se ve con su color, sin que la luz del mundo lo oscurezca
  const em = emissiveMask(d);
  if (em) for (let i = 0; i < em.length; i++) if (em[i]) total.fill(EMISSIVE_LIGHT, i * 3, i * 3 + 3);
  return total;
}

// Qué píxeles del render de una entidad son de una rampa emisiva (null si no tiene ninguna). Lo usa también la GPU.
export const EMISSIVE_LIGHT = 1;
// Cuánto más cerca (en profundidad, ~1 por vóxel) tiene que estar lo que tapa a una entidad para pintar su silueta
// (xray): el suelo que tapa un pie hundido un vóxel queda por debajo; una pared, aun pegada, por encima
export const XRAY_MARGIN = 1.5;
const emissiveCache = new WeakMap<Rendered, Uint8Array | null>();
export function emissiveMask(d: EntitySprite): Uint8Array | null {
  const { img } = d, m = d.e.model;
  if (emissiveCache.has(img)) return emissiveCache.get(img)!;
  let mask: Uint8Array | null = null;
  if (img.pickKey && m.palette.ramps.some((r) => r.emissive)) {
    mask = new Uint8Array(img.width * img.height);
    for (let i = 0; i < mask.length; i++) {
      const k = img.pickKey[i]!;
      if (Number.isNaN(k)) continue;
      const [x, y, z] = unkey(k);
      const v = m.get(x, y, z);
      if (v && m.palette.ramps[Math.floor((v - 1) / 16)]?.emissive) mask[i] = 1;
    }
  }
  emissiveCache.set(img, mask);
  return mask;
}

export function entityDraw(state: RenderState, b: Baked, e: Entity, o: Frame2DOptions): EntityDraw {
  const d = entitySprite(b, e, o);
  return { ...d, etotal: o.lights ? entityLight(state, d, o, b) : null };
}

// El contorno exterior se pinta en píxeles vacíos, sin profundidad (Infinity): la prueba de profundidad lo
// descartaría. Toma la de su vecino más cercano a la cámara, así tapa y lo tapan como el borde de la figura.
function withOutlineDepth(img: Rendered): Rendered {
  const { width: W, height: H, rgba, depth } = img;
  const d = depth.slice();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (!rgba[k * 4 + 3] || depth[k] !== Infinity) continue;
    let best = Infinity;
    for (const [di, dj] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      const ni = i + di, nj = j + dj;
      if (ni >= 0 && nj >= 0 && ni < W && nj < H) best = Math.min(best, depth[nj * W + ni]!);
    }
    d[k] = best;
  }
  return { ...img, depth: d };
}

// El z-buffer de las entidades: su profundidad pasada a [0, 1] con el rango de las de este cuadro. La GPU guarda
// exactamente este valor (float32) y la CPU compara por él, así desempatan igual.
export function entityDepthRange(sprites: readonly EntitySprite[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const d of sprites) { const r = spriteDepthRange(d.img); lo = Math.min(lo, r[0] + d.dOff); hi = Math.max(hi, r[1] + d.dOff); }
  if (lo === Infinity) return [0, 1];
  return [Math.fround(lo - 1), Math.fround(1 / Math.max(1e-3, hi - lo + 2))];
}
export function entityDepthKey(depth: number, [base, scale]: [number, number]): number {
  return Math.min(1, Math.max(0, Math.fround(Math.fround(depth - base) * scale)));
}
const depthRanges = new WeakMap<Rendered, [number, number]>();
function spriteDepthRange(img: Rendered): [number, number] {
  let r = depthRanges.get(img);
  if (!r) {
    let lo = Infinity, hi = -Infinity;
    for (const d of img.depth) if (d !== Infinity) { lo = Math.min(lo, d); hi = Math.max(hi, d); }
    r = lo === Infinity ? [0, 0] : [lo, hi];
    depthRanges.set(img, r);
  }
  return r;
}

// Sombra de contacto bajo los pies: oscurece la luz del suelo en una elipse
function contactShadow(d: EntitySprite, total: Float32Array, o: Frame2DOptions, sun: Float32Array | null): void {
  const { vx, vy, vw, vh } = o;
  const { fx, fy, sry } = d;
  for (let y = -Math.ceil(sry); y <= Math.ceil(sry); y++) for (let x = -6; x <= 6; x++) {
    if ((x / 6.5) ** 2 + (y / sry) ** 2 > 1) continue;
    const sx = fx - vx + x, sy = fy - vy + y;
    if (sx < 0 || sy < 0 || sx >= vw || sy >= vh) continue;
    const q = (sy * vw + sx) * 3;
    total[q] = total[q]! * 0.7; total[q + 1] = total[q + 1]! * 0.7; total[q + 2] = total[q + 2]! * 0.72;
    if (sun) sun[sy * vw + sx] = sun[sy * vw + sx]! * 0.7;
  }
}

// ---- luces dinámicas y sombras de entidades (sobre la imagen horneada: cada píxel sabe qué punto del mundo es y
// qué cara se ve)

// La luz por detrás (MaterialProps.backlit) del material que se ve en el píxel idx de la imagen horneada (0 si no
// tiene: un sólido, o una paleta sin materiales especiales)
function backlitKey(b: Baked, mt: MaterialTable | null, k: number): number {
  if (!mt || Number.isNaN(k)) return 0;
  const [x, y, z] = unkey(k);
  return mt.backlit[b.source.get(x, y, z)]!;
}
export function backlitAt(b: Baked, mt: MaterialTable | null, idx: number): number {
  if (!mt) return 0;
  const k = b.pick[idx]!;
  if (Number.isNaN(k)) return 0;
  const [x, y, z] = unkey(k);
  return mt.backlit[b.source.get(x, y, z)]!;
}

// Aportación (color * peso) de una luz en el punto P con normal n, sin sombras. La misma fórmula que el horneado.
function contribution(l: { x: number; y: number; z: number; radius: number; intensity: number; spot: Spot | null }, P: [number, number, number], n: readonly number[], back: number): number {
  const dx = l.x - P[0], dy = l.y - P[1], dz = l.z - P[2];
  const d = Math.hypot(dx, dy, dz);
  if (d >= l.radius) return 0;
  const k = 1 - d / l.radius;
  return k * k * l.intensity * (d < 1e-6 ? 1 : facingOf((n[0]! * dx + n[1]! * dy + n[2]! * dz) / d, back)) * spotFactor(l.spot, -dx, -dy, -dz);
}

// Recuadro de la vista que puede tocar una esfera de radio r alrededor de (x, y, z)
export function screenBox(b: Baked, x: number, y: number, z: number, r: number, o: Frame2DOptions): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const dx of [-r, r]) for (const dy of [-r, r]) for (const zz of [-10, z + r]) {
    const [sx, sy] = b.cam.project(x + dx, y + dy, zz);
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  // Recortada a la vista Y a la imagen horneada: la vista puede salirse de la imagen (en un juego, el Flip en vertical)
  const ix0 = Math.max(o.vx, 0, Math.floor(x0)), iy0 = Math.max(o.vy, 0, Math.floor(y0));
  const ix1 = Math.min(o.vx + o.vw - 1, b.width - 1, Math.ceil(x1)), iy1 = Math.min(o.vy + o.vh - 1, b.height - 1, Math.ceil(y1));
  return ix0 > ix1 || iy0 > iy1 ? null : [ix0, iy0, ix1, iy1];
}

// sec: con un corte al componer, en sus píxeles la luz va con lo que se ve en ellos (la capa); onlySec: solo ahí (las
// luces fijas, que fuera de la capa ya están horneadas); veil: solo en los píxeles con ghost (la luz del velo)
function addDynamicLight(b: Baked, l: WorldLight, total: Float32Array, o: Frame2DOptions, sec: SectionLayer | null = null, onlySec = false, veil = false): void {
  const p = resolveLight(l, o.time);
  const box = screenBox(b, l.x, l.y, l.z, p.radius, o);
  if (!box) return;
  const [x0, y0, x1, y1] = box;
  // Sin asignaciones por píxel (con una multitud llevando luces, esto corre millones de veces): el punto del mundo con
  // la inversa de bake.ts (unprojector, la misma de worldPointAt) y la aportación de contribution en línea, y fuera
  // del radio se descarta antes de la raíz
  const u = unprojector(b);
  const mt = materialsOf(b.source.palette);
  const r = p.radius, r2 = r * r, [cr, cg, cb] = p.color;
  for (let sy = y0; sy <= y1; sy++) {
    const P = rowP(u, sy);
    for (let sx = x0; sx <= x1; sx++) {
      const idx = sy * b.width + sx;
      const si = sec ? secIndex(sec, sx, sy) : -1;
      if (onlySec && (si < 0 || sec!.mask[si] !== 1 || (veil && !sec!.ghost!.on[si]))) continue;
      const f = si >= 0 ? sec!.face[si]! : b.face[idx]!;
      if (f < 0) continue;
      const d = si >= 0 ? sec!.depth[si]! : b.depth[idx]!;
      if (d === Infinity) continue;
      const wy = worldYAt(u, P, d), wz = P - u.a * wy;
      const dx = l.x - sx, dy = l.y - wy, dz = l.z - wz;
      const dd = dx * dx + dy * dy + dz * dz;
      if (dd >= r2) continue;
      // contribution(), en línea
      const dist = Math.hypot(dx, dy, dz), n = DIR_VECTORS[f]!, k = 1 - dist / r;
      const ndl = dist < 1e-6 ? 1 : (n[0] * dx + n[1] * dy + n[2] * dz) / dist;
      const w = k * k * p.intensity * (dist < 1e-6 ? 1 : facingOf(ndl, ndl <= 0 ? (si >= 0 ? backlitKey(b, mt, sec!.pick[si]!) : backlitAt(b, mt, idx)) : 0)) * (p.spot ? spotFactor(p.spot, -dx, -dy, -dz) : 1);
      if (!w) continue;
      const q = ((sy - o.vy) * o.vw + (sx - o.vx)) * 3;
      total[q] = total[q]! + cr * w; total[q + 1] = total[q + 1]! + cg * w; total[q + 2] = total[q + 2]! + cb * w;
    }
  }
}

// El cuerpo de una entidad como conjunto de vóxeles locales (girado al cuarto de vuelta más cercano) y su caja
const occCache = new WeakMap<VoxelSource, Map<number, { set: Set<number>; min: [number, number, number]; max: [number, number, number]; empty: boolean }>>();
// Un modelo sin vóxeles da un cuerpo vacío (empty: su caja no tiene sentido) y no da sombra: shadowCasters lo salta.
// Un giro que no es un número finito cuenta como 0; uno negativo o de más de una vuelta, como su cuarto
export function occupancy(model: VoxelSource, yaw: number) {
  const turns = Number.isFinite(yaw) ? ((Math.round(yaw / 90) % 4) + 4) % 4 : 0;
  let m = occCache.get(model);
  if (!m) occCache.set(model, (m = new Map()));
  let o = m.get(turns);
  if (!o) {
    const c = [1, 0, -1, 0][turns]!, s = [0, 1, 0, -1][turns]!;
    const set = new Set<number>();
    const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const [x, y, z] of model.entries()) {
      const rx = x * c - y * s, ry = x * s + y * c;
      set.add(key(rx, ry, z));
      min[0] = Math.min(min[0], rx); min[1] = Math.min(min[1], ry); min[2] = Math.min(min[2], z);
      max[0] = Math.max(max[0], rx + 1); max[1] = Math.max(max[1], ry + 1); max[2] = Math.max(max[2], z + 1);
    }
    m.set(turns, (o = { set, min, max, empty: set.size === 0 }));
  }
  return o;
}

// Desempate: con entradas enteras, la muestra cae a menudo justo en el borde de un vóxel, y entonces el redondeo
// decide de qué lado (y la GPU, en float32, redondea distinto). Se mide un poco más allá, igual en las dos.
export const TIE = 1 / 1024;

// ¿El segmento de P a la luz L (en coordenadas locales de la entidad) cruza un vóxel de su cuerpo?
function blockedByBody(occ: ReturnType<typeof occupancy>, P: [number, number, number], L: [number, number, number]): boolean {
  // Recorte a la caja (método de las losas)
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = L[i]! - P[i]!;
    if (Math.abs(d) < 1e-9) { if (P[i]! < occ.min[i]! || P[i]! > occ.max[i]!) return false; continue; }
    let a = (occ.min[i]! - P[i]!) / d, b = (occ.max[i]! - P[i]!) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  // Pasos de medio vóxel dentro de la caja
  const len = Math.hypot(L[0] - P[0], L[1] - P[1], L[2] - P[2]) * (t1 - t0);
  const steps = Math.max(1, Math.ceil(len * 2));
  for (let k = 0; k <= steps; k++) {
    const t = t0 + ((t1 - t0) * k) / steps;
    const x = P[0] + (L[0] - P[0]) * t + TIE, y = P[1] + (L[1] - P[1]) * t + TIE, z = P[2] + (L[2] - P[2]) * t + TIE;
    if (occ.set.has(key(Math.floor(x), Math.floor(y), Math.floor(z)))) return true;
  }
  return false;
}

export const SHADOW_REACH = 48;     // hasta dónde se busca sombra alrededor de la entidad (en planta)

function castShadow(state: RenderState, b: Baked, e: Entity, total: Float32Array, o: Frame2DOptions, sec: SectionLayer | null = null, veil = false): void {
  const occ = occupancy(e.model, e.yaw);
  const ex = Math.round(e.x), ey = Math.round(e.y), ez = e.z;
  // Las luces que llegan a la zona de la entidad
  // Las luces que llegan a la zona de la entidad, menos las que lleva ella (su cuerpo no les hace sombra)
  const near = state.lights.filter((l) => l.owner !== e.id && Math.hypot(l.x - ex, l.y - ey) < resolveLight(l, 0).radius + SHADOW_REACH);
  if (!near.length) return;
  const box = screenBox(b, ex, ey, ez, SHADOW_REACH, o);
  if (!box) return;
  const baked = new Map(b.lights.map((bl) => [bl.light.id, bl] as const));
  const mt = materialsOf(b.source.palette);
  const [x0, y0, x1, y1] = box;
  const u = sec ? unprojector(b) : null;
  for (let sy = y0; sy <= y1; sy++) for (let sx = x0; sx <= x1; sx++) {
    const si = sec ? secIndex(sec, sx, sy) : -1;
    // (veil: solo en los píxeles con ghost, la luz del velo)
    if (veil && (si < 0 || sec!.mask[si] !== 1 || !sec!.ghost!.on[si])) continue;
    const f = si >= 0 ? sec!.face[si]! : b.face[sy * b.width + sx]!;
    if (f < 0) continue;
    let P: [number, number, number] | null;
    if (si >= 0) {
      const d = sec!.depth[si]!;
      if (d === Infinity) continue;
      const Pr = rowP(u!, sy), wy = worldYAt(u!, Pr, d);
      P = [sx, wy, Pr - u!.a * wy];                                    // como worldPointAt
    } else P = worldPointAt(b, sx, sy);
    if (!P || Math.abs(P[0] - ex) > SHADOW_REACH || Math.abs(P[1] - ey) > SHADOW_REACH) continue;
    const n = DIR_VECTORS[f]!;
    // En los ejes de la entidad (sus pies en el origen; el cuerpo ya está girado en `occ`)
    const Pl: [number, number, number] = [P[0] + n[0] * 0.05 - ex, P[1] + n[1] * 0.05 - ey, P[2] + n[2] * 0.05 - ez];
    const q = ((sy - o.vy) * o.vw + (sx - o.vx)) * 3;
    for (const l of near) {
      if (!blockedByBody(occ, Pl, [l.x - ex, l.y - ey, l.z - ez])) continue;
      // Quitar lo que esta luz aportaba aquí
      const p = resolveLight(l, o.time);
      let w = 0;
      const bl = si >= 0 && sec!.mask[si] === 1 ? undefined : baked.get(l.id);
      if (bl) {
        const r = bl.rect, lx = sx - r.x, ly = sy - r.y;
        if (lx >= 0 && ly >= 0 && lx < r.w && ly < r.h) w = bl.weight[ly * r.w + lx]! * (p.intensity / bl.intensity);
      } else w = contribution(p, P, n, si >= 0 ? backlitKey(b, mt, sec!.pick[si]!) : backlitAt(b, mt, sy * b.width + sx));
      if (!w) continue;
      total[q] = Math.max(0, total[q]! - p.color[0] * w);
      total[q + 1] = Math.max(0, total[q + 1]! - p.color[1] * w);
      total[q + 2] = Math.max(0, total[q + 2]! - p.color[2] * w);
    }
  }
}
