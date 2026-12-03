// Example of the editor API (window.voxpix): makes models/mundo-exterior/via.voxpix.json.
// Tramo de vía de 8 x 8 x 1, a lo largo de y: dos traviesas de madera de 2 de ancho cada 4 (casan al poner tramos en
// fila: el hueco entre la última de uno y la primera del siguiente también es de 2) y dos rieles de hierro continuos
// con sus clavos.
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
  vp.newModel('via', 12, 12, 4);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // Las traviesas: y -3..-2 y 1..2, de x -4 a 3; las puntas más oscuras y la veta con el hash
  for (const y0 of [-3, 1]) box(-4, y0, 0, 3, y0 + 1, 0, (x, y, z) => {
    if (x === -4 || x === 3) return 'tabla:1';
    return hash(x, y, z, 9) < 300 ? 'tabla:1' : 'tabla:2';
  });
  // Los clavos que sujetan el riel, por fuera de cada riel
  for (const y0 of [-3, 1]) { put(-4, y0, 0, 'hierro:1'); put(3, y0 + 1, 0, 'hierro:1'); }
  // Los rieles: x -3 y 2, de punta a punta del tramo
  for (const x of [-3, 2]) box(x, -4, 0, x, 3, 0, 'hierro:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
