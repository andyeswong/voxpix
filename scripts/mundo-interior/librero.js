// Example of the editor API (window.voxpix): makes models/mundo-interior/librero.voxpix.json.
// Librero de 12 x 4 x 16: costados, techo y zócalo de tabla, fondo más oscuro y dos baldas que dejan tres huecos de 4;
// en cada hueco una fila de libros de 1 o 2 de lomo y alturas de 2 a 4, en azul, verde, tela roja y cuero marrón.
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
  vp.newModel('librero', 14, 6, 18);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // La madera, con vetas a lo largo de la tabla: el tono cambia por tramos de 3
  const wood = (a, b, c, s) => (hash(Math.floor(a / 3), b, c, s) < 350 ? 'tabla:2' : 'tabla:3');
  // El fondo (y 1), en tabla clara: la sombra del hueco ya lo oscurece y así el contorno de cada libro se separa de él
  box(-5, 1, 1, 4, 1, 14, 'tabla:3');
  // Los costados (x -6 y 5), de arriba abajo, con las vetas en vertical
  for (const x of [-6, 5]) box(x, -2, 0, x, 1, 15, (x, y, z) => wood(z, y, x, 3));
  // El zócalo (z 0), las dos baldas (z 5 y 10) y el techo (z 15), de canto claro y las vetas en horizontal
  for (const z of [0, 5, 10, 15]) box(-5, -2, z, 4, 1, z, (x, y, z) => (y === -2 ? 'tabla:3' : wood(x, y, z, 7)));
  // Bajo el techo, una moldura que sobresale por delante del canto: dos tonos para que se separe de la balda
  box(-6, -2, 15, 5, -2, 15, (x) => ((x & 1) ? 'tabla:4' : 'tabla:3'));

  // Los libros: cada lomo, en su rampa y dos tonos (claro arriba y abajo, una franja oscura); los cueros, con franja de latón.
  // Tono de delante en la rampa: el render lo baja uno, así que se pinta un tono por encima del que debe verse.
  const BOOK = {
    'lomo-azul': { body: 3, band: 2 },
    'lomo-verde': { body: 3, band: 2 },
    tela: { body: 3, band: 2 },
    cuero: { body: 5, band: 'laton:3' },
  };
  const NAMES = Object.keys(BOOK);
  for (const [s, z0] of [[0, 1], [1, 6], [2, 11]]) {
    let x = -5, prev = hash(s, 0, 0, 53) % 4, n = 0;
    const gap = -3 + (hash(s, 0, 0, 59) % 7);                   // un solo hueco de 1 por balda, lejos de los costados
    while (x <= 4) {
      if (x === gap) { x += 1; n++; continue; }
      const h = hash(x, s, n, 41);
      const w = Math.min(h % 3 === 0 ? 2 : 1, 5 - x, x < gap ? gap - x : 5 - x);
      const t = hash(x, s, n, 43) % 20;
      const tall = t < 3 ? 2 : t < 11 ? 3 : 4;                  // 2, 3 o 4 de alto; los bajos, pocos
      // El color, siempre distinto del libro anterior (también al otro lado del hueco)
      const r = (prev + 1 + (hash(x, s, n, 47) % 3)) % 4;
      const name = NAMES[r], b = BOOK[name];
      const bandZ = z0 + tall - 2;                              // la franja, debajo de la cabeza del lomo
      for (let bx = x; bx < x + w; bx++) for (let y = -1; y <= 0; y++) for (let z = z0; z < z0 + tall; z++) {
        let m = `${name}:${b.body}`;
        if (z === bandZ && tall >= 3) m = typeof b.band === 'string' ? b.band : `${name}:${b.band}`;
        // Los libros de 2 de lomo, con el borde derecho un tono más oscuro: se leen como dos tapas y no como un bloque
        if (w === 2 && bx === x + 1 && z !== bandZ) m = `${name}:${b.body - 1}`;
        put(bx, y, z, m);
      }
      // Arriba, el canto de las hojas en crema, detrás del lomo
      put(x, 0, z0 + tall - 1, 'crema:2');
      prev = r; x += w; n++;
    }
  }
  vp.voxels([...V.values()]);
  return vp.save();
})()
