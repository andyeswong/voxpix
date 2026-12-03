// Example of the editor API (window.voxpix): makes models/mundo-interior/comoda.voxpix.json.
// Cómoda de 6 x 5 x 12: cuerpo de tablas sobre cuatro pies, marco oscuro en el frente y tres cajones metidos
// un vóxel (el de en medio más alto), cada uno con su tirador de latón; tapa de tablero arriba.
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
  vp.newModel('comoda', 10, 10, 16);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // La veta: algún vóxel suelto un tono más oscuro
  const veta = (t, s) => (x, y, z) => `tabla:${hash(x, y, z, s) < 150 ? t - 1 : t}`;

  // El cuerpo (x -3..2, y -1..2, z 1..10), con los costados de tablas verticales en tonos alternos
  box(-3, -1, 1, 2, 2, 10, (x, y, z) => {
    const t = (x === -3 || x === 2) ? ((y + 8) % 2 === 0 ? 3 : 2) : 3;
    return `tabla:${hash(x, y, z, 4) < 120 ? t - 1 : t}`;
  });
  // Los cuatro pies (z 0), en las esquinas; entre ellos, el hueco del suelo
  for (const [x, y] of [[-3, -2], [2, -2], [-3, 2], [2, 2]]) put(x, y, 0, 'tabla:2');
  // El marco del frente (y -2): los dos montantes (x -3 y 2), el zócalo (z 1) y las dos traviesas (z 4 y 8), oscuros
  for (const x of [-3, 2]) box(x, -2, 1, x, -2, 10, 'tabla:2');
  for (const z of [1, 4, 8]) box(-2, -2, z, 1, -2, z, 'tabla:2');
  // Los tres cajones, metidos un vóxel (y -1) para que el marco los recorte: de abajo arriba 2, 3 y 2 de alto,
  // un tono por encima del marco; su tirador de latón (x -1..0) sale al plano del marco
  const CAJONES = [[2, 3, 2], [5, 7, 6], [9, 10, 9]];
  for (const [z0, z1, zt] of CAJONES) {
    box(-2, -1, z0, 1, -1, z1, veta(4, 5));
    put(-1, -2, zt, 'laton:3'); put(0, -2, zt, 'laton:3');
  }
  // La tapa (z 11): un tablero que cubre todo, con el canto del frente y los lados un tono más oscuro
  box(-3, -2, 11, 2, 2, 11, (x, y) => (y === -2 || x === -3 || x === 2 ? 'tabla:2' : ((x + 8) % 2 === 0 ? 'tabla:3' : 'tabla:2')));
  vp.voxels([...V.values()]);
  return vp.save();
})()
