// El ejemplo del enano buscavetas (models/enano-buscavetas, hecho con scripts/enano-buscavetas.js en el editor; sin
// mochila con window.__enanoSinMochila = true): se carga como lo carga un juego (clipsFromFile), con sus clips quieto,
// andar y atacar. Lo que promete: el cuerpo (lo que no es de una rampa "mochila...") cabe en 6 de lado en todos los
// cuadros de todos los clips; el total, mochila incluida, no pasa de 15 de alto; la mochila va detrás y a los lados;
// el farol es emisivo; y el fichero sin mochila es, cuadro a cuadro, el mismo cuerpo (con la túnica donde iban
// los tirantes)
import { describe, it, expect } from 'vitest';
import { clipsFromFile, decode, type ModelFileV3 } from '@voxpix/core';
import full from '../models/enano-buscavetas/enano-buscavetas.voxpix.json';
import bare from '../models/enano-buscavetas/enano-buscavetas-sin-mochila.voxpix.json';

type Vox = [number, number, number, number];
const isPack = (file: ModelFileV3, v: number) => file.palette.ramps[decode(v).ramp]!.name.startsWith('mochila');
function span(vs: Vox[]): { lo: number[]; size: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of vs) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, p[i]!); hi[i] = Math.max(hi[i]!, p[i]!); }
  return { lo, size: hi.map((h, i) => h - lo[i]! + 1) };
}
const frames = (file: ModelFileV3) => clipsFromFile(file).flatMap((c) => c.frames.map((f, i) => ({ id: `${c.name} ${i}`, voxels: [...f.model.entries()] as Vox[] })));

describe('ejemplo: enano buscavetas', () => {
  const F = full as unknown as ModelFileV3, B = bare as unknown as ModelFileV3;

  it('clips y cuadros, como el enano de siempre', () => {
    for (const file of [F, B]) {
      expect(clipsFromFile(file).map((c) => [c.name, c.loop, c.frames.length])).toEqual([['quieto', true, 2], ['andar', true, 5], ['atacar', false, 4]]);
    }
  });

  it('el cuerpo cabe en 6 de lado y 15 de alto en todos los cuadros; con la mochila, 15 de alto', () => {
    for (const f of frames(F)) {
      const body = f.voxels.filter((p) => !isPack(F, p[3]));
      const b = span(body), t = span(f.voxels);
      expect(body.length, f.id).toBeGreaterThan(250);
      expect(Math.max(b.size[0]!, b.size[1]!), `${f.id}: lado del cuerpo`).toBeLessThanOrEqual(6);
      expect(b.size[2], f.id).toBe(15);
      expect(t.size[2], `${f.id}: alto total`).toBe(15);
      expect(t.lo[2], `${f.id}: pies en z = 0`).toBe(0);
    }
    // En reposo: el cuerpo 6 x 5 x 15 centrado (x -3..2), el total 8 x 7 x 15
    const rest = frames(F)[0]!.voxels;
    expect(span(rest.filter((p) => !isPack(F, p[3])))).toEqual({ lo: [-3, -3, 0], size: [6, 5, 15] });
    expect(span(rest).size).toEqual([8, 7, 15]);
  });

  it('la mochila: detrás del cuerpo y a sus lados, con un farol emisivo', () => {
    const rest = frames(F)[0]!.voxels;
    const pack = rest.filter((p) => isPack(F, p[3]));
    const back = pack.filter((p) => p[1] >= 2);
    expect(back.length).toBeGreaterThan(80);                       // el saco, el petate, el pico y el farol
    // lo de delante (y < 2) son los tirantes, sobre el tronco, y la cabeza del pico, fuera del cuerpo (x = 3)
    for (const p of pack) if (p[1] < 2) expect(p[0] === 3 || (p[0] >= -2 && p[0] <= 1), `${p}`).toBe(true);
    const lamp = F.palette.ramps.findIndex((r) => r.name === 'mochila-farol');
    expect(F.palette.ramps[lamp]!.emissive).toBe(true);
    expect(pack.filter((p) => decode(p[3]).ramp === lamp).length).toBeGreaterThan(0);
  });

  it('sin mochila: el mismo cuerpo, cuadro a cuadro, con la túnica bajo los tirantes', () => {
    expect(B.palette).toEqual(F.palette);
    const key = (vs: Vox[]) => vs.map((p) => p.join(',')).sort();
    const a = frames(F), b = frames(B);
    expect(b.map((f) => f.id)).toEqual(a.map((f) => f.id));
    // Lo que hay de más sin mochila está justo donde iban los tirantes (encima de la túnica)
    const at = (p: Vox) => `${p[0]},${p[1]},${p[2]}`;
    for (let i = 0; i < a.length; i++) {
      expect(b[i]!.voxels.some((p) => isPack(B, p[3])), b[i]!.id).toBe(false);
      const bodyA = new Set(key(a[i]!.voxels.filter((p) => !isPack(F, p[3]))));
      const packAt = new Set(a[i]!.voxels.filter((p) => isPack(F, p[3])).map(at));
      const extra = b[i]!.voxels.filter((p) => !bodyA.has(p.join(',')));
      expect(key(b[i]!.voxels).filter((k) => bodyA.has(k)).length, a[i]!.id).toBe(bodyA.size);
      expect(extra.length, a[i]!.id).toBeLessThanOrEqual(12);
      for (const p of extra) expect(packAt.has(at(p)), `${a[i]!.id}: ${p}`).toBe(true);
    }
  });
});
