// Example of the editor API (window.voxpix): makes models/construcciones/casa-entramado.voxpix.json.
// Casa de entramado de dos plantas, de 40 x 40 x 48 (5 x 5 x 6 bloques), pensada para trocearse en celdas de 8: muros
// de 2 de grueso solo en las celdas del borde, vigas oscuras con relleno de yeso sobre un zócalo de piedra, la planta
// de arriba en voladizo sobre las cabezas de las viguetas. Dentro, 3 x 3 celdas vacías en cada planta: la de abajo de
// z 0 a 15, el forjado en la celda de z 16 a 23 y la de arriba de z 24 a 39. Puerta abierta de 8 x 16 en su celda,
// ventanas encendidas en las dos plantas, tejado de teja roja quebrado (más empinado en el alero) y chimenea de piedra.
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
  vp.newModel('casa-entramado', 56, 56, 56);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x e y de -20 a 19, z de 0 a 47. Las celdas de dentro (x e y de -12 a 11) no llevan nada de
  // z 0 a 15 ni de z 24 a 39. Planta baja: muros en x -16..-15 y 14..15, y -16..-15 y 14..15, hasta z 19. Forjado de
  // z 20 a 23. Planta alta, 2 más afuera: x -18..-17 y 16..17, y -18..-17 y 16..17
  const L0 = -16, L1 = 15, U0 = -18, U1 = 17;
  // La cara de arriba de la teja en cada y (d: distancia a la orilla del alero). Quebrado: de 36 a 43 en las celdas del
  // borde (d 0..8) y de 43 a 46 sobre las de dentro, para que por debajo quede a 41 o más sobre la planta alta
  const roofTop = (y) => {
    const d = Math.min(y + 20, 19 - y);
    return d <= 8 ? 36 + Math.round((d * 7) / 8) : 43 + Math.round(((d - 8) * 3) / 11);
  };

  // Piedra en sillares: hiladas de 2 de alto, juntas desfasadas; la junta un tono más oscura, nunca el tono 1
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const joint = ((x + y + ((z >> 1) & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };
  // Viga de madera oscura con vetas (de frente baja un tono y queda en el 1-2, no en el contorno)
  const beam = (a, b) => (hash(a, b, 0, 5) < 250 ? 'corteza:3' : 'corteza:2');
  // Yeso del relleno: casi todo el tono claro, con alguna mancha un tono más oscura
  const plaster = (x, y, z) => (hash(x, y, z, 9) < 120 ? 'yeso:2' : 'yeso:3');

  // El entramado de un muro: a a lo largo (de a0 a a1, en coordenadas del modelo), z la altura. 'B' viga, 'P' relleno.
  // f: { zs: durmiente, zc: z desde la que empieza la carrera, mid: travesaño, posts: a de los pies derechos (2 de
  // ancho), braces: [a0, a1, sentido, zb0, zb1] tornapuntas en diagonal }
  const frame = (a, z, a0, a1, f) => {
    if (z === f.zs || z >= f.zc) return 'B';
    if (a <= a0 + 1 || a >= a1 - 1) return 'B';
    for (const p of f.posts) if (a === p || a === p + 1) return 'B';
    if (z === f.mid) return 'B';
    for (const [b0, b1, dir, zb0, zb1] of f.braces) {
      if (a < b0 || a > b1 || z < zb0 || z > zb1) continue;
      const t = Math.round(((a - b0) / (b1 - b0)) * (zb1 - zb0 - 1));
      const zz = dir > 0 ? zb0 + t : zb1 - 1 - t;
      if (z === zz || z === zz + 1) return 'B';
    }
    return 'P';
  };
  const wallPix = (x, y, z, f) => (f === 'B' ? beam(x + y, z) : plaster(x, y, z));

  // Planta baja: zócalo de piedra z 0..2, durmiente z 3, travesaño z 10, carrera z 18..19
  const g = (posts, braces) => ({ zs: 3, zc: 18, mid: 10, posts, braces });
  const lowF = g([-6, 4], [[-14, -8, 1, 4, 10], [6, 12, -1, 4, 10]]);
  const lowS = g([-6, 4], [[-14, -8, 1, 4, 10], [6, 13, -1, 4, 10]]);
  for (const y of [L0, L0 + 1, L1 - 1, L1]) for (let x = L0; x <= L1; x++) for (let z = 0; z <= 19; z++)
    put(x, y, z, z <= 2 ? st(x, y, z) : wallPix(x, y, z, frame(x, z, L0, L1, lowF)));
  for (const x of [L0, L0 + 1, L1 - 1, L1]) for (let y = L0; y <= L1; y++) for (let z = 0; z <= 19; z++)
    put(x, y, z, z <= 2 ? st(x, y, z) : wallPix(x, y, z, frame(y, z, L0, L1, lowS)));

  // Planta alta: durmiente z 24, carrera desde z 34 en fachada y trasera; en los hastiales sigue hasta debajo de la
  // teja con el pendolón (y -1..0) y un tirante en z 38
  const upF = { zs: 24, zc: 34, mid: -1, posts: [-6, 4], braces: [[-16, -13, 1, 25, 33], [13, 16, -1, 25, 33]] };
  for (const y of [U0, U0 + 1, U1 - 1, U1]) for (let x = U0; x <= U1; x++) for (let z = 24; z <= 35; z++)
    put(x, y, z, wallPix(x, y, z, frame(x, z, U0, U1, upF)));
  // El ancho de la carrera de arriba, para que no quede rendija bajo la teja (y -17 y 16 hasta z 36)
  for (let x = U0; x <= U1; x++) { put(x, U0 + 1, 36, beam(x, 36)); put(x, U1 - 1, 36, beam(x, 36)); }
  const upS = { zs: 24, zc: 99, mid: 34, posts: [-1], braces: [[-15, -10, 1, 25, 33], [9, 14, -1, 25, 33]] };
  for (const x of [U0, U0 + 1, U1 - 1, U1]) for (let y = U0; y <= U1; y++) {
    const top = Math.max(35, roofTop(y) - 3);
    for (let z = 24; z <= top; z++) {
      const f = z <= 34 ? frame(y, z, U0, U1, upS) : (y === -1 || y === 0 || z === 38) ? 'B' : 'P';
      put(x, y, z, wallPix(x, y, z, f));
    }
  }

  // El forjado (z 20..23): tablas de suelo en z 22..23 de punta a punta de la planta alta; debajo, en z 20..21, la
  // carrera de los muros de abajo y las viguetas cada 4, cuyas cabezas asoman en el voladizo
  box(U0, U0, 22, U1, U1, 23, (x, y, z) => (x === U0 || x === U1 || y === U0 || y === U1) ? beam(x + y, z) : (hash(x, y, z, 21) < 200 ? 'tabla:2' : 'tabla:3'));
  for (let y = U0; y <= U1; y++) for (let x = U0; x <= U1; x++) {
    const onWall = (x >= L0 && x <= L1 && (y === L0 || y === L0 + 1 || y === L1 - 1 || y === L1)) ||
      (y >= L0 && y <= L1 && (x === L0 || x === L0 + 1 || x === L1 - 1 || x === L1));
    const sideOut = x < L0 || x > L1;
    const joist = sideOut ? (y & 3) === 0 : (x & 3) === 0;
    if (onWall || joist) for (const z of [20, 21]) put(x, y, z, onWall ? beam(x + y, z + 1) : 'corteza:3');
  }

  // La puerta, abierta, en su celda (x -4..3, y -20..-13): de z 0 a 15 no queda nada, 8 de ancho y 16 de alto. Las
  // jambas en las celdas de al lado (x -6..-5 y 4..5) y el dintel encima (z 16..17); un escalón de piedra no: la
  // celda queda limpia
  box(-4, L0, 0, 3, L0 + 1, 17, null);
  box(-6, L0, 0, -5, L0 + 1, 17, (x, y, z) => (z <= 2 ? st(x, y, z) : beam(x, z)));
  box(4, L0, 0, 5, L0 + 1, 17, (x, y, z) => (z <= 2 ? st(x, y, z) : beam(x, z)));
  box(-6, L0, 16, 5, L0 + 1, 17, (x, y, z) => beam(x, z));

  // Ventana encendida: hueco de 4 x 5 (z0..z0+4), cristal hundido uno con parteluz en cruz de madera oscura, alféizar
  // de madera clara que asoma uno y dintel. El cristal en el tono del medio: de frente se ve #ffe890.
  // alongX: el muro va a lo largo de x; a0: primera a del hueco; out/inn: capas de fuera y dentro; s: hacia fuera
  const windowAt = (alongX, a0, out, inn, s, z0) => {
    const P = (a, w, z, m) => (alongX ? put(a, w, z, m) : put(w, a, z, m));
    for (let a = a0; a <= a0 + 3; a++) for (let z = z0; z <= z0 + 4; z++) {
      P(a, out, z, null);
      P(a, inn, z, z === z0 + 2 || a === a0 + 1 ? 'corteza:2' : 'luz:2');
    }
    for (let a = a0 - 1; a <= a0 + 4; a++) { P(a, out, z0 - 1, 'duramen:2'); P(a, out + s, z0 - 1, 'duramen:2'); P(a, out, z0 + 5, 'corteza:2'); }
  };
  // Planta baja (z 6..10): dos en la fachada, dos detrás, una en cada costado
  for (const a of [-12, 8]) { windowAt(true, a, L0, L0 + 1, -1, 6); windowAt(true, a, L1, L1 - 1, 1, 6); }
  windowAt(false, -2, L0, L0 + 1, -1, 6);
  windowAt(false, -2, L1, L1 - 1, 1, 6);
  // Planta alta (z 28..32): tres en la fachada y tres detrás, dos en el hastial izquierdo y una en el derecho
  for (const a of [-12, -2, 8]) { windowAt(true, a, U0, U0 + 1, -1, 28); windowAt(true, a, U1, U1 - 1, 1, 28); }
  windowAt(false, -9, U0, U0 + 1, -1, 28);
  windowAt(false, 6, U0, U0 + 1, -1, 28);
  windowAt(false, -9, U1, U1 - 1, 1, 28);

  // El tejado de teja roja: 3 de grueso en vertical bajo roofTop(y), de x -20 a 19 (alero de 2) y de y -20 a 19.
  // Hiladas de 2 a lo largo de la pendiente con las juntas desfasadas, en los tonos 2 y 3 (nunca el 1)
  const tile = (x, y, z) => {
    const d = Math.min(y + 20, 19 - y);
    const row = d >> 1;
    if (((x + (row & 1) * 2) & 3) === 0) return 'oxido:2';
    if ((d & 1) === 0 && z === roofTop(y)) return 'oxido:2';
    return hash(x, y, z, 41) < 150 ? 'oxido:2' : 'oxido:3';
  };
  for (let y = -20; y <= 19; y++) {
    const t = roofTop(y);
    for (let x = -20; x <= 19; x++) for (let z = t - 2; z <= t; z++) put(x, y, z, tile(x, y, z));
  }
  // El canto del alero en madera y el caballete de teja curva encima (z 47)
  for (let x = -20; x <= 19; x++) for (const y of [-20, 19]) put(x, y, roofTop(y) - 3, 'tabla:2');
  for (let x = -20; x <= 19; x++) for (const y of [-1, 0]) put(x, y, roofTop(y) + 1, (x & 3) === 0 ? 'oxido:2' : 'oxido:3');

  // La chimenea de piedra, en la celda del borde del hastial derecho (x 12..15, y 3..6): sube desde el suelo de la
  // planta alta y pasa la teja hasta z 46, con una corona más ancha en z 47 y la boca negra
  box(12, 3, 24, 15, 6, 46, st);
  box(11, 2, 47, 16, 7, 47, st);
  box(12, 3, 47, 15, 6, 47, 'carbon:1');

  vp.voxels([...V.values()]);
  return vp.save();
})()
