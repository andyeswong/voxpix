// Example of the editor API (window.voxpix): makes models/mundo-exterior/tablones.voxpix.json.
// Pila de tablones de 8 x 6 x 3: dos tablones abajo, dos encima desalineados y uno cruzado arriba; cada tablón de 2
// de ancho y 1 de grueso, en dos tonos alternos, con juntas abiertas entre ellos, las testas más oscuras y alguna veta.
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
  vp.newModel('tablones', 12, 12, 6);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  // Un tablón de (x0, y0) a (x1, y1) en la altura z, en el tono t; las testas (los extremos del lado largo) un tono
  // más oscuras. Los tablones vecinos alternan dos tonos (2 y 3; la luz de arriba sube uno su cara de encima)
  const plank = (x0, y0, x1, y1, z, t, seed) => {
    const alongX = x1 - x0 >= y1 - y0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const end = alongX ? (x === x0 || x === x1) : (y === y0 || y === y1);
      const grain = hash(x, y, z, seed) < 150;
      put(x, y, z, end || grain ? `tabla:${t - 1}` : `tabla:${t}`);
    }
  };
  // Abajo, dos tablones con una junta abierta de 1 entre ellos (y -1), que se ve como una raya oscura
  plank(-4, -3, 3, -2, 0, 2, 1); plank(-4, 0, 2, 1, 0, 3, 2);
  // Encima, otros dos, desalineados y en el tono contrario, con su junta (y 0): uno tapa la junta de abajo
  plank(-3, -2, 3, -1, 1, 3, 3); plank(-4, 1, 3, 2, 1, 2, 4);
  // Arriba, uno cruzado (a lo largo de y), el más claro
  plank(-1, -3, 0, 2, 2, 4, 5);
  vp.voxels([...V.values()]);
  return vp.save();
})()
