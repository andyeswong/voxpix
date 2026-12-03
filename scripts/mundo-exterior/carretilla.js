// Example of the editor API (window.voxpix): makes models/mundo-exterior/carretilla.voxpix.json.
// Carretilla de madera (6 x 10 x 6): caja de tablas con el frente inclinado sobre una rueda de hierro con cubo,
// dos varas que van del eje a los mangos de atrás y dos patas.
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
  vp.newModel('carretilla', 12, 14, 10);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Las dos varas (x -3 y 2): van del eje de la rueda, por debajo de la caja, hasta los mangos de atrás
  for (const x of [-3, 2]) {
    box(x, -4, 1, x, 3, 1, 'tabla:1');
    put(x, 4, 1, 'tabla:0');                               // el mango, más oscuro (gastado de la mano)
    put(x, 2, 0, 'tabla:1');                               // la pata
  }
  // La caja: fondo a z 2 (y 0..3), un escalón a z 3 en y -1 y el frente inclinado sobre la rueda (y -2, z 4..5).
  // Tablas horizontales que alternan tono por altura; el borde de arriba, claro; el interior, en sombra
  const floorZ = (y) => (y === -2 ? 4 : y === -1 ? 3 : 2);
  for (let y = -2; y <= 3; y++) for (let x = -3; x <= 2; x++) {
    const side = x === -3 || x === 2;
    const fz = floorZ(y);
    for (let z = fz; z <= 5; z++) {
      const wall = side || y === 3 || z === fz || y === -2;
      if (!wall) continue;
      const inner = !side && y !== 3 && y !== -2 && z === fz;     // el suelo de dentro
      let m;
      if (z === 5) m = 'tabla:3';
      else if (inner) m = 'tabla:1';
      else m = z % 2 === 0 ? 'tabla:2' : 'tabla:3';
      put(x, y, z, m);
    }
  }
  // Esquinas de arriba reforzadas con hierro
  for (const [x, y] of [[-3, -2], [2, -2], [-3, 3], [2, 3]]) put(x, y, 5, 'hierro:2');
  // La rueda de hierro (plano y-z, x -1..0): aro oscuro de radio 2 centrado en y -3.5, z 1.5 y el cubo claro
  for (let z = 0; z <= 3; z++) for (let y = -5; y <= -2; y++) {
    const d = Math.hypot(y + 3.5, z - 1.5);
    if (d > 2.0) continue;
    const m = d < 1.0 ? 'hierro:3' : 'hierro:1';
    put(-1, y, z, m); put(0, y, z, m);
  }
  // El eje, de vara a vara, por el cubo
  put(-2, -4, 1, 'hierro:2'); put(1, -4, 1, 'hierro:2');
  vp.voxels([...V.values()]);
  return vp.save();
})()
