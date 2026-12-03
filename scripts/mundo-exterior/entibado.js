// Example of the editor API (window.voxpix): makes models/mundo-exterior/entibado.voxpix.json.
// Entibado de galería (16 x 3 x 16): el marco de una galería de 2 x 2 bloques: dos postes de tronco, la viga
// encima con las testas claras y dos riostras en diagonal clavadas al poste y a la viga.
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
  vp.newModel('entibado', 20, 7, 18);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Corteza con vetas a lo largo del tronco: el tono va por tramos de 3 a lo largo y cambia de una veta a otra
  const bark = (a, b, c) => {
    const k = hash(a, b, Math.floor(c / 3), 23);
    return k < 120 ? 'corteza:1' : k < 700 ? 'corteza:2' : 'corteza:3';
  };
  // Los postes: troncos de 2 x 3 (x -8..-7 y 6..7) de z 0 a 13, con las vetas en vertical y un nudo
  for (const x0 of [-8, 6]) {
    box(x0, -1, 0, x0 + 1, 1, 13, (x, y, z) => bark(x, y, z));
    put(x0 === -8 ? -7 : 6, -1, 6, 'corteza:0');                       // un nudo en la cara de delante
  }
  // La viga (z 14..15), de punta a punta, con las vetas en horizontal y las testas claras a los lados
  box(-8, -1, 14, 7, 1, 15, (x, y, z) => bark(z, y, x + 20));
  box(-8, -1, 14, -8, 1, 15, (x, y, z) => ((y + z) & 1 ? 'duramen:2' : 'duramen:1'));
  box(7, -1, 14, 7, 1, 15, (x, y, z) => ((y + z) & 1 ? 'duramen:2' : 'duramen:1'));
  // Las riostras: una tabla de 2 de grueso en diagonal del poste a la viga, en medio del fondo (y 0)
  for (let k = 0; k <= 3; k++) for (const dz of [0, 1]) {
    const z = 10 + k + dz;
    if (z > 13) continue;
    put(-6 + k, 0, z, dz ? 'tabla:3' : 'tabla:2');
    put(5 - k, 0, z, dz ? 'tabla:3' : 'tabla:2');
  }
  // Clavos de hierro donde las riostras tocan el poste y la viga, por delante
  for (const [x, z] of [[-7, 10], [6, 10], [-3, 14], [2, 14]]) put(x, -1, z, 'hierro:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
