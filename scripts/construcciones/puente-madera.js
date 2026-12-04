// Example of the editor API (window.voxpix): makes models/construcciones/puente-madera.voxpix.json.
// Puente de tablas de 24 x 32 x 16 (3 x 4 x 2 bloques), para cruzar a lo largo de y: en la fila de abajo, pilotes,
// tres vigas y el tablero de tablones atravesados arriba del todo (z 7), para que se pise en z 8; en la de arriba, una
// barandilla a cada lado (postes, larguero, tornapuntas en cruz y pasamanos) solo en las celdas de los lados.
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
  vp.newModel('puente-madera', 48, 48, 24);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -12 a 11, y de -16 a 15, z de 0 a 15. Abajo (z 0..7) el tablero en las tres
  // columnas; arriba (z 8..15) las barandillas, en las celdas de los lados (x -12..-5 y 4..11); la columna del medio
  // de arriba (x -4..3) queda libre en todo el largo
  const XL = -12, XR = 10;                            // x de la izquierda de cada barandilla (2 de grueso)
  const DECK = 7;                                     // z de los tablones

  // Pilotes de 2 x 2 bajo las vigas, en las puntas y en el medio (z 0..4), con un travesaño que los ata (z 3)
  for (const x0 of [-10, -1, 8]) for (const y0 of [-16, -1, 14]) box(x0, y0, 0, x0 + 1, y0 + 1, 4, (x, y, z) => (hash(x, y, z, 2) < 300 ? 'corteza:2' : 'corteza:3'));
  for (const y0 of [-16, -1, 14]) box(-9, y0, 3, 8, y0, 3, (x) => (hash(x, y0, 3, 4) < 300 ? 'corteza:2' : 'corteza:3'));
  // Las tres vigas de madera oscura a lo largo de y, bajo el tablero (z 5..6)
  for (const x0 of [-10, -1, 8]) box(x0, -16, 5, x0 + 1, 15, 6, (x, y, z) => (hash(x, y, z, 3) < 250 ? 'corteza:3' : 'corteza:2'));
  // El tablero: tablones de 2 de ancho atravesados de lado a lado, cada uno de su tono y con vetas; la junta entre
  // tablones, un tono más oscura (en la cara de arriba sube uno y no llega al contorno). Clavos de hierro sobre cada viga
  for (let y = -16; y <= 15; y++) {
    const p = (y + 16) >> 1;
    const base = [3, 2, 3, 4][hash(p, 0, 0, 12) % 4];
    for (let x = XL; x <= XR + 1; x++) {
      let t = base;
      if (((y + 16) & 1) === 1 && hash(p, 0, 0, 13) < 600) t = Math.max(2, base - 1);
      if (hash(x, y, DECK, 14) < 90) t = t === 2 ? 3 : t - 1;
      put(x, y, DECK, `tabla:${t}`);
    }
    if (((y + 16) & 1) === 0) for (const x of [-10, 0, 9]) put(x, y, DECK, 'hierro:3');
  }
  // Tablones con el canto un poco más largo cada dos, colgando uno bajo el tablero, para que el borde no sea recto
  for (let y = -16; y <= 15; y++) if (((y + 16) >> 1) % 2 === 1) for (const x of [XL, XR + 1]) put(x, y, DECK - 1, 'tabla:2');

  // Las barandillas (z 8..15): postes de 2 x 2 (z 8..14) cada 8 en y y en las puntas, un larguero por fuera en
  // z 11, el pasamanos de 2 de ancho arriba (z 15) en madera de duramen y una cruz de tornapuntas en cada vano
  const posts = [-16, -9, -1, 7, 14];
  for (const x0 of [XL, XR]) {
    const out = x0 === XL ? XL : XR + 1;               // la capa de fuera
    for (const y0 of posts) box(x0, y0, 8, x0 + 1, y0 + 1, 14, (x, y, z) => (hash(x, y, z, 21) < 300 ? 'corteza:2' : 'corteza:3'));
    for (let y = -16; y <= 15; y++) {
      put(x0, y, 15, hash(x0, y, 15, 22) < 200 ? 'duramen:2' : 'duramen:3');
      put(x0 + 1, y, 15, hash(x0 + 1, y, 15, 22) < 200 ? 'duramen:2' : 'duramen:3');
      if (!V.has(`${out},${y},11`)) put(out, y, 11, hash(out, y, 11, 23) < 250 ? 'tabla:2' : 'tabla:3');
    }
    // La cruz de cada vano entre dos postes: dos diagonales de z 8 a 14 en la capa de dentro
    const inn = out === XL ? XL + 1 : XR;
    for (let k = 0; k + 1 < posts.length; k++) {
      const a = posts[k] + 2, b = posts[k + 1] - 1;
      for (let y = a; y <= b; y++) {
        const t = (y - a) / Math.max(1, b - a);
        for (const z of [8 + Math.round(t * 6), 14 - Math.round(t * 6)]) if (z !== 11) put(inn, y, z, 'tabla:3');
      }
    }
  }
  // Los remates de los postes de las puntas, en hierro sobre el pasamanos (z 15)
  for (const x0 of [XL, XR]) for (const y0 of [-16, 14]) for (let dx = 0; dx <= 1; dx++) for (let dy = 0; dy <= 1; dy++) put(x0 + dx, y0 + dy, 15, 'hierro:2');

  vp.voxels([...V.values()]);
  return vp.save();
})()
