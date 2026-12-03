// Example of the editor API (window.voxpix): makes models/mundo-interior/cama.voxpix.json.
// Cama de madera de 8 x 16 x 6, a lo largo de y: cabecero alto atrás (y 7), piecero bajo delante, cuatro postes,
// varas en los costados, colchón con sábana gris y su embozo doblado, y una almohada crema contra el cabecero.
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
  vp.newModel('cama', 12, 20, 10);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // La veta: algún vóxel suelto un tono más oscuro
  const veta = (t, s) => (x, y, z) => `tabla:${hash(x, y, z, s) < 150 ? t - 1 : t}`;

  // Las dos varas de los costados (x -4 y 3), a z 1, entre los pies; debajo, el hueco del suelo
  for (const x of [-4, 3]) box(x, -7, 1, x, 6, 1, veta(3, 1));
  // Los pies: un poste en cada esquina; los del cabecero, más altos
  for (const x of [-4, 3]) {
    box(x, -8, 0, x, -8, 4, 'tabla:2');
    box(x, 7, 0, x, 7, 5, 'tabla:2');
  }
  // El piecero (y -8): tablero de x -3..2, z 1..3, con el canto de arriba claro
  box(-3, -8, 1, 2, -8, 2, veta(3, 2));
  box(-3, -8, 3, 2, -8, 3, 'tabla:4');
  // El cabecero (y 7): tablero de z 1..4 y un travesaño arriba (z 5) de poste a poste
  box(-3, 7, 1, 2, 7, 4, veta(3, 3));
  box(-3, 7, 5, 2, 7, 5, 'tabla:4');
  // El colchón con la sábana gris: de lado a lado (x -4..3) entre piecero y cabecero, z 2..3.
  // Los costados un tono por encima del de arriba (la luz sube la cara de arriba y baja la del frente)
  box(-4, -7, 2, 3, 6, 3, (x, y, z) => (z === 3 && x > -4 && x < 3 ? 'lino:1' : 'lino:2'));
  // El embozo: la sábana doblada hacia atrás en y 2..3, un pliegue más alto (z 4) y más claro
  box(-3, 2, 4, 2, 3, 4, (x, y) => (y === 2 ? 'lino:2' : 'lino:1'));
  // La almohada crema contra el cabecero (y 5..6), un vóxel más alta que el embozo en el medio
  box(-3, 5, 4, 2, 6, 4, 'crema:2');
  box(-2, 5, 5, 1, 6, 5, 'crema:2');
  vp.voxels([...V.values()]);
  return vp.save();
})()
