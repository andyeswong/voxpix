// El velo de carga (src/world/veil.ts): qué falta de la imagen (sin generar o sin hornear), por trozo de vóxeles y por
// baldosa; el velo que lo tapa y se abre por cuadros; y cómo se pinta en la CPU (la GPU, en el oráculo: "velo de carga").
// La prueba de fondo: andando con la ventana viva, en ningún cuadro hay un píxel de la imagen distinto del de una ventana
// hecha de nuevo ahí (qué vóxel y qué cara se ve) que no esté bajo una baldosa tapada
import { describe, it, expect } from 'vitest';
import { material, Model, unkey, type Palette } from '../src/core';
import type { RegionSpec } from '../src/world/regiongen';
import { FrameBudget } from '../src/view/budget';
import { LiveWindow, type Trozo } from '../src/world/live';

const B = 8, ids = ['piedra', 'tierra', 'hierba', 'agua', 'arena', 'carbon', 'tronco', 'hojas', 'flor'];
const pal: Palette = { ramps: ids.map((name, i) => ({ name, colors: [`#${(30 + i * 20).toString(16)}2020`, `#${(40 + i * 20).toString(16)}3030`] })) };
const cube = (r: number): Array<[number, number, number, number]> => { const o: Array<[number, number, number, number]> = []; for (let z = 0; z < B; z++) for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) o.push([x, y, z, material(r, (x + y + z) % 2)]); return o; };
const set = BlockSet.fromJSON({ format: 'voxpix-set', version: 1, name: 't', size: B, palette: pal, blocks: ids.map((id, i) => ({ id, voxels: id === 'flor' ? [[3, 3, 0, material(i, 0)], [3, 3, 1, material(i, 1)]] : cube(i), ...(id === 'hierba' ? { props: { covered: 'tierra' } } : {}) })) } as unknown as VoxsetFile);
const T = (id: string) => set.index(id);
const leaves: Array<[number, number, number, number]> = [];
for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) leaves.push([dx, dy, 4, T('hojas')]);
const H = 8;
const SPEC: RegionSpec = {
  seed: 5, width: 48, depth: 48, height: H,
  surface: { base: 4, amplitude: 2, scale: 6 },
  strata: [{ material: T('hierba'), depth: 1 }, { material: T('tierra'), depth: 1 }, { material: T('piedra') }],
  seaLevel: 3, water: T('agua'), shore: { material: T('arena') },
  veins: [{ material: T('carbon'), in: [T('piedra')], z: [0, 3], density: 0.1, size: [2, 4] }],
  caves: { count: 6, z: [1, 3], length: [8, 16], radius: [1, 1.5] },
  scatter: [
    { on: [T('hierba')], density: 0.05, spacing: 3, structure: [[0, 0, 1, T('tronco')], [0, 0, 2, T('tronco')], [0, 0, 3, T('tronco')], ...leaves] },
    { on: [T('hierba')], density: 0.1, structure: [[0, 0, 1, T('flor')]] },
  ],
};
const TB = 4, TV = TB * B;                       // un trozo: 4 x 4 bloques = 32 x 32 vóxeles (2 x 2 trozos de vóxeles)
import { BlockSet, type VoxsetFile } from '../src/world/blocks';
import { rebakeChangedJobs, type Baked } from '../src/world/bake';
import { veilMask, veilState, markVeil, markVeilAll, applyVeil, veilCoverAt, Veil, VEIL_TILE, VEIL_READY, VEIL_MISSING, VEIL_UNBAKED, VEIL_BAYER, type VeilFrame } from '../src/world/veil';
import { frame2D, type Frame2DOptions } from '../src/world/frame2d';
import { CHUNK } from '../src/world/state';

const OPTS = { incline: 0.5, sky: true, outline: 'both' as const };
const base = (center: Trozo) => ({ blocks: set, spec: SPEC, nx: 5, ny: 5, chunk: TB, center, margin: 1, bake: OPTS });
// La cola sin reloj (como en ventana-viva): una unidad por llamada
const stepBudget = () => new FrameBudget(1, () => -1e12, { ms: 1, below: 64 });

// Los píxeles de b que no son los de r (qué vóxel y qué cara se ve) y no caen en una baldosa tapada de la máscara
function uncovered(b: Baked, r: Baked): { differ: number; bare: number } {
  const m = veilMask(b);
  let differ = 0, bare = 0;
  for (let i = 0; i < b.width * b.height; i++) {
    if (b.face[i] === r.face[i] && (b.pick[i] === r.pick[i] || (Number.isNaN(b.pick[i]!) && Number.isNaN(r.pick[i]!)))) continue;
    differ++;
    const x = i % b.width, y = (i - x) / b.width;
    if (!m.cover[Math.floor(y / VEIL_TILE) * m.cols + Math.floor(x / VEIL_TILE)]) bare++;
  }
  return { differ, bare };
}
// Lo que acaba de quedar listo (en st y no en prev) ya está pintado: los píxeles que en la ventana hecha de nuevo r son de sus
// vóxeles, iguales en b. Devuelve cuántos trozos quedaron listos y cuántos de esos píxeles no lo están (y pone prev al día)
function readyPainted(b: Baked, r: Baked, prev: Uint8Array): { ready: number; wrong: number } {
  const st = veilState(b).st, cols = b.source.cols;
  let ready = 0, wrong = 0;
  for (let c = 0; c < st.length; c++) {
    if (st[c] !== VEIL_READY || prev[c] === VEIL_READY) continue;
    ready++;
    const cx = c % cols, cy = Math.floor(c / cols);
    for (let i = 0; i < b.width * b.height; i++) {
      const k = r.pick[i]!;
      if (Number.isNaN(k)) continue;
      const [vx, vy] = unkey(k);
      if (Math.floor(vx / CHUNK) === cx && Math.floor(vy / CHUNK) === cy && b.pick[i] !== k) wrong++;
    }
  }
  prev.set(st);
  return { ready, wrong };
}
// Las baldosas calculadas de cero desde los estados (lo que la máscara lleva por cuentas): el recuadro de cada trozo que
// falta, con la altura de lo que tiene si está sin hornear y hasta topZ si está sin generar
function coverFromScratch(b: Baked): Uint8Array {
  const m = veilMask(b), s = b.source, st = veilState(b).st, out = new Uint8Array(m.cols * m.rows);
  const a = b.options.oblique?.y ?? 1, O = b.options.originY;
  for (let c = 0; c < st.length; c++) {
    const sc = st[c]!;
    if (!sc) continue;
    const cx = c % s.cols, cy = Math.floor(c / s.cols), X0 = cx * CHUNK, Y0 = cy * CHUNK, X1 = Math.min(s.width, X0 + CHUNK) - 1, Y1 = Math.min(s.depth, Y0 + CHUNK) - 1;
    let Z1 = b.topZ;
    if (sc === VEIL_UNBAKED) { Z1 = s.zMin; for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) Z1 = Math.max(Z1, s.height[y * s.width + x]!); }
    const px0 = Math.max(0, X0 - 1), px1 = Math.min(b.width - 1, X1 + 1);
    const py0 = Math.max(0, Math.floor(O - a * (Y1 + 1) - Z1) - 1), py1 = Math.min(b.height - 1, Math.ceil(O - a * Y0 - s.zMin) + 1);
    if (px0 > px1 || py0 > py1) continue;
    for (let ty = Math.floor(py0 / VEIL_TILE); ty <= Math.floor(py1 / VEIL_TILE); ty++) for (let tx = Math.floor(px0 / VEIL_TILE); tx <= Math.floor(px1 / VEIL_TILE); tx++) {
      const i = ty * m.cols + tx;
      if (!out[i] || sc < out[i]!) out[i] = sc;
    }
  }
  return out;
}
const states = (b: Baked) => { const n = [0, 0, 0]; for (const v of veilState(b).st) n[v]!++; return n; };

describe('velo de carga', () => {
  it('andando con la ventana viva: lo que entra, tapado; en ningún cuadro queda a la vista algo sin hornear; al final, nada tapado', () => {
    const win = new LiveWindow(base([0, 0]));
    const b0 = win.baked;
    expect(states(b0)).toEqual([veilState(b0).st.length, 0, 0]);
    expect(veilMask(b0).any).toBe(false);
    const budget = stepBudget();
    // El juego: cada cuadro, update, lo cambiado del giro de ahora y la cola (una unidad por trabajo)
    const frame = (x: number, y: number) => { win.update(x, y, budget); for (const j of rebakeChangedJobs(win.baked, win.view.bakeable().lights)) budget.push(j); budget.run(); };
    let x = TV / 2, y = TV / 2, frames = 0, checked = 0, differSeen = 0, coveredSeen = 0, shifts = 0, lastTx = win.tx0, lastTy = win.ty0, readyNow = 0, wrong = 0;
    const refs = new Map<string, Baked>();
    let prev = veilState(b0).st.slice();
    for (let s = 0; s < 6 * 8; s++) {
      if (s < 32) x += TV / 8; else y += TV / 8;
      for (let k = 0; k < 400; k++) {
        frame(x, y); frames++;
        if (win.tx0 !== lastTx || win.ty0 !== lastTy) {
          // Justo tras el cambio: lo que entró, sin generar, y tapado
          shifts++; lastTx = win.tx0; lastTy = win.ty0;
          const [, miss] = states(win.baked);
          expect(miss).toBeGreaterThan(0);
          expect(veilMask(win.baked).any).toBe(true);
        }
        // Cada cuadro: contra una ventana hecha de nuevo ahí (una por sitio)
        {
          const key = `${win.tx0},${win.ty0}`;
          let ref = refs.get(key);
          if (!ref) { const w = new LiveWindow(base([win.tx0 + 2, win.ty0 + 2])); expect([w.tx0, w.ty0]).toEqual([win.tx0, win.ty0]); ref = w.baked; refs.set(key, ref); prev = veilState(win.baked).st.slice(); }
          const u = uncovered(win.baked, ref);
          expect(u.bare).toBe(0);
          differSeen += u.differ; checked++;
          // (las baldosas por cuentas, también tras los corrimientos, como calculadas de cero)
          expect(Array.from(veilMask(win.baked).cover)).toEqual(Array.from(coverFromScratch(win.baked)));
          if (veilMask(win.baked).any) coveredSeen++;
          const rp = readyPainted(win.baked, ref, prev);
          readyNow += rp.ready; wrong += rp.wrong;
        }
        if (!win.busy && !budget.pending) break;
      }
    }
    for (let k = 0; k < 20000 && (win.busy || budget.pending); k++) frame(x, y);
    frame(x, y);
    // (la prueba miró cuadros con algo sin hornear y con el velo puesto: si no, no prueba nada)
    expect(shifts).toBeGreaterThanOrEqual(3);
    expect(checked).toBeGreaterThan(200);
    expect(differSeen).toBeGreaterThan(1000);
    expect(readyNow).toBeGreaterThan(20);
    expect(wrong).toBe(0);
    expect(coveredSeen).toBeGreaterThan(5);
    // Al final todo listo y nada tapado
    expect(states(win.baked)).toEqual([veilState(win.baked).st.length, 0, 0]);
    expect(veilMask(win.baked).any).toBe(false);
  }, 120_000);

  it('con un giro más vivo (quarters: [1]): su copia girada se pone al día al escribirse cada trozo, y en ningún cuadro queda a la vista algo sin hornear en ese giro', () => {
    const win = new LiveWindow({ ...base([0, 0]), quarters: [1] });
    const budget = stepBudget();
    // (las ventanas hechas de nuevo, una por sitio: se comprueba cada cuadro)
    const refs = new Map<string, Baked>();
    const refOf = () => {
      const k = `${win.tx0},${win.ty0}`;
      let r = refs.get(k);
      if (!r) { const w = new LiveWindow({ ...base([win.tx0 + 2, win.ty0 + 2]), quarters: [1] }); r = w.viewOf(1)!.baked; refs.set(k, r); }
      return r;
    };
    let x = TV / 2, checked = 0, differSeen = 0, readyNow = 0, wrong = 0, prevAt = win.tx0;
    let prev = veilState(win.viewOf(1)!.baked).st.slice();
    for (let s = 0; s < 2 * 8; s++) {
      x += TV / 8;
      for (let k = 0; k < 400; k++) {
        win.update(x, TV / 2, budget); for (const j of rebakeChangedJobs(win.baked, win.view.bakeable().lights)) budget.push(j); budget.run();
        const b1 = win.viewOf(1)!.baked, r1 = refOf(), u = uncovered(b1, r1);
        expect(u.bare).toBe(0);
        differSeen += u.differ; checked++;
        // Lo que acaba de quedar listo ya está pintado (si quedara listo antes, las baldosas de sus vecinos aún tapadas lo
        // esconderían: lo de arriba no lo vería). Tras un corrimiento, contra lo de antes corrido
        if (win.tx0 !== prevAt) { prevAt = win.tx0; prev = veilState(b1).st.slice(); }
        const rp = readyPainted(b1, r1, prev);
        readyNow += rp.ready; wrong += rp.wrong;
        if (!win.busy && !budget.pending) break;
      }
    }
    expect(win.tx0).toBe(-1);
    expect(readyNow).toBeGreaterThan(8);
    expect(wrong).toBe(0);
    expect(checked).toBeGreaterThan(100);
    expect(differSeen).toBeGreaterThan(1000);
  }, 120_000);

  it('picar no tapa: lo editado ya estaba listo, aunque su rehorneado siga en la cola', () => {
    const win = new LiveWindow(base([0, 0]));
    const budget = stepBudget();
    for (let z = 20; z < 40; z++) for (let y = 5; y < 15; y++) for (let x = TV + 4; x < TV + 14; x++) { const [lx, ly] = win.toLocal(x, y); win.store.set(lx, ly, z, 0); }
    for (const j of rebakeChangedJobs(win.baked, win.view.bakeable().lights)) budget.push(j);
    let pend = 0;
    for (let k = 0; k < 2000 && budget.pending; k++) { if (win.baked.pendingPlans?.size) pend++; expect(veilMask(win.baked).any).toBe(false); budget.run(); }
    expect(pend).toBeGreaterThan(0);
    expect(states(win.baked)[0]).toBe(veilState(win.baked).st.length);
  });

  it("carga por la cola (preload: 'queue'): todo tapado al principio, se destapa al escribirse y hornearse cada trozo, y nada a la vista sin hornear", () => {
    const win = new LiveWindow({ ...base([0, 0]), preload: 'queue' });
    const n = veilState(win.baked).st.length;
    expect(states(win.baked)).toEqual([0, n, 0]);
    const ref = new LiveWindow(base([0, 0]));
    const budget = stepBudget();
    let k = 0, sawUnbaked = 0, partial = 0;
    for (; k < 20000 && (win.busy || budget.pending || win.preloadingNow); k++) {
      win.update(TV / 2, TV / 2, budget); budget.run();
      const st = states(win.baked);
      if (st[2]) sawUnbaked++;
      if (st[0] && st[0] < n) partial++;
      if (k % 11 === 0) expect(uncovered(win.baked, ref.baked).bare).toBe(0);
    }
    expect(k).toBeLessThan(20000);
    expect(sawUnbaked).toBeGreaterThan(0);
    expect(partial).toBeGreaterThan(0);
    expect(states(win.baked)).toEqual([n, 0, 0]);
    expect(veilMask(win.baked).any).toBe(false);
  }, 60_000);

  it('girar con fundido (turnTo): en el cambio, lo de fuera del núcleo tapado hasta hornearse en el giro nuevo; al final, nada', () => {
    const win = new LiveWindow({ ...base([0, 0]), viewport: [64, 40] });
    const budget = stepBudget();
    const frame = () => { win.update(TV / 2, TV / 2, budget); for (const j of rebakeChangedJobs(win.baked, win.view.bakeable().lights)) budget.push(j); budget.run(); };
    win.turnTo(1);
    let k = 0;
    for (; k < 200000 && win.turning?.phase === 'core'; k++) frame();
    expect(win.quarter).toBe(1);
    const n = veilState(win.baked).st.length, st = states(win.baked);
    expect(st[0]).toBeGreaterThan(0);
    expect(st[0]).toBeLessThan(n);
    expect(veilMask(win.baked).any).toBe(true);
    const ref = new LiveWindow({ ...base([0, 0]), quarters: [1] });
    ref.turn(1);
    for (const j of rebakeChangedJobs(ref.baked, ref.view.bakeable().lights)) while (!j.run(Infinity));
    for (k = 0; k < 50000 && (win.busy || budget.pending); k++) { frame(); if (k % 13 === 0) expect(uncovered(win.baked, ref.baked).bare).toBe(0); }
    frame();
    expect(states(win.baked)).toEqual([n, 0, 0]);
    expect(veilMask(win.baked).any).toBe(false);
  }, 60_000);

  it('bakeFirst view: lo de fuera del núcleo, tapado hasta que la cola lo hornea', () => {
    const win = new LiveWindow({ ...base([0, 0]), viewport: [64, 40], bakeFirst: 'view' });
    const ref = new LiveWindow(base([0, 0]));
    const n = veilState(win.baked).st.length;
    // (sin hornear lo que no está en el núcleo; lo del núcleo, listo en cuanto se mira)
    expect(veilMask(win.baked).any).toBe(true);
    const st = states(win.baked);
    expect(st[0]).toBeGreaterThan(0);
    expect(st[2]).toBeGreaterThan(0);
    expect(uncovered(win.baked, ref.baked).bare).toBe(0);
    const budget = stepBudget();
    for (let k = 0; k < 50000 && (win.busy || budget.pending); k++) { win.update(TV / 2, TV / 2, budget); budget.run(); if (k % 17 === 0) expect(uncovered(win.baked, ref.baked).bare).toBe(0); }
    expect(states(win.baked)).toEqual([n, 0, 0]);
  }, 60_000);

  it('lo que tapa el velo es lo que falta pintar: un trozo sin hornear queda listo al publicarse su recuadro, sin esperar al cielo ni a las luces', () => {
    const win = new LiveWindow(base([0, 0]));
    const b = win.baked, s = b.source;
    // (una antorcha fija cerca, para que el rehorneado lleve también su luz)
    const c = 3 * s.cols + 4, X = 4 * CHUNK + 8, Y = 3 * CHUNK + 8;
    win.state.lights.addFixed({ id: 'antorcha', kind: 'torch', x: X + 0.5, y: Y + 0.5, z: s.height[Y * s.width + X]! + 4 });
    for (const j of rebakeChangedJobs(b, win.view.bakeable().lights)) while (!j.run(Infinity));
    markVeil(b, [c], VEIL_UNBAKED);
    s.touch(c);
    const jobs = rebakeChangedJobs(b, win.view.bakeable().lights);
    expect(jobs.some((j) => j.key.startsWith('sky'))).toBe(true);
    expect(veilMask(b).any).toBe(true);
    for (const j of jobs) if (j.key.startsWith('rect:')) while (!j.run(Infinity));
    // Quedan el cielo y la luz en la cola, y el trozo ya está listo
    expect(b.pendingPlans!.size).toBeGreaterThan(0);
    expect(veilMask(b).any).toBe(false);
    expect(veilState(b).st[c]).toBe(VEIL_READY);
    for (const j of jobs) while (!j.run(Infinity));
  });

  it('la máscara: por baldosa, el recuadro de pantalla del trozo; sin cambios, la misma sin rehacerse', () => {
    const win = new LiveWindow(base([0, 0]));
    const b = win.baked, s = b.source;
    const m0 = veilMask(b), serial0 = m0.serial;
    expect(veilMask(b)).toBe(m0);
    expect(m0.serial).toBe(serial0);
    const c = 2 * s.cols + 3;
    markVeil(b, [c], VEIL_MISSING);
    const m1 = veilMask(b);
    expect(m1).toBe(m0);
    expect(m1.serial).toBeGreaterThan(serial0);
    // Tapa las columnas del trozo (con 1 píxel de margen) y sus filas hasta topZ
    const a = b.options.oblique?.y ?? 1, O = b.options.originY;
    const X0 = 3 * CHUNK, Y0 = 2 * CHUNK, Y1 = Y0 + CHUNK - 1;
    const tile = (x: number, y: number) => m1.cover[Math.floor(y / VEIL_TILE) * m1.cols + Math.floor(x / VEIL_TILE)];
    expect(tile(X0 + 8, Math.floor(O - a * (Y0 + 8)))).toBe(VEIL_MISSING);
    expect(tile(X0 + 8, Math.floor(O - a * (Y1 + 1) - b.topZ))).toBe(VEIL_MISSING);
    expect(tile(X0 + 8 + 2 * VEIL_TILE, Math.floor(O - a * (Y0 + 8)))).toBe(0);
    // Sin hornear: hasta la altura de lo que hay en el trozo, no hasta topZ
    markVeil(b, [c], VEIL_UNBAKED);
    s.touch(c);
    const m2 = veilMask(b);
    let top = s.zMin;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x < X0 + CHUNK; x++) top = Math.max(top, s.height[y * s.width + x]!);
    // (lo que hay en el trozo queda por debajo de topZ más de una baldosa entera)
    const yTop = Math.floor(O - a * (Y1 + 1) - top) - 1, yAll = Math.floor(O - a * (Y1 + 1) - b.topZ) - 1;
    expect(Math.floor(yTop / VEIL_TILE)).toBeGreaterThan(Math.floor(yAll / VEIL_TILE));
    expect(tile(X0 + 8, yTop + 1)).toBe(VEIL_UNBAKED);
    expect(tile(X0 + 8, yAll)).toBe(0);
    void m2;
    // Si lo que hay en el trozo sube mientras está sin hornear (una columna alta), su recuadro sube con él en cuanto se
    // encola su rehorneado
    markVeil(b, [c], VEIL_UNBAKED);
    s.touch(c);
    expect(veilMask(b).any).toBe(true);
    const zHigh = Math.min(s.zMax, top + 3 * VEIL_TILE);
    for (let z = top; z <= zHigh; z++) s.set(X0 + 5, Y1, z, s.get(X0 + 5, Y1, top - 1) || 1);
    const jobs = rebakeChangedJobs(b, win.view.bakeable().lights);
    expect(veilMask(b).any).toBe(true);
    expect(veilState(b).st[c]).toBe(VEIL_UNBAKED);
    expect(tile(X0 + 8, Math.floor(O - a * (Y1 + 1) - (zHigh + 1)))).toBe(VEIL_UNBAKED);
    for (const j of jobs) while (!j.run(Infinity));
    // Sin nada por hornear (ni cambios sin encolar ni recuadro en la cola): listo en cuanto se mira
    b.version = s.clock;
    expect(veilMask(b).any).toBe(false);
    expect(veilState(b).st[c]).toBe(VEIL_READY);
  });

  it('el velo: tapa de golpe, abre en openFrames cuadros, y sigue a la imagen al correrse la ventana', () => {
    const win = new LiveWindow(base([0, 0]));
    const b = win.baked, s = b.source;
    const v = new Veil(4);
    v.step(b);
    expect(v.any).toBe(false);
    const amount = v.amount;
    const c = 3 * s.cols + 4;
    markVeil(b, [c], VEIL_MISSING);
    v.step(b);
    expect(v.amount).toBe(amount);
    const m = veilMask(b), idx = m.cover.findIndex((x) => x > 0);
    expect(v.amount[idx]).toBe(255);
    markVeil(b, [c], VEIL_READY);
    const seen: number[] = [];
    for (let k = 0; k < 5; k++) { v.step(b); seen.push(v.amount[idx]!); }
    expect(seen).toEqual([191, 127, 63, 0, 0]);
    // Tapado otra vez a medio abrir: 255 de golpe
    markVeil(b, [c], VEIL_MISSING); v.step(b); markVeil(b, [c], VEIL_READY); v.step(b);
    expect(v.amount[idx]).toBe(191);
    markVeil(b, [c], VEIL_MISSING); v.step(b);
    expect(v.amount[idx]).toBe(255);
    // Al correrse la ventana (al este, un trozo): el estado se corre con los trozos, lo que entra sin generar; el velo se
    // corre con la imagen y su textura también (origin)
    markVeil(b, [c], VEIL_READY);
    for (let k = 0; k < 4; k++) v.step(b);
    markVeil(b, [c], VEIL_MISSING); v.step(b); markVeil(b, [c], VEIL_READY); v.step(b);
    const budget = new FrameBudget(1e6);
    let x = TV / 2;
    const tx0 = win.tx0;
    for (let k = 0; k < 400 && win.tx0 === tx0; k++) { x += 2; win.update(x, TV / 2, budget); budget.run(); }
    expect(win.tx0).toBe(tx0 + 1);
    const ls = b.lastShift!;
    expect(ls.dx).toBe(TV);
    const k2 = TV / CHUNK;
    // (el trozo de vóxeles c pasó a c - k2 en x; el estado lo sigue)
    expect(veilState(b).st[c]).toBe(VEIL_READY);
    v.step(b);
    expect(v.origin[0]).toBe(TV);
    expect(v.origin[1] + ls.rows).toBe(0);
    // La baldosa que estaba a medio abrir ahora está TV / VEIL_TILE baldosas a la izquierda, un paso más abierta
    expect(v.amount[idx - TV / VEIL_TILE]).toBe(127);
    // Las columnas de trozos que entraron por el este, sin generar
    const st = veilState(b).st;
    for (let cy = 0; cy < s.rows; cy++) for (let cx = s.cols - k2; cx < s.cols; cx++) expect([cx, cy, st[cy * s.cols + cx]]).toEqual([cx, cy, VEIL_MISSING]);
  });

  it('al componer (CPU): bilineal entera, la textura con su alfa y su deriva, la trama sin textura, y los huecos de overVeil', () => {
    const win = new LiveWindow(base([0, 0]));
    const b = win.baked, s = b.source;
    const v = new Veil(8);
    markVeilAll(b, VEIL_MISSING);
    v.step(b);
    const o: Frame2DOptions = { vx: 10, vy: 20, vw: 96, vh: 64, time: 0, lights: true, ambient: [0.4, 0.4, 0.45] };
    const plain = frame2D(win.view.frame(), b, o);
    // Con veil: null, y con un velo que no tapa nada, el cuadro de siempre
    expect(frame2D(win.view.frame(), b, { ...o, veil: null })).toEqual(plain);
    const v0 = new Veil(8); markVeilAll(b, VEIL_READY); v0.step(b);
    expect(frame2D(win.view.frame(), b, { ...o, veil: { veil: v0, color: [255, 0, 0] } })).toEqual(plain);
    // Todo tapado, sin textura: color liso donde la trama pasa (cover 255 > 255 - t siempre: t >= 8)
    const f: VeilFrame = { veil: v, color: [10, 200, 30] };
    const full = frame2D(win.view.frame(), b, { ...o, veil: f });
    for (let i = 0; i < o.vw * o.vh; i++) expect([full[i * 4], full[i * 4 + 1], full[i * 4 + 2], full[i * 4 + 3]]).toEqual([10, 200, 30, 255]);
    // A medio abrir (cover 127): solo donde la trama pasa de 128
    for (let i = 0; i < v.amount.length; i++) v.amount[i] = 127;
    v.any = true;
    const half = frame2D(win.view.frame(), b, { ...o, veil: f });
    let on = 0;
    for (let sy = 0; sy < o.vh; sy++) for (let sx = 0; sx < o.vw; sx++) {
      const X = sx + o.vx, Y = sy + o.vy, i = (sy * o.vw + sx) * 4;
      const t = VEIL_BAYER[(Y & 3) * 4 + (X & 3)]! * 16 + 8;
      const want = 127 > 255 - t;
      if (want) { on++; expect([half[i], half[i + 1], half[i + 2]]).toEqual([10, 200, 30]); } else expect([half[i], half[i + 1], half[i + 2], half[i + 3]]).toEqual([plain[i], plain[i + 1], plain[i + 2], plain[i + 3]]);
    }
    expect(on).toBe(o.vw * o.vh / 2);
    // La bilineal: en el centro de una baldosa vale lo suyo; entre dos, la media
    for (let i = 0; i < v.amount.length; i++) v.amount[i] = 0;
    v.amount[2 * v.cols + 2] = 255;
    expect(veilCoverAt(v, 2 * VEIL_TILE + 7, 2 * VEIL_TILE + 7)).toBeGreaterThan(200);
    expect(veilCoverAt(v, 2 * VEIL_TILE + 7, 2 * VEIL_TILE + 7)).toBe(veilCoverAt(v, 2 * VEIL_TILE + 8, 2 * VEIL_TILE + 8));
    // Una baldosa tapada es velo hasta su mismo borde (lo suyo manda sobre la bilineal); fuera, el borde blando: en el
    // primer píxel de la de al lado, la bilineal (a 15/32 del centro de la tapada en x, 1/32 en y)
    expect(veilCoverAt(v, 3 * VEIL_TILE - 1, 2 * VEIL_TILE + 8)).toBe(255);
    expect(veilCoverAt(v, 2 * VEIL_TILE, 2 * VEIL_TILE)).toBe(255);
    expect(veilCoverAt(v, 3 * VEIL_TILE, 2 * VEIL_TILE + 8)).toBe(Math.floor((255 * 15 * 31) / 1024));
    expect(veilCoverAt(v, 2 * VEIL_TILE - 1, 2 * VEIL_TILE + 8)).toBe(Math.floor((255 * 15 * 31) / 1024));
    expect(veilCoverAt(v, 4 * VEIL_TILE + 8, 2 * VEIL_TILE + 8)).toBe(0);
    // Con textura y deriva: el texel (X + origin + offset) mod tamaño, su rgb por el color
    for (let i = 0; i < v.amount.length; i++) v.amount[i] = 255;
    const tw = 5, th = 3, rgba = new Uint8Array(tw * th * 4);
    for (let i = 0; i < tw * th; i++) { rgba[i * 4] = 40 + i * 10; rgba[i * 4 + 1] = 255; rgba[i * 4 + 2] = 3 * i; rgba[i * 4 + 3] = i % 2 ? 255 : 0; }
    const ft: VeilFrame = { veil: v, color: [200, 100, 255], texture: { w: tw, h: th, rgba }, offset: [7, -2] };
    const px = new Uint8ClampedArray(plain);
    applyVeil(px, ft, o, []);
    for (let sy = 0; sy < o.vh; sy++) for (let sx = 0; sx < o.vw; sx++) {
      const X = sx + o.vx, Y = sy + o.vy, i = (sy * o.vw + sx) * 4;
      const u = (((X + v.origin[0] + 7) % tw) + tw) % tw, w = (((Y + v.origin[1] - 2) % th) + th) % th, q = w * tw + u;
      if (q % 2) expect([px[i], px[i + 1], px[i + 2], px[i + 3]]).toEqual([Math.floor(((40 + q * 10) * 200 + 127) / 255), 100, Math.floor((3 * q * 255 + 127) / 255), 255]);
      else expect([px[i], px[i + 1], px[i + 2]]).toEqual([plain[i], plain[i + 1], plain[i + 2]]);
    }
    // Los huecos: una entidad con overVeil se ve entera, la tape algo o no; sin overVeil, tapada
    const dot = new Model(s.palette, 'punto');
    for (let z = 0; z < 6; z++) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) dot.set(x, y, z, material(1, 1));
    const [lx, ly] = [o.vx + 40, 70];
    const st = win.state;
    const id = st.entities.add({ model: dot, x: lx, y: ly, z: s.height[ly * s.width + lx]! });
    const withEnt = frame2D(win.view.frame(), b, o);
    const covered = frame2D(win.view.frame(), b, { ...o, veil: f });
    st.entities.find((e) => e.id === id)!.overVeil = true;
    const holed = frame2D(win.view.frame(), b, { ...o, veil: f });
    let shown = 0, other = 0;
    for (let i = 0; i < o.vw * o.vh; i++) {
      const k = i * 4, same = [0, 1, 2, 3].every((ch) => holed[k + ch] === covered[k + ch]);
      if (same) continue;
      expect([holed[k], holed[k + 1], holed[k + 2], holed[k + 3]]).toEqual([withEnt[k], withEnt[k + 1], withEnt[k + 2], withEnt[k + 3]]);
      if ([0, 1, 2].some((ch) => withEnt[k + ch] !== plain[k + ch])) shown++; else other++;
    }
    expect(shown).toBeGreaterThan(10);
    void other;
  });
});
