// Example of the editor API (window.voxpix): makes models/construcciones/arco-portal.voxpix.json.
// Arco de piedra de 32 x 16 x 32 (4 x 2 x 4 bloques), troceable en celdas de 8: dos pilares de sillería sobre un
// zócalo, arco de medio punto con dovelas y clave, una viga de madera con flejes de hierro encima y dos antorchas
// encendidas en el frente de los pilares. El paso libre, las dos celdas del medio enteras: 16 de ancho y 16 de alto.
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
  vp.newModel('arco-portal', 48, 32, 40);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -16 a 15, y de -8 a 7, z de 0 a 31. Los pilares en las celdas de los lados
  // (x -16..-9 y 8..15); en las del medio (x -8..7) no hay nada de z 0 a 15, y el arco empieza en z 16
  // Sillares de 4 de alto, juntas desfasadas cada hilada; cada sillar con su tono y alguna mancha de musgo abajo
  const ashlar = (x, y, z) => {
    const u = x + y + ((z >> 2) & 1) * 2;
    if ((z & 3) === 0 || (u & 3) === 0) return 'piedra:2';
    const k = hash(u >> 2, 0, z >> 2, 13);
    if (z <= 5 && hash(x, y, z, 14) < 160) return 'hierba:2';
    return k < 550 ? 'piedra:3' : k < 850 ? 'piedra:4' : 'piedra:2';
  };

  // El zócalo: dos peldaños bajo cada pilar (z 0 entero, z 1 metido uno), en piedra clara
  for (const [a, b] of [[-16, -9], [8, 15]]) {
    box(a, -8, 0, b, 7, 0, (x, y, z) => (hash(x, y, z, 3) < 300 ? 'piedra:3' : 'piedra:4'));
    box(a === -16 ? -15 : 8, -7, 1, a === -16 ? -9 : 14, 6, 1, (x, y, z) => (hash(x, y, z, 4) < 300 ? 'piedra:3' : 'piedra:4'));
  }
  // Los pilares: x -15..-9 y 8..14, y -6..5, de z 2 a 27, con una imposta clara en z 15..16 (enrasada)
  for (const [a, b] of [[-15, -9], [8, 14]]) box(a, -6, 2, b, 5, 27, (x, y, z) => (z === 15 || z === 16 ? 'piedra:4' : ashlar(x, y, z)));

  // El arco de medio punto: centro en x -0.5, z 15.5, luz de 16 (x -8..7). Dentro del radio 8, vacío; de 8 a 11.5,
  // las dovelas (9 en el semicírculo, alternando tono, la junta un tono más oscura); la del medio es la clave, que
  // asoma uno por delante y por detrás. Fuera, el tímpano de sillería hasta z 27
  const NV = 9;
  for (let x = -8; x <= 7; x++) for (let z = 16; z <= 27; z++) {
    const dx = x + 0.5, dz = z - 15.5, r = Math.hypot(dx, dz);
    if (r < 8) continue;
    for (let y = -6; y <= 5; y++) {
      if (r >= 11.5) { put(x, y, z, ashlar(x, y, z)); continue; }
      const a = Math.atan2(dz, dx) / Math.PI * NV;            // 0..9 de derecha a izquierda
      const i = Math.floor(a), f = a - i;
      if (f < 0.12 && i > 0) { put(x, y, z, 'piedra:2'); continue; }
      put(x, y, z, i === 4 ? 'piedra:4' : (i & 1) ? 'piedra:3' : 'piedra:4');
    }
    // La clave asoma uno por las dos caras
    const a = Math.atan2(dz, dx) / Math.PI * NV;
    if (r < 11.5 && Math.floor(a) === 4 && (a - 4) >= 0.12) { put(x, -7, z, 'piedra:4'); put(x, 6, z, 'piedra:4'); }
  }

  // La viga de madera encima (z 28..30), de punta a punta (x -16..15), 6 de fondo (y -3..2), con vetas a lo largo,
  // las cabezas más claras y cuatro flejes de hierro
  box(-16, -3, 28, 15, 2, 30, (x, y, z) => {
    if (x === -11 || x === -4 || x === 3 || x === 10) return 'hierro:2';
    if (x === -16 || x === 15) return 'duramen:2';
    return hash(0, y, z, 71) + (hash(x, y, z, 72) % 200) < 500 ? 'corteza:2' : 'corteza:3';
  });
  // Las albardillas de piedra sobre la viga, encima de cada pilar (z 31), con un poco de musgo
  for (const [a, b] of [[-15, -9], [8, 14]]) box(a, -4, 31, b, 3, 31, (x, y, z) => (hash(x, y, z, 81) < 120 ? 'hierba:3' : hash(x, y, z, 82) < 500 ? 'piedra:3' : 'piedra:4'));

  // Las dos antorchas, en el frente de cada pilar (cara y -6): una placa y un brazo de hierro, el mango de madera
  // (2 de ancho, y -8) con la cabeza envuelta, y la llama de z 14 a 17, del naranja al amarillo claro arriba
  for (const xa of [-13, 11]) {
    box(xa, -7, 9, xa + 1, -7, 10, 'hierro:2');
    box(xa, -8, 9, xa + 1, -8, 12, 'tabla:3');
    box(xa, -8, 13, xa + 1, -8, 13, 'cuero:3');
    box(xa, -8, 14, xa + 1, -7, 14, 'llama:3');
    box(xa, -8, 15, xa + 1, -8, 15, 'llama:3'); put(xa, -7, 15, 'llama:4');
    put(xa, -8, 16, 'llama:4'); put(xa + 1, -8, 16, 'llama:3');
    put(xa, -8, 17, 'llama:4');
  }

  vp.voxels([...V.values()]);
  return vp.save();
})()
