// Example of the editor API (window.voxpix): makes models/mundo-exterior/caja.voxpix.json.
// Caja de tablas de 8 x 8 x 8: tablas claras de 2 de ancho en tonos alternos, un marco oscuro en los doce cantos,
// esquinas de hierro y una cruz en diagonal, más oscura, en cada cara.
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
  vp.newModel('caja', 12, 12, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  for (let z = 0; z <= 7; z++) for (let y = -4; y <= 3; y++) for (let x = -4; x <= 3; x++) {
    const ex = x === -4 || x === 3, ey = y === -4 || y === 3, ez = z === 0 || z === 7;
    const edges = (ex ? 1 : 0) + (ey ? 1 : 0) + (ez ? 1 : 0);
    // Las ocho esquinas, de hierro; los cantos, un marco de tabla más oscura
    if (edges === 3) { put(x, y, z, 'hierro:2'); continue; }
    if (edges === 2) { put(x, y, z, 'tabla:2'); continue; }
    if (edges === 0) { put(x, y, z, 'tabla:2'); continue; }   // el interior, que no se ve
    // En la cara: su par de coordenadas (u, v) de 0 a 7; las tablas corren a lo largo de u
    let u, v;
    if (ex) { u = y + 4; v = z; } else if (ey) { u = x + 4; v = z; } else { u = x + 4; v = y + 4; }
    // Tapa y fondo un tono más oscuros que los costados: la luz de arriba los sube uno y así la cruz sigue leyéndose
    const k = ez ? 1 : 0;
    // La cruz: las dos diagonales de la cara, más oscuras que las tablas
    if (u === v || u === 7 - v) { put(x, y, z, `tabla:${2 - k}`); continue; }
    // Tres tablas de 2 de ancho dentro del marco (v = 1-2, 3-4, 5-6), en tonos alternos
    const plank = Math.floor((v - 1) / 2);
    put(x, y, z, `tabla:${(plank % 2 === 0 ? 4 : 3) - k}`);
  }
  vp.voxels([...V.values()]);
  return vp.save();
})()
