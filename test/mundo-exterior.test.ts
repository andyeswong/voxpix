// Los objetos de exterior (models/mundo-exterior, hechos con scripts/mundo-exterior/*.js en el editor): se cargan
// como los carga un juego (clipsFromFile) y cumplen lo que promete cada uno: su medida exacta, centrados en x e y con
// el suelo en z = 0; todos con la misma paleta; lo que brilla solo donde debe (la luz en la farola, la runa en la
// estela y la mena); la vagoneta sobre los rieles de la vía, y la vía que casa con el tramo siguiente
import { describe, it, expect } from 'vitest';
import { clipsFromFile, decode, type ModelFileV3 } from '@voxpix/core';

const files = import.meta.glob('../models/mundo-exterior/*.voxpix.json', { eager: true, import: 'default' }) as Record<string, ModelFileV3>;
const byId = Object.fromEntries(Object.entries(files).map(([p, f]) => [p.split('/').pop()!.replace('.voxpix.json', ''), f]));

// ancho x fondo x alto (x, y, z)
const SIZES: Record<string, [number, number, number]> = {
  barril: [6, 6, 8], caja: [8, 8, 8], saco: [5, 5, 6], cubo: [4, 4, 5], cuerda: [6, 6, 2], tablones: [8, 6, 3],
  yunque: [7, 4, 8], farola: [6, 4, 22], 'estela-runica': [6, 5, 14], estandarte: [8, 2, 14], letrero: [6, 2, 10],
  carretilla: [6, 10, 6], vagoneta: [8, 6, 6], 'vagoneta-llena': [8, 6, 8], via: [8, 8, 1], entibado: [16, 3, 16],
  'mena-brillante': [8, 8, 5],
};
type Vox = [number, number, number, number];
const voxels = (f: ModelFileV3): Vox[] => [...clipsFromFile(f)[0]!.frames[0]!.model.entries()] as Vox[];
const ramp = (f: ModelFileV3, v: number) => f.palette.ramps[decode(v).ramp]!.name;

describe('ejemplo: objetos de exterior', () => {
  it('están los 17, ni uno más', () => {
    expect(Object.keys(byId).sort()).toEqual(Object.keys(SIZES).sort());
  });

  for (const [id, size] of Object.entries(SIZES)) it(`${id}: ${size.join(' x ')}, centrado, el suelo en z = 0`, () => {
    const vs = voxels(byId[id]!);
    const lo = [0, 1, 2].map((i) => Math.min(...vs.map((p) => p[i]!)));
    const hi = [0, 1, 2].map((i) => Math.max(...vs.map((p) => p[i]!)));
    expect(hi.map((h, i) => h - lo[i]! + 1)).toEqual(size);
    expect(lo).toEqual([-Math.floor(size[0] / 2), -Math.floor(size[1] / 2), 0]);
  });

  it('todos con la misma paleta; emisivas solo la luz y la runa', () => {
    const pal = byId.barril!.palette;
    for (const f of Object.values(byId)) expect(f.palette).toEqual(pal);
    expect(pal.ramps.filter((r) => r.emissive).map((r) => r.name).sort()).toEqual(['luz', 'runa']);
  });

  it('la luz solo en la farola; la runa solo en la estela y la mena, y en las dos se ve de frente', () => {
    for (const [id, f] of Object.entries(byId)) {
      const used = new Set(voxels(f).map((p) => ramp(f, p[3])));
      expect(used.has('luz'), id).toBe(id === 'farola');
      expect(used.has('runa'), id).toBe(id === 'estela-runica' || id === 'mena-brillante');
    }
    for (const id of ['estela-runica', 'mena-brillante']) {
      const f = byId[id]!, vs = voxels(f);
      const filled = new Set(vs.map((p) => `${p[0]},${p[1]},${p[2]}`));
      // una runa con la cara de delante (-y) al aire
      expect(vs.some((p) => ramp(f, p[3]) === 'runa' && !filled.has(`${p[0]},${p[1] - 1},${p[2]}`)), id).toBe(true);
    }
  });

  it('la farola: el farol cuelga separado del poste, con aire entre los dos', () => {
    const f = byId.farola!, vs = voxels(f);
    const lamp = vs.filter((p) => ramp(f, p[3]) === 'luz');
    // A la altura del farol: entre el poste y el farol, ningún vóxel
    const z0 = Math.min(...lamp.map((p) => p[2])), z1 = Math.max(...lamp.map((p) => p[2]));
    const post = vs.filter((p) => ramp(f, p[3]) === 'corteza' && p[2] >= z0 && p[2] <= z1);
    const px = Math.max(...post.map((p) => p[0])), lx = Math.min(...lamp.map((p) => p[0]));
    expect(lx - px - 1).toBeGreaterThanOrEqual(1);
    expect(vs.filter((p) => p[0] > px && p[0] < lx && p[2] >= z0 && p[2] <= z1)).toEqual([]);
    expect(Math.min(...lamp.map((p) => p[2]))).toBeGreaterThan(2);   // cuelga: no toca la base
  });

  it('la vagoneta va sobre los rieles de la vía, y la vía casa con el tramo siguiente', () => {
    const via = voxels(byId.via!);
    const rails = [...new Set(via.filter((p) => ramp(byId.via!, p[3]) === 'hierro').map((p) => p[0]))].filter((x) => via.filter((p) => p[0] === x && ramp(byId.via!, p[3]) === 'hierro').length === 8);
    expect(rails.sort((a, b) => a - b)).toEqual([-3, 2]);
    // En fila (a lo largo de y): las filas de los extremos (y -4 y 3) solo tienen los rieles, así dos traviesas de
    // tramos vecinos no se juntan
    for (const y of [-4, 3]) expect(via.filter((p) => p[1] === y).map((p) => p[0]).sort((a, b) => a - b)).toEqual([-3, 2]);
    for (const id of ['vagoneta', 'vagoneta-llena']) {
      const wheels = voxels(byId[id]!).filter((p) => p[2] === 0);
      expect(wheels.length, id).toBeGreaterThan(0);
      for (const p of wheels) expect([-3, 2], `${id}: ${p}`).toContain(p[0]);
    }
  });
});
