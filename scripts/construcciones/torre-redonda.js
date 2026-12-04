// Example of the editor API (window.voxpix): makes models/construcciones/torre-redonda.voxpix.json.
// Torre redonda de piedra de 32 x 32 x 64 (4 x 4 x 8 bloques): fuste en sillares con zócalo, aspilleras y una ventana
// encendida; hueca por dentro en 2 x 2 celdas libres hasta z 40, puerta de 8 x 16 en su celda con arco de dovelas,
// matacán sobre ménsulas, terraza de tablones con parapeto almenado y un mástil de hierro con banderín de tela.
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
  vp.newModel('torre-redonda', 48, 48, 72);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x e y de -16 a 15, z de 0 a 63. El centro de la planta está en (0, 0) entre vóxeles: la
  // distancia se mide desde el centro de cada vóxel. Las 2 x 2 celdas de dentro (x -8..7, y -8..7) quedan vacías de
  // z 0 a 39; de z 40 a 47 son el suelo de la terraza (celda sólida). La puerta, en la celda x -8..-1, y -16..-9
  const dist = (x, y) => Math.hypot(x + 0.5, y + 0.5);
  const ang = (x, y) => Math.atan2(y + 0.5, x + 0.5);                 // de -pi a pi
  const inner = (x, y) => x >= -8 && x <= 7 && y >= -8 && y <= 7;
  const R_IN = 11.5;                                                  // la cara de dentro, redonda, fuera de las celdas libres

  // Piedra en sillares: hiladas de 3 de alto; a lo largo del muro, piezas de unos 5 de arco desfasadas cada hilada.
  // La junta un tono más oscura (el 2), la cara de la piedra en el 3 con piezas sueltas en el 2 y el 4; nunca el tono 1
  const st = (x, y, z) => {
    const row = Math.floor(z / 3);
    const u = Math.floor((ang(x, y) + Math.PI) * 14.5 + (row & 1) * 2.5);
    const piece = Math.floor(u / 5);
    if (z % 3 === 2 || u % 5 === 0) return 'piedra:2';
    const k = hash(piece, row, 0, 11);
    const n = hash(x, y, z, 12);
    if (n < 90) return 'piedra:2';
    return k < 200 ? 'piedra:2' : k < 820 ? 'piedra:3' : 'piedra:4';
  };
  // Un anillo de radio exterior r de z0 a z1, sin tocar las celdas libres
  const ring = (z0, z1, r, rin, m) => {
    for (let z = z0; z <= z1; z++) for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
      const d = dist(x, y);
      if (d < r && d >= rin && !(inner(x, y) && z <= 39)) put(x, y, z, m(x, y, z));
    }
  };

  // Zócalo de 3 un poco más ancho (radio 15), el fuste (radio 14) hasta z 35
  ring(0, 2, 15, R_IN, st);
  ring(3, 35, 14, R_IN, st);
  // Matacán: ménsulas de 3 escalones cada 30 grados (z 36..39) que salen del fuste hasta el radio 16, y encima el
  // anillo entero (z 40..43); entre ménsulas el fuste sigue a radio 14
  ring(36, 39, 14, R_IN, st);
  for (let z = 36; z <= 39; z++) for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
    const d = dist(x, y);
    const a = ((ang(x, y) + Math.PI) / (Math.PI / 6)) % 1;             // 12 ménsulas
    if (d >= 14 && d < 14 + (z - 35) * 0.5 && (a < 0.28 || a > 0.72)) put(x, y, z, 'piedra:3');
  }
  // Anillo del matacán y el suelo de la terraza: disco entero de z 40 a 43 (losas arriba en tablones de madera)
  ring(40, 43, 16, 0, (x, y, z) => (dist(x, y) >= 13 ? st(x, y, z) : z === 43 ? (hash(x >> 1, 0, 0, 7) < 500 ? 'tabla:2' : 'tabla:3') : 'piedra:2'));
  // El canto de abajo del matacán una hilada más oscura, para que se lea el vuelo
  ring(40, 40, 16, 14, () => 'piedra:2');
  // Parapeto (z 44..49) y almenas (z 50..55): 12 merlones de 15 grados con 12 troneras entre medias; la coronación
  // de cada merlón un tono más clara
  ring(44, 49, 16, 13.5, st);
  for (let z = 50; z <= 55; z++) for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
    const d = dist(x, y);
    const a = ((ang(x, y) + Math.PI) / (Math.PI / 6) + 0.25) % 1;
    if (d < 16 && d >= 13.5 && a < 0.5) put(x, y, z, z === 55 ? 'piedra:4' : st(x, y, z));
  }

  // Aspilleras: ranuras de 3 x 6 hundidas 1 en el muro, el fondo en negro de carbón (tono 2, nunca el 1). Una
  // encima de la puerta (z 22..27) y dos en cada lado, a 90 grados, a dos alturas
  const slit = (deg, z0) => {
    const a = (deg * Math.PI) / 180;
    for (let z = z0; z <= z0 + 5; z++) for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
      const d = dist(x, y);
      if (d < 12 || d >= 14.2) continue;
      let da = Math.abs(ang(x, y) - a);
      if (da > Math.PI) da = 2 * Math.PI - da;
      if (da * d > 1.6) continue;
      put(x, y, z, d < 13 ? 'carbon:2' : null);
    }
  };
  slit(-90 - 14, 22);                                  // encima de la puerta (la puerta está a la izquierda del eje)
  slit(0, 12); slit(0, 26); slit(180, 12); slit(180, 26); slit(90, 18);
  // Ventana encendida en el lado derecho, alta (z 28..32), hundida 1: el cristal en el tono del medio, con el parteluz
  for (let z = 28; z <= 32; z++) for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
    const d = dist(x, y);
    if (d < 12 || d >= 14.2 || Math.abs(y + 0.5) > 2.1 || x < 0) continue;
    put(x, y, z, d < 13 ? (z === 30 ? 'corteza:2' : 'luz:2') : null);
  }

  // La puerta: la celda x -8..-1, y -16..-9 vacía de z 0 a 15 (8 de ancho, 16 de alto). Encima, el arco de medio
  // punto (z 16..19) y las dovelas de piedra clara alrededor, en las celdas de al lado y en la de encima
  box(-8, -16, 0, -1, -9, 15, null);
  const archTop = (x) => 16 + Math.round(Math.sqrt(Math.max(0, 16 - (x + 4.5) * (x + 4.5) + 4)) - 1);
  for (let y = -16; y <= -9; y++) for (let x = -8; x <= -1; x++) {
    const t = archTop(x);
    for (let z = 16; z <= t; z++) put(x, y, z, null);
  }
  for (let y = -16; y <= -9; y++) for (let x = -10; x <= 1; x++) for (let z = 0; z <= 21; z++) {
    if (!V.has(`${x},${y},${z}`)) continue;
    const jamb = (x === -10 || x === -9 || x === 0 || x === 1) && z <= 15;
    const vous = z >= 16 && x >= -9 && x <= 0 && z <= archTop(x < -4 ? x + 1 : x - 1) + 1 && !(x >= -8 && x <= -1 && z <= archTop(x));
    if (jamb || vous) put(x, y, z, (z + (x & 1)) % 3 === 0 ? 'piedra:3' : 'piedra:4');
  }
  // Sin umbral: la celda de la puerta queda entera libre

  // Musgo en el zócalo: matas de hierba sobre la repisa (z 3, entre radio 14 y 15) y alguna mancha en la primera hilada
  for (let y = -16; y <= 15; y++) for (let x = -16; x <= 15; x++) {
    const d = dist(x, y);
    if (d >= 14 && d < 15 && !(x >= -8 && x <= -1 && y <= -9) && hash(x, y, 3, 21) < 330) put(x, y, 3, hash(x, y, 3, 22) < 500 ? 'hierba:2' : 'hierba:3');
    if (d >= 14 && d < 15) for (let z = 0; z <= 2; z++) if (V.has(`${x},${y},${z}`) && hash(x, y, z, 23) < 120) put(x, y, z, 'hierba:2');
  }

  // El mástil, de hierro, en el centro de la terraza (z 44..63), con un remate de latón; el banderín de tela, un
  // triángulo de 10 de largo y 7 de alto hacia +x, plano en y (de frente se ve entero), con una franja más clara
  box(-1, -1, 44, 0, 0, 62, 'hierro:2');
  box(-1, -1, 63, 0, 0, 63, 'laton:2');
  for (let x = 1; x <= 10; x++) {
    const h = Math.round(3.5 * (1 - (x - 1) / 10));
    for (let z = 59 - h; z <= 59 + h; z++) put(x, -1, z, Math.abs(z - 59) <= 0 && x <= 7 ? 'tela:3' : (x + z) % 5 === 0 ? 'tela:2' : 'tela:3');
  }
  for (let x = 1; x <= 10; x++) {
    const h = Math.round(3.5 * (1 - (x - 1) / 10));
    for (let z = 59 - h; z <= 59 + h; z++) if (Math.abs(z - 59) === 1 && x <= 8) put(x, -1, z, 'tela:2');
  }

  vp.voxels([...V.values()]);
  return vp.save();
})()
