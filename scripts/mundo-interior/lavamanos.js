// Example of the editor API (window.voxpix): makes models/mundo-interior/lavamanos.voxpix.json.
// Lavamanos (8 x 6 x 8): un zócalo y un pie de piedra bajo una encimera; encima, a un lado, la pila de piedra con
// llena de agua hasta el borde; al otro, una jarra de barro con pico y asa, y un paño crema doblado sobre la
// encimera que cuelga por delante.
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
  vp.newModel('lavamanos', 10, 8, 10);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  const piedra = (s) => (x, y, z) => (hash(x, y, z, s) < 420 ? 'piedra:2' : 'piedra:3');
  // El zócalo (z 0): toda la huella
  box(-4, -3, 0, 3, 2, 0, piedra(31));
  // El pie (z 1-3), metido hacia dentro, un tono más oscuro para que se lea la sombra bajo la encimera
  box(-3, -1, 1, 2, 1, 3, (x, y, z) => (hash(x, y, z, 32) < 300 ? 'piedra:3' : 'piedra:2'));
  // La encimera (z 4), retirada una fila del frente del zócalo; el canto de delante un tono más claro
  box(-4, -2, 4, 3, 2, 4, (x, y, z) => (y === -2 ? 'piedra:4' : piedra(33)(x, y, z)));
  // La pila (x -4..0, y -2..2): un borde de piedra de dos de alto (z 5-6) llena de agua hasta el borde, para que la
  // superficie se vea desde arriba; el fondo del agua más oscuro y la superficie con algún reflejo
  box(-4, -2, 5, 0, 2, 6, (x, y, z) => {
    const dentro = x >= -3 && x <= -1 && y >= -1 && y <= 1;
    if (dentro) return z === 5 ? 'agua:1' : (hash(x, y, z, 34) < 250 ? 'agua:3' : 'agua:2');
    return z === 6 ? 'piedra:3' : piedra(35)(x, y, z);
  });
  // La jarra de barro (x 2..3, y 0..1, z 5-7): cuerpo de 2 x 2, cuello, pico hacia delante y asa detrás
  box(2, 0, 5, 3, 1, 6, (x, y, z) => (x === 2 ? 'barro:3' : 'barro:2'));
  put(2, 0, 7, 'barro:2'); put(2, 1, 7, 'barro:2');
  put(2, -1, 7, 'barro:3');             // el pico
  put(3, 1, 7, 'barro:2');              // el arranque del asa
  // El paño crema: doblado sobre la encimera (z 5, x 1..2, y -2..-1) y colgando por delante (y -3, z 2-4)
  box(1, -2, 5, 2, -1, 5, (x, y) => (y === -2 ? 'crema:3' : 'crema:2'));
  box(1, -3, 2, 2, -3, 4, (x, y, z) => (z === 2 ? 'crema:2' : 'crema:3'));

  vp.voxels([...V.values()]);
  return vp.save();
})()
