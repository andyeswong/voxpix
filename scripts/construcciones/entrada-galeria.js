// Example of the editor API (window.voxpix): makes models/construcciones/entrada-galeria.voxpix.json.
// Boca de galería de 32 x 24 x 32 (4 x 3 x 4 bloques) en un frente de roca: el hueco de 16 x 24 de alto atraviesa
// sus celdas hacia +y, con un marco de entibado de troncos en las celdas de al lado y encima, otro marco dentro, un
// farol encendido colgado del extremo de la viga y una vía con sus traviesas que sale centrada por la boca.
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
  vp.newModel('entrada-galeria', 48, 40, 40);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -16 a 15, y de -12 a 11, z de 0 a 31. La boca ocupa las celdas x -8..7 y z 0..23
  // de todo el fondo: no lleva nada salvo la vía en el suelo (z 0). El marco, en las celdas de al lado (x -16..-9 y
  // 8..15) y en las de encima (z 24..31)
  const HX0 = -8, HX1 = 7, HZ = 23;
  const inHole = (x, z) => x >= HX0 && x <= HX1 && z <= HZ;

  // Una suavidad de valor: interpola el hash en una rejilla de paso s (para la forma de la roca)
  const smooth = (a, b, s, seed) => {
    const a0 = Math.floor(a / s), b0 = Math.floor(b / s), fa = a / s - a0, fb = b / s - b0;
    const h = (i, j) => hash(i, j, 0, seed) / 1000;
    const l0 = h(a0, b0) * (1 - fa) + h(a0 + 1, b0) * fa, l1 = h(a0, b0 + 1) * (1 - fa) + h(a0 + 1, b0 + 1) * fa;
    return l0 * (1 - fb) + l1 * fb;
  };
  // La cara de arriba de la roca en cada (x, y): de 27 a 31, más baja hacia las esquinas de delante
  const top = (x, y) => {
    const edge = Math.max(0, Math.abs(x + 0.5) - 10) * 0.35 + Math.max(0, -y - 6) * 0.5;
    return Math.min(31, Math.round(28.5 + smooth(x, y, 5, 41) * 3 - edge));
  };
  // El frente de la roca (la y donde empieza) en cada (x, z): entre -11 y -8, con salientes; abajo en las esquinas
  // un pie de roca llega al borde (y -12)
  const front = (x, z) => {
    let f = -11 + Math.round(smooth(x, z, 4, 43) * 3.4);
    if (z <= 6 && Math.abs(x + 0.5) >= 13) f = -12;
    return f;
  };
  // Los costados se meten un poco hacia arriba (|x| de 15 a 13)
  const side = (y, z) => 15.5 - Math.round(smooth(y, z, 4, 47) * 1.6 + Math.max(0, z - 20) * 0.08);

  // Roca viva: manchas grandes en tres tonos con grietas un tono más oscuras (nunca el tono 1)
  const rock = (x, y, z) => {
    const k = smooth(x + y * 0.5, z + y * 0.3, 3, 51);
    if (hash(x, y, z, 53) < 70 || (((x * 3 + z * 2 + y) % 11) === 0 && hash(x >> 1, y, z >> 1, 55) < 400)) return 'piedra:2';
    return k < 0.38 ? 'piedra:2' : k < 0.82 ? 'piedra:3' : 'piedra:4';
  };
  for (let x = -16; x <= 15; x++) for (let y = -12; y <= 11; y++) {
    const t = top(x, y);
    for (let z = 0; z <= t; z++) {
      if (y < front(x, z)) continue;
      if (Math.abs(x + 0.5) > side(y, z)) continue;
      if (inHole(x, z)) continue;
      put(x, y, z, rock(x, y, z));
    }
    // Musgo encima, a manchas
    if (y >= front(x, t) && Math.abs(x + 0.5) <= side(y, t) && smooth(x, y, 3, 57) > 0.45) put(x, y, t, hash(x, y, t, 59) < 500 ? 'hierba:2' : 'hierba:3');
  }
  // Musgo colgando del frente por encima de la boca, y alguna mata al pie
  for (let x = -16; x <= 15; x++) for (let z = 26; z <= 31; z++) {
    const f = front(x, z);
    if (V.has(`${x},${f},${z}`) && hash(x, f, z, 61) < 260) put(x, f, z, 'hierba:2');
  }

  // Corteza con vetas a lo largo del tronco (como en el entibado de galería)
  const bark = (a, b, c) => {
    const k = hash(a, b, Math.floor(c / 3), 23);
    return k < 650 ? 'corteza:2' : 'corteza:3';
  };
  // Un marco de entibado a la altura de la boca: postes de 2 x 3 (x -10..-9 y 8..9) de z 0 a 23, la viga en z 24..25,
  // de x0v a x1v, con las testas claras. Detrás de los postes y de la viga, la roca hace de pared
  const frameAt = (y0, x0v, x1v) => {
    for (const px of [-10, 8]) box(px, y0, 0, px + 1, y0 + 2, HZ, (x, y, z) => bark(x, y, z));
    box(x0v, y0, 24, x1v, y0 + 2, 25, (x, y, z) => bark(z, y, x + 20));
    box(x0v, y0, 24, x0v, y0 + 2, 25, (x, y, z) => ((y + z) & 1 ? 'duramen:2' : 'duramen:1'));
    box(x1v, y0, 24, x1v, y0 + 2, 25, (x, y, z) => ((y + z) & 1 ? 'duramen:2' : 'duramen:1'));
  };
  frameAt(-12, -14, 13);                              // el de la boca, con la viga asomando a los lados
  frameAt(-2, -10, 9);                                // uno dentro
  frameAt(8, -10, 9);                                 // y otro al fondo
  // Tablas de forro entre los marcos, sobre la viga (el techo de la galería): tablones a lo largo de y en z 24
  for (let y = -9; y <= 7; y++) for (let x = -8; x <= 7; x++) if (y < -2 || y > 0) put(x, y, 24, ((x + 8) >> 2) & 1 ? 'tabla:2' : 'tabla:3');
  // Riostras por fuera de la boca: del poste al extremo de la viga, en diagonal, en el medio del fondo (y -11)
  for (let k = 0; k <= 3; k++) for (const dz of [0, 1]) {
    const z = 20 + k + dz;
    if (z > 23) continue;
    put(-11 - k, -11, z, dz ? 'tabla:3' : 'tabla:2');
    put(10 + k, -11, z, dz ? 'tabla:3' : 'tabla:2');
  }
  for (const [x, z] of [[-10, 20], [9, 20], [-14, 24], [13, 24]]) put(x, -12, z, 'hierro:3');

  // El farol, colgado del extremo derecho de la viga (x 11..13, y -12..-10): cadena de hierro de z 21 a 23,
  // sombrerete, la caja de 3 x 3 con montantes de hierro en las esquinas y el cristal encendido (luz:2, de frente
  // #ffe890), y la base
  for (let z = 21; z <= 23; z++) put(12, -11, z, z & 1 ? 'hierro:2' : 'hierro:3');
  box(11, -12, 20, 13, -10, 20, 'hierro:2');
  put(12, -11, 21, 'hierro:3');
  box(11, -12, 16, 13, -10, 19, (x, y, z) => {
    if (z === 16) return 'hierro:2';
    const corner = (x === 11 || x === 13) && (y === -12 || y === -10);
    return corner ? 'hierro:2' : 'luz:2';
  });
  put(12, -11, 15, 'hierro:2');

  // La vía (como el tramo de vía, centrada en la boca): traviesas de 2 cada 4 a lo largo de y (las mismas posiciones
  // en cada celda de 8, para que case con tramos sueltos delante), rieles de hierro en x -3 y 2 y sus clavos; todo en z 0
  for (let y = -12; y <= 11; y++) {
    const r = (y + 12) & 7;
    if (r === 1 || r === 5) {
      for (const yy of [y, y + 1]) for (let x = -4; x <= 3; x++) put(x, yy, 0, x === -4 || x === 3 || hash(x, yy, 0, 9) < 300 ? 'tabla:1' : 'tabla:2');
      put(-4, y, 0, 'hierro:1'); put(3, y + 1, 0, 'hierro:1');
    }
  }
  for (const x of [-3, 2]) box(x, -12, 0, x, 11, 0, 'hierro:3');

  vp.voxels([...V.values()]);
  return vp.save();
})()
