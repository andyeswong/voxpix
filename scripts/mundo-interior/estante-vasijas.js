// Example of the editor API (window.voxpix): makes models/mundo-interior/estante-vasijas.voxpix.json.
// Estante de pared (10 x 4 x 6) con la espalda contra el muro (+y): una balda de tablas sobre dos escuadras de hierro
// y encima tres vasijas de barro separadas: una alta con boca, una panzuda con una franja crema y una botella estrecha.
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
  vp.newModel('estante-vasijas', 12, 8, 8);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Las dos escuadras de hierro bajo la balda (z 0), del muro hasta casi el canto para que asomen de frente
  for (const x of [-4, 3]) { put(x, 1, 0, 'hierro:2'); put(x, 0, 0, 'hierro:2'); put(x, -1, 0, 'hierro:3'); }
  // La balda (z 1): tablas a lo largo de x con el tono alterno por fila de y; el canto de delante, un tono más claro
  box(-5, -2, 1, 4, 1, 1, (x, y) => {
    if (hash(x, y, 1, 3) < 90) return 'tabla:2';
    return y === -2 ? 'tabla:4' : (y & 1 ? 'tabla:3' : 'tabla:2');
  });
  // El barro con la luz de un lado: la cara de -x un tono más clara, algún grano más oscuro
  const barro = (x, y, z, x0, s) => (hash(x, y, z, s) < 120 ? 'barro:2' : x === x0 ? 'barro:3' : 'barro:2');
  // Una capa de vasija: un cuadrado de lado n desde (x0, y0) a la altura z, sin las esquinas si se pide
  const capa = (x0, y0, n, z, esquinas, s) => {
    for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) {
      const esq = (x === x0 || x === x0 + n - 1) && (y === y0 || y === y0 + n - 1);
      if (esq && !esquinas) continue;
      put(x, y, z, barro(x, y, z, x0, s));
    }
  };

  // Vasija alta (x -5..-3, y -2..0, z 2-5): pie estrecho, panza llena, hombro y boca con el hueco oscuro
  capa(-5, -2, 3, 2, false, 11);
  capa(-5, -2, 3, 3, true, 11);
  capa(-5, -2, 3, 4, false, 11);
  capa(-5, -2, 3, 5, false, 11);
  put(-4, -1, 5, null);                 // la boca: el hueco deja ver el interior oscuro de z 4
  put(-4, -1, 4, 'carbon:1');
  // Vasija panzuda (x -1..1, y -2..0, z 2-4): ancha en el medio, con una franja crema en la panza y tapa con pomo
  capa(-1, -2, 3, 2, false, 12);
  capa(-1, -2, 3, 3, true, 12);
  for (let y = -2; y <= 0; y++) for (let x = -1; x <= 1; x++) if (x !== 0 || y !== -1) put(x, y, 3, 'crema:3');
  capa(-1, -2, 3, 4, false, 12);
  put(0, -1, 5, 'barro:3');             // el pomo de la tapa
  // Botella estrecha (x 3..4, y -1..0, z 2-5): cuerpo de 2 x 2 y un cuello de un vóxel con el borde
  capa(3, -1, 2, 2, true, 13);
  capa(3, -1, 2, 3, true, 13);
  capa(3, -1, 2, 4, true, 13);
  put(3, -1, 5, 'barro:3');
  put(3, -1, 4, 'barro:3');

  vp.voxels([...V.values()]);
  return vp.save();
})()
