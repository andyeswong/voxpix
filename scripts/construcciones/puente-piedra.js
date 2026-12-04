// Example of the editor API (window.voxpix): makes models/construcciones/puente-piedra.voxpix.json.
// Puente de piedra de 24 x 48 x 24 (3 x 6 x 3 bloques) que se cruza a lo largo de y: tablero enlosado en z 15 con un
// escalón de 8 en cada punta (z 7), pretiles de sillería con albardilla en las celdas de los lados y pilastras; por
// debajo, un arco de medio punto peraltado de 28 de luz con dovelas y clave, y bajo él dos filas de celdas de 8 vacías
// de z 0 a 7 de lado a lado, por donde pasa el río (a lo largo de x).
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
    { name: 'yeso', colors: ['#8a8478', '#c4bcae', '#e6e0d4', '#f8f4ea'] },
    { name: 'paja', colors: ['#5a3e0c', '#8a6418', '#b8881c', '#dcac30'] },
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('puente-piedra', 40, 64, 32);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -12 a 11, y de -24 a 23, z de 0 a 23. El cuerpo alto va de y -16 a 15 (tablero en
  // z 15, se pisa en z 16); los escalones, de y -24 a -17 y de 16 a 23 (arriba en z 7). Los pretiles, solo en las
  // celdas de los lados (x -12..-5 y 4..11): las del medio (x -4..3) quedan libres encima del tablero y del escalón
  const X0 = -12, X1 = 11, Y0 = -24, Y1 = 23, YA = -16, YB = 15;
  const topZ = (y) => (y < YA || y > YB ? 7 : 15);

  // El arco: un círculo de radio 14,1 con el centro en z -1,6 (medio punto peraltado): de luz va de y -14 a 13 en el
  // suelo y en la clave deja 12 de alto (z 0..11). Las celdas y -8..7 quedan enteras vacías de z 0 a 7. La dovela es
  // el anillo de 3 por fuera del intradós
  const R = 14.1, CZ = -1.6;
  const rad = (y, z) => Math.hypot(y + 0.5, z + 0.5 - CZ);
  const inArch = (y, z) => rad(y, z) < R;
  const inRing = (y, z) => rad(y, z) >= R && rad(y, z) < R + 3;

  // Sillares: hiladas de 2 de alto, juntas desfasadas un tono más oscuras; nunca el tono 1
  const ashlar = (a, z, s) => {
    const joint = (((a + ((z >> 1) & 1) * 3) % 6 + 6) % 6 === 0) || (z & 1) === 0 && hash(a >> 2, 0, z, s + 1) < 120;
    if (joint) return 'piedra:2';
    const k = hash(a, z >> 1, Math.floor(a / 6), s);
    return k < 280 ? 'piedra:2' : k < 930 ? 'piedra:3' : 'piedra:4';
  };
  // Las dovelas, en piedra clara, con las juntas en radial cada ~12 grados; la clave más clara
  const voussoir = (y, z) => {
    const ang = Math.atan2(y + 0.5, z + 0.5 - CZ) * 180 / Math.PI;
    if (Math.abs(y + 0.5) < 2) return 'piedra:4';
    return (((ang % 12) + 12) % 12) < 2 ? 'piedra:2' : hash(Math.round(ang / 12), 0, 0, 71) < 500 ? 'piedra:3' : 'piedra:4';
  };
  const isFace = (x) => x <= X0 + 1 || x >= X1 - 1;

  // El cuerpo: de z 0 a topZ(y) - 1, menos el hueco del arco. En los costados la sillería y el anillo de dovelas
  for (let y = Y0; y <= Y1; y++) for (let z = 0; z < topZ(y); z++) {
    if (inArch(y, z)) continue;
    for (let x = X0; x <= X1; x++)
      put(x, y, z, isFace(x) && inRing(y, z) ? voussoir(y, z) : ashlar(isFace(x) ? y : y + x * 7, z, x < 0 ? 61 : 63));
  }
  // El intradós (la panza del arco) en sillares a lo largo de x, con musgo y humedad abajo, en los arranques
  for (let y = YA; y <= YB; y++) for (let z = 0; z < 15; z++) for (let x = X0; x <= X1; x++) {
    if (inArch(y, z) || !V.has(`${x},${y},${z}`)) continue;
    if (!inArch(y, z - 1) && !inArch(y - 1, z) && !inArch(y + 1, z)) continue;
    if (z <= 2 && hash(x, y, z, 73) < 550) put(x, y, z, hash(x, y, z, 74) < 500 ? 'hierba:2' : 'hierba:3');
    else if (!isFace(x)) put(x, y, z, ashlar(x, z + (y & 1), 75));
  }
  // La imposta (hilada clara en los costados) y el enlosado en la cara de arriba (losas de 4 x 3, juntas un tono más
  // oscuras), en el tablero y en los escalones; la arista de cada escalón, en piedra clara
  for (let y = Y0; y <= Y1; y++) {
    const z = topZ(y);
    for (let x = X0; x <= X1; x++) {
      if (isFace(x)) { put(x, y, z, (y & 3) === 0 ? 'piedra:3' : 'piedra:4'); continue; }
      const jx = ((x + 9 + ((Math.floor((y + 24) / 3) & 1) * 2)) & 3) === 0, jy = ((y + 24) % 3) === 0;
      put(x, y, z, jx || jy ? 'piedra:2' : hash(x >> 2, Math.floor(y / 3), 0, 77) < 350 ? 'piedra:2' : 'piedra:3');
    }
  }
  for (let x = X0 + 2; x <= X1 - 2; x++) { put(x, Y0, 7, 'piedra:4'); put(x, Y1, 7, 'piedra:4'); put(x, YA, 15, 'piedra:4'); put(x, YB, 15, 'piedra:4'); }
  // Musgo al pie de los costados y algunos mechones junto a los pretiles
  for (let y = Y0; y <= Y1; y++) for (const x of [X0, X1]) if (!inArch(y, 0) && hash(x, y, 0, 79) < 450) put(x, y, 0, 'hierba:2');
  for (let y = Y0; y <= Y1; y++) for (const x of [-9, 8]) if (hash(x, y, 7, 81) < 220) put(x, y, topZ(y), 'hierba:3');

  // Los pretiles: 3 de grueso (x -12..-10 y 9..11), 5 de sillería sobre el piso y la albardilla de 4 (asoma uno hacia
  // dentro) encima, en piedra clara; en los escalones, igual pero más abajo. Pilastras de 4 x 4 en las puntas de
  // cada tramo, una hilada más altas y con remate
  for (const [p0, p1, c0, c1] of [[X0, X0 + 2, X0, X0 + 3], [X1 - 2, X1, X1 - 3, X1]]) {
    for (let y = Y0; y <= Y1; y++) {
      const b = topZ(y) + 1;
      for (let z = b; z <= b + 4; z++) for (let x = p0; x <= p1; x++) put(x, y, z, ashlar(y + x * 3, z, 83));
      for (let z = b + 5; z <= b + 6; z++) for (let x = c0; x <= c1; x++) put(x, y, z, z === b + 5 && (x === c0 || x === c1) ? 'piedra:3' : ((y + 24) % 5 === 0 ? 'piedra:3' : 'piedra:4'));
    }
    for (const [q0, q1] of [[Y0, Y0 + 3], [YA, YA + 3], [YB - 3, YB], [Y1 - 3, Y1]]) {
      const b = topZ(q0) + 1;
      box(c0, q0, b, c1, q1, b + 5, (x, y, z) => ashlar(x + y * 5, z, 85));
      box(c0, q0, b + 6, c1, q1, b + 6, 'piedra:4');
      box(c0 + 1, q0 + 1, b + 7, c1 - 1, q1 - 1, b + 7, 'piedra:4');
    }
  }

  vp.voxels([...V.values()]);
  return vp.save();
})()
