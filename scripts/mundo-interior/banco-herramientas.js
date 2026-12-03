// Example of the editor API (window.voxpix): makes models/mundo-interior/banco-herramientas.voxpix.json.
// Banco de trabajo de 12 x 6 x 8: mesa de tablas sobre cuatro patas con una balda abajo y, detrás, un tablero
// de tablas oscuras del que cuelgan un martillo, unas tenazas y dos limas.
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
    { name: 'carbon', colors: ['#07070a', '#121216', '#1e1e26', '#3a3a48'] },
    { name: 'llama', colors: ['#7a2a08', '#c85010', '#f08a20', '#ffc850', '#fff0b0'], emissive: true },
    { name: 'agua', colors: ['#16304e', '#1e4468', '#285a86', '#3a74a4', '#5a96c4'] },
    { name: 'barro', colors: ['#5a2e1c', '#8a4a2c', '#b0663c', '#cc8858'] },
    { name: 'lino', colors: ['#5e5a58', '#8a8682', '#b0aca6', '#d0ccc4'] },
    { name: 'crema', colors: ['#a89a78', '#d0c4a0', '#ece2c4', '#fbf5e4'] },
    { name: 'lomo-azul', colors: ['#1c2a4a', '#2c4472', '#40609a', '#5a7cb8'] },
    { name: 'lomo-verde', colors: ['#1c3a2a', '#2a5a3e', '#3c7a52', '#56986a'] },
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('banco-herramientas', 14, 8, 10);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // El tablero de detrás (y 2, del suelo a z 7): tablas horizontales de corteza en dos tonos, alguna veta suelta
  box(-6, 2, 0, 5, 2, 7, (x, y, z) => {
    const base = (z >> 1) % 2 === 0 ? 3 : 4;                  // cada tabla, dos vóxeles de alto
    return `corteza:${hash(x, y, z, 1) < 120 ? base - 1 : base}`;
  });
  // Las patas (z 0-3), de 1 x 1 en las esquinas de la mesa
  for (const [x, y] of [[-6, -3], [5, -3], [-6, 1], [5, 1]]) box(x, y, 0, x, y, 3, 'tabla:2');
  // La balda de abajo (z 1), entre las patas
  box(-5, -2, 1, 4, 0, 1, 'tabla:2');
  // La mesa (z 4): tablas a lo largo en tonos alternos, con alguna mancha oscura de uso
  box(-6, -3, 4, 5, 1, 4, (x, y, z) => {
    const base = Math.abs(y) % 2 === 0 ? 3 : 2;
    return `tabla:${hash(x, y, z, 2) < 100 ? 2 : base}`;
  });

  // Las herramientas, colgadas delante del tablero (y 1), por encima de la mesa (z 5-7)
  // El martillo: la cabeza de hierro arriba, el mango claro hacia abajo
  box(-5, 1, 7, -3, 1, 7, 'hierro:3');
  put(-4, 1, 6, 'duramen:3'); put(-4, 1, 5, 'duramen:3');
  // Las tenazas: las bocas arriba, el eje y los dos brazos abiertos hacia abajo
  put(-1, 1, 7, 'hierro:3'); put(0, 1, 7, 'hierro:3');
  put(-1, 1, 6, 'hierro:2'); put(0, 1, 6, 'hierro:2');
  put(-2, 1, 5, 'hierro:3'); put(1, 1, 5, 'hierro:3');
  // Dos limas: el mango de madera arriba, la hoja de hierro con estrías hacia abajo
  for (const x of [3, 5]) {
    put(x, 1, 7, 'cuero:5');
    put(x, 1, 6, 'hierro:3'); put(x, 1, 5, 'hierro:2');
  }

  vp.voxels([...V.values()]);
  return vp.save();
})()
