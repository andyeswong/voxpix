// Las construcciones (models/construcciones, hechas con scripts/construcciones/*.js en el editor), pensadas para entrar
// en un mundo de bloques troceadas en piezas de 8 x 8 x 8 (celdas alineadas con la esquina mínima). Cumplen: su medida
// exacta, en múltiplos de 8, centradas con el suelo en z = 0; la paleta de los objetos de interior con dos rampas
// añadidas al final (yeso y paja); lo que brilla solo donde debe (y ninguna runa); lo que se entra o se cruza deja,
// en su fila de celdas de delante, un paso de una celda de ancho y dos de alto (16) sin nada dentro, desde el suelo o
// tras un escalón de una celda; lo que se entra tiene vacías las celdas de dentro; y los puentes se cruzan por celdas
// libres (y bajo el de piedra, el río)
import { describe, it, expect } from 'vitest';
import { clipsFromFile, decode, type ModelFileV3 } from '@voxpix/core';
import interior from '../models/mundo-interior/cama.voxpix.json';

const files = import.meta.glob('../models/construcciones/*.voxpix.json', { eager: true, import: 'default' }) as Record<string, ModelFileV3>;
const byId = Object.fromEntries(Object.entries(files).map(([p, f]) => [p.split('/').pop()!.replace('.voxpix.json', ''), f]));

const SIZES: Record<string, [number, number, number]> = {
  'cabana-paja': [32, 32, 32], 'casa-entramado': [40, 40, 48], 'torre-redonda': [32, 32, 64], herreria: [40, 40, 32],
  granero: [48, 48, 40], 'torre-portal': [48, 40, 48], 'arco-portal': [32, 16, 32], muralla: [32, 8, 24],
  'puente-piedra': [24, 48, 24], 'puente-madera': [24, 32, 16], 'entrada-galeria': [32, 24, 32],
  'escalera-ladera': [24, 40, 24], pozo: [16, 16, 24],
};
// Las que se entran o se cruzan por delante (-y)
const PASSAGE = ['cabana-paja', 'casa-entramado', 'torre-redonda', 'herreria', 'granero', 'torre-portal', 'arco-portal', 'entrada-galeria'];
// Las que se entran: sus celdas de dentro, abajo (las dos primeras capas), vacías
const HOLLOW = ['cabana-paja', 'casa-entramado', 'torre-redonda', 'herreria'];
const FLAME = ['cabana-paja', 'herreria', 'arco-portal'];
const LIGHT = ['cabana-paja', 'casa-entramado', 'torre-redonda', 'torre-portal', 'entrada-galeria', 'escalera-ladera'];
type Vox = [number, number, number, number];
const voxels = (f: ModelFileV3): Vox[] => [...clipsFromFile(f)[0]!.frames[0]!.model.entries()] as Vox[];
const ramp = (f: ModelFileV3, v: number) => f.palette.ramps[decode(v).ramp]!.name;
// Las celdas de 8 con algo, desde la esquina mínima
function cells(f: ModelFileV3): Set<string> {
  const vs = voxels(f), lo = [0, 1, 2].map((i) => Math.min(...vs.map((p) => p[i]!)));
  return new Set(vs.map((p) => [0, 1, 2].map((i) => Math.floor((p[i]! - lo[i]!) / 8)).join(',')));
}

describe('ejemplo: construcciones en celdas de 8', () => {
  it('están las 13, ni una más', () => {
    expect(Object.keys(byId).sort()).toEqual(Object.keys(SIZES).sort());
  });

  for (const [id, size] of Object.entries(SIZES)) it(`${id}: ${size.join(' x ')}, múltiplos de 8, centrada, el suelo en z = 0`, () => {
    const vs = voxels(byId[id]!);
    const lo = [0, 1, 2].map((i) => Math.min(...vs.map((p) => p[i]!)));
    const hi = [0, 1, 2].map((i) => Math.max(...vs.map((p) => p[i]!)));
    expect(hi.map((h, i) => h - lo[i]! + 1)).toEqual(size);
    for (const s of size) expect(s % 8).toBe(0);
    expect(lo).toEqual([-size[0] / 2, -size[1] / 2, 0]);
  });

  it('la paleta: la de interior y, detrás, yeso y paja; emisivas la luz, la runa y la llama', () => {
    const pal = byId['cabana-paja']!.palette;
    for (const f of Object.values(byId)) expect(f.palette).toEqual(pal);
    const prev = (interior as unknown as ModelFileV3).palette.ramps;
    expect(pal.ramps.slice(0, prev.length)).toEqual(prev);
    expect(pal.ramps.slice(prev.length).map((r) => r.name)).toEqual(['yeso', 'paja']);
  });

  it('lo que brilla: llama y luz solo donde deben; la runa en ninguna', () => {
    for (const [id, f] of Object.entries(byId)) {
      const used = new Set(voxels(f).map((p) => ramp(f, p[3])));
      expect(used.has('runa'), id).toBe(false);
      expect(used.has('llama'), id).toBe(FLAME.includes(id));
      expect(used.has('luz'), id).toBe(LIGHT.includes(id));
    }
  });

  for (const id of PASSAGE) it(`${id}: un paso libre de 8 x 16 por delante, en sus celdas`, () => {
    const c = cells(byId[id]!), [cx] = SIZES[id]!.map((s) => s / 8);
    // En la fila de delante (j = 0), una columna de celdas con dos seguidas vacías desde el suelo o tras un escalón
    const ok = Array.from({ length: cx! }, (_, i) => [0, 1].some((k0) => !c.has(`${i},0,${k0}`) && !c.has(`${i},0,${k0 + 1}`) && (k0 === 0 || c.has(`${i},0,0`))));
    expect(ok.some(Boolean)).toBe(true);
  });

  it('los puentes: se cruza por la columna de celdas del medio, libre encima del tablero; bajo el de piedra pasa el río por celdas libres', () => {
    const wood = cells(byId['puente-madera']!), stone = cells(byId['puente-piedra']!);
    for (let j = 0; j < 4; j++) { expect(wood.has(`1,${j},0`)).toBe(true); expect(wood.has(`1,${j},1`), `madera ${j}`).toBe(false); }
    // De punta a punta en x, una fila de celdas libre abajo (el río) y, encima del tablero, la del medio libre
    const river = Array.from({ length: 6 }, (_, j) => [0, 1, 2].every((i) => !stone.has(`${i},${j},0`)));
    expect(river.some(Boolean)).toBe(true);
    for (let j = 1; j < 5; j++) expect(stone.has(`1,${j},2`), `piedra ${j}`).toBe(false);
  });

  it('la torre-portal es una sola puerta: encima del paso, la fachada sigue de lado a lado (z 16 a 23)', () => {
    const c = cells(byId['torre-portal']!);
    for (let i = 0; i < 6; i++) expect(c.has(`${i},0,2`), `${i}`).toBe(true);
  });

  for (const id of HOLLOW) it(`${id}: huecas por dentro (las celdas que no son del borde, en las dos capas de abajo)`, () => {
    const c = cells(byId[id]!), [cx, cy] = SIZES[id]!.map((s) => s / 8);
    for (let k = 0; k < 2; k++) for (let j = 1; j < cy! - 1; j++) for (let i = 1; i < cx! - 1; i++) expect(c.has(`${i},${j},${k}`), `${i},${j},${k}`).toBe(false);
  });
});
