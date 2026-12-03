// Example of the editor API (window.voxpix): makes models/mundo-exterior/farola.voxpix.json.
// Farola (6 x 4 x 22): base de piedra en dos escalones, poste de madera oscura con latón solo en las uniones, un
// brazo que sale 3 hacia un lado y el farol colgando de su punta, separado del poste, con la luz cálida emisiva
// entre tapa y base de latón.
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
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('farola', 8, 8, 24);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // La base de piedra bajo el poste: una losa de 4 x 4 y encima un escalón sin las esquinas
  box(-3, -2, 0, 0, 1, 0, (x, y) => (hash(x, y, 0, 5) < 450 ? 'piedra:2' : 'piedra:3'));
  box(-3, -2, 1, 0, 1, 1, (x, y) => (hash(x, y, 1, 5) < 300 ? 'piedra:2' : 'piedra:3'));
  for (const [x, y] of [[-3, -2], [0, -2], [-3, 1], [0, 1]]) put(x, y, 1, null);
  // El poste de madera oscura (2 x 2, x -2..-1): corteza con vetas por columna y algún nudo
  box(-2, -1, 2, -1, 0, 19, (x, y, z) => {
    if (hash(x, y, z, 7) < 70) return 'corteza:1';
    return (x + y) & 1 ? 'corteza:2' : 'corteza:3';
  });
  // El latón solo en las uniones: el collar al pie, la abrazadera del brazo y el remate de arriba
  box(-2, -1, 2, -1, 0, 2, 'laton:2');
  box(-2, -1, 19, -1, 0, 19, 'laton:2');
  box(-2, -1, 20, -1, 0, 20, 'corteza:3');
  put(-2, -1, 21, 'laton:3'); put(-1, 0, 21, 'laton:2'); put(-2, 0, 21, 'laton:2'); put(-1, -1, 21, 'laton:3');
  // El brazo, de madera, sale 3 hacia +x (x 0..2) a z 19, con la escuadra en diagonal debajo (x 0, z 18) y la
  // punta de latón
  box(0, -1, 19, 1, 0, 19, 'corteza:3');
  box(2, -1, 19, 2, 0, 19, 'laton:2');
  box(0, -1, 18, 0, 0, 18, 'corteza:2');
  // El farol cuelga de la punta del brazo (x 1..2), separado del poste: entre los dos queda el aire de x 0.
  // La argolla de hierro (z 18), la tapa en dos tonos (z 16-17), la luz (z 13-15) y la base con su gota (z 11-12)
  put(2, -1, 18, 'hierro:2');
  box(1, -1, 17, 2, 0, 17, 'laton:3');
  box(1, -1, 16, 2, 0, 16, 'laton:2');
  box(1, -1, 13, 2, 0, 15, (x, y, z) => (z === 13 ? 'luz:1' : 'luz:2'));
  box(1, -1, 12, 2, 0, 12, 'laton:2');
  put(1, -1, 11, 'laton:1');

  vp.voxels([...V.values()]);
  return vp.save();
})()
