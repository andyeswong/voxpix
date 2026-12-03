// La entrada de la interfaz desde el DOM: el ratón y el toque (pointer events) en píxeles del cuadro, teniendo en cuenta el
// tamaño CSS del lienzo y, con object-fit: contain, las bandas; y las teclas. frame() da la entrada de este cuadro (lo que
// bajó y subió y las teclas desde el anterior) y la deja lista para el siguiente.
import type { UiInput } from './ui';

export interface UiInputSource { frame(): UiInput; detach(): void }

export function attachInput(canvas: HTMLCanvasElement, size: () => readonly [number, number], keyTarget: EventTarget = window): UiInputSource {
  const st: UiInput & { keys: string[] } = { x: -1, y: -1, down: false, pressed: false, released: false, keys: [], shift: false };
  // (las teclas del cuadro que se da y las que llegan para el siguiente: dos arrays que se turnan)
  let next: string[] = [], pressed = false, released = false;
  const toFrame = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), [vw, vh] = size();
    const k = Math.min(r.width / vw, r.height / vh), ox = (r.width - vw * k) / 2, oy = (r.height - vh * k) / 2;
    st.x = Math.floor((e.clientX - r.left - ox) / k); st.y = Math.floor((e.clientY - r.top - oy) / k);
  };
  const down = (e: PointerEvent) => { toFrame(e); st.down = true; pressed = true; canvas.setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent) => toFrame(e);
  const up = (e: PointerEvent) => { toFrame(e); st.down = false; released = true; };
  const leave = (e: PointerEvent) => { if (e.pointerType !== 'mouse') { st.x = -1; st.y = -1; } };
  const key = (e: Event) => { const k = e as KeyboardEvent; next.push(k.key); st.shift = k.shiftKey; if (k.key === 'Tab') k.preventDefault(); };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', leave);
  keyTarget.addEventListener('keydown', key);
  return {
    frame() {
      st.pressed = pressed; st.released = released; pressed = false; released = false;
      const k = st.keys; st.keys = next; next = k; next.length = 0;
      return st;
    },
    detach() {
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', leave); keyTarget.removeEventListener('keydown', key);
    },
  };
}
