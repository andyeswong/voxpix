// Los objetos de interior (models/mundo-interior, hechos con scripts/mundo-interior/*.js en el editor): se cargan como
// los carga un juego (clipsFromFile) y cumplen lo que promete cada uno: su medida exacta, centrados en x e y con el
// suelo en z = 0; todos con la misma paleta, que es la de los objetos de exterior con rampas añadidas al final (ningún
// índice se mueve); lo que brilla solo donde debe (la llama en el candil, la fragua y el caldero; la runa solo en la
// fragua) y, en el candil y la fragua, a la vista de frente
import { describe, it, expect } from 'vitest';
import { clipsFromFile, decode, type ModelFileV3 } from '@voxpix/core';
import exterior from '../models/mundo-exterior/barril.voxpix.json';

const files = import.meta.glob('../models/mundo-interior/*.voxpix.json', { eager: true, import: 'default' }) as Record<string, ModelFileV3>;
const byId = Object.fromEntries(Object.entries(files).map(([p, f]) => [p.split('/').pop()!.replace('.voxpix.json', ''), f]));

// ancho x fondo x alto (x, y, z)
const SIZES: Record<string, [number, number, number]> = {
  'mesa-taburetes': [12, 10, 6], cama: [8, 16, 6], comoda: [6, 5, 12], 'estante-vasijas': [10, 4, 6], alfombra: [12, 12, 1],
  candil: [3, 2, 6], 'banco-herramientas': [12, 6, 8], 'fragua-runica': [10, 8, 14], caldero: [8, 8, 10],
  librero: [12, 4, 16], lavamanos: [8, 6, 8],
};
type Vox = [number, number, number, number];
const voxels = (f: ModelFileV3): Vox[] => [...clipsFromFile(f)[0]!.frames[0]!.model.entries()] as Vox[];
const ramp = (f: ModelFileV3, v: number) => f.palette.ramps[decode(v).ramp]!.name;
// Un vóxel de esa rampa con la cara de delante (-y) al aire
const frontFacing = (f: ModelFileV3, name: string) => {
  const vs = voxels(f), filled = new Set(vs.map((p) => `${p[0]},${p[1]},${p[2]}`));
  return vs.some((p) => ramp(f, p[3]) === name && !filled.has(`${p[0]},${p[1] - 1},${p[2]}`));
};

describe('ejemplo: objetos de interior', () => {
  it('están los 11, ni uno más', () => {
    expect(Object.keys(byId).sort()).toEqual(Object.keys(SIZES).sort());
  });

  for (const [id, size] of Object.entries(SIZES)) it(`${id}: ${size.join(' x ')}, centrado, el suelo en z = 0`, () => {
    const vs = voxels(byId[id]!);
    const lo = [0, 1, 2].map((i) => Math.min(...vs.map((p) => p[i]!)));
    const hi = [0, 1, 2].map((i) => Math.max(...vs.map((p) => p[i]!)));
    expect(hi.map((h, i) => h - lo[i]! + 1)).toEqual(size);
    expect(lo).toEqual([-Math.floor(size[0] / 2), -Math.floor(size[1] / 2), 0]);
  });

  it('todos con la misma paleta: la de exterior y, detrás, las rampas nuevas; emisivas la luz, la runa y la llama', () => {
    const pal = byId.cama!.palette;
    for (const f of Object.values(byId)) expect(f.palette).toEqual(pal);
    const ext = (exterior as unknown as ModelFileV3).palette.ramps;
    expect(pal.ramps.slice(0, ext.length)).toEqual(ext);
    expect(pal.ramps.filter((r) => r.emissive).map((r) => r.name).sort()).toEqual(['llama', 'luz', 'runa']);
  });

  it('la llama solo en el candil, la fragua y el caldero; la runa solo en la fragua; la luz en ninguno', () => {
    for (const [id, f] of Object.entries(byId)) {
      const used = new Set(voxels(f).map((p) => ramp(f, p[3])));
      expect(used.has('llama'), id).toBe(['candil', 'fragua-runica', 'caldero'].includes(id));
      expect(used.has('runa'), id).toBe(id === 'fragua-runica');
      expect(used.has('luz'), id).toBe(false);
    }
  });

  it('mesa-taburetes: los taburetes (asiento de duramen) van delante de la mesa, medio metidos bajo el tablero', () => {
    const f = byId['mesa-taburetes']!, vs = voxels(f);
    const seats = vs.filter((p) => ramp(f, p[3]) === 'duramen');
    const top = vs.filter((p) => p[2] === 5);
    const front = Math.min(...top.map((p) => p[1]));
    expect(Math.min(...seats.map((p) => p[1]))).toBeLessThan(front);       // asoman por delante
    expect(Math.max(...seats.map((p) => p[1]))).toBe(front);               // y su fila de atrás, bajo el vuelo
  });

  it('se ven de frente: la llama del candil, y el fuego y la runa de la fragua', () => {
    expect(frontFacing(byId.candil!, 'llama')).toBe(true);
    expect(frontFacing(byId['fragua-runica']!, 'llama')).toBe(true);
    expect(frontFacing(byId['fragua-runica']!, 'runa')).toBe(true);
  });
});
