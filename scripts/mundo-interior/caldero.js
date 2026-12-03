// Example of the editor API (window.voxpix): makes models/mundo-interior/caldero.voxpix.json.
// Caldero negro de hierro colado colgado de un trípode de palos atados (8 x 8 x 10): panza ancha con dos orejas,
// el asa de hierro al nudo de cuerda de arriba, guiso dentro y un fuego pequeño de leña debajo.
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
  vp.newModel('caldero', 10, 10, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // El trípode: dos patas delante (pies en las esquinas) y una detrás, que se juntan arriba (z 8-9)
  for (let z = 0; z <= 7; z++) {
    const t = z / 9;
    put(Math.round(-4 + 3 * t), Math.round(-4 + 3 * t), z, 'corteza:3');   // delante a la izquierda
    put(Math.round(3 - 3 * t), Math.round(-4 + 3 * t), z, 'corteza:3');    // delante a la derecha
    put(-1, z <= 1 ? 3 : z <= 5 ? 2 : 1, z, 'corteza:3');                  // detrás, por fuera de la boca
  }
  // El nudo de cuerda que ata las tres patas (z 8-9)
  box(-1, -1, 8, 0, 0, 9, (x, y, z) => ((x + y + z) & 1) === 0 ? 'cuerda:3' : 'cuerda:2');

  // El fuego (z 0-1): dos leños cruzados y las llamas entre ellos, lo más vivo en el centro
  box(-3, -1, 0, 2, -1, 0, 'corteza:3');
  box(-1, -3, 0, -1, 2, 0, 'corteza:2');
  put(0, -2, 0, 'llama:2'); put(-2, 0, 0, 'llama:2');
  box(-1, -2, 1, 0, 1, 1, (x, y) => (y === -1 || y === 0) ? 'llama:4' : 'llama:3');
  put(-2, -1, 1, 'llama:3'); put(1, 0, 1, 'llama:3');

  // El caldero (z 2-5): carbón en los tonos altos para que la cara de delante no caiga al contorno
  box(-2, -2, 2, 1, 1, 2, (x, y) => ((x === -2 || x === 1) && (y === -2 || y === 1)) ? null : 'carbon:2');   // el culo
  for (let z = 3; z <= 4; z++) {
    box(-2, -2, z, 1, 1, z, 'carbon:3');                                    // la panza
    box(-3, -1, z, -3, 0, z, 'carbon:3'); box(2, -1, z, 2, 0, z, 'carbon:3');   // abombada a los lados
  }
  put(-2, -2, 3, 'carbon:2'); put(1, -2, 3, 'carbon:2');                    // la sombra de las esquinas de abajo
  // La boca (z 5): un borde sin esquinas, y el guiso lleno hasta el borde
  box(-2, -2, 5, 1, 1, 5, (x, y) => {
    if ((x === -2 || x === 1) && (y === -2 || y === 1)) return null;
    return (x === -2 || x === 1 || y === -2 || y === 1) ? 'carbon:3' : null;
  });
  box(-1, -1, 4, 0, 0, 5, (x, y, z) => z === 4 ? 'barro:1' : hash(x, y, z, 5) < 400 ? 'barro:3' : 'barro:2');
  // Las orejas y el asa de hierro hasta el nudo
  put(-3, -1, 5, 'hierro:2'); put(2, -1, 5, 'hierro:2');
  put(-2, -1, 6, 'hierro:3'); put(1, -1, 6, 'hierro:3');
  put(-1, -1, 7, 'hierro:3'); put(0, -1, 7, 'hierro:3');

  vp.voxels([...V.values()]);
  return vp.save();
})()
