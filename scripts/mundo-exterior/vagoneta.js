// Example of the editor API (window.voxpix): makes models/mundo-exterior/vagoneta.voxpix.json.
// Vagoneta de hierro (8 x 6 x 6): caja más ancha arriba, remaches y borde claro, sobre cuatro ruedas en x = -3 y
// x = 2 (los rieles de una vía de 8 x 8). Con window.__vagonetaLlena = true antes, sale llena de piedra, con el
// montón asomando 2 por encima del borde (8 x 6 x 8).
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
  const full = !!window.__vagonetaLlena;
  vp.newModel(full ? 'vagoneta-llena' : 'vagoneta', 12, 10, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // La caja: más ancha arriba que abajo. El fondo (z 2) va metido uno por cada lado; las paredes, de z 3 a 5.
  // Borde de arriba claro, una fila de remaches oscuros a z 4, flejes oscuros en las esquinas y alguna mancha de óxido
  box(-3, -2, 2, 2, 1, 2, 'hierro:1');
  for (let z = 3; z <= 5; z++) for (let y = -3; y <= 2; y++) for (let x = -4; x <= 3; x++) {
    const sx = x === -4 || x === 3, sy = y === -3 || y === 2;
    if (!sx && !sy) { if (z === 3) put(x, y, z, 'hierro:1'); continue; }   // el suelo de dentro, en sombra
    let m;
    if (z === 5) m = 'hierro:3';
    else if (sx && sy) m = 'hierro:1';                                     // fleje de la esquina
    else if (z === 4 && sx && (y === -2 || y === 1)) m = 'hierro:2';      // remaches de las paredes cortas
    else m = hash(x, y, z, 41) < 120 ? 'oxido:2' : 'hierro:3';      // la chapa, un tono arriba: de frente baja uno
    put(x, y, z, m);
  }
  // Remaches de las paredes largas (x de -4 a 3) a z 4: cada dos, sin tocar las esquinas
  for (const y of [-3, 2]) for (let x = -3; x <= 2; x++) put(x, y, 4, (x & 1) ? 'hierro:2' : 'hierro:3');
  // Ruedas sobre los rieles de una vía (x = -3 y x = 2), girando en el plano y-z: dos ejes, en y -2 y y 1.
  // Cada rueda es una cruz de 3 (z 0..2) con el cubo claro; el eje oscuro las une por debajo del fondo
  for (const x of [-3, 2]) for (const c of [-2, 1]) {
    put(x, c, 0, 'hierro:1');
    put(x, c - 1, 1, 'hierro:1'); put(x, c, 1, 'hierro:3'); put(x, c + 1, 1, 'hierro:1');
  }
  for (const c of [-2, 1]) box(-2, c, 1, 1, c, 1, 'hierro:0');
  // Llena: piedra a trozos de 2 x 2 hasta el borde y un montón por encima del interior a z 5
  if (full) {
    for (let z = 4; z <= 5; z++) for (let y = -2; y <= 1; y++) for (let x = -3; x <= 2; x++) {
      if (z === 5 && (hash(x, y, z, 13) < 300 && (x === -3 || x === 2 || y === -2 || y === 1))) continue;
      const k = hash(x >> 1, y >> 1, z, 17);
      const base = k < 350 ? 2 : k < 700 ? 3 : 1;
      const t = hash(x, y, z, 19) < 200 ? Math.min(4, base + 1) : base;
      put(x, y, z, `piedra:${t}`);
    }
    // El montón asoma por encima del borde: una capa de trozos (z 6) y la cima (z 7)
    for (let y = -2; y <= 1; y++) for (let x = -3; x <= 2; x++) {
      if ((x === -3 || x === 2) && (y === -2 || y === 1)) continue;
      if ((x === -3 || x === 2 || y === -2 || y === 1) && hash(x, y, 6, 23) < 450) continue;
      put(x, y, 6, hash(x >> 1, y >> 1, 6, 17) < 500 ? 'piedra:3' : 'piedra:2');
    }
    for (const [x, y] of [[-1, -1], [0, -1], [-1, 0], [0, 0], [1, 0]]) put(x, y, 7, hash(x, y, 7, 29) < 500 ? 'piedra:3' : 'piedra:4');
  }
  vp.voxels([...V.values()]);
  return vp.save();
})()
