// Example of the editor API (window.voxpix): makes models/construcciones/granero.voxpix.json.
// Granero de 48 x 48 x 40 (6 x 6 x 5 bloques), pensado para trocearse en celdas de 8: el granero de tablas ocupa 4 x 4
// celdas al fondo a la izquierda, con los muros solo en las celdas del borde y 2 x 2 celdas vacías dentro hasta z 16;
// portón de dos hojas abiertas contra la fachada (hueco de 16 x 16 en su celda), henil en el hastial con garrucha y
// tejado de paja a dos aguas. Delante y a la derecha, un corral con cerca de madera, abrevadero y pacas de heno.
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
  vp.newModel('granero', 48, 48, 48);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x e y de -24 a 23, z de 0 a 39. El granero, en x -24..7 e y -8..23 (4 x 4 celdas); sus
  // celdas de dentro (x -16..-1, y 0..15, z 0..15) no llevan nada. Muros de 2: x -22..-21 y 4..5, y -6..-5 y 20..21.
  // El resto (y -24..-9 delante, x 8..23 a la derecha) es el corral
  const X0 = -22, X1 = 5, Y0 = -6, Y1 = 21;
  const EAVE = 18;                                   // z de arriba de la paja en el alero (x -24 y 7)
  // La cara de arriba de la paja en cada x: sube de 18 a 38 de la orilla al caballete (x -9..-8)
  const roofTop = (x) => EAVE + Math.round((Math.min(x + 24, 7 - x) * 20) / 15);

  // Piedra del zócalo en sillares; la junta un tono más oscura, nunca el tono 1
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const joint = ((x + y + (z & 1) * 2) & 3) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };
  // Tablas verticales con tapajuntas: cada 4 un listón de madera oscura; las tablas, de un tono por tabla con vetas
  const boards = (u, x, y, z) => {
    if ((u & 3) === 0) return 'corteza:2';
    const b = hash(u >> 2, 0, 0, 7) < 500 ? 3 : 2;
    return hash(x, y, z, 8) < 120 ? `tabla:${b === 3 ? 2 : 3}` : `tabla:${b}`;
  };
  const beam = (a, b) => (hash(a, b, 0, 5) < 250 ? 'corteza:3' : 'corteza:2');

  // Muros largos (x -22..-21 y 4..5): u = y; zócalo z 0..1, tablas hasta z 17, una carrera oscura en z 16..17 y un
  // travesaño en z 9; los pies derechos de las esquinas, 2 x 2 de madera oscura
  for (const x of [X0, X0 + 1, X1 - 1, X1]) for (let y = Y0; y <= Y1; y++) for (let z = 0; z <= 17; z++) {
    let m;
    if (z <= 1) m = st(x, y, z);
    else if (z >= 16 || z === 9 || y <= Y0 + 1 || y >= Y1 - 1) m = beam(y, z);
    else m = boards(y + 2, x, y, z);
    put(x, y, z, m);
  }
  // Hastiales (y -6..-5 y 20..21): u = x; hasta debajo de la paja, con la carrera en z 16..17
  for (const y of [Y0, Y0 + 1, Y1 - 1, Y1]) for (let x = X0; x <= X1; x++) {
    for (let z = 0; z <= roofTop(x) - 3; z++) {
      let m;
      if (z <= 1) m = st(x, y, z);
      else if (z === 16 || z === 17 || x <= X0 + 1 || x >= X1 - 1) m = beam(x, z);
      else m = boards(x + 2, x, y, z);
      put(x, y, z, m);
    }
  }
  // Ventanuco en cada muro largo (y 6..9, z 7..11): hueco con marco de madera clara y un postigo abierto
  for (const [x, xo, s] of [[X0, X0 + 1, -1], [X1, X1 - 1, 1]]) {
    box(Math.min(x, xo), 6, 7, Math.max(x, xo), 9, 11, null);
    for (let y = 5; y <= 10; y++) { put(x, y, 6, 'duramen:2'); put(x + s, y, 6, 'duramen:2'); put(x, y, 12, 'duramen:2'); }
    for (let z = 7; z <= 11; z++) { put(x, 5, z, 'duramen:2'); put(x, 10, z, 'duramen:2'); }
    box(x + s, 1, 7, x + s, 4, 11, (xx, y, z) => (y === 1 || z === 9 ? 'corteza:3' : 'tabla:3'));
  }

  // El portón, en su celda (x -16..-1, y -8..-1): de z 0 a 15 no queda nada, 16 de ancho y 16 de alto. Las jambas en
  // las celdas de al lado (x -18..-17 y 0..1) y el dintel encima (z 16..17)
  box(-16, Y0, 0, -1, Y0 + 1, 17, null);
  box(-18, Y0, 0, -17, Y0 + 1, 17, (x, y, z) => (z <= 1 ? st(x, y, z) : beam(x, z)));
  box(0, Y0, 0, 1, Y0 + 1, 17, (x, y, z) => (z <= 1 ? st(x, y, z) : beam(x, z)));
  box(-18, Y0, 16, 1, Y0 + 1, 17, (x, y, z) => beam(x, z));
  // Las dos hojas, abiertas del todo contra la fachada (y -7), fuera de la celda de la puerta: tablas claras con
  // marco y la cruz de San Andrés en madera de duramen, y bisagras de hierro en el lado de la jamba
  const leaf = (xa, xb, hinge) => {
    for (let x = xa; x <= xb; x++) for (let z = 1; z <= 15; z++) {
      const u = x - xa, w = xb - xa;
      const t = (z - 1) / 14;
      const diag = Math.abs(u - Math.round(t * w)) <= 0 || Math.abs(u - Math.round((1 - t) * w)) <= 0;
      let m;
      if (u === 0 || u === w || z === 1 || z === 15 || z === 8) m = 'duramen:3';
      else if (diag) m = 'duramen:2';
      else m = (x & 1) === 0 ? 'tabla:3' : (hash(x, z, 0, 4) < 150 ? 'tabla:2' : 'tabla:3');
      put(x, -7, z, m);
    }
    for (const z of [3, 13]) for (let k = 0; k < 3; k++) put(hinge + (hinge === xa ? k : -k), -8, z, 'hierro:2');
  };
  leaf(-24, -17, -17);
  leaf(0, 7, 0);

  // El henil en el hastial de delante: hueco de 8 x 7 (x -12..-5, z 21..27) con su suelo de tablas (z 20) y el heno
  // que asoma; encima, la viga de la garrucha sale por el caballete con su gancho y la cuerda
  box(-12, Y0, 21, -5, Y0 + 1, 27, null);
  box(-13, Y0 - 1, 20, -4, Y0 - 1, 20, 'duramen:2');
  box(-13, Y0, 20, -4, -1, 20, 'tabla:2');
  for (const x of [-13, -4]) for (let z = 21; z <= 27; z++) put(x, Y0 - 1, z, 'corteza:3');
  box(-13, Y0 - 1, 28, -4, Y0 - 1, 28, 'corteza:3');
  for (let x = -12; x <= -5; x++) for (let y = Y0; y <= -1; y++) {
    const h = 21 + (hash(x, y, 0, 21) % 3) + (y >= -4 ? 1 : 0);
    for (let z = 21; z <= h; z++) put(x, y, z, hash(x, y, z, 22) < 450 ? 'paja:2' : 'paja:3');
  }
  box(-9, -12, 31, -8, Y0 + 1, 32, 'corteza:3');
  put(-9, -11, 30, 'hierro:2'); put(-8, -11, 30, 'hierro:2');
  for (let z = 25; z <= 29; z++) put(-9, -11, z, 'cuerda:2');
  put(-9, -11, 24, 'hierro:3'); put(-10, -11, 24, 'hierro:2');

  // El tejado de paja: 3 de grueso en vertical bajo roofTop(x), de x -24 a 7 (alero de 2) y de y -8 a 23 (alero de 2
  // delante y detrás). Haces a lo largo de la pendiente: el tono cambia por filas de y, con briznas; nunca el tono 1
  const thatch = (x, y, z) => (hash(0, y, z >> 2, 31) + (hash(x, y, z, 32) % 200) < 520 ? 'paja:2' : 'paja:3');
  for (let x = -24; x <= 7; x++) {
    const t = roofTop(x);
    for (let y = -8; y <= 23; y++) for (let z = t - 2; z <= t; z++) put(x, y, z, thatch(x, y, z));
  }
  // El canto del alero, una fila más oscura, y la orilla de los hastiales con una tabla de remate
  for (let y = -8; y <= 23; y++) for (const x of [-24, 7]) put(x, y, EAVE - 2, 'paja:2');
  // El caballete: un lomo encima (z 39) atado con vencejos de madera cada 4
  for (let y = -8; y <= 23; y++) for (const x of [-9, -8]) put(x, y, roofTop(x) + 1, (y & 3) === 0 ? 'tabla:3' : 'paja:3');

  // La cerca del corral: postes de 2 x 2 hasta z 9 cada 8 y dos largueros (z 4 y 8). Delante (y -24..-23) con la
  // entrada libre frente al portón (x -16..-1) entre dos postes más altos; a la izquierda (x -24..-23) hasta el
  // granero; a la derecha (x 22..23) y detrás (y 22..23) cierra la franja del heno
  const post = (x, y, top) => box(x, y, 0, x + 1, y + 1, top, (xx, yy, z) => (z === top ? 'corteza:4' : hash(xx, yy, z, 41) < 300 ? 'corteza:2' : 'corteza:3'));
  const rail = (x0, y0, x1, y1) => { for (const z of [4, 8]) box(x0, y0, z, x1, y1, z, (x, y) => (hash(x, y, z, 42) < 250 ? 'tabla:2' : 'tabla:3')); };
  rail(-24, -23, -19, -23); rail(2, -23, 23, -23);
  for (const x of [-24, 6, 14]) post(x, -24, 9);
  post(-18, -24, 11); post(0, -24, 11);
  rail(-23, -22, -23, -9);
  post(-24, -16, 9); post(-24, -9, 9);
  rail(23, -22, 23, 23);
  for (const y of [-16, -8, 0, 8, 16]) post(22, y, 9);
  post(22, 22, 9);
  rail(8, 23, 21, 23);
  post(6, 22, 9); post(14, 22, 9);

  // Paca de heno de 6 x 5 x 4 atada con dos cuerdas (en x0 + 1 y x0 + 4) que la rodean
  const bale = (x0, y0, z0) => box(x0, y0, z0, x0 + 5, y0 + 4, z0 + 3, (x, y, z) => {
    const u = x - x0;
    const skin = y === y0 || y === y0 + 4 || z === z0 + 3;
    if ((u === 1 || u === 4) && skin) return 'cuerda:2';
    return hash(x, y, z, 51) < 420 ? 'paja:2' : 'paja:3';
  });
  // El montón contra el granero, en escalera: 2 x 3 abajo, 2 x 2 en medio y una arriba
  for (const x of [9, 15]) for (const y of [2, 7, 12]) bale(x, y, 0);
  for (const x of [9, 15]) for (const y of [4, 9]) bale(x, y, 4);
  bale(12, 7, 8);
  // Una paca suelta en el corral, con heno caído alrededor y una horca apoyada
  bale(-22, -16, 0);
  for (const [x, y] of [[-23, -10], [-21, -10], [-17, -13], [-17, -15], [-20, -17], [-23, -12]]) put(x, y, 0, 'paja:3');
  for (let k = 0; k <= 9; k++) put(-20, -18, k, 'tabla:3');
  for (const x of [-21, -20, -19]) put(x, -18, 10, 'hierro:3');
  for (const x of [-21, -19]) for (let z = 11; z <= 13; z++) put(x, -18, z, 'hierro:3');

  // El abrevadero junto a la cerca: caja de tablas de 9 x 4 x 3 llena de agua hasta el canto
  box(11, -21, 0, 19, -18, 2, (x, y, z) => (z === 0 || x === 11 || x === 19 || y === -21 || y === -18 ? (z === 2 ? 'tabla:3' : 'tabla:2') : 'agua:3'));
  box(12, -20, 1, 18, -19, 2, (x, y) => (hash(x, y, 0, 61) < 200 ? 'agua:4' : 'agua:3'));

  vp.voxels([...V.values()]);
  return vp.save();
})()
