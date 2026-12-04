// Example of the editor API (window.voxpix): makes models/construcciones/herreria.voxpix.json.
// Herrería de 40 x 40 x 32 (5 x 5 x 4 bloques), troceable en celdas de 8: un cobertizo abierto por delante con postes
// y muros de tablas sobre zócalo de piedra en los otros tres lados; tejado de pizarra a dos aguas. La fragua encendida
// con su campana y chimenea y el yunque en las esquinas de delante, el fuelle, la pila de temple y el banco, todo
// en las celdas del borde; dentro, 3 x 3 vacías.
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
    { name: 'yeso', colors: ['#8a8478', '#c4bcae', '#e6e0d4', '#f8f4ea'] },
    { name: 'paja', colors: ['#5a3e0c', '#8a6418', '#b8881c', '#dcac30'] },
  ];
  // Un hash entero de la posición (y una semilla), para texturas deterministas
  const hash = (x, y, z, s = 0) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) % 1000;
  };
  vp.newModel('herreria', 56, 56, 40);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x e y de -20 a 19, z de 0 a 31. Las celdas de dentro (x -12..11, y -12..11, z 0..15) no
  // llevan nada. Muros de 2: x -19..-18 y 17..18, la trasera en y 17..18; delante solo los postes de las esquinas
  // (y -19..-18) y la carrera. El tejado vuela uno por cada lado (x -20..19, y -20..19)
  const X0 = -19, X1 = 18, Y0 = -19, Y1 = 18;
  const EAVE = 18;                                    // z de arriba de la pizarra en el alero (y -20 y 19)
  // La cara de arriba del tejado en cada y: sube de 18 a 29 de la orilla al caballete (y -1..0)
  const roofTop = (y) => EAVE + Math.round((Math.min(y + 20, 19 - y) * 11) / 19);

  // Piedra del zócalo y de la fragua, en sillares claros: la junta un tono más oscura, nunca el tono 1
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    const joint = ((x + y + ((z >> 1) & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 200 ? 'piedra:2' : k < 900 ? 'piedra:3' : 'piedra:4';
  };
  // Postes y carreras de madera oscura con vetas
  const beam = (a, b) => (hash(a, b, 0, 5) < 250 ? 'corteza:3' : 'corteza:2');
  // Tablas horizontales de 2 de alto: cada tabla en su tono, con alguna veta
  const plank = (x, y, z) => {
    const t = ((z >> 1) + (hash(x + y >> 3, 0, z >> 1, 7) % 2)) & 1;
    return hash(x, y, z, 8) < 80 ? 'tabla:2' : t ? 'tabla:3' : 'tabla:2';
  };

  // Muros de los lados (x -19..-18 y 17..18): zócalo de piedra hasta z 2, tablas hasta la pizarra (el hastial sube
  // hasta debajo del tejado), pies derechos en las esquinas y en el medio (y -1..0) y la carrera en z 16..17
  for (const x of [X0, X0 + 1, X1 - 1, X1]) for (let y = Y0; y <= Y1; y++) {
    for (let z = 0; z <= Math.max(17, roofTop(y) - 3); z++) {
      if (z <= 2) { put(x, y, z, st(x, y, z)); continue; }
      const post = y <= Y0 + 1 || y >= Y1 - 1 || y === -1 || y === 0;
      put(x, y, z, post || z === 16 || z === 17 ? beam(y, z) : plank(x, y, z));
    }
  }
  // La trasera (y 17..18): igual, con dos pies derechos más (x -8..-7 y 6..7)
  for (const y of [Y1 - 1, Y1]) for (let x = X0; x <= X1; x++) for (let z = 0; z <= 17; z++) {
    if (z <= 2) { put(x, y, z, st(x, y, z)); continue; }
    const post = x <= X0 + 1 || x >= X1 - 1 || x === 6 || x === 7 || x === -14 || x === -13;
    put(x, y, z, post || z >= 16 ? beam(x, z) : plank(x, y, z));
  }
  // Delante, abierto: los postes de las esquinas ya están; la carrera de lado a lado en z 16..17 y dos tornapuntas
  // que bajan a los postes (z 12..15)
  for (const y of [Y0, Y0 + 1]) {
    box(X0, y, 16, X1, y, 17, (x, yy, z) => beam(x, z));
    for (let i = 0; i < 4; i++) { put(X0 + 2 + i, y, 15 - i, 'corteza:2'); put(X1 - 2 - i, y, 15 - i, 'corteza:2'); }
  }

  // El tejado de pizarra: 3 de grueso en vertical bajo roofTop(y), de x -20 a 19 y de y -20 a 19. Hiladas de lajas
  // de 2 a lo largo de la pendiente, juntas desfasadas cada 4 en x; algo de musgo. Pizarra oscura (tono 2, arriba se ve
  // el 3), para que se separe de las tablas y del zócalo claro
  const slate = (x, y, z) => {
    const k = Math.floor(Math.min(y + 20, 19 - y) / 2);
    if (((x + (k & 1) * 2) & 3) === 0) return 'piedra:2';
    const h = hash(x, y, z, 21);
    if (h < 40 && Math.min(y + 20, 19 - y) < 10) return h < 15 ? 'hierba:3' : 'hierba:2';
    return h < 330 ? 'piedra:3' : 'piedra:2';
  };
  for (let y = -20; y <= 19; y++) {
    const t = roofTop(y);
    for (let x = -20; x <= 19; x++) for (let z = t - 2; z <= t; z++) put(x, y, z, slate(x, y, z));
  }
  // El caballete: una hilada de piedra más clara encima (z 30)
  for (let x = -20; x <= 19; x++) for (const y of [-1, 0]) put(x, y, roofTop(y) + 1, 'piedra:3');

  // La fragua, en la esquina de delante a la izquierda (x -17..-13, y -17..-12), donde se ve el fuego desde fuera
  // bajo el alero: un banco de piedra de 7 de alto con la cama de carbón arriba, brasas y llamas; el cenicero abierto
  // por delante con brasas al fondo
  box(-17, -17, 0, -13, -12, 6, st);
  box(-16, -16, 6, -14, -13, 6, (x, y, z) => (hash(x, y, z, 41) < 450 ? 'llama:2' : 'carbon:3'));
  box(-16, -17, 1, -14, -17, 3, null);
  box(-16, -16, 1, -14, -16, 2, (x, y, z) => (z === 1 ? 'carbon:3' : x === -15 ? 'llama:2' : 'carbon:3'));
  box(-17, -17, 4, -13, -17, 4, 'piedra:4');          // el dintel del cenicero
  // Las llamas sobre la cama: más altas en el medio, de naranja a amarillo claro arriba
  const flames = [[-16, -15, 7, 3], [-15, -15, 7, 3], [-14, -15, 7, 3], [-15, -16, 7, 3], [-15, -14, 7, 3],
    [-14, -14, 7, 2], [-16, -14, 7, 2], [-15, -13, 7, 2], [-15, -15, 8, 4], [-15, -14, 8, 3], [-14, -15, 8, 3],
    [-15, -15, 9, 4]];
  for (const [x, y, z, t] of flames) put(x, y, z, `llama:${t}`);
  // La campana: piedra volada en z 12..14, que se estrecha y sube como chimenea (x -16..-14, y -16..-13) hasta z 31,
  // por encima del tejado; la corona más ancha y la boca negra arriba
  box(-17, -17, 12, -13, -12, 12, 'piedra:4');        // el canto de la campana, claro
  box(-17, -17, 13, -13, -12, 14, st);
  box(-16, -16, 12, -14, -13, 13, null);              // hueco por debajo, para que el fuego tire
  box(-16, -16, 15, -14, -13, 31, st);
  box(-17, -17, 31, -13, -12, 31, 'piedra:4');
  box(-15, -15, 31, -15, -14, 31, 'carbon:1');

  // El fuelle, detrás de la fragua (x -17..-14, y -10..-6): dos tablas con el cuero plegado en medio, sobre un pie,
  // la tobera de hierro que entra en la fragua y el mango que sube por detrás
  for (const [x, y] of [[-17, -10], [-14, -10], [-17, -6], [-14, -6]]) box(x, y, 0, x, y, 2, 'corteza:2');
  box(-17, -10, 3, -14, -6, 3, 'tabla:3');
  box(-17, -9, 4, -14, -6, 5, (x, y, z) => ((x + z) & 1 ? 'cuero:4' : 'cuero:3'));
  box(-17, -10, 6, -14, -6, 6, 'tabla:3');
  put(-15, -11, 4, 'hierro:2'); put(-16, -11, 4, 'hierro:2'); put(-15, -10, 4, 'hierro:2'); put(-16, -10, 4, 'hierro:2');
  box(-16, -6, 7, -15, -6, 11, 'corteza:3');
  box(-17, -6, 11, -14, -6, 11, 'tabla:3');

  // La pila de temple con agua, contra el muro izquierdo (x -17..-14, y -2..6): tablas con un fleje de hierro
  box(-17, -2, 0, -14, 6, 4, (x, y, z) => (y === 2 ? 'hierro:2' : (z & 1) ? 'tabla:3' : 'tabla:2'));
  box(-16, -1, 1, -15, 5, 3, 'agua:2');
  box(-16, -1, 4, -15, 5, 4, null);
  // Un montón de carbón en la esquina del fondo (x -17..-13, y 12..16)
  for (let y = 12; y <= 16; y++) for (let x = -17; x <= -13; x++) {
    const h = 3 - Math.max(Math.abs(x + 15), Math.abs(y - 14)) + (hash(x, y, 0, 51) % 2);
    for (let z = 0; z <= h; z++) put(x, y, z, hash(x, y, z, 52) < 500 ? 'carbon:2' : 'carbon:3');
  }
  // Un banco de trabajo contra la trasera (x -4..5, y 13..16) con barras de hierro encima
  for (const [x, y] of [[-4, 13], [5, 13], [-4, 16], [5, 16]]) box(x, y, 0, x, y, 5, 'corteza:2');
  box(-4, 13, 6, 5, 16, 6, (x, y, z) => ((x & 1) ? 'tabla:3' : 'tabla:2'));
  for (const y of [14, 15]) box(-2, y, 7, 3, y, 7, y === 14 ? 'hierro:3' : 'hierro:2');

  // El yunque, en la esquina de delante a la derecha (x 12..16, y -17..-15), a la vista bajo el alero: sobre un
  // tocón, pie, cintura, mesa de 4 x 3 en z 6..7 con el cuerno hacia la entrada; encima el martillo y una barra al rojo
  box(13, -17, 0, 15, -15, 3, (x, y, z) => (z === 3 ? 'duramen:2' : hash(x, y, z, 61) < 300 ? 'corteza:3' : 'corteza:2'));
  box(13, -17, 4, 16, -15, 4, 'hierro:2');
  box(14, -16, 5, 15, -16, 5, 'hierro:2');
  box(13, -17, 6, 16, -15, 7, (x, y, z) => (z === 7 ? 'hierro:3' : 'hierro:2'));
  box(12, -16, 6, 12, -16, 7, 'hierro:2');
  put(16, -15, 8, 'hierro:3'); put(16, -16, 8, 'hierro:3'); put(16, -14, 8, 'tabla:3'); put(16, -13, 8, 'tabla:3');
  put(13, -16, 8, 'llama:3'); put(14, -16, 8, 'llama:3'); put(15, -16, 8, 'llama:2');
  // Herramientas colgadas del muro derecho (cara de dentro x 16): una percha y dos tenazas
  box(16, 4, 14, 16, 10, 14, 'corteza:3');
  for (const y of [5, 8]) { box(16, y, 9, 16, y, 13, 'hierro:2'); box(16, y + 1, 9, 16, y + 1, 11, 'hierro:2'); put(16, y + 1, 12, 'hierro:3'); }

  vp.voxels([...V.values()]);
  return vp.save();
})()
