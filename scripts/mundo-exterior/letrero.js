// Example of the editor API (window.voxpix): makes models/mundo-exterior/letrero.voxpix.json.
// Letrero de 6 x 2 x 10: un poste de 2 x 1 que asoma por arriba y una tabla de dos listones clavada delante, con
// dos renglones de letras talladas y los clavos de hierro sobre el poste.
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
  vp.newModel('letrero', 10, 8, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // El poste (y 0): corteza con vetas, más oscura al pie, y la punta biselada
  box(-1, 0, 0, 0, 0, 9, (x, y, z) => (z <= 1 ? 'corteza:2' : hash(x, y, z, 3) < 300 ? 'corteza:2' : 'corteza:3'));
  put(-1, 0, 9, 'corteza:2'); put(0, 0, 9, 'duramen:2');
  // La tabla (y -1, x -3..2, z 4..8): dos listones, el de arriba un tono más claro, con la unión en z 6
  box(-3, -1, 4, 2, -1, 8, (x, y, z) => {
    if (z === 6) return 'tabla:2';
    const k = hash(x, y, z, 7);
    return z >= 7 ? (k < 200 ? 'tabla:3' : 'tabla:4') : (k < 200 ? 'tabla:2' : 'tabla:3');
  });
  // Las esquinas de abajo, recortadas
  put(-3, -1, 4, null); put(2, -1, 4, null);
  // Las letras talladas: dos renglones (z 7 y 5), oscuras
  for (const x of [-2, -1, 1, 2]) put(x, -1, 7, 'tabla:1');
  for (const x of [-3, -2, 0]) put(x, -1, 5, 'tabla:1');
  // Los clavos, sobre el poste: arriba y abajo
  put(-1, -1, 8, 'hierro:3'); put(0, -1, 4, 'hierro:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
