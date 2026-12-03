// Los shaders del compositor (WebGL2). Cada uno traduce, píxel a píxel, una parte del compositor en CPU, que es el
// oráculo (src/world/frame2d.ts, water.ts, particles.ts y lighting/shade.ts): si cambia allí, cambia aquí, y la
// prueba del oráculo (scripts/oracle) compara los dos.
//
// Todas las texturas de la vista guardan la fila 0 arriba, como los arrays de la CPU: la fila de un fragmento es
// int(gl_FragCoord.y). Solo el último paso, al pintar en el lienzo, da la vuelta.
import { DEEP_FROM, DEEP_TO, DEEP_R, WATER_SHOW } from '../../world/water';
import { CLOUD_DARK, SUN_Q } from '../../world/sunlight';
import { SNOW_COLOR, SNOW_MIX } from '../../world/precipitation';
import { CLEAR_BASE, CLEAR_STEP, CLEAR_MAX, ICE_FAR } from '../../world/waterlook';
import { RIDE_GAIN } from '../../world/waves';
import { MAX_VEIL_HOLES, VEIL_TILE } from '../../world/veil';
import { EW, EH } from '../../world/frame2d';

// (un número de JS como float de GLSL: 1 tiene que ir como 1.0)
const glf = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
export const MAX_LIGHTS = 32;      // luces del mundo por cuadro
export const MAX_BAKED = 32;       // luces fijas horneadas
export const MAX_CASTERS = 8;
const EMISSIVE = '1.0';            // luz de lo emisivo (frame2d.ts: EMISSIVE_LIGHT)
const XRAY_MARGIN = '1.5';         // lo que tiene que tapar para la silueta (frame2d.ts: XRAY_MARGIN)      // entidades con sombra de verdad por cuadro (frame2d.ts: MAX_CASTERS)

// Las luces del mundo de este cuadro, en una textura RGBA32F de 4 x MAX_LIGHTS (en uniforms se pasaría del mínimo
// de vectores que WebGL2 garantiza en un móvil): por fila, posición y radio; color e intensidad con parpadeo;
// capa de pesos horneados (-1 si no), intensidad con parpadeo / horneada, 1 si es dinámica y el coseno del cono de
// dentro; y si es un foco, su dirección y el coseno del cono de fuera (-2 si no es foco).
const LIGHT_TABLE = `uniform sampler2D uLightTab;
vec4 lightPos(int i) { return texelFetch(uLightTab, ivec2(0, i), 0); }
vec4 lightCol(int i) { return texelFetch(uLightTab, ivec2(1, i), 0); }
vec4 lightMeta(int i) { return texelFetch(uLightTab, ivec2(2, i), 0); }
vec4 lightSpot(int i) { return texelFetch(uLightTab, ivec2(3, i), 0); }
// El cono de un foco (spotFactor de src/core/light3d.ts): v va de la luz al punto, dir en los mismos ejes
float spotOf(int i, vec3 v, vec3 dir) {
  vec4 sd = lightSpot(i);
  if (sd.w < -1.5) return 1.0;
  float d = length(v);
  if (d < 1e-6) return 1.0;
  float c = dot(v, dir) / d, ci = lightMeta(i).w;
  if (c <= sd.w) return 0.0;
  if (c >= ci) return 1.0;
  float t = (c - sd.w) / (ci - sd.w);
  return t * t * (3.0 - 2.0 * t);
}
float spot(int i, vec3 v) { return spotOf(i, v, lightSpot(i).xyz); }`;

// La tabla del clima (src/world/climate.ts) y, debajo, la baldosa del agua (waves.ts), en su textura: la de las luces se sube en
// cada cuadro, y con ellas dentro la GPU copiaba entera una textura grande cada vez
export const WAVE_ROW = 64;                  // (climate.ts: CLIMATE_H)
// Y debajo de la baldosa del agua, la tabla del tinte de la paleta (tint.ts, tintTable): un texel por código, 128 por fila
export const TINT_ROW = 128;                 // WAVE_ROW + WAVE_T
export const TINT_ROWS = 8;                  // TINT_CODES / 128
const CLIMATE = `uniform sampler2D uClimTab;
uniform ivec4 uClim;                   // la primera casilla (x, y) y cuántas
uniform vec2 uClimK;
vec4 climateAt(float vx, float vy) {
  ivec2 c = ivec2(int(floor((vx + uClimK.x) / 16.0)), int(floor((vy + uClimK.y + 1.0 / 1024.0) / 32.0))) - uClim.xy;
  c = clamp(c, ivec2(0), uClim.zw - 1);
  return texelFetch(uClimTab, c, 0);
}
// El sol (src/world/sunlight.ts): lo que suma a cada cara, y la sombra de las nubes
uniform bool uSun;
uniform float uSunFace[6];
// Cuánto sol lleva un píxel va en el alfa de su luz: aqua (0 o 1, la planta de agua) + 2 * el sol en 1 / SUN_Q
float sunCode(float s) { return 2.0 * floor(s * ${SUN_Q}.0 + 0.5); }
float sunOfCode(float a) { return floor(a * 0.5) / ${SUN_Q}.0; }
float cloudAt(ivec2 c) { c = clamp(c - uClim.xy, ivec2(0), uClim.zw - 1); return texelFetch(uClimTab, c, 0).a; }
float cloudShade(float vx, float vy) {
  vec2 u = vec2((vx + uClimK.x) / 16.0, (vy + uClimK.y + 1.0 / 1024.0) / 32.0) - 0.5, f = fract(u);
  ivec2 i = ivec2(floor(u));
  float a = cloudAt(i) * (1.0 - f.x) + cloudAt(i + ivec2(1, 0)) * f.x, b = cloudAt(i + ivec2(0, 1)) * (1.0 - f.x) + cloudAt(i + ivec2(1, 1)) * f.x;
  return 1.0 - ${CLOUD_DARK} * (a * (1.0 - f.y) + b * f.y);
}
float sunOn(int face, float sky, float vx, float vy) { return uSunFace[face] * (sky / 5.0 * cloudShade(vx, vy)); }`;

// El corte al componer (frame2d.ts, Frame2DOptions.section / sectionLayer): la capa en su recuadro de la imagen
// horneada, en dos texturas (con 16 unidades de textura y la 15 para subir, no caben más): el color; y profundidad, y
// del mundo, cara (con el código de su luz por detrás, como uFace) y máscara (1 sustituido, 2 borde) + 16 * cielo con el
// corte (enteros pequeños: exactos en un float); y un 8 más en la máscara en los píxeles de dentro de la ventana del
// corte, si la hay (SectionCut.window), y un 4 en los de su borde dibujado, si lo lleva (withBorder). Con ghost
// (SectionCut.ghost), un 128 más en los píxeles con velo: ahí las dos texturas llevan la segunda superficie (lo que entra
// en la escena) y la de delante va en otras dos que solo lee el paso final (FRAG_SHADE)
const SECTION = `uniform bool uSec;
uniform ivec4 uSecRect;                // x, y, w, h en la imagen horneada
uniform int uSecTW;                    // la columna x de la imagen va en la x mod uSecTW de las texturas (un anillo)
uniform sampler2D uSecGeo;
ivec2 secTexel(ivec2 s) { return ivec2(s.x % uSecTW, s.y - uSecRect.y); }
vec4 secGeo(ivec2 s) { return texelFetch(uSecGeo, secTexel(s), 0); }
// La máscara de la capa en el píxel s de la imagen (0 fuera) y su cielo
int secMask(ivec2 s) {
  if (!uSec) return 0;
  ivec2 l = s - uSecRect.xy;
  if (l.x < 0 || l.y < 0 || l.x >= uSecRect.z || l.y >= uSecRect.w) return 0;
  return int(secGeo(s).a) & 3;
}
// ¿El píxel s cae dentro de la ventana del corte? (solo vale con una capa con ventana)
bool secWindow(ivec2 s) {
  if (!uSec) return false;
  ivec2 l = s - uSecRect.xy;
  if (l.x < 0 || l.y < 0 || l.x >= uSecRect.z || l.y >= uSecRect.w) return false;
  return (int(secGeo(s).a) & 8) != 0;
}
// ¿El píxel s es del borde dibujado de la ventana?
bool secBorder(ivec2 s) {
  if (!uSec) return false;
  ivec2 l = s - uSecRect.xy;
  if (l.x < 0 || l.y < 0 || l.x >= uSecRect.z || l.y >= uSecRect.w) return false;
  return (int(secGeo(s).a) & 4) != 0;
}
// ¿El píxel s lleva velo (la capa tiene ahí la segunda superficie)?
bool secGhost(ivec2 s) {
  if (!uSec) return false;
  ivec2 l = s - uSecRect.xy;
  if (l.x < 0 || l.y < 0 || l.x >= uSecRect.z || l.y >= uSecRect.w) return false;
  return (int(secGeo(s).a) & 128) != 0;
}
int secSky(ivec2 s) { return (int(secGeo(s).a) >> 4) & 7; }
// Cuánto se mece lo de la capa en el píxel s (el código de src/world/sway.ts)
int secSway(ivec2 s) { return int(secGeo(s).a) >> 8; }`;

// La luz de un punto del escenario: lo que aporta una luz y si el cuerpo de una entidad la tapa. Lo comparten la escena
// y el velo del paso final (la misma cuenta en los dos). Necesita LIGHT_TABLE, uEntOccMin, uEntOccSize, uOcc y TIE
const LIGHT_FNS = `float facing(float ndl, float back) { return ndl > 0.0 ? 0.35 + 0.65 * ndl : back > 0.0 ? -ndl * back : 0.0; }

float contribution(int i, vec3 P, vec3 n, float back) {
  vec4 lp = lightPos(i);
  vec3 dd = lp.xyz - P;
  float d = length(dd);
  if (d >= lp.w) return 0.0;
  float k = 1.0 - d / lp.w;
  return k * k * lightCol(i).w * (d < 1e-6 ? 1.0 : facing(dot(n, dd) / d, back)) * spot(i, -dd);
}

bool blockedByBody(int e, vec3 P, vec3 L) {
  vec3 mn = vec3(uEntOccMin[e].xyz);
  vec3 mx = mn + vec3(uEntOccSize[e]);
  float t0 = 0.0, t1 = 1.0;
  for (int i = 0; i < 3; i++) {
    float d = L[i] - P[i];
    if (abs(d) < 1e-9) { if (P[i] < mn[i] || P[i] > mx[i]) return false; continue; }
    float a = (mn[i] - P[i]) / d, b = (mx[i] - P[i]) / d;
    if (a > b) { float s = a; a = b; b = s; }
    t0 = max(t0, a); t1 = min(t1, b);
    if (t0 > t1) return false;
  }
  float len = length(L - P) * (t1 - t0);
  int steps = max(1, int(ceil(len * 2.0)));
  ivec3 imn = uEntOccMin[e].xyz, size = uEntOccSize[e];
  for (int k = 0; k <= steps; k++) {
    float t = t0 + (t1 - t0) * float(k) / float(steps);
    ivec3 v = ivec3(floor(P + (L - P) * t + TIE)) - imn;   // el mismo desempate que la CPU (frame2d.ts)
    if (any(lessThan(v, ivec3(0))) || any(greaterThanEqual(v, size))) continue;
    if (texelFetch(uOcc, ivec3(v.x + uEntOccMin[e].w, v.y, v.z), 0).r > 0.0) return true;
  }
  return false;
}`;

const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp isampler2D;
precision highp sampler2DArray;
precision highp sampler3D;
`;

export const VERT_FULLSCREEN = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// ---- 1) La escena: imagen horneada, luz (horneada, dinámica, sombras de entidades) y entidades encima
export const FRAG_SCENE = `${HEADER}
#define MAXL ${MAX_LIGHTS}
#define MAXB ${MAX_BAKED}
#define MAXE ${MAX_CASTERS}
#define REACH 48.0
#define TIE (1.0 / 1024.0)

uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform isampler2D uFace;
${SECTION}
uniform sampler2D uSecColor;
uniform float uBack[16];               // la luz por detrás de cada código de la cara (compositor.ts, backlitCodes)
uniform sampler2D uWorldY;             // la y del mundo de cada píxel (calculada en la CPU en doble precisión)
// El cielo (bake.ts, Baked.sky): cuánto cielo ve cada píxel (0..5) y la luz ambiente de cada nivel (skyAmbient, la
// misma tabla que la CPU)
uniform bool uUseSky;
uniform highp usampler2D uSky;
uniform vec3 uSkyAmb[6];
// El resalte (frame2d.ts, highlightMask): el aro, en su recuadro de la imagen horneada, con su color y luz propia
uniform bool uHl;
uniform sampler2D uHlMask;
uniform ivec4 uHlRect;
uniform vec3 uHlColor;                 // 0..1
uniform bool uXray;                    // la silueta de las entidades tapadas (Frame2DOptions.xray)
uniform vec3 uXrayColor;               // 0..1
uniform sampler2DArray uWeights;
uniform sampler2D uEntColor;             // la capa de entidades (paso de entidades): color, su luz y profundidad
uniform sampler2D uEntLight;
uniform sampler2D uEntDepth;
uniform sampler2D uContact;              // las sombras de contacto: factor que multiplica la luz
uniform sampler3D uOcc;

uniform ivec2 uView;
uniform vec3 uBg;
uniform bool uBgClear;                 // fondo transparente (Frame2DOptions.background = 'transparent'): alfa 0 donde no hay nada
uniform vec3 uAmbient;
uniform bool uLights;
uniform float uA, uOriginY, uF1, uF2;
uniform vec3 uDirs[6];

uniform int uNBaked;
uniform ivec4 uBakedRect[MAXB];        // x, y, w, h
uniform vec3 uBakedColorK[MAXB];       // color * (intensidad con parpadeo / intensidad horneada)

uniform int uNLights;
${LIGHT_TABLE}

uniform int uNEnt;                     // las que dan sombra de verdad (shadowCasters)
uniform ivec4 uEntBox[MAXE];           // recuadro de su sombra (imagen horneada), x0 y0 x1 y1
uniform vec3 uEntPos[MAXE];            // pies redondeados: ex, ey, ez
uniform ivec4 uEntOccMin[MAXE];        // esquina mínima del cuerpo (ejes locales girados), w = x en el atlas
uniform ivec3 uEntOccSize[MAXE];
uniform uint uEntNear[MAXE];           // qué luces llegan a su zona (bit i = luz i)

layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oLight;
layout(location = 2) out vec4 oDepth;

${LIGHT_FNS}

// EL VAIVÉN (src/world/sway.ts, swaySources): de qué píxel de la imagen sale lo quieto de cada píxel de la vista
uniform bool uSway;
// EL TINTE DE LA PALETA (src/world/tint.ts): el código del color que se ve, + 1, va en uFace a partir del bit 20 (en la
// capa del corte, en su cara, a partir del bit 7); la tabla, en la del clima desde la fila TINT_ROW
uniform bool uTint;
// El código del vaivén de un valor de uFace (los bits 7..19; encima va el del tinte)
int swayBits(int fr) { return fr < 0 ? 0 : (fr >> 7) & 8191; }
// Lo que dejan la lluvia y la nieve (src/world/precipitation.ts): nieve en dieciseisavos, y lo que quita lo mojado arriba y a
// los lados; z: 1 si también dentro del corte
uniform bool uCover;
uniform vec4 uCoverP;
uniform int uCoverRow;
uniform float uCoverGap;              // el salto del contorno interior del horneado (CoverLook.gap; 0: sin él)               // la fila de la trama de la nieve en la fila 0 de la imagen (CoverLook.row)
const int SBAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
uniform bool uAquatic;                 // alguna rampa es de planta de agua: su luz lleva un 1 en el alfa (lo lee el agua)
// Lo que flota (código 512, y en 1024 * 0..3 log2 del lado de su trozo) se mece con el rizado del agua de debajo (src/waves.ts, rideLean): la baldosa en la textura del clima
uniform bool uWaves;
uniform ivec2 uWaveK;
${CLIMATE}
#define SWAY_MAX 3
#define SWAY_FILL 5
float rideLean(int vx, float vy, int n) {
  int qx = (vx / n) * n, qy = int(floor((vy + 1.0 / 1024.0) / float(n))) * n;
  ivec2 c = ivec2(qx >> 1, int(floor(float(qy) / 2.0)));
  ivec2 wc = (c + uWaveK) & 63;
  vec4 wv = texelFetch(uClimTab, ivec2(wc.x, wc.y + ${WAVE_ROW}), 0);
  float wind = climateAt(float(c.x * 2 + 1), float(c.y * 2 + 1)).b;
  return ${RIDE_GAIN.toFixed(1)} * (wv.x * wind + wv.z);
}
// Un píxel de la imagen: su código, cuánto se corre, su clase (1 sustituido por el corte, 2 fuera) y su profundidad
void swayAt(ivec2 p, out int code, out int shift, out int cls, out float depth) {
  code = 0; shift = 0; cls = 2; depth = 1e30;
  ivec2 sz = textureSize(uDepth, 0);
  if (p.x < 0 || p.y < 0 || p.x >= sz.x || p.y >= sz.y) return;
  int m = secMask(p);
  float wy = 0.0;
  if (m > 0) { vec4 g = secGeo(p); depth = g.r; wy = g.g; code = secGhost(p) ? 0 : secSway(p); }
  else { depth = texelFetch(uDepth, p, 0).r; int fr = texelFetch(uFace, p, 0).r; code = swayBits(fr); }
  cls = m == 1 ? 1 : 0;
  if (isinf(depth)) { depth = 1e30; return; }
  if ((code & 127) == 0) return;
  if (m == 0) wy = texelFetch(uWorldY, p, 0).r;
  vec4 cl = climateAt(float(p.x), wy);
  float lean = uWaves && (code & 512) != 0 ? rideLean(p.x, wy, 1 << ((code >> 10) & 3)) : (code & 128) != 0 ? cl.g : cl.r;
  shift = clamp(int(floor(float(code & 127) / 32.0 * lean + 0.5)), -SWAY_MAX, SWAY_MAX);
}
ivec2 swaySource(ivec2 s) {
  int hc, hs, hk, c, sh, k;
  float hd, d, bd = 2e30;
  swayAt(s, hc, hs, hk, hd);
  int best = 99;
  if (hs == 0) { best = 0; bd = hd; }
  for (int n = 1; n <= SWAY_MAX; n++) for (int g = 0; g < 2; g++) {
    int e = g == 0 ? n : -n;
    swayAt(s - ivec2(e, 0), c, sh, k, d);
    if (sh == e && k == hk && d < bd) { best = -e; bd = d; }
  }
  if (best == 99) {
    int dir = hs > 0 ? -1 : 1;
    best = 0;
    for (int n = 1; n <= SWAY_FILL; n++) {
      swayAt(s + ivec2(dir * n, 0), c, sh, k, d);
      if (k == hk && (c & 127) == 0 && d > hd - 0.5) { best = dir * n; break; }
    }
  }
  return s + ivec2(best, 0);
}

// ¿Es contorno interior el píxel s, de profundidad d? Como coverLine (precipitation.ts): un vecino de los 4 más cerca que
// d - gap, cada uno con la profundidad que se ve en él (la de la capa del corte si la sustituye)
bool coverLine(ivec2 s, float d) {
  ivec2 sz = textureSize(uDepth, 0);
  float lim = d - uCoverGap;
  ivec2 dirs[4] = ivec2[4](ivec2(0, -1), ivec2(-1, 0), ivec2(1, 0), ivec2(0, 1));
  for (int k = 0; k < 4; k++) {
    ivec2 n = s + dirs[k];
    if (n.x < 0 || n.y < 0 || n.x >= sz.x || n.y >= sz.y) continue;
    float dn = secMask(n) > 0 ? secGeo(n).r : texelFetch(uDepth, n, 0).r;
    if (dn < lim) return true;
  }
  return false;
}

void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  ivec2 home = t + uView;
  ivec2 s = uSway ? swaySource(home) : home;
  // En la capa del corte (sm 1: sustituido, 2: borde) lo que se ve es lo de la capa
  int sm = secMask(s);
  vec4 sg = sm > 0 ? secGeo(s) : vec4(0.0);
  vec4 c = sm > 0 ? texelFetch(uSecColor, secTexel(s), 0) : texelFetch(uColor, s, 0);
  float depth = sm > 0 ? sg.r : texelFetch(uDepth, s, 0).r;
  vec3 col = c.a == 0.0 ? uBg : c.rgb;
  if (uTint && c.a > 0.0 && !isinf(depth)) {
    int tc = sm > 0 ? int(sg.b) >> 7 : texelFetch(uFace, s, 0).r >> 20;
    if (tc > 0) {
      tc -= 1;
      vec4 tt = texelFetch(uClimTab, ivec2(tc & 127, ${TINT_ROW} + (tc >> 7)), 0);
      if (tt.a > 0.0) { vec3 cb = floor(col * 255.0 + 0.5); col = floor((cb * 256.0 + (tt.rgb - cb) * tt.a + 128.0) / 256.0) / 255.0; }
    }
  }
  if (uCover && !isinf(depth) && !(sm == 1 && uCoverP.w < 0.5)) {
    int fc = sm > 0 ? int(sg.b) : texelFetch(uFace, s, 0).r;
    int sk = sm > 0 ? secSky(s) : int(texelFetch(uSky, s, 0).r), ff = fc & 7;
    if (fc >= 0 && ff != 5 && sk > 0) {
      vec3 cb = floor(col * 255.0 + 0.5);
      float wet = (ff == 4 ? uCoverP.y : uCoverP.z) * (float(sk) / 5.0);
      if (wet > 0.0) cb = floor(cb * (1.0 - floor(wet * 256.0 + 0.5) / 256.0) + 0.5);
      int bc = sm > 0 ? secSway(s) : swayBits(fc);                 // (256: de una rampa que no toma nieve)
      if (ff == 4 && uCoverP.x > 0.0 && (bc & 256) == 0 && !(uCoverGap > 0.0 && coverLine(s, depth))) {
        int bx = (s.x + int(uClimK.x)) & 3, by = (uCoverRow - s.y) & 3;
        if (SBAYER[by * 4 + bx] < int(uCoverP.x) - (5 - sk) * 4) cb = floor(cb + (vec3(${SNOW_COLOR.map((v) => v.toFixed(1)).join(', ')}) - cb) * ${SNOW_MIX} + 0.5);
      }
      col = cb / 255.0;
    }
  }
  float cov = c.a == 0.0 ? 0.0 : 1.0;     // si hay algo pintado (con fondo transparente, el alfa del cuadro)
  float aqua = 0.0, sunS = 0.0;
  if (uAquatic) { int cd = sm > 0 ? (secGhost(s) ? 0 : secSway(s)) : swayBits(texelFetch(uFace, s, 0).r); if ((cd & 128) != 0) aqua = 1.0; }
  vec3 total = uAmbient;
  if (uUseSky) {
    ivec2 ssz = textureSize(uSky, 0);
    int k = sm > 0 ? secSky(s) : (s.x >= 0 && s.y >= 0 && s.x < ssz.x && s.y < ssz.y) ? int(texelFetch(uSky, s, 0).r) : 5;
    total = uSkyAmb[k];
  }
  if (uLights) {
    // Un píxel sustituido no lleva luz horneada (era la de otra superficie): las luces fijas van como las dinámicas,
    // sin sombras. El borde guarda la suya (su vóxel es el mismo)
    if (sm != 1) for (int i = 0; i < uNBaked; i++) {
      ivec4 r = uBakedRect[i];
      ivec2 l = s - r.xy;
      if (l.x < 0 || l.y < 0 || l.x >= r.z || l.y >= r.w) continue;
      float w = texelFetch(uWeights, ivec3(l, i), 0).r;
      if (w != 0.0) total += uBakedColorK[i] * w;
    }
    int fr = sm > 0 ? int(sg.b) : texelFetch(uFace, s, 0).r;
    if (fr >= 0) {
      int f = fr & 7;
      float back = uBack[(fr >> 3) & 15];      // luz por detrás de su material (compositor.ts, fillFace)
      // El punto del mundo que se ve aquí (worldPointAt) y su normal
      float Pp = uOriginY - (float(s.y) + 0.5);
      float wy = sm > 0 ? sg.g : texelFetch(uWorldY, s, 0).r;
      vec3 P = vec3(float(s.x), wy, Pp - uA * wy);
      vec3 n = uDirs[f];
      if (uSun) sunS = sunOn(f, float(sm > 0 ? secSky(s) : int(texelFetch(uSky, s, 0).r)), float(s.x), wy);
      for (int i = 0; i < uNLights; i++) {
        if (lightMeta(i).z == 0.0 && !(sm == 1 && lightMeta(i).x >= 0.0)) continue;
        float w = contribution(i, P, n, back);
        if (w != 0.0) total += lightCol(i).rgb * w;
      }
      for (int e = 0; e < uNEnt; e++) {
        if (uEntNear[e] == 0u) continue;
        ivec4 bx = uEntBox[e];
        if (s.x < bx.x || s.y < bx.y || s.x > bx.z || s.y > bx.w) continue;
        vec3 ep = uEntPos[e];
        if (abs(P.x - ep.x) > REACH || abs(P.y - ep.y) > REACH) continue;
        vec3 Pl = P + n * 0.05 - ep;
        for (int i = 0; i < uNLights; i++) {
          if ((uEntNear[e] & (1u << uint(i))) == 0u) continue;
          if (!blockedByBody(e, Pl, lightPos(i).xyz - ep)) continue;
          float w = 0.0;
          int layer = int(lightMeta(i).x);
          if (layer >= 0 && sm != 1) {
            ivec4 r = uBakedRect[layer];
            ivec2 l = s - r.xy;
            if (l.x >= 0 && l.y >= 0 && l.x < r.z && l.y < r.w) w = texelFetch(uWeights, ivec3(l, layer), 0).r * lightMeta(i).y;
          } else w = contribution(i, P, n, back);
          if (w == 0.0) continue;
          total = max(vec3(0.0), total - lightCol(i).rgb * w);
        }
      }
    }
  }
  // Las sombras de contacto, y encima la entidad más cercana si está delante de lo que hay
  if (uLights) { vec3 ct = texelFetch(uContact, t, 0).rgb; total *= ct; sunS *= ct.r; }
  float sunC = sunCode(sunS);
  if (uHl) {
    ivec2 h = home - uHlRect.xy;
    if (h.x >= 0 && h.y >= 0 && h.x < uHlRect.z && h.y < uHlRect.w && texelFetch(uHlMask, h, 0).r > 0.5) { col = uHlColor; total = vec3(${EMISSIVE}); cov = 1.0; aqua = 0.0; sunC = 0.0; }
  }
  float ed = texelFetch(uEntDepth, t, 0).r;
  if (ed < depth - 0.5) {
    depth = ed;
    aqua = 0.0;
    sunC = texelFetch(uEntLight, t, 0).a;
    col = texelFetch(uEntColor, t, 0).rgb;
    cov = 1.0;
    if (uLights) total = texelFetch(uEntLight, t, 0).rgb;
  } else if (uXray && !isinf(ed) && ed > depth + ${XRAY_MARGIN} && ((home.x + home.y) & 1) == 0) {
    // Tapada por el escenario: su silueta, en damero y con luz propia
    col = uXrayColor;
    aqua = 0.0;
    sunC = 0.0;
    total = vec3(${EMISSIVE});
    cov = 1.0;
  }
  oColor = vec4(col, uBgClear ? cov : 1.0);
  oLight = vec4(total, aqua + sunC);
  oDepth = vec4(depth, 0.0, 0.0, 0.0);
}`;

// ---- 2) El agua: superficie, reflejo, brillo, cáusticas y refracción (WaterLayer.draw)
export const FRAG_WATER = `${HEADER}
#define MAXL ${MAX_LIGHTS}
#define CELL 2
#define MARCH 40
#define REFLECT 0.38

uniform sampler2D uSrcColor;
uniform sampler2D uSrcLight;
uniform sampler2D uSrcDepth;
uniform sampler2D uWDepth;          // profundidad del agua por celda
uniform sampler2D uWStatic;         // fondo, sólida, cuenca

uniform bool uHasWater;
uniform bool uLights;
uniform ivec2 uView;
uniform ivec2 uViewSize;
uniform ivec2 uGrid;                // gw, gh
uniform ivec4 uCells;               // gx0, gx1, gy0, gy1
uniform float uA, uOriginY, uF1, uF2, uVy, uVz, uTPerPx, uDPerT;
uniform vec2 uWZ;                   // las alturas con agua posible (WaterLayer.zRange): mínima y máxima
uniform bool uCut;                  // el corte al componer: el agua dentro de la caja (x0, x1, y0, y1), desde uCutZ, no
uniform ivec4 uCutBox;
uniform float uCutZ;
uniform bool uCutWin;               // con ventana: solo en los píxeles de dentro (secWindow)
${SECTION}
// El rizado del viento y la lluvia (src/world/waves.ts): una baldosa en la textura del clima
uniform bool uWaves;
uniform ivec2 uWaveK;
uniform vec3 uAmbient;
uniform vec3 uTones[5];             // 0..255
uniform float uGlow;                // luz mínima de la superficie (agua emisiva)
uniform int uIceT;                  // el hielo (waterlook.ts, iceLook): mix * reach en 1/256 de vóxel (0: sin hielo), su campo de
uniform sampler2D uIceField;        // distancias a la orilla por celda (shoreField, enteros exactos) y sus dos colores (0..255)
uniform vec3 uIceC[2];
uniform int uNLights;
${LIGHT_TABLE}
${CLIMATE}

layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oLight;
layout(location = 2) out vec4 oDepth;

const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);

float jsRound(float x) { return floor(x + 0.5); }
float wDepth(ivec2 g) { return texelFetch(uWDepth, g, 0).r; }
vec4 wStatic(ivec2 g) { return texelFetch(uWStatic, g, 0); }
float sAt(ivec2 g, float own) {
  vec4 st = wStatic(g);
  float d = wDepth(g);
  return (st.g != 0.0 || d <= 0.01) ? own : st.r + d;
}
float srcDepthAt(int x, int y) { return texelFetch(uSrcDepth, ivec2(x, y), 0).r; }

void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec4 sc = texelFetch(uSrcColor, t, 0);
  vec4 sl = texelFetch(uSrcLight, t, 0);
  float sd = srcDepthAt(t.x, t.y);
  oColor = sc; oLight = sl; oDepth = vec4(sd, 0.0, 0.0, 0.0);
  if (!uHasWater) return;
  int px = t.x + uView.x, sy = t.y + uView.y;
  int gx = px / CELL;
  if (gx < uCells.x || gx > uCells.y) return;
  // La celda que pinta este píxel: la de gy más alto que lo cubre y no queda tapada (en la CPU, la última en escribir)
  float yLo = (uOriginY - float(sy) - uWZ.y) / uA, yHi = (uOriginY - float(sy) - uWZ.x) / uA;
  int gyA = max(uCells.z, int(floor(yLo / float(CELL))) - 2), gyB = min(uCells.w, int(ceil(yHi / float(CELL))) + 2);
  int gy = -1;
  float d = 0.0, zs = 0.0, depthHere = 0.0;
  for (int g = gyB; g >= gyA; g--) {
    ivec2 c = ivec2(gx, g);
    vec4 st = wStatic(c);
    float dd = wDepth(c);
    if (st.g != 0.0 || dd < ${glf(WATER_SHOW)}) continue;
    float z = st.r + dd;
    if (uCut && gx * CELL >= uCutBox.x && gx * CELL <= uCutBox.y && g * CELL >= uCutBox.z && g * CELL <= uCutBox.w && z >= uCutZ && (!uCutWin || secWindow(ivec2(px, sy)))) continue;
    float north = float(g * CELL + CELL), south = float(g * CELL);
    int sy0 = int(jsRound(uOriginY - uA * north - z));
    int sy1 = max(sy0 + 1, int(jsRound(uOriginY - uA * south - z)));
    if (sy < sy0 || sy >= sy1) continue;
    float dh = ((north + south) / 2.0) * uF1 + z * uF2;
    if (dh >= sd - 0.3) continue;
    gy = g; d = dd; zs = z; depthHere = dh;
    break;
  }
  if (gy < 0) return;
  ivec2 c = ivec2(gx, gy);
  bool basin = wStatic(c).b != 0.0;
  float sE = gx < uGrid.x - 1 ? sAt(c + ivec2(1, 0), zs) : zs;
  float sW = gx > 0 ? sAt(c - ivec2(1, 0), zs) : zs;
  float sN = gy < uGrid.y - 1 ? sAt(c + ivec2(0, 1), zs) : zs;
  float sS = gy > 0 ? sAt(c - ivec2(0, 1), zs) : zs;
  float sx = (sE - sW) / float(2 * CELL), syl = (sN - sS) / float(2 * CELL);
  if (uWaves && (d >= 0.6 || basin)) {
    ivec2 wc = (c + uWaveK) & 63;
    vec4 wv = texelFetch(uClimTab, ivec2(wc.x, wc.y + ${WAVE_ROW}), 0);
    float wind = climateAt(float(gx * CELL + 1), float(gy * CELL + 1)).b;
    sx += wv.x * wind + wv.z; syl += wv.y * wind + wv.w;
  }
  float lap = (sE + sW + sS + sN - 4.0 * zs) / float(CELL * CELL);
  float nx = -sx, ny = -syl, nz = 1.0, nl = length(vec3(nx, ny, nz));
  float keyL = (nx * -0.5 + ny * 0.5 + nz * 0.7) / nl - 0.7;
  // deepness() de water.ts: la profundidad media de las celdas con agua a DEEP_R o menos, y el tono hondo con trama entre
  // DEEP_FROM y DEEP_TO
  float dsum = 0.0; int dn = 0;
  for (int ddy = -${DEEP_R}; ddy <= ${DEEP_R}; ddy++) for (int ddx = -${DEEP_R}; ddx <= ${DEEP_R}; ddx++) {
    ivec2 cc = c + ivec2(ddx, ddy);
    if (cc.x < 0 || cc.y < 0 || cc.x >= uGrid.x || cc.y >= uGrid.y) continue;
    float dd = wDepth(cc);
    if (wStatic(cc).g != 0.0 || dd < ${glf(WATER_SHOW)}) continue;
    dsum += dd; dn++;
  }
  float deepT = clamp((dsum / float(dn) - ${DEEP_FROM.toFixed(2)}) / ${(DEEP_TO - DEEP_FROM).toFixed(2)}, 0.0, 1.0);
  int tone = (float(BAYER[(px & 3) + ((sy & 3) << 2)]) / 16.0 < deepT ? 2 : 3);
  if (keyL > 0.04) tone += 1; else if (keyL < -0.04) tone -= 1;
  tone = clamp(tone, 0, 4);
  float steep = length(vec2(sx, syl));
  if (steep > 0.45) tone = 4;
  if (d < 0.6 && !basin) tone = 3;
  vec3 tc = uTones[tone];
  float alpha = !basin ? min(0.6, d) : d >= 1.5 ? 1.0 : min(1.0, 0.45 + d * 0.35 + (tone == 4 ? 0.4 : 0.0));
  vec3 lt = max(vec3(uGlow), uAmbient * vec3(1.25, 1.25, 1.3));
  float sunS = uSun && uLights ? uSunFace[4] * cloudShade(float(gx * CELL + 1), float(gy * CELL + 1)) : 0.0;
  vec3 sp3 = vec3(0.0);
  float spec = 0.0;
  float caustic = 1.0 + clamp(-lap * 6.0, -0.6, 2.5);
  if (uLights) for (int i = 0; i < uNLights; i++) {
    vec4 lp = lightPos(i);
    float cx = float(gx * CELL + 1), cy = float(gy * CELL + 1);
    float dx = lp.x - cx, dy = lp.y - cy, dz = lp.z - zs;
    if (dx > lp.w || dx < -lp.w || dy > lp.w || dy < -lp.w) continue;
    float dist = length(vec3(dx, dy, dz));
    if (dist >= lp.w) continue;
    float q = 1.0 - dist / lp.w;
    float kk = q * q * lightCol(i).w * spot(i, -vec3(dx, dy, dz));
    if (kk <= 0.0) continue;
    vec3 L = vec3(dx, dy, dz) / dist;
    float ndl = max(0.0, dot(vec3(nx, ny, nz), L) / nl);
    lt += lightCol(i).rgb * kk * (0.4 + 0.6 * ndl);
    vec3 h = vec3(L.x, L.y + uVy, L.z + uVz);
    float ndh = max(0.0, dot(vec3(nx, ny, nz), h) / (nl * length(h)));
    float sp = pow(ndh, 160.0) * kk * 3.0;
    if (sp > 0.02) { spec += sp; sp3 += lightCol(i).rgb * sp; }
  }
  // El hielo (waterlook.ts, shoreField e isIce): la distancia de la celda a la orilla más cercana (pared, seca o agua que no
  // es de cuenca), del campo, contra mix * reach + 1 con la trama; opaco, sin reflejo, con la luz y el brillo de la superficie
  int bq = BAYER[(px & 3) + ((sy & 3) << 2)];
  int shoreQ = uIceT > 0 && basin ? int(texelFetch(uIceField, c, 0).r) : ${ICE_FAR};
  int iceLim = uIceT - bq * 16 + 256;
  if (shoreQ < ${ICE_FAR} && iceLim > 0 && shoreQ * 65536 < iceLim * iceLim) {
    vec3 ic = spec > 0.35 ? uTones[4] : (bq >= 12 ? uIceC[1] : uIceC[0]);
    oColor = vec4(ic / 255.0, 1.0);
    oDepth = vec4(depthHere, 0.0, 0.0, 0.0);
    if (uLights) oLight = vec4(lt + sp3, sunCode(sunS));
    return;
  }
  int shift = int(clamp(jsRound(sx * 5.0), -2.0, 2.0));
  int vw = uViewSize.x;
  float aBayer = float(BAYER[(px & 3) + ((sy & 3) << 2)]) / 16.0;
  if (aBayer >= alpha) {
    // Se ve el fondo a través del agua: refractado, algo azulado y con las cáusticas
    ivec2 t2 = ivec2(clamp(t.x + shift, 0, vw - 1), t.y);
    vec3 b = texelFetch(uSrcColor, t2, 0).rgb;
    oColor = vec4(b.r * 0.85, b.g * 0.92, min(1.0, b.b * 1.05), 1.0);
    if (uLights) oLight = vec4(uAmbient + (texelFetch(uSrcLight, t2, 0).rgb - uAmbient) * caustic, texelFetch(uSrcLight, t2, 0).a);
    return;
  }
  // Superficie: su color, el reflejo de lo que tiene encima y el brillo de las fuentes
  vec3 cc = tc;
  vec3 ltt = lt + sp3;
  int col = clamp(t.x + shift, 0, vw - 1);
  for (int k = 2; k <= MARCH; k += 2) {
    if (t.y - k < 0) break;
    float sdk = srcDepthAt(col, t.y - k);
    if (!(!isinf(sdk) && sdk < depthHere + float(k) * uTPerPx * uDPerT - 0.5)) continue;
    int k1 = k - 1;
    float prev = srcDepthAt(col, t.y - k1);
    int kk = !isinf(prev) && prev < depthHere + float(k1) * uTPerPx * uDPerT - 0.5 ? k1 : k;
    ivec2 rt = ivec2(col, t.y - kk);
    float m = REFLECT * (tone == 4 ? 0.3 : 1.0);
    cc += (texelFetch(uSrcColor, rt, 0).rgb * 255.0 - cc) * m;
    if (uLights) ltt += (texelFetch(uSrcLight, rt, 0).rgb - ltt) * m;
    break;
  }
  // Lo sumergido que se ve a través del agua (waterlook.ts, seenThrough)
  if (mod(sl.a, 2.0) > 0.5) {
    float down = abs(uA * (sd - depthHere) / (uF1 - uA * uF2));
    float k = floor(min(${CLEAR_MAX}, ${CLEAR_BASE} + ${CLEAR_STEP} * down) * 64.0 + 0.5) / 64.0;
    vec3 under = floor(sc.rgb * 255.0 + 0.5);
    cc = floor(under + (cc - under) * k + 0.5);        // (redondeado aquí, como la CPU: un empate no depende de cómo guarda el byte)
    if (uLights) { ltt = mix(sl.rgb, ltt, k); sunS = mix(sunOfCode(sl.a), sunS, k); }
  }
  if (spec > 0.35) cc = uTones[4];
  oColor = vec4(clamp(cc / 255.0, 0.0, 1.0), 1.0);
  oDepth = vec4(depthHere, 0.0, 0.0, 0.0);
  if (uLights) oLight = vec4(ltt, sunCode(sunS));
}`;

// ---- 3) Las gotas: puntos ya proyectados (x, y de la vista y profundidad); tapadas si hay algo delante
export const VERT_DROPS = `#version 300 es
in vec3 aPos;
uniform vec2 uViewSize;
out float vDepth;
void main() {
  vDepth = aPos.z;
  gl_Position = vec4((aPos.xy + 0.5) / uViewSize * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;

export const FRAG_DROPS = `${HEADER}
uniform sampler2D uDepthNow;
uniform vec3 uDropColor;
uniform vec3 uDropLight;
uniform bool uLights;
in float vDepth;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oLight;
void main() {
  if (vDepth >= texelFetch(uDepthNow, ivec2(gl_FragCoord.xy), 0).r - 0.3) discard;
  oColor = vec4(uDropColor, 1.0);
  oLight = vec4(uDropLight, 0.0);
}`;

// ---- 3b) Los efectos y partículas (src/world/effects.ts, drawEffects): puntos de 1 o 2 píxeles con su color, con la
// misma prueba de profundidad que las gotas y sin escribir profundidad. Dos pasadas: el color de todos (uPass 0) y la
// luz propia de los que la llevan (uPass 1), así en un píxel el color es el del último y la luz, emisiva si alguno lo es
export const VERT_FX = `#version 300 es
in vec3 aPos;          // x, y (píxel de la vista), profundidad
in vec3 aCol;          // 0..255
in vec2 aMisc;         // tamaño, emisiva
uniform vec2 uViewSize;
uniform vec2 uShift;   // lo que se resta a x, y (lo que cae viene en píxeles de la imagen horneada: el origen de la vista)
out float vDepth;
out vec3 vCol;
out float vEm;
void main() {
  vDepth = aPos.z; vCol = aCol / 255.0; vEm = aMisc.y;
  gl_Position = vec4((aPos.xy - uShift + aMisc.x * 0.5) / uViewSize * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = aMisc.x;
}`;

export const FRAG_FX = `${HEADER}
uniform sampler2D uDepthNow;
uniform int uPass;
in float vDepth;
in vec3 vCol;
in float vEm;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oLight;
void main() {
  if (vDepth >= texelFetch(uDepthNow, ivec2(gl_FragCoord.xy), 0).r - 0.3) discard;
  if (uPass == 1 && vEm < 0.5) discard;
  oColor = vec4(vCol, 1.0);
  oLight = vec4(1.0, 1.0, 1.0, 0.0);
}`;

// ---- 4) La luz a pixel art (buildLayers + applyLayers, con steps 8 y brillo suave) y al lienzo
export const FRAG_SHADE = `${HEADER}
#define MAXL ${MAX_LIGHTS}
#define MAXE ${MAX_CASTERS}
#define REACH 48.0
#define TIE (1.0 / 1024.0)
uniform sampler2D uColorTex;
uniform sampler2D uLightTex;
uniform bool uLights;
uniform vec3 uAmbient;
uniform int uMode;                  // 0 cuadro, 1 color sin luz, 2 capa multiply, 3 capa add
// Con cielo: el ambiente de cada píxel según su cielo (la misma tabla que la CPU), en la imagen horneada en t + uView
uniform bool uUseSky;
uniform highp usampler2D uSky;
uniform vec3 uSkyAmb[6];
uniform ivec2 uView;
${SECTION}
// El borde de la ventana del corte: su color tal cual, encima de todo, solo en el cuadro (frame2d.ts: drawSectionBorder)
uniform bool uSecBorder;
uniform vec3 uSecBorderColor;       // 0..1
uniform bool uFlip;
uniform int uHeight;
// La niebla por altura (frame2d.ts: applyFog): z del punto de cada píxel por su profundidad y su fila
uniform bool uFog;
uniform sampler2D uDepthTex;
uniform vec4 uFogP;                 // z0, inv (1e30 sin tramo), fuerza, 0
uniform vec3 uFogColor;             // 0..255
uniform vec4 uUnproj;               // originY, a, f2, den
// El velo de los vóxeles semitransparentes de la sección (frame2d.ts: applyGhost), solo en el cuadro: la superficie de
// delante de los píxeles con velo (secGhost), con la luz de un píxel sustituido de la escena (FRAG_SCENE), su niebla, y
// mezclada con uGhostK sobre lo que quedó, si eso no está delante del vóxel
uniform bool uGhost;
uniform float uGhostK;              // ghostMix(alpha)
uniform sampler2D uGhostColor;
uniform sampler2D uGhostGeo;        // profundidad, y del mundo, cara (con el código de su luz por detrás) y cielo
uniform float uBack[16];
uniform float uA, uOriginY;
uniform vec3 uDirs[6];
uniform int uNLights;
${LIGHT_TABLE}
uniform int uNEnt;
uniform ivec4 uEntBox[MAXE];
uniform vec3 uEntPos[MAXE];
uniform ivec4 uEntOccMin[MAXE];
uniform ivec3 uEntOccSize[MAXE];
uniform uint uEntNear[MAXE];
uniform sampler3D uOcc;
uniform sampler2D uContact;
uniform vec3 uSunCol;
// El velo de carga (veil.ts: applyVeil), solo en el cuadro: cuánto tapa cada baldosa (bilineal entera), la textura de la
// nube (o trama de Bayer), su color y los huecos de las entidades con overVeil (su sprite del atlas)
uniform bool uLoadVeil;
uniform highp usampler2D uVeilAmt;
uniform ivec2 uVeilTiles;
uniform bool uVeilHasTex;
uniform highp usampler2D uVeilTex;
uniform ivec2 uVeilTexSize;
uniform ivec2 uVeilOff;
uniform ivec3 uVeilColor;
uniform int uVeilHoles;
uniform ivec4 uVeilHole[${MAX_VEIL_HOLES}];
uniform highp sampler2DArray uVeilSpr;
// La capa de la interfaz (ui/ui.ts), del tamaño del cuadro, RGBA sin premultiplicar
uniform bool uUi;
uniform highp usampler2D uUiTex;
out vec4 oColor;

${CLIMATE}
${LIGHT_FNS}

const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
const int STEPS = 8;
const float GLOW = 0.4;

float quantize(float v, int steps, float threshold) {
  float top = float(steps - 1);
  return min(top, max(0.0, floor(v * top + threshold))) / top;
}

vec3 foggedAt(ivec2 t, vec3 c, float d) {
  if (isinf(d)) return c;
  float P = uUnproj.x - (float(t.y + uView.y) + 0.5);
  float z = (P - uUnproj.y * P * uUnproj.z / uUnproj.w) + uUnproj.y / uUnproj.w * d;
  if (!(z < uFogP.x)) return c;
  float k = floor(uFogP.z * min(1.0, (uFogP.x - z) * uFogP.y) * 256.0 + 0.5) / 256.0;
  return floor(c + (uFogColor - c) * k + 0.5);
}
vec3 fogged(ivec2 t, vec3 c) {
  if (!uFog) return c;
  return foggedAt(t, c, texelFetch(uDepthTex, t, 0).r);
}

// La luz a pixel art de un píxel: sus capas (mul, add, 0..255) con la luz tot y el ambiente amb
void layersOf(vec3 tot, vec3 amb, float threshold, out vec3 mul, out vec3 add) {
  float lum = 0.3 * tot.r + 0.6 * tot.g + 0.1 * tot.b;
  float soft = quantize(min(1.0, max(0.0, lum - 1.0) * GLOW), STEPS * 2, 0.5);
  float peak = max(max(tot.r, tot.g), max(tot.b, 1e-6));
  for (int ch = 0; ch < 3; ch++) {
    float tt = tot[ch];
    float base = min(1.0, amb[ch]);
    float room = 1.0 - base;
    float lit = room > 0.0 ? quantize(min(1.0, max(0.0, tt - base) / room), STEPS, threshold) * room : 0.0;
    mul[ch] = floor((base + lit) * 255.0 + 0.5);
    add[ch] = floor(soft * min(1.0, tt / peak) * 255.0 + 0.5);
  }
  mul = clamp(mul, 0.0, 255.0); add = clamp(add, 0.0, 255.0);
}

// La luz de la superficie de delante de un píxel con velo: la de un píxel sustituido de la escena (FRAG_SCENE con
// sm == 1): su cielo, las luces fijas como las dinámicas, las sombras de las entidades y las de contacto
vec3 veilLight(ivec2 t, ivec2 s, vec4 gg, out float sunS) {
  sunS = 0.0;
  vec3 total = uUseSky ? uSkyAmb[int(gg.a)] : uAmbient;
  int fr = int(gg.b);
  if (fr >= 0) {
    int f = fr & 7;
    float back = uBack[fr >> 3];
    float Pp = uOriginY - (float(s.y) + 0.5);
    vec3 P = vec3(float(s.x), gg.g, Pp - uA * gg.g);
    vec3 n = uDirs[f];
    if (uSun) sunS = sunOn(f, gg.a, float(s.x), gg.g);
    for (int i = 0; i < uNLights; i++) {
      if (lightMeta(i).z == 0.0 && !(lightMeta(i).x >= 0.0)) continue;
      float w = contribution(i, P, n, back);
      if (w != 0.0) total += lightCol(i).rgb * w;
    }
    for (int e = 0; e < uNEnt; e++) {
      if (uEntNear[e] == 0u) continue;
      ivec4 bx = uEntBox[e];
      if (s.x < bx.x || s.y < bx.y || s.x > bx.z || s.y > bx.w) continue;
      vec3 ep = uEntPos[e];
      if (abs(P.x - ep.x) > REACH || abs(P.y - ep.y) > REACH) continue;
      vec3 Pl = P + n * 0.05 - ep;
      for (int i = 0; i < uNLights; i++) {
        if ((uEntNear[e] & (1u << uint(i))) == 0u) continue;
        if (!blockedByBody(e, Pl, lightPos(i).xyz - ep)) continue;
        float w = contribution(i, P, n, back);
        if (w == 0.0) continue;
        total = max(vec3(0.0), total - lightCol(i).rgb * w);
      }
    }
  }
  vec3 ct = texelFetch(uContact, t, 0).rgb;
  sunS = sunOfCode(sunCode(sunS * ct.r));
  return total * ct;
}

// floor(a / b) para b > 0, exacto: la división en float32 puede quedarse una por debajo en un múltiplo exacto (con una textura
// de 264, 1848 / 264 daba 6,999...: el texel 264, fuera de la textura, con alfa 0), y se corrige con enteros
int floorDiv(int a, int b) {
  int q = int(floor(float(a) / float(b)));
  int r = a - q * b;
  if (r >= b) q++; else if (r < 0) q--;
  return q;
}
int veilAmt(int i, int j) { return int(texelFetch(uVeilAmt, ivec2(clamp(i, 0, uVeilTiles.x - 1), clamp(j, 0, uVeilTiles.y - 1)), 0).r); }
bool loadVeilAt(ivec2 t, out vec3 col) {
  ivec2 s = t + uView;
  const int S = ${2 * VEIL_TILE};
  int px = 2 * s.x + 1 - ${VEIL_TILE}, py = 2 * s.y + 1 - ${VEIL_TILE};
  int i0 = floorDiv(px, S), j0 = floorDiv(py, S);
  int fx = px - S * i0, fy = py - S * j0;
  int sum = veilAmt(i0, j0) * (S - fx) * (S - fy) + veilAmt(i0 + 1, j0) * fx * (S - fy) + veilAmt(i0, j0 + 1) * (S - fx) * fy + veilAmt(i0 + 1, j0 + 1) * fx * fy;
  // (lo de su baldosa, si es más: una tapada es velo hasta su borde; el borde blando, solo hacia fuera)
  int c = max(sum / (S * S), veilAmt(floorDiv(s.x, ${VEIL_TILE}), floorDiv(s.y, ${VEIL_TILE})));
  if (c == 0) return false;
  ivec2 ts = uVeilHasTex ? uVeilTexSize : ivec2(4);
  int u = s.x + uVeilOff.x, v = s.y + uVeilOff.y;
  u -= ts.x * floorDiv(u, ts.x); v -= ts.y * floorDiv(v, ts.y);
  ivec4 tx = uVeilHasTex ? ivec4(texelFetch(uVeilTex, ivec2(u, v), 0)) : ivec4(255, 255, 255, BAYER[v * 4 + u] * 16 + 8);
  if (c <= 255 - tx.a) return false;
  for (int k = 0; k < uVeilHoles; k++) {
    ivec2 ij = t - uVeilHole[k].xy;
    if (ij.x >= 0 && ij.y >= 0 && ij.x < ${EW} && ij.y < ${EH} && texelFetch(uVeilSpr, ivec3(ij, uVeilHole[k].z), 0).a > 0.0) return false;
  }
  col = vec3((tx.rgb * uVeilColor + 127) / 255);
  return true;
}

// El velo (rgb 0..255) sobre lo que quedó (res: rgb 0..255 y alfa 0 o 1)
vec4 veilOver(vec4 res, vec3 lit) {
  if (res.a == 0.0) return vec4(lit, floor(uGhostK * 255.0 + 0.5) / 255.0);
  return vec4(floor(res.rgb + (lit - res.rgb) * uGhostK + 0.5), 1.0);
}

// El color del cuadro en el píxel t (fila 0 arriba), sin la interfaz
vec4 shadeAt(ivec2 t) {
  if (uLoadVeil && uMode == 0) { vec3 vc; if (loadVeilAt(t, vc)) { return vec4(vc / 255.0, 1.0); } }
  if (uSecBorder && uMode == 0 && secBorder(t + uView)) { return vec4(uSecBorderColor, 1.0); }
  vec4 sc4 = texelFetch(uColorTex, t, 0);
  vec3 scene = floor(sc4.rgb * 255.0 + 0.5);
  // Con fondo transparente lo que no tiene nada encima sale con alfa 0 y color 0 (frame2d.ts: clearTransparent)
  bool clear = sc4.a == 0.0;
  if (uMode == 1) { return clear ? vec4(0.0) : vec4(scene / 255.0, 1.0); }
  // El velo: ¿este píxel lo lleva?, la superficie de delante y lo que quedó en él
  ivec2 s = t + uView;
  bool gh = uGhost && secGhost(s);
  vec4 gg = vec4(0.0);
  float dNow = 0.0;
  if (gh) { gg = texelFetch(uGhostGeo, secTexel(s), 0); dNow = texelFetch(uDepthTex, t, 0).r; }
  bool veil = gh && uMode == 0 && dNow >= gg.r - 0.5;
  if (!uLights) {
    if (uMode != 0) { return vec4(fogged(t, scene) / 255.0, 1.0); }
    vec4 res = clear ? vec4(0.0) : vec4(fogged(t, scene), 1.0);
    if (veil) { vec3 fc = floor(texelFetch(uGhostColor, secTexel(s), 0).rgb * 255.0 + 0.5); res = veilOver(res, uFog ? foggedAt(t, fc, gg.r) : fc); }
    return vec4(res.rgb / 255.0, res.a);
  }
  vec4 tot4 = texelFetch(uLightTex, t, 0);
  vec3 tot = tot4.rgb, sunV = uSun ? uSunCol * sunOfCode(tot4.a) : vec3(0.0);
  float threshold = (float(BAYER[(t.y & 3) * 4 + (t.x & 3)]) + 0.5) / 16.0;
  vec3 amb = uAmbient;
  if (uUseSky) {
    ivec2 ssz = textureSize(uSky, 0);
    // (lo que quedó delante de un vóxel con velo lleva el cielo de la superficie de delante, como sin ghost)
    amb = uSkyAmb[secMask(s) > 0 ? (gh && dNow < gg.r - 0.5 ? int(gg.a) : secSky(s)) : (s.x >= 0 && s.y >= 0 && s.x < ssz.x && s.y < ssz.y) ? int(texelFetch(uSky, s, 0).r) : 5];
  }
  vec3 mul, add;
  layersOf(tot + sunV, amb + sunV, threshold, mul, add);
  if (uMode == 2) { return vec4(mul / 255.0, 1.0); }
  if (uMode == 3) { return vec4(add / 255.0, 1.0); }
  vec4 res = clear ? vec4(0.0) : vec4(fogged(t, clamp(roundEven(scene * mul / 255.0 + add), 0.0, 255.0)), 1.0);
  if (veil) {
    vec3 fc = floor(texelFetch(uGhostColor, secTexel(s), 0).rgb * 255.0 + 0.5), fm, fa;
    float vs;
    vec3 vl = veilLight(t, s, gg, vs), va = uUseSky ? uSkyAmb[int(gg.a)] : uAmbient, vv = uSunCol * vs;
    layersOf(vl + vv, va + vv, threshold, fm, fa);
    vec3 lit = clamp(roundEven(fc * fm / 255.0 + fa), 0.0, 255.0);
    res = veilOver(res, uFog ? foggedAt(t, lit, gg.r) : lit);
  }
  return vec4(res.rgb / 255.0, res.a);
}

// La interfaz (ui/ui.ts: applyUi), encima de todo, solo en el cuadro: la misma mezcla entera que la CPU
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  if (uFlip) t.y = uHeight - 1 - t.y;
  vec4 c = shadeAt(t);
  if (uUi && uMode == 0) {
    uvec4 u = texelFetch(uUiTex, t, 0);
    if (u.a == 255u) c = vec4(vec3(u.rgb) / 255.0, 1.0);
    else if (u.a > 0u) {
      int a = int(u.a);
      ivec3 d = ivec3(floor(c.rgb * 255.0 + 0.5));
      ivec3 o = (ivec3(u.rgb) * a + d * (255 - a) + 127) / 255;
      c = vec4(vec3(o) / 255.0, max(c.a, float(a) / 255.0));
    }
  }
  oColor = c;
}`;


// ---- 0) Las entidades: un quad por entidad (instanciado) con su sprite del atlas, su luz por cara y el z-buffer de
// la GPU (gana la más cercana; en un empate, la primera). Su luz es la de lightField3D (src/core/light3d.ts): por
// cara de vóxel, con el rayo contra su propio cuerpo, en los ejes de su modelo sin girar.
export const VERT_ENTITY = `#version 300 es
in vec2 aCorner;                     // 0..1
in vec4 aPlace;                      // x, y del lienzo en la vista, capa del atlas, dOff
in vec4 aPos;                        // pies + 0.5 en x, y, z + bote, giro (radianes)
in vec4 aOcc;                        // x en el atlas de cuerpos, mínimo del cuerpo (x, y, z)
in vec4 aOccSize;                    // tamaño del cuerpo, w = 1 si lleva luz
in vec2 aMask;                       // qué luces la alumbran (bits 0-15 y 16-31), con tope de luces por entidad
in vec4 aTint;                       // tinte plano (r, g, b) y w = 1 si lo lleva (Entity.tint)
in float aSky;                       // el cielo de sus pies (0..5; frame2d.ts, entitySky)
in float aSun;                       // cuánto sol le llega (frame2d.ts, entitySun)
flat out float vSun;
uniform vec2 uViewSize;
uniform vec2 uCell;
flat out float vSky;
flat out vec4 vPlace;
flat out vec4 vPos;
flat out vec4 vOcc;
flat out vec4 vOccSize;
flat out uint vMask;
flat out vec4 vTint;
void main() {
  vPlace = aPlace; vPos = aPos; vOcc = aOcc; vOccSize = aOccSize; vTint = aTint; vSky = aSky; vSun = aSun;
  vMask = uint(aMask.x) | (uint(aMask.y) << 16u);
  vec2 p = aPlace.xy + aCorner * uCell;
  gl_Position = vec4(p / uViewSize * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG_ENTITY = `${HEADER}
#define MAXL ${MAX_LIGHTS}
precision highp usampler2DArray;
uniform sampler2DArray uSprColor;
uniform sampler2DArray uSprDepth;
uniform usampler2DArray uSprVox;       // vóxel (x, y, z + 128) y cara (255 = ninguna) de cada píxel
uniform sampler3D uBody;               // los cuerpos (sin girar), uno detrás de otro en x
uniform bool uLights;
uniform vec3 uAmbient;
uniform bool uUseSky;                  // con cielo: el ambiente de la entidad es el de sus pies (la tabla de la escena)
uniform vec3 uSkyAmb[6];
uniform vec3 uDirs[6];
uniform int uNLights;
uniform vec2 uDepthRange;              // profundidad mínima de este cuadro y 1 / su rango (para el z-buffer)
${LIGHT_TABLE}
flat in vec4 vPlace;
flat in vec4 vPos;
flat in vec4 vOcc;
flat in vec4 vOccSize;
flat in uint vMask;
flat in vec4 vTint;
flat in float vSky;
flat in float vSun;
uniform float uSunEnt;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oLight;
layout(location = 2) out vec4 oDepth;

float facing(float ndl) { return ndl > 0.0 ? 0.35 + 0.65 * ndl : 0.0; }

bool filled(ivec3 c) {
  ivec3 v = c - ivec3(vOcc.yzw);
  if (any(lessThan(v, ivec3(0))) || any(greaterThanEqual(v, ivec3(vOccSize.xyz)))) return false;
  return texelFetch(uBody, ivec3(v.x + int(vOcc.x), v.y, v.z), 0).r > 0.0;
}

// ¿Hay un vóxel del cuerpo entre p (en el aire) y la luz? Amanatides-Woo como en light3d.ts, recortado a la caja del
// cuerpo (fuera de ella no hay nada que tape)
bool occluded(vec3 p0, vec3 l0) {
  vec3 p = p0 + vec3(1.0, 2.0, 3.0) / 1024.0;   // RAY_NUDGE de light3d.ts
  vec3 l = l0 + vec3(3.0, 1.0, 2.0) / 1024.0;   // LIGHT_NUDGE
  vec3 d = l - p;
  vec3 mn = vOcc.yzw, mx = vOcc.yzw + vOccSize.xyz;
  float tExit = 1.0;
  for (int i = 0; i < 3; i++) {
    if (abs(d[i]) < 1e-9) { if (p[i] < mn[i] || p[i] > mx[i]) return false; continue; }
    float a = (mn[i] - p[i]) / d[i], b = (mx[i] - p[i]) / d[i];
    tExit = min(tExit, max(a, b));
  }
  ivec3 c = ivec3(floor(p)), tc = ivec3(floor(l));
  ivec3 st = ivec3(sign(d));
  vec3 dd = vec3(st.x != 0 ? abs(1.0 / d.x) : 1e30, st.y != 0 ? abs(1.0 / d.y) : 1e30, st.z != 0 ? abs(1.0 / d.z) : 1e30);
  vec3 m = vec3(
    st.x != 0 ? (st.x > 0 ? float(c.x) + 1.0 - p.x : p.x - float(c.x)) * dd.x : 1e30,
    st.y != 0 ? (st.y > 0 ? float(c.y) + 1.0 - p.y : p.y - float(c.y)) * dd.y : 1e30,
    st.z != 0 ? (st.z > 0 ? float(c.z) + 1.0 - p.z : p.z - float(c.z)) * dd.z : 1e30);
  for (int i = 0; i < 160; i++) {
    if (c == tc) return false;
    if (min(m.x, min(m.y, m.z)) > tExit) return false;
    if (m.x <= m.y && m.x <= m.z) { if (m.x > 1.0) return false; c.x += st.x; m.x += dd.x; }
    else if (m.y <= m.z) { if (m.y > 1.0) return false; c.y += st.y; m.y += dd.y; }
    else { if (m.z > 1.0) return false; c.z += st.z; m.z += dd.z; }
    if (c == tc) return false;
    if (filled(c)) return true;
  }
  return false;
}

void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy) - ivec2(vPlace.xy);
  int layer = int(vPlace.z);
  vec4 c = texelFetch(uSprColor, ivec3(ij, layer), 0);
  if (c.a == 0.0) discard;
  float depth = texelFetch(uSprDepth, ivec3(ij, layer), 0).r + vPlace.w;
  gl_FragDepth = clamp((depth - uDepthRange.x) * uDepthRange.y, 0.0, 1.0);
  vec3 total = uUseSky ? uSkyAmb[int(vSky + 0.5)] : uAmbient;
  float sunC = uLights ? 2.0 * floor(uSunEnt * vSun * ${SUN_Q}.0 + 0.5) : 0.0;
  uvec4 vx = texelFetch(uSprVox, ivec3(ij, layer), 0);
  if (vTint.w > 0.5 && vx.a != 255u) { c.rgb = vTint.rgb; total = vec3(${EMISSIVE}); sunC = 0.0; }   // tinte plano (Entity.tint)
  else if (vx.a != 255u && (vx.a & 128u) != 0u) { total = vec3(${EMISSIVE}); sunC = 0.0; }    // emisivo: su propia luz (frame2d.ts)
  else if (uLights && vOccSize.w != 0.0 && vx.a != 255u) {
    vec3 v = vec3(vx.rgb) - 128.0;
    vec3 n = uDirs[int(vx.a & 127u)];
    vec3 p = v + 0.5 + n * 0.5, start = v + 0.5 + n;
    float cs = cos(vPos.w), sn = sin(vPos.w);
    for (int i = 0; i < uNLights; i++) {
      if ((vMask & (1u << uint(i))) == 0u) continue;                 // fuera del tope de luces de esta entidad
      vec4 lp = lightPos(i), lc = lightCol(i);
      float dx = lp.x - vPos.x, dy = lp.y - vPos.y;
      vec3 l = vec3(dx * cs + dy * sn + 0.5, -dx * sn + dy * cs, lp.z - vPos.z);
      if (length(l.xy) >= lp.w + 20.0) continue;
      vec3 w = l - p;
      float d = length(w);
      if (d >= lp.w || lc.w <= 0.0) continue;
      float f = d < 1e-6 ? 1.0 : facing(dot(n, w) / d);
      if (f <= 0.0) continue;
      float k = 1.0 - d / lp.w;
      vec3 sd = lightSpot(i).xyz;                                     // el cono, girado a los ejes del modelo
      float att = k * k * lc.w * f * spotOf(i, p - l, vec3(sd.x * cs + sd.y * sn, -sd.x * sn + sd.y * cs, sd.z));
      if (att < 0.002) continue;
      if (occluded(start, l)) continue;
      total += lc.rgb * att;
    }
  }
  oColor = vec4(c.rgb, 1.0);
  oLight = vec4(total, sunC);
  oDepth = vec4(depth, 0.0, 0.0, 0.0);
}`;

// ---- 0b) Las sombras de contacto: una elipse bajo los pies de cada entidad que multiplica la luz del suelo
export const VERT_CONTACT = `#version 300 es
in vec2 aCorner;
in vec3 aFeet;                       // pies en la vista (x, y) y radio vertical
uniform vec2 uViewSize;
flat out vec3 vFeet;
void main() {
  vFeet = aFeet;
  float cy = ceil(aFeet.z);
  vec2 p = aFeet.xy + vec2(-6.0, -cy) + aCorner * vec2(13.0, 2.0 * cy + 1.0);
  gl_Position = vec4(p / uViewSize * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG_CONTACT = `${HEADER}
flat in vec3 vFeet;
out vec4 oFactor;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy) - ivec2(vFeet.xy);
  float ex = float(q.x) / 6.5, ey = float(q.y) / vFeet.z;
  if (ex * ex + ey * ey > 1.0) discard;
  oFactor = vec4(0.7, 0.7, 0.72, 1.0);
}`;

// ---- La ventana viva: correr una textura de un canal float de la imagen horneada (profundidad, y del mundo) dentro de la
// GPU (bake.ts, shiftBaked): el píxel nuevo es el viejo en p + uOff, menos uDelta (lo de fuera, uEmpty)
export const FRAG_SHIFT = `${HEADER}
uniform sampler2D uSrc;
uniform ivec2 uOff;
uniform ivec2 uSize;
uniform float uDelta;
uniform float uEmpty;
out vec4 oVal;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) + uOff;
  if (p.x < 0 || p.y < 0 || p.x >= uSize.x || p.y >= uSize.y) { oVal = vec4(uEmpty); return; }
  float v = texelFetch(uSrc, p, 0).r;
  oVal = vec4(isinf(v) ? v : v - uDelta);
}`;

