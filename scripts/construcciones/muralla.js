// Example of the editor API (window.voxpix): makes models/construcciones/muralla.voxpix.json.
// Tramo de muralla de 32 x 8 x 24 (4 x 1 x 3 bloques): sillares de piedra con zócalo, cornisa, adarve a 16 y parapeto
// almenado delante, mechinales y musgo en juntas, repisas y chorreones. Periodo 8 a lo largo: en fila casa sin costura.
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
  vp.newModel('muralla', 48, 24, 32);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  const has = (x, y, z) => V.has(`${x},${y},${z}`);

  // Rejilla de celdas de 8: x de -16 a 15, y de -4 a 3, z de 0 a 23 (4 x 1 x 3 celdas, todas macizas). Todo lo que
  // se repite a lo largo (sillares, almenas) va con periodo 8 en x y con junta en x = -16: puesto en fila, cada tramo
  // casa con el siguiente sin costura
  // Piedra en sillares: hiladas de 3 de alto, piezas de 4 de largo desfasadas 2 cada hilada (la junta vertical cae en
  // x múltiplo de 4 o en x + 2); la junta un tono más oscura, la cara en el 3 con piezas en el 2 y el 4; nunca el tono 1
  const st = (x, y, z) => {
    const row = Math.floor(z / 3);
    const u = x + 16 + (row & 1) * 2;
    if (z % 3 === 2 || (u & 3) === 0) return 'piedra:2';
    const k = hash((u & 31) >> 2, row, y > 0 ? 1 : 0, 11);   // la pieza que cruza el extremo, igual a los dos lados
    if (hash(x, y, z, 12) < 80) return 'piedra:2';
    return k < 200 ? 'piedra:2' : k < 820 ? 'piedra:3' : 'piedra:4';
  };

  // Zócalo (z 0..2) con todo el fondo; el lienzo del muro (z 3..13) remetido 1 por delante (y -3..3); una cornisa de
  // piedra clara (z 14..15) que vuelve a salir hasta y -4 y sostiene el parapeto
  box(-16, -4, 0, 15, 3, 2, st);
  box(-16, -3, 3, 15, 3, 13, st);
  box(-16, -4, 14, 15, 3, 15, (x, y, z) => (y === -4 ? (z === 14 ? 'piedra:3' : 'piedra:4') : st(x, y, z)));
  // El adarve: losas de piedra (z 15) de y -2 a 3, a 16 del suelo, con el pretil de atrás bajo (y 3, z 16..17)
  box(-16, -2, 15, 15, 3, 15, (x, y, z) => ((x & 3) === 0 || y === 0 ? 'piedra:2' : hash(x >> 2, y >> 1, 0, 13) < 500 ? 'piedra:3' : 'piedra:4'));
  box(-16, 3, 16, 15, 3, 17, st);
  // El parapeto de delante (y -4..-3): pretil macizo z 16..18 y almenas z 19..23, merlones de 4 (x + 16 en 2..5 de
  // cada 8) con troneras de 4 entre medias; la coronación de cada merlón y del pretil un tono más clara
  box(-16, -4, 16, 15, -3, 18, (x, y, z) => (z === 18 ? 'piedra:4' : st(x, y, z)));
  for (let x = -16; x <= 15; x++) {
    const o = (x + 16) & 7;
    if (o < 2 || o > 5) continue;
    box(x, -4, 19, x, -3, 23, (xx, y, z) => (z === 23 ? 'piedra:4' : st(xx, y, z)));
  }
  // Mechinales: un agujero de desagüe bajo la cornisa cada 8 (z 12, centrado en el merlón), negro hundido 1
  for (let x = -16; x <= 15; x++) if (((x + 16) & 7) === 3 || ((x + 16) & 7) === 4) { put(x, -3, 12, null); put(x, -2, 12, 'carbon:2'); }

  // Musgo (hierba). Primero en las juntas de abajo y sobre la repisa del zócalo; luego chorreones que bajan por la
  // cara desde la cornisa y la coronación de las almenas; los extremos (x -16 y 15) sin musgo en la cara del corte,
  // para que la junta entre tramos case. De frente baja un tono: el 3 se ve #4a8034, nunca queda en el 1
  const moss = (x, y, z, s) => (hash(x, y, z, s) < 450 ? 'hierba:2' : 'hierba:3');
  for (let x = -16; x <= 15; x++) {
    // Repisa del zócalo (z 3 delante, y -4) y juntas bajas del frente
    if (hash(x, 0, 3, 21) < 520) put(x, -4, 3, moss(x, -4, 3, 22));
    for (let z = 0; z <= 2; z++) if (hash(x, -4, z, 23) < 180 + (2 - z) * 90) put(x, -4, z, moss(x, -4, z, 24));
    // Encima de la cornisa, al pie del pretil no hay sitio: musgo sobre las almenas y el pretil (la última capa)
    if (has(x, -4, 23) && hash(x, 0, 23, 25) < 600) { put(x, -4, 23, moss(x, -4, 23, 26)); if (hash(x, 1, 23, 25) < 500) put(x, -3, 23, moss(x, -3, 23, 27)); }
    if (!has(x, -4, 19) && hash(x, 0, 18, 28) < 550) { put(x, -4, 18, moss(x, -4, 18, 29)); put(x, -3, 18, moss(x, -3, 18, 30)); }
    // Chorreones por la cara: desde la cornisa (z 13) hacia abajo, de largo variable, en el lienzo remetido (y -3)
    const run = hash(x >> 1, 0, 0, 31) % 10;
    if (run >= 4) for (let z = 13; z >= 13 - (run - 3); z--) if (has(x, -3, z) && hash(x, -3, z, 32) < 750) put(x, -3, z, moss(x, -3, z, 33));
    // Desde la coronación del pretil, por la cara del parapeto (y -4), cortos
    const run2 = hash(x >> 1, 0, 1, 34) % 8;
    if (run2 >= 5) for (let z = 18; z >= 18 - (run2 - 4); z--) if (has(x, -4, z) && hash(x, -4, z, 35) < 700) put(x, -4, z, moss(x, -4, z, 36));
    // Matas en el adarve, contra el pretil de atrás
    if (hash(x, 2, 16, 37) < 300) put(x, 2, 16, moss(x, 2, 16, 38));
  }
  // Los extremos: la cara del corte (x -16 y x 15) siempre en piedra y con el mismo perfil a los dos lados: el musgo
  // que va dentro de la piedra vuelve a piedra, las matas que sobresalen (la repisa y el adarve) se quitan
  for (const x of [-16, 15]) for (let y = -4; y <= 3; y++) for (let z = 0; z <= 23; z++) {
    const k = `${x},${y},${z}`;
    if (V.has(k) && V.get(k)[3].startsWith('hierba')) put(x, y, z, (y === -4 && z === 3) || (y === 2 && z === 16) ? null : st(x, y, z));
  }

  vp.voxels([...V.values()]);
  return vp.save();
})()
