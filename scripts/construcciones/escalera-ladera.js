// Example of the editor API (window.voxpix): makes models/construcciones/escalera-ladera.voxpix.json.
// Escalera de piedra para una ladera, de 24 x 40 x 24 (3 x 5 x 3 bloques): sube a lo largo de y, de delante (-y) a
// detrás, por peldaños de piedra tallada de 8 de alto y 8 de fondo (uno por celda) con un rellano a media subida y
// otro arriba; debajo, piedra de obra. Dos muretes con remate a los lados y, abajo, un pilar a cada lado con su farol
// encendido. La ladera no va aquí: la pone el mundo alrededor.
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
  vp.newModel('escalera-ladera', 40, 48, 32);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -12 a 11, y de -20 a 19, z de 0 a 23. Se sube por la columna de celdas del medio
  // (x -4..3): la altura de cada fila de celdas en y, de delante a detrás, es un peldaño, otro, el rellano, el último y
  // el rellano de arriba. Encima de los peldaños no hay nada: los muretes y los pilares van en las celdas de los lados
  const TOPS = [8, 16, 16, 24, 24];
  const cellOf = (y) => (y + 20) >> 3;

  // Piedra de obra en sillares: hiladas de 2 de alto, juntas desfasadas un tono más oscuras (nunca el tono 1)
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const joint = ((x + y + ((z >> 1) & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };

  // Los peldaños (x -4..3). Cada uno: la huella, una losa de 2 (las dos capas de arriba), y debajo la obra. Donde
  // hay subida, la fila de delante es el canto, de 3 de alto (la losa y uno más), en piedra clara (de frente se ve #727784), y la cara de
  // delante de debajo es la contrahuella, un tono más oscura (de frente #3e4049). La huella, losas partidas a lo ancho
  for (let y = -20; y <= 19; y++) {
    const c = cellOf(y), t = TOPS[c], ly = (y + 20) & 7;
    const rises = c === 0 || TOPS[c - 1] < t;
    for (let x = -4; x <= 3; x++) for (let z = 0; z < t; z++) {
      let m;
      if (rises && ly === 0 && z >= t - 3) m = 'piedra:4';                    // el canto, de 3 de alto
      else if (z >= t - 2) {
        if (rises && ly === 0) m = 'piedra:4';                                  // el canto
        else if (x === -1 || (ly === 4 && !rises)) m = 'piedra:2';              // juntas de las losas
        else m = hash(x, y, z, 17) < 250 ? 'piedra:4' : 'piedra:3';
      } else if (rises && ly === 0) m = 'piedra:2';                              // la contrahuella
      else m = st(x, y, z);
      put(x, y, z, m);
    }
  }
  // Musgo, poco: alguna mata en las puntas de algún canto
  for (const [x, c] of [[-4, 0], [3, 1], [-4, 3]]) put(x, c * 8 - 20, TOPS[c] - 1, 'hierba:3');

  // Los muretes (x -7..-5 y 4..6), de obra desde el suelo, de y -12 al final, escalonados como los peldaños: en cada
  // fila de celdas suben 5 por encima de la huella (z 20 sobre las de 16) y, sobre las de 24, a ras (no cabe más). El
  // remate, de dos capas en piedra clara que vuela uno hacia fuera (x -8 y 7), sigue los escalones
  const wallTop = (y) => Math.min(23, TOPS[cellOf(y)] + 4);
  for (const [x0, x1, xo] of [[-7, -5, -8], [4, 6, 7]]) for (let y = -12; y <= 19; y++) {
    const w = wallTop(y);
    box(x0, y, 0, x1, y, w - 2, st);
    box(Math.min(x0, xo), y, w - 1, Math.max(x1, xo), y, w, (x, yy, z) => (z === w || hash(x, yy, z, 19) < 600 ? 'piedra:4' : 'piedra:3'));
  }

  // Los pilares de abajo, en las celdas de los lados de la primera fila (y -20..-13): basa de 8 x 8 (z 0..1), fuste
  // de 6 x 6 (z 2..13) y capitel de 8 x 8 (z 14..15) con la cara de arriba clara
  const pillar = (X0) => {
    box(X0, -20, 0, X0 + 7, -13, 1, (x, y, z) => (z === 1 ? 'piedra:3' : st(x, y, z)));
    box(X0 + 1, -19, 2, X0 + 6, -14, 13, st);
    box(X0, -20, 14, X0 + 7, -13, 15, (x, y, z) => (z === 15 ? 'piedra:4' : 'piedra:3'));
    // El farol encima, como el de la farola pero sobre el pilar: base de latón (z 16), cuatro barrotes de hierro
    // en las esquinas con la luz cálida entre ellos (z 17..20; tono del medio: de frente se ve #ffe890), tapa de
    // latón en dos tonos (z 21..22) y el remate (z 23)
    const fx = X0 + 2, fy = -18;
    box(fx, fy, 16, fx + 3, fy + 3, 16, 'laton:2');
    box(fx, fy, 17, fx + 3, fy + 3, 20, (x, y, z) => {
      const corner = (x === fx || x === fx + 3) && (y === fy || y === fy + 3);
      return corner ? 'hierro:2' : z === 17 ? 'luz:1' : 'luz:2';
    });
    box(fx, fy, 21, fx + 3, fy + 3, 21, 'laton:2');
    box(fx + 1, fy + 1, 22, fx + 2, fy + 2, 22, 'laton:3');
    put(fx + 1, fy + 1, 23, 'laton:3');
  };
  pillar(-12); pillar(4);

  vp.voxels([...V.values()]);
  return vp.save();
})()
