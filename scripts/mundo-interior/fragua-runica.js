// Example of the editor API (window.voxpix): makes models/mundo-interior/fragua-runica.voxpix.json.
// Fragua rúnica de 10 x 8 x 14: un cuerpo de piedra con la boca de fuego de frente, una campana más estrecha encima
// con una runa lavanda emisiva en la cara de delante, y la chimenea arriba. Fuego y runa, emisivos.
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
  vp.newModel('fragua-runica', 12, 10, 16);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };
  // Piedra en sillares: hiladas de 2 de alto, juntas desfasadas cada hilada; la junta un tono más oscura que el
  // sillar, nunca el tono 1 (de frente bajaría al contorno)
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const row = z >> 1;
    const joint = ((x + y + (row & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };
  // El zócalo: una losa de 10 x 8 algo más oscura (z 0)
  box(-5, -4, 0, 4, 3, 0, (x, y) => (hash(x, y, 0, 3) < 550 ? 'piedra:2' : 'piedra:3'));
  // El cuerpo del hogar: 10 x 8, de z 1 a 6, con las esquinas de arriba achaflanadas
  box(-5, -4, 1, 4, 3, 6, st);
  for (const x of [-5, 4]) for (const y of [-4, 3]) put(x, y, 6, null);
  // La repisa: el canto de delante del cuerpo en z 6 en piedra clara (de arriba sube uno)
  box(-4, -4, 6, 3, -4, 6, 'piedra:3');
  // La boca de fuego, de frente (y -4..-3): 6 de ancho (x -3..2), de z 1 a 4, y el arco con su clave en z 5
  box(-3, -4, 1, 2, -3, 4, null);
  box(-2, -4, 5, 1, -3, 5, null);
  // Las dovelas del arco en piedra clara alrededor de la boca, en la cara de delante
  for (const [x, z] of [[-4, 1], [-4, 2], [-4, 3], [-4, 4], [3, 1], [3, 2], [3, 3], [3, 4], [-3, 5], [2, 5],
    [-2, 6], [-1, 6], [0, 6], [1, 6]]) put(x, -4, z, 'piedra:4');
  // Dentro: las brasas en el suelo (z 1) y el fuego contra el fondo (y -2) y subiendo por delante (y -3).
  // Llama en los tonos altos: de frente baja uno y queda naranja y amarillo
  for (let x = -3; x <= 2; x++) for (const y of [-4, -3]) put(x, y, 1, hash(x, y, 1, 7) < 350 ? 'carbon:3' : 'llama:2');
  const back = [
    [5, '..XX..'],
    [4, '.XXXX.'],
    [3, 'XYYYYX'],
    [2, 'YYYYYY'],
    [1, 'YYYYYY'],
  ];
  for (const [z, row] of back) for (let i = 0; i < 6; i++) {
    const c = row[i];
    if (c === 'Y') put(i - 3, -2, z, 'llama:4');
    else if (c === 'X') put(i - 3, -2, z, 'llama:3');
  }
  // Las lenguas de delante, más bajas: tres llamas en z 2-3 separadas por el aire
  for (const [x, z, t] of [[-3, 2, 3], [-2, 2, 4], [-2, 3, 3], [0, 2, 4], [0, 3, 4], [-1, 2, 3], [2, 2, 4], [2, 3, 3]]) put(x, -3, z, `llama:${t}`);
  // La campana: 8 x 7 (x -4..3, y -3..3), de z 7 a 11, metida uno hacia atrás sobre la repisa
  box(-4, -3, 7, 3, 3, 11, st);
  // Su cornisa arriba (z 11) sin las esquinas
  for (const x of [-4, 3]) for (const y of [-3, 3]) put(x, y, 11, null);
  // La chimenea: 4 x 4 (x -2..1, y -1..2), de z 12 a 13, con la boca hueca arriba y un aro de hierro
  box(-2, -1, 12, 1, 2, 12, 'hierro:2');
  box(-2, -1, 13, 1, 2, 13, st);
  box(-1, 0, 13, 0, 1, 13, 'carbon:1');
  // La runa en la cara de delante de la campana (y -3), encima de la boca y centrada como ella (x -2..1),
  // de z 7 a 11: un rombo con un tallo que se abre arriba en dos brazos. En el tono claro: de frente baja uno y se
  // ve #b8a8ff
  const glyph = [
    [11, 'X..X'],
    [10, '.XX.'],
    [9, 'X..X'],
    [8, 'X..X'],
    [7, '.XX.'],
  ];
  for (const [z, row] of glyph) for (let i = 0; i < 4; i++) if (row[i] === 'X') put(i - 2, -3, z, 'runa:2');
  vp.voxels([...V.values()]);
  return vp.save();
})()
