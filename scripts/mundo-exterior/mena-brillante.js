// Example of the editor API (window.voxpix): makes models/mundo-exterior/mena-brillante.voxpix.json.
// Un montón de mena rojiza (8 x 8 x 5): trozos de mena y de piedra apilados, cada uno con su tono, y un cristal
// lavanda que brilla (emisivo) asomando por la cara de delante, con dos destellos sueltos.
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
  vp.newModel('mena-brillante', 12, 12, 8);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };

  // Los trozos: elipsoides (centro, radio, mena o piedra); la z se aplasta para que el montón sea bajo
  const lumps = [
    { c: [0.2, 0.6, 0.4], r: 3.5, ore: true, t: 2 },      // el grueso del montón
    { c: [-2.4, -1.6, 0], r: 2.1, ore: true, t: 3 },
    { c: [2.4, -1.8, 0], r: 1.9, ore: false, t: 3 },
    { c: [2.4, 2.2, 0], r: 2.0, ore: true, t: 3 },
    { c: [-2.4, 2.3, 0], r: 1.9, ore: false, t: 2 },
    { c: [0.4, -2.6, 0.2], r: 1.7, ore: true, t: 3 },     // el trozo de delante
  ];
  const owner = new Map();
  for (let z = 0; z <= 4; z++) for (let y = -4; y <= 3; y++) for (let x = -4; x <= 3; x++) {
    let best = null, bestM = 0;
    lumps.forEach((L, i) => {
      const dx = x + 0.5 - L.c[0], dy = y + 0.5 - L.c[1], dz = (z + 0.5 - L.c[2]) * 0.85;
      const m = L.r - Math.hypot(dx, dy, dz) + (hash(x, y, z, 29) % 3 - 1) * 0.15;
      if (m > bestM) { bestM = m; best = i; }
    });
    if (best !== null) owner.set(`${x},${y},${z}`, best);
  }
  const has = (x, y, z) => owner.has(`${x},${y},${z}`);
  for (const [key, i] of owner) {
    const [x, y, z] = key.split(',').map(Number);
    const L = lumps[i];
    const top = !has(x, y, z + 1);
    // Junta con otro trozo: un tono más oscuro donde el vecino es de otro trozo, para que se lean los trozos
    const seam = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]].some(([a, b, c]) => {
      const o = owner.get(`${x + a},${y + b},${z + c}`);
      return o !== undefined && o !== i;
    });
    const k = hash(x, y, z, 31);
    if (L.ore) {
      let t = L.t - (seam ? 1 : 0);
      if (!seam && k < 200) t -= 1;                       // vetas oscuras
      if (top && !seam && k > 820) t = 3;                 // brillos de la mena arriba
      put(x, y, z, `oxido:${Math.max(1, Math.min(3, t))}`);
    } else {
      // La piedra, con alguna pinta de mena
      put(x, y, z, k < 120 ? 'oxido:2' : `piedra:${Math.max(2, L.t - (seam ? 1 : 0) + (k > 700 ? 1 : 0))}`);
    }
  }
  // Guijarros sueltos en el suelo, en las esquinas
  for (const [x, y, m] of [[-4, -4, 'oxido:2'], [3, -4, 'piedra:3'], [3, 3, 'oxido:3'], [-4, 3, 'piedra:2']]) put(x, y, 0, m);

  // El cristal lavanda (runa, emisivo): un pincho que asoma de la cara de delante, en el frente de cada (x, z)
  const front = (x, z) => { for (let y = -4; y <= 3; y++) if (V.has(`${x},${y},${z}`)) return y; return null; };
  for (const [x, z, m] of [[-1, 1, 'runa:1'], [-1, 2, 'runa:1'], [-1, 3, 'runa:2'], [0, 2, 'runa:1']]) {
    const y = front(x, z); if (y !== null) put(x, y, z, m);
  }
  { const y = front(-1, 2); if (y !== null && y > -4) put(-1, y - 1, 2, 'runa:2'); }   // la punta, hacia delante
  // Dos destellos sueltos: uno arriba y otro en el frente de la derecha
  for (const [x, z] of [[2, 2]]) { const y = front(x, z); if (y !== null) put(x, y, z, 'runa:2'); }
  for (let z = 4; z >= 0; z--) if (V.has(`0,0,${z}`)) { put(0, 0, z, 'runa:2'); break; }

  vp.voxels([...V.values()]);
  return vp.save();
})()
