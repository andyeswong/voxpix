// Example of the editor API (window.voxpix): makes models/mundo-interior/mesa-taburetes.voxpix.json.
// Mesa de tablas con dos taburetes, 12 x 8 x 6 en total: el tablero de 8 x 8 (tablas a lo largo del fondo) sobre
// cuatro patas metidas hacia dentro y un faldón, y a cada lado un taburete de 3 x 3 x 3 medio metido bajo el vuelo.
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
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('mesa-taburetes', 16, 12, 8);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Las patas de la mesa (1 x 1, z 0..3), metidas uno hacia dentro de las esquinas del tablero
  for (const x of [-3, 2]) for (const y of [-3, 2]) box(x, y, 0, x, y, 3, 'tabla:2');
  // El faldón (z 4): un listón de pata a pata por los cuatro lados, un tono más oscuro que el tablero
  box(-3, -3, 4, 2, -3, 4, 'tabla:2'); box(-3, 2, 4, 2, 2, 4, 'tabla:2');
  box(-3, -2, 4, -3, 1, 4, 'tabla:2'); box(2, -2, 4, 2, 1, 4, 'tabla:2');
  // El tablero (z 5, x -4..3, y -4..3): cuatro tablas de 2 de ancho a lo largo de y en dos tonos alternos (2 y 3; la
  // luz de arriba los sube uno) con alguna veta; la testa de delante, en 3, para que de frente quede un tono por encima
  // del faldón y las patas (en 2)
  for (let x = -4; x <= 3; x++) for (let y = -4; y <= 3; y++) {
    const t = Math.floor((x + 4) / 2) % 2 === 0 ? 3 : 2;
    const grain = hash(x, y, 5, 1) < 140;
    let m = grain ? Math.max(2, t - 1) : t;
    if (y === -4) m = 3;
    put(x, y, 5, `tabla:${m}`);
  }
  // Los taburetes (3 x 3 x 3, y -1..1): asiento a z 2 de duramen (madera clara), cuatro patas cortas (z 0..1) en las esquinas
  const stool = (x0) => {
    // el asiento en duramen:2 (de frente baja a 1, nunca al 0 del contorno); el centro, que solo se ve desde arriba,
    // un tono más oscuro, como el hueco gastado de sentarse
    box(x0, -1, 2, x0 + 2, 1, 2, (x, y) => (x === x0 + 1 && y === 0 ? 'duramen:1' : 'duramen:2'));
    for (const [dx, dy] of [[0, -1], [2, -1], [0, 1], [2, 1]]) box(x0 + dx, dy, 0, x0 + dx, dy, 1, 'tabla:2');
  };
  stool(-6); stool(3);
  vp.voxels([...V.values()]);
  return vp.save();
})()
