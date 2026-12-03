// Example of the editor API (window.voxpix): makes models/mundo-exterior/cubo.voxpix.json.
// Cubo de madera de 4 x 4 x 5: duelas, un aro de hierro abajo, hueco por dentro y el asa de hierro en arco
// por encima de la boca.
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
  vp.newModel('cubo', 8, 8, 8);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  // El cuerpo (z 0-3): 4 x 4 sin las esquinas, hueco por dentro desde z 1; el aro de hierro en z 1
  for (let z = 0; z <= 3; z++) for (let y = -2; y <= 1; y++) for (let x = -2; x <= 1; x++) {
    const esquina = (x === -2 || x === 1) && (y === -2 || y === 1);
    if (esquina) continue;
    const dentro = x >= -1 && x <= 0 && y >= -1 && y <= 0;
    if (dentro && z >= 1) continue;
    if (dentro) { put(x, y, z, 'tabla:1'); continue; }          // el fondo, oscuro, se ve desde arriba
    if (z === 1) { put(x, y, z, 'hierro:2'); continue; }
    // Duelas verticales con el tono alterno; el canto de arriba, un tono más claro
    const base = Math.abs(x + y) % 2 === 0 ? 3 : 2;
    put(x, y, z, `tabla:${z === 3 ? base + 1 : base}`);
  }
  // El asa de hierro, de un lado a otro sobre la boca: las orejas en el canto (z 3) y el arco por encima (z 4)
  put(-2, -1, 3, 'hierro:2'); put(1, -1, 3, 'hierro:2');
  put(-1, -1, 4, 'hierro:3'); put(0, -1, 4, 'hierro:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
