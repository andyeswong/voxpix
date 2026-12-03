// Example of the editor API (window.voxpix): makes models/mundo-exterior/estela-runica.voxpix.json.
// Estela rúnica de 6 x 5 x 14: una piedra vertical de 4 x 3 sobre una base escalonada más ancha, con la cabeza
// redondeada y musgo encima que cae por los lados y la espalda, y una runa lavanda emisiva en la cara de delante.
(() => {
  const vp = window.voxpix;
  const RAMPS = [
    { name: 'tabla', colors: ['#4a3018', '#6a4626', '#8c6036', '#ad7c48', '#c89a62'] },
    { name: 'corteza', colors: ['#2e1d10', '#4a2f1a', '#664226', '#845733', '#a06e44'] },
    { name: 'duramen', colors: ['#7a5a34', '#9c7a4a', '#c09c64', '#dcbc84'] },
    { name: 'piedra', colors: ['#2a2b32', '#3e4049', '#565a64', '#727784', '#949aa6'] },
    { name: 'hierro', colors: ['#3a4048', '#565e68', '#76808c', '#9aa4b0'] },
    { name: 'hierba', colors: ['#24401f', '#35602a', '#4a8034', '#68a044', '#8cc05a'] },
    { name: 'arena', colors: ['#a08a5a', '#c0a872', '#d8c290', '#ece0b0'] },
    { name: 'oxido', colors: ['#5a2a14', '#8a4220', '#b8602e', '#d88a50'] },
    { name: 'oro', colors: ['#7a5a10', '#b88a18', '#e8b830', '#f8e070'] },
    { name: 'laton', colors: ['#7a5418', '#a87a2c', '#d3a144', '#e8c070'] },
    { name: 'cuerda', colors: ['#5a4424', '#8a6c3c', '#b4945a', '#d4b67a'] },
    { name: 'tela', colors: ['#4a1014', '#7a1a20', '#a8262c', '#c8403c'] },
    { name: 'luz', colors: ['#d3a144', '#ffe890', '#fffad0'], emissive: true },
    { name: 'runa', colors: ['#7a68c8', '#b8a8ff', '#e4dcff'], emissive: true },
    { name: 'cuero', colors: ['#3a1a0c', '#582a12', '#7a3e1c', '#9a5226', '#b86a34', '#d08446', '#e49c5c'] },
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('estela-runica', 10, 10, 16);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // Piedra con manchas: el tono del medio y uno más claro; algo más oscura al pie
  const st = (x, y, z) => { const k = hash(x, y, z, 11); return k < (z <= 3 ? 450 : 300) ? 'piedra:2' : k < 940 ? 'piedra:3' : 'piedra:1'; };
  // La base: una losa de 6 x 5 y encima un escalón con las esquinas cortadas
  box(-3, -2, 0, 2, 2, 0, st);
  box(-3, -2, 1, 2, 2, 1, st);
  for (const x of [-3, 2]) for (const y of [-2, 2]) put(x, y, 1, null);
  // El fuste: 4 x 3, de z 2 a 11
  box(-2, -1, 2, 1, 1, 11, st);
  // La cabeza redondeada: z 12 sin las esquinas, z 13 solo el centro
  box(-2, -1, 12, 1, 1, 12, st);
  for (const x of [-2, 1]) for (const y of [-1, 1]) put(x, y, 12, null);
  box(-1, -1, 13, 0, 1, 13, st);
  // El musgo: cubre lo alto y cae por los hombros, los lados y la espalda (no por la cara de la runa)
  const moss = (x, y, z) => put(x, y, z, hash(x, y, z, 5) < 500 ? 'hierba:2' : 'hierba:3');
  for (const x of [-1, 0]) for (const y of [-1, 0, 1]) moss(x, y, 13);
  for (const [x, y] of [[-2, 0], [1, 0], [-2, 1], [1, 1], [-1, 1], [0, 1]]) moss(x, y, 12);
  for (const [x, y, z] of [[-2, 0, 11], [-2, 1, 11], [-2, 1, 10], [1, 1, 11], [1, 0, 11], [1, 1, 10], [1, 1, 9],
    [-1, 1, 11], [0, 1, 11], [0, 1, 10], [-1, 1, 9], [-2, 0, 10], [1, -1, 11]]) moss(x, y, z);
  // Una mata en la base, al pie de la espalda
  for (const [x, y, z] of [[-3, 2, 1], [-2, 2, 1], [2, 1, 1], [-3, 1, 1]]) moss(x, y, z);
  // La runa en la cara de delante (y -1), simétrica en las 4 columnas: un rombo sobre un tallo que se abre en dos
  // pies. En el tono claro: la cara de delante baja uno y así se ve #b8a8ff
  const glyph = [
    [10, '.XX.'],
    [9, 'X..X'],
    [8, 'X..X'],
    [7, '.XX.'],
    [6, '.XX.'],
    [5, '.XX.'],
    [4, 'X..X'],
  ];
  for (const [z, row] of glyph) for (let i = 0; i < 4; i++) if (row[i] === 'X') put(i - 2, -1, z, 'runa:2');
  vp.voxels([...V.values()]);
  return vp.save();
})()
