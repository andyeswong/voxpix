// EJEMPLO DE INTERFAZ (documentación viva de src/ui): un panel con pestañas, botones, texto cortado por palabras, una barra,
// casillas con imagen y cuenta, un marco de 9-slice hecho aquí y un tooltip; colocado con anclas, a la escala entera que
// quepa, en apaisado y en vertical. sampleUi se llama entre ui.begin y ui.end de cada cuadro; su estado es el del ejemplo.
import type { UiImage } from '../ui/png';
import type { Ui, Nine, ButtonStyle } from '../ui/ui';
import { anchor } from '../ui/ui';
import { smallFont } from '../ui/font';

export interface SampleState { tab: number; count: number; life: number; sound: boolean; picked: number }
export const sampleState = (): SampleState => ({ tab: 0, count: 3, life: 7, sound: true, picked: -1 });

// Una imagen de pixel art hecha con una función (x, y) -> color o null
function pixelImage(w: number, h: number, fn: (x: number, y: number) => readonly [number, number, number] | null): UiImage {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); if (c) rgba.set([c[0], c[1], c[2], 255], (y * w + x) * 4); }
  return { w, h, rgba };
}
// Un marco de 9 x 9 con esquinas de 3: borde claro, sombra y fondo
const frameImage = pixelImage(9, 9, (x, y) => {
  const edge = x === 0 || y === 0 || x === 8 || y === 8;
  if (edge) return (x === 0 || x === 8) && (y === 0 || y === 8) ? null : [176, 150, 98];
  if (x === 1 || y === 1) return [96, 80, 54];
  if (x === 7 || y === 7) return [34, 28, 22];
  return [52, 44, 34];
});
const FRAME: Nine = { image: frameImage, l: 3, t: 3, r: 3, b: 3 };
// Tres iconos de 10 x 10
const ICONS: UiImage[] = [
  pixelImage(10, 10, (x, y) => ((x - 4.5) ** 2 + (y - 4.5) ** 2 < 16 ? (x + y < 7 ? [255, 120, 120] : [200, 40, 50]) : null)),
  pixelImage(10, 10, (x, y) => (Math.abs(x - 4.5) + Math.abs(y - 4.5) < 5 ? (y < 4 ? [160, 230, 255] : [60, 140, 220]) : null)),
  pixelImage(10, 10, (x, y) => (x > 1 && x < 8 && y > 0 && y < 9 ? (x === 2 || y === 1 ? [240, 220, 140] : [190, 150, 60]) : null)),
];

// La interfaz del ejemplo, en el área de `ui` (tras begin)
export function sampleUi(ui: Ui, s: SampleState): void {
  const A = ui.area, portrait = A.h > A.w;
  // La barra de vida, arriba a la izquierda, y una línea de estado arriba a la derecha (texto pequeño con contorno)
  const bar = anchor(A, 'top-left', 60, 6, 4);
  ui.bar(bar.x, bar.y, bar.w, bar.h, s.life, 10);
  const st = `vida ${s.life}/10`;
  ui.text(st, bar.x + bar.w + 3, bar.y - 1, { font: smallFont(), outline: [0, 0, 0] });
  // El panel: abajo en vertical, a la derecha en apaisado
  const pw = portrait ? Math.min(A.w - 8, 150) : Math.min(150, A.w - 8), ph = portrait ? Math.min(A.h - 24, 120) : Math.min(A.h - 24, 120);
  const P = anchor(A, portrait ? 'bottom' : 'right', pw, ph, 4);
  ui.panel(P.x, P.y, P.w, P.h, { nine: FRAME });
  s.tab = ui.tabs('pest', P.x + 4, P.y + 4, 12, ['Objetos', 'Taller', 'Notas'], s.tab);
  const cx = P.x + 6, cy = P.y + 20, cw = P.w - 12;
  ui.clip(P.x + 3, P.y + 18, P.w - 6, P.h - 21);
  if (s.tab === 0) {
    // Casillas con imagen y cuenta; la elegida, seleccionada
    for (let i = 0; i < 6; i++) {
      const x = cx + (i % 3) * 20, y = cy + Math.floor(i / 3) * 20;
      const r = ui.slot(`c${i}`, x, y, 18, 18, ICONS[i % 3]!, i === 0 ? s.count : i === 2 ? 12 : 1, undefined, { selected: s.picked === i });
      if (r.clicked) s.picked = s.picked === i ? -1 : i;
      if (r.hover) ui.tooltip(['Una manzana', 'Un cristal', 'Una carta'][i % 3]!);
    }
    if (ui.button('mas', cx + 64, cy, cw - 64, 14, undefined, '+1').clicked) s.count++;
    if (ui.button('menos', cx + 64, cy + 18, cw - 64, 14, undefined, '-1', { disabled: s.count <= 0 }).clicked) s.count--;
  } else if (s.tab === 1) {
    ui.text('Elige una receta y pulsa el botón. ¿Hay sitio? ¡Seguro que sí!', cx, cy, { width: cw });
    const hacer = ui.button('hacer', cx, cy + 40, 50, 14, undefined, 'Hacer');
    if (hacer.clicked) s.life = Math.max(0, s.life - 1);
    if (hacer.hover) ui.tooltip('Cuesta una vida');
    if (ui.button('curar', cx + 54, cy + 40, 50, 14, undefined, 'Curar').clicked) s.life = Math.min(10, s.life + 1);
  } else {
    ui.text('Notas: el texto se corta por palabras y respeta los saltos.\nAcentos: áéíóú ñ ü ÁÉÍÓÚ Ñ Ü', cx, cy, { width: cw });
    const snd: ButtonStyle = { ...ui.theme.button };
    const son = ui.button('sonido', cx, cy + 50, 70, 14, snd, s.sound ? 'Sonido: sí' : 'Sonido: no', { selected: s.sound });
    if (son.clicked) s.sound = !s.sound;
    if (son.hover) ui.tooltip('Enciende o apaga el sonido');
  }
  ui.unclip();
}
