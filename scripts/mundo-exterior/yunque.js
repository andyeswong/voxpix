// Example of the editor API (window.voxpix): makes models/mundo-exterior/yunque.voxpix.json.
// Un yunque de hierro (7 x 4 x 8) sobre un tocón: perfil de reloj de arena (pie, cintura, cuerpo), la cara de arriba
// pulida con el talón a un lado y el cuerno afilado al otro; el tocón con corteza de surcos, el corte claro arriba,
// dos raíces y musgo al pie.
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
  vp.newModel('yunque', 12, 12, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // El tocón (z 0-3, 4 x 4 sin las esquinas): corteza con surcos verticales (siguen la columna, no cada vóxel)
  for (let z = 0; z <= 3; z++) for (let y = -2; y <= 1; y++) for (let x = -2; x <= 1; x++) {
    const corner = (x === -2 || x === 1) && (y === -2 || y === 1);
    if (corner) continue;
    const edge = x === -2 || x === 1 || y === -2 || y === 1;
    if (!edge) { put(x, y, z, z === 3 ? 'duramen:2' : 'duramen:1'); continue; }
    if (z === 3) { put(x, y, z, hash(x, y, z, 3) < 350 ? 'corteza:3' : 'duramen:2'); continue; }  // el corte, con un labio de corteza
    const groove = ((x + y) & 1) === 0 && hash(x, y, z, 4) < 800;   // surcos en columnas alternas
    put(x, y, z, groove ? 'corteza:2' : 'corteza:3');
  }
  // Dos raíces que salen al pie, a los lados
  put(-3, 0, 0, 'corteza:2'); put(-3, -1, 0, 'corteza:3');
  put(2, -1, 0, 'corteza:3'); put(2, 0, 0, 'corteza:2');
  // El musgo: la base del tocón y las raíces, más en la cara de delante, con alguna mata que sube a z 1
  for (const [x, y, z] of [[-1, -2, 0], [0, -2, 0], [-2, -1, 0], [1, 0, 0], [-1, 1, 0], [-3, -1, 0], [2, -1, 0],
    [-1, -2, 1], [-2, 0, 0], [0, 1, 0]]) put(x, y, z, (x + z) % 2 === 0 ? 'hierba:3' : 'hierba:2');
  put(-3, -2, 0, 'hierba:3'); put(2, -2, 0, 'hierba:2'); put(3, 0, 0, 'hierba:3');      // matas sueltas en el suelo

  // El yunque (z 4-7), 2 de fondo: pie ancho, cintura estrecha, cuerpo y la cara de arriba con talón y cuerno
  box(-2, -1, 4, 1, 0, 4, 'hierro:2');                     // el pie
  put(-2, -2, 4, 'hierro:2'); put(1, -2, 4, 'hierro:2');   // las patas del pie, abiertas hacia delante y atrás
  put(-2, 1, 4, 'hierro:2'); put(1, 1, 4, 'hierro:2');
  box(-1, -1, 5, 0, 0, 5, 'hierro:1');                     // la cintura, en sombra
  box(-2, -1, 6, 2, 0, 6, 'hierro:2');                     // el cuerpo; x 2 es el arranque del cuerno
  box(-3, -1, 7, 3, 0, 7, 'hierro:3');                     // la cara de arriba, pulida: talón en x -3, cuerno en x 3
  put(-2, 0, 7, 'hierro:1');                               // el agujero cuadrado del talón
  put(3, 0, 7, null);                                      // el cuerno se afila: un solo vóxel en la punta

  vp.voxels([...V.values()]);
  return vp.save();
})()
