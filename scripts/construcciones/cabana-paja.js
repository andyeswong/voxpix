// Example of the editor API (window.voxpix): makes models/construcciones/cabana-paja.voxpix.json.
// Cabaña de entramado de 32 x 32 x 32 (4 x 4 x 4 bloques), pensada para trocearse en celdas de 8: los muros de 2 de
// grueso solo en las celdas del borde, con vigas de madera oscura y relleno de yeso sobre un zócalo de piedra; dentro,
// 2 x 2 celdas vacías hasta z 16. Puerta abierta de 8 x 16 en su propia celda, ventanas encendidas, tejado de paja a dos
// aguas con alero y caballete atado, y una chimenea de piedra en el hastial derecho con el hogar abierto por dentro.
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
  vp.newModel('cabana-paja', 48, 48, 40);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x e y de -16 a 15, z de 0 a 31. Las celdas de dentro (x -8..7, y -8..7, z 0..15) no
  // llevan nada. Muros: x -14..-13 y 8..9, y -14..-13 y 12..13; el alero y la chimenea, en el resto del borde
  const X0 = -14, X1 = 9, Y0 = -14, Y1 = 13;
  const EAVE = 18;                                   // z de arriba de la paja en el alero (y -16 y 15)
  // La cara de arriba de la paja en cada y: sube de 18 a 29 de la orilla al caballete (y -1..0)
  const roofTop = (y) => EAVE + Math.round((Math.min(y + 16, 15 - y) * 11) / 15);

  // Piedra en sillares: hiladas de 2 de alto, juntas desfasadas; la junta un tono más oscura, nunca el tono 1
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const joint = ((x + y + ((z >> 1) & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };
  // Viga de madera oscura con vetas (de frente baja un tono y queda en el 1-2, no en el contorno)
  const beam = (a, b) => (hash(a, b, 0, 5) < 250 ? 'corteza:3' : 'corteza:2');
  // Yeso del relleno, en su rampa (blanco roto): casi todo el tono claro, con alguna mancha un tono más oscura
  const plaster = (x, y, z) => (hash(x, y, z, 9) < 120 ? 'yeso:2' : 'yeso:3');

  // El entramado de un muro, en coordenadas del muro: u a lo largo (0 en su esquina), z la altura.
  // 'B' viga, 'P' relleno. posts: las u de los pies derechos (2 de ancho); braces: [u0, u1, sentido] tornapuntas
  // en diagonal en la mitad de abajo (z 4..8)
  const frame = (u, z, len, posts, braces) => {
    if (z === 3 || z >= 16) return 'B';                            // durmiente y carrera
    if (u <= 1 || u >= len - 2) return 'B';                         // esquinas
    for (const p of posts) if (u === p || u === p + 1) return 'B';
    if (z === 9) return 'B';                                        // el travesaño del medio
    for (const [u0, u1, dir] of braces) {
      if (u < u0 || u > u1 || z < 4 || z > 8) continue;
      const t = Math.round(((u - u0) / (u1 - u0)) * 4);
      const zz = dir > 0 ? 4 + t : 8 - t;
      if (z === zz || z === zz + 1) return 'B';
    }
    return 'P';
  };
  const wallPix = (x, y, z, f) => (f === 'B' ? beam(x + y, z) : plaster(x, y, z));

  // Fachada (y -14..-13) y trasera (y 12..13): u = x - X0, largo 24, hasta la carrera (z 17)
  const lenX = X1 - X0 + 1;
  const walls = [
    [Y0, [4, 14], [[16, 21, -1]]], [Y0 + 1, [4, 14], [[16, 21, -1]]],
    [Y1, [7, 15], [[2, 6, 1], [17, 21, -1]]], [Y1 - 1, [7, 15], [[2, 6, 1], [17, 21, -1]]],
  ];
  for (const [y, posts, braces] of walls) for (let x = X0; x <= X1; x++) for (let z = 0; z <= 17; z++)
    put(x, y, z, z <= 2 ? st(x, y, z) : wallPix(x, y, z, frame(x - X0, z, lenX, posts, braces)));
  // Hastiales (x -14..-13 y 8..9): u = y - Y0, largo 28; el triángulo sube hasta debajo de la paja con el pendolón
  // (y -1..0) y un tirante en z 23
  const lenY = Y1 - Y0 + 1;
  for (const x of [X0, X0 + 1, X1 - 1, X1]) for (let y = Y0; y <= Y1; y++) {
    const u = y - Y0;
    for (let z = 0; z <= Math.max(17, roofTop(y) - 3); z++) {
      if (z <= 2) { put(x, y, z, st(x, y, z)); continue; }
      const f = z <= 17 ? frame(u, z, lenY, [13], [[2, 7, 1], [20, 25, -1]]) : (u === 13 || u === 14 || z === 23) ? 'B' : 'P';
      put(x, y, z, wallPix(x, y, z, f));
    }
  }

  // La puerta, abierta, en su celda (x -8..-1, y -16..-9): de z 0 a 15 no queda nada, 8 de ancho y 16 de alto.
  // Las jambas en las celdas de al lado (x -10..-9 y 0..1) y el dintel encima (z 16..17)
  box(-8, Y0, 0, -1, Y0 + 1, 17, null);
  box(-10, Y0, 0, -9, Y0 + 1, 17, (x, y, z) => (z <= 2 ? st(x, y, z) : beam(x, z)));
  box(0, Y0, 0, 1, Y0 + 1, 17, (x, y, z) => (z <= 2 ? st(x, y, z) : beam(x, z)));
  box(-10, Y0, 16, 1, Y0 + 1, 17, (x, y, z) => beam(x, z));

  // Ventana encendida: hueco de 4 x 5 (z 6..10), cristal hundido uno con un parteluz en cruz en madera oscura,
  // alféizar de madera clara que asoma uno y dintel. El cristal en el tono del medio: de frente se ve #ffe890.
  // a: a lo largo del muro (x o y), out: la capa de fuera, inn: la de dentro, s: hacia fuera (-1 o 1)
  const windowAt = (alongX, a0, out, inn, s) => {
    const P = (a, w, z, m) => (alongX ? put(a, w, z, m) : put(w, a, z, m));
    for (let a = a0; a <= a0 + 3; a++) for (let z = 6; z <= 10; z++) {
      P(a, out, z, null);
      P(a, inn, z, z === 8 || a === a0 + 1 ? 'corteza:2' : 'luz:2');
    }
    for (let a = a0 - 1; a <= a0 + 4; a++) { P(a, out, 5, 'duramen:2'); P(a, out + s, 5, 'duramen:2'); P(a, out, 11, 'corteza:2'); }
  };
  windowAt(true, 3, Y0, Y0 + 1, -1);                  // fachada, a la derecha de la puerta
  windowAt(true, -4, Y1, Y1 - 1, 1);                  // trasera
  windowAt(false, -7, X0, X0 + 1, -1);                // hastial izquierdo

  // El tejado de paja (dorada, en su rampa): 3 de grueso en vertical bajo roofTop(y), de x -16 a 11 (alero de 2) y de y -16 a 15.
  // Haces a lo largo de la pendiente: el tono cambia por columnas de x, con briznas sueltas; nunca el tono 1
  const thatch = (x, y, z) => (hash(x, 0, z >> 2, 31) + (hash(x, y, z, 32) % 200) < 520 ? 'paja:2' : 'paja:3');
  for (let y = -16; y <= 15; y++) {
    const t = roofTop(y);
    for (let x = -16; x <= 11; x++) for (let z = t - 2; z <= t; z++) put(x, y, z, thatch(x, y, z));
  }
  // El canto de abajo del alero, una fila más oscura
  for (let x = -16; x <= 11; x++) for (const y of [-16, 15]) put(x, y, EAVE - 2, 'paja:2');
  // El caballete: un lomo encima (z 30) atado con vencejos de madera cada 4
  for (let x = -16; x <= 11; x++) for (const y of [-1, 0]) put(x, y, roofTop(y) + 1, (x & 3) === 0 ? 'tabla:3' : 'paja:3');

  // La chimenea, de piedra, contra el hastial derecho: base de 6 x 5 (x 10..15, y -3..1) hasta z 12, un escalón
  // y el cañón de 4 x 4 (x 10..13, y -2..1) hasta z 30, que pasa el caballete; corona más ancha en z 31, boca negra
  box(10, -3, 0, 15, 1, 12, st);
  box(10, -3, 13, 14, 1, 13, st);
  box(10, -2, 14, 13, 1, 30, st);
  box(10, -3, 31, 14, 1, 31, st);
  box(11, -2, 31, 13, 0, 31, 'carbon:1');
  // El hogar por dentro: un arco abierto en el hastial (x 8..9, y -2..0, z 0..4) que entra en la base (x 10..11),
  // con brasas y fuego contra el fondo; el dintel y las jambas en piedra clara
  box(8, -2, 0, 11, 0, 4, null);
  box(8, -3, 0, 9, -3, 5, 'piedra:4');
  box(8, 1, 0, 9, 1, 5, 'piedra:4');
  box(8, -2, 5, 9, 0, 5, 'piedra:4');
  for (let y = -2; y <= 0; y++) { put(11, y, 0, 'carbon:3'); put(11, y, 1, 'llama:3'); put(10, y, 0, y === -1 ? 'llama:2' : 'carbon:3'); }
  put(11, -1, 2, 'llama:4');

  vp.voxels([...V.values()]);
  return vp.save();
})()
