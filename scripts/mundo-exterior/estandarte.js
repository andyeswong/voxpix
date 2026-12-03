// Example of the editor API (window.voxpix): makes models/mundo-exterior/estandarte.voxpix.json.
// Estandarte (8 x 2 x 14): poste de madera en una base de piedra, travesaño con remates de latón y la tela roja
// colgando delante, con una cadena de rombos dorados y acabada en pico.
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
  vp.newModel('estandarte', 12, 8, 16);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // La base de piedra: losa de 4 x 2 y un dado de 2 x 2 encima
  box(-2, -1, 0, 1, 0, 0, (x, y) => (hash(x, y, 0, 13) < 450 ? 'piedra:2' : 'piedra:3'));
  box(-1, -1, 1, 0, 0, 1, 'piedra:3');
  // El poste (x -1..0, y 0), detrás de la tela, con el remate de latón por encima del travesaño
  box(-1, 0, 2, 0, 0, 12, (x, y, z) => (x === -1 ? 'tabla:2' : 'tabla:3'));
  box(-1, 0, 13, 0, 0, 13, 'laton:3');
  // El travesaño, delante del poste, con los remates de latón en las puntas
  box(-3, -1, 12, 2, -1, 12, 'tabla:3');
  put(-4, -1, 12, 'laton:3'); put(3, -1, 12, 'laton:3');
  // La tela (y -1, x -3..2): recta de z 11 a 5 y en pico hasta z 3; el dobladillo de arriba y los bordes, más oscuros
  for (let z = 3; z <= 11; z++) {
    const half = z >= 5 ? 3 : z - 2;                      // medio ancho: 3 en lo recto; 2 y 1 en el pico
    for (let x = -half; x <= half - 1; x++) {
      const border = z === 11 || x === -half || x === half - 1;
      put(x, -1, z, border ? 'tela:2' : 'tela:3');
    }
  }
  // Los rombos dorados: una cadena de dos rombos (z 10-8 y 8-6) y un punto en el pico
  for (const [x, z] of [[-1, 10], [0, 10], [-2, 9], [1, 9], [-1, 8], [0, 8], [-2, 7], [1, 7], [-1, 6], [0, 6]]) put(x, -1, z, 'oro:3');
  put(-1, -1, 4, 'oro:3'); put(0, -1, 4, 'oro:3');

  vp.voxels([...V.values()]);
  return vp.save();
})()
