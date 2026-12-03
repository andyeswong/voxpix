// Example of the editor API (window.voxpix): makes models/enano-buscavetas/enano-buscavetas.voxpix.json (and
// enano-buscavetas-sin-mochila with window.__enanoSinMochila = true). How to regenerate it: models/README.md.
// Un enano buscavetas con su mochila, hecho solo con el editor (window.voxpix): se corre en la página del editor
// (consola o CDP) y devuelve el .voxpix.json (versión 3) con sus clips quieto, andar y atacar. Determinista.
// Frente hacia -y, pies en z = 0. Alto total 15 (z 0..14) en todos los cuadros, mochila incluida.
// El cuerpo (todo lo que no es mochila) cabe en 6 x 6 de lado en todos los cuadros de todos los clips (x -3..2,
// y -3..1 en reposo): de él sale la colisión.
// La mochila es separable: sus vóxeles son los de las rampas cuyo nombre empieza por "mochila" (tirantes, saco y
// correas, petate, pico, herrajes, farol y runa). Va detrás (y 2..3) y a los lados (el pico en x = 3, el del brazo
// derecho; el farol en x = -4). Con window.__enanoSinMochila = true sale el mismo enano sin ella.
// El farol es una rampa emisiva: brilla con su color; no lleva luz que alumbre.
// El render sube o baja un tono cada cara según la luz (la de delante, a la vista, baja uno), y el contorno es el
// tono 0 de la rampa: por eso cada rampa lleva su oscuro delante y lo que se ve de frente se pinta un tono por encima
// del color que debe verse (la barba en #c0703c se ve en #9b5a38 delante y en #c0703c encima).
(() => {
  const vp = window.voxpix;
  const SIN = window.__enanoSinMochila === true;
  vp.newModel('enano', 12, 12, 16);
  // La paleta de la lámina (13 colores) más barba luz, luz del farol y lavanda, y los oscuros de cada rampa.
  // Las 10 primeras son el cuerpo; desde la 11 (índice 10), la mochila
  vp.palette([
    { name: 'piel', colors: ['#b97a62', '#dd9b7f', '#e7b898', '#f0cbb0'] },
    { name: 'barba', colors: ['#9b5a38', '#c0703c', '#d08850'] },
    { name: 'capucha', colors: ['#2e3720', '#434f2a', '#56603a', '#6b733c'] },
    { name: 'tunica', colors: ['#434f2a', '#6b733c', '#8e9a50', '#a4b064'] },
    { name: 'pantalon', colors: ['#5b3524', '#744733', '#86553c'] },
    { name: 'botas', colors: ['#261d1d', '#5b3524', '#6e4230', '#80503a'] },
    { name: 'cinturon', colors: ['#261d1d', '#5b3524', '#744733'] },
    { name: 'crudo', colors: ['#8e7a50', '#b49a67', '#c8b080'] },
    { name: 'laton', colors: ['#a87a2c', '#d3a144'] },
    { name: 'ojos', colors: ['#261d1d'] },
    { name: 'mochila', colors: ['#8a5e28', '#b37c37', '#c8944a'] },
    { name: 'mochila-correa', colors: ['#261d1d', '#5b3524', '#744733'] },
    { name: 'mochila-petate', colors: ['#5e585e', '#878086', '#a8a2a6'] },
    { name: 'mochila-mango', colors: ['#5b3524', '#744733', '#9b6a48'] },
    { name: 'mochila-pico', colors: ['#5e585e', '#878086', '#a8a2a6'] },
    { name: 'mochila-laton', colors: ['#a87a2c', '#d3a144'] },
    { name: 'mochila-farol', colors: ['#d3a144', '#ffe890', '#fffad0'], emissive: true },
    { name: 'mochila-runa', colors: ['#b8a8ff'] },
  ]);
  const V = new Map();
  const put = (x, y, z, m) => { if (SIN && m.startsWith('mochila')) return; V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // ---- El cuerpo ----
  // Piernas cortas (z 0-3): botas (la puntera delante, en y -2), su vuelta más clara (z 2) y el pantalón (z 3)
  for (const [x0, x1] of [[-2, -1], [0, 1]]) {
    box(x0, -1, 0, x1, 1, 1, 'botas:2');
    box(x0, -2, 0, x1, -2, 0, 'botas:2');
    box(x0, -1, 2, x1, 1, 2, 'botas:3');
    box(x0, -1, 3, x1, 0, 3, 'pantalon:2');
  }
  // El tronco (x -2..1, y -1..1): la falda de la túnica bajo el cinturón (z 4), el cinturón (z 5), la túnica (z 6-8,
  // tapada delante por la barba) y la esclavina de la capucha en los hombros (z 9)
  box(-2, -1, 4, 1, 1, 4, (x, y) => (y === -1 ? 'tunica:3' : 'tunica:2'));
  box(-2, -1, 5, 1, 1, 5, 'cinturon:1');
  box(-2, -1, 6, 1, 1, 8, 'tunica:2');
  box(-2, -1, 9, 1, 1, 9, 'capucha:2');
  // La hebilla grande del cinturón y las dos bolsas a sus lados
  put(-1, -2, 5, 'laton:1'); put(0, -2, 5, 'laton:1');
  put(-2, -2, 5, 'cinturon:2'); put(1, -2, 5, 'cinturon:2');
  // Brazos gruesos (1 x 2, a los lados del tronco): la mano grande (z 4), las vendas (z 5-6) y la manga de la túnica
  // hasta el hombro (z 7-9, el hombro más claro)
  for (const x of [-3, 2]) {
    box(x, -1, 4, x, 0, 4, 'piel:2');
    box(x, -1, 5, x, 0, 6, 'crudo:2');
    box(x, -1, 7, x, 0, 8, 'tunica:2');
    box(x, -1, 9, x, 0, 9, 'tunica:3');
  }
  // La cabeza (z 10-14, 5 de alto): por dentro, la capucha; la capucha es una capa de 1 vóxel por los lados (x -3 y 2),
  // detrás (y 1) y encima (z 14)
  box(-3, -2, 10, 2, 1, 13, 'capucha:2');
  box(-2, -1, 14, 1, 1, 14, 'capucha:2');
  // El borde de la capucha sobre la frente (z 13), más claro
  box(-2, -2, 13, 1, -2, 13, 'capucha:3');
  // La cara (y -2, x -2..1, 4 de ancho): la frente con las cejas rojas (z 12), los ojos a los lados (z 11), los
  // carrillos (z 10); la nariz grande y redonda sobresale delante (y -3, z 11)
  box(-2, -2, 10, 1, -2, 12, 'piel:2');
  put(-2, -2, 12, 'barba:2'); put(1, -2, 12, 'barba:2');
  put(-2, -2, 11, 'ojos:0'); put(1, -2, 11, 'ojos:0');
  put(-1, -3, 11, 'piel:3'); put(0, -3, 11, 'piel:3');
  // El bigote ancho bajo la nariz (y -3, z 10) y la barba ancha (y -2, x -2..1) desde la nariz hasta el cinturón
  // (z 6-9), tapando el pecho
  box(-2, -3, 10, 1, -3, 10, 'barba:2');
  box(-2, -2, 6, 1, -2, 9, 'barba:1');
  // Las dos trenzas, más claras, que caen de las puntas del bigote (y -3, z 7-9), con su anilla de latón al final,
  // encima del cinturón (z 6)
  for (const x of [-2, 1]) {
    box(x, -3, 7, x, -3, 9, 'barba:2');
    put(x, -3, 6, 'laton:1');
  }

  // ---- La mochila (rampas "mochila...") ----
  // Los tirantes: por encima de los hombros (z 9) y bajando por el pecho (y -1), detrás de la barba, con hebilla;
  // la runa en el derecho
  for (const x of [-2, 1]) { box(x, -1, 9, x, 1, 9, 'mochila:1'); put(x, -1, 8, 'mochila:1'); put(x, -1, 7, 'mochila-laton:1'); }
  put(1, -1, 9, 'mochila-runa:0');
  // El saco (y 2..3, x -3..2, z 4-9), los lados más oscuros; la solapa clara (z 8-9) con su correa (z 7); dos
  // correas verticales con hebilla
  box(-3, 2, 4, 2, 3, 9, (x) => (x === -3 || x === 2 ? 'mochila:0' : 'mochila:1'));
  box(-2, 3, 8, 1, 3, 9, 'mochila:2');
  box(-3, 3, 7, 2, 3, 7, 'mochila-correa:1');
  for (const x of [-2, 1]) { box(x, 3, 4, x, 3, 6, 'mochila-correa:1'); put(x, 3, 5, 'mochila-laton:1'); }
  // El petate enrollado encima del saco, detrás de la cabeza a la altura de las orejas (z 10-11: no pasa de la mitad
  // de la capucha), de lado a lado y asomando por los dos (x -4..3); espiral en las puntas
  box(-4, 2, 10, 3, 3, 11, (x, y, z) => (x === -4 || x === 3 ? ((y + z) % 2 === 0 ? 'mochila-petate:0' : 'mochila-petate:2') : 'mochila-petate:1'));
  for (const x of [-2, 1]) { put(x, 3, 10, 'mochila-correa:1'); put(x, 3, 11, 'mochila-correa:1'); }
  // El pico atado en el lado x = 3: el mango (z 3-9) y la cabeza de hierro en curva, que asoma 1 por encima del
  // petate (z 11-12)
  box(3, 3, 3, 3, 3, 9, 'mochila-mango:1');
  for (const [y, z] of [[0, 11], [1, 12], [2, 12], [3, 12]]) put(3, y, z, 'mochila-pico:1');
  // El farol de latón colgando en el otro lado (x = -4): el asa (z 7), la tapa (z 6), la luz (z 4-5) y la base (z 3)
  put(-4, 3, 7, 'mochila-laton:0');
  box(-4, 2, 6, -4, 3, 6, 'mochila-laton:1');
  box(-4, 2, 4, -4, 3, 5, (x, y, z) => (z === 5 ? 'mochila-farol:2' : 'mochila-farol:1'));
  box(-4, 2, 3, -4, 3, 3, 'mochila-laton:0');

  vp.voxels([...V.values()]);
  vp.frameMs(100);

  // Las partes: piernas (botas y pantalón), brazos (mano, vendas y manga) y la mochila de la espalda (saco, petate,
  // pico, farol), que bota al andar
  const R = { piel: 0, tunica: 3, pantalon: 4, botas: 5, crudo: 7 };
  const M = [10, 11, 12, 13, 14, 15, 16, 17];
  const legs = [
    { name: 'L', boxes: [[-2, -3, 0, -1, 1, 3]], ramps: [R.botas, R.pantalon], pivotZ: 3, footZ: 0 },
    { name: 'R', boxes: [[0, -3, 0, 1, 1, 3]], ramps: [R.botas, R.pantalon], pivotZ: 3, footZ: 0 },
  ];
  const arms = [
    { name: 'brazoL', boxes: [[-3, -1, 4, -3, 0, 9]], ramps: [R.tunica, R.crudo, R.piel] },
    { name: 'brazoR', boxes: [[2, -1, 4, 2, 0, 9]], ramps: [R.tunica, R.crudo, R.piel] },
  ];
  const pack = SIN ? [] : [
    { name: 'mochila', boxes: [[-4, 2, 3, 3, 3, 12], [3, 0, 11, 3, 1, 12]], ramps: M },
  ];
  const bounce = SIN ? {} : { mochila: { dz: 1 } };
  const clip = (name, loop, rig) => {
    vp.clip(vp.clips()[0].name);
    vp.newClip(name, { loop });
    vp.rig(rig);
    vp.generateFromRig();
    vp.frame(0); vp.frameMs(100);
  };
  // quieto: los brazos un poco abajo (respira)
  vp.renameClip(vp.clips()[0].name, 'quieto');
  vp.loop(true);
  vp.rig({ frameMs: 400, parts: arms, frames: [{ moves: { brazoL: { dz: -1 }, brazoR: { dz: -1 } } }] });
  vp.generateFromRig();
  vp.frame(0); vp.frameMs(100);
  // andar (4 cuadros, como la lámina): zancada, paso, la otra zancada, paso; los brazos al revés que las piernas, y
  // la mochila bota 1 vóxel en los pasos (hasta z 13)
  clip('andar', true, { frameMs: 110, parts: [...legs, ...arms, ...pack], frames: [
    { moves: { L: { stride: 1 }, R: { stride: -1 }, brazoL: { dy: 1 }, brazoR: { dy: -1 } } },
    { moves: { R: { dz: 1 }, ...bounce } },
    { moves: { L: { stride: -1 }, R: { stride: 1 }, brazoL: { dy: -1 }, brazoR: { dy: 1 } } },
    { moves: { L: { dz: 1 }, ...bounce } },
  ] });
  // atacar: el brazo derecho va atrás, baja por delante (el golpe) y el cuerpo se inclina adelante. El brazo no sube:
  // encima del hombro está la capucha
  clip('atacar', false, { frameMs: 90, parts: arms, frames: [
    { moves: { brazoR: { dy: 1 } } },
    { moves: { brazoR: { dy: -2 }, body: { dy: -1 } } },
    { moves: { brazoR: { dz: -1, dy: -3 }, body: { dy: -1 } } },
  ] });
  vp.clip('quieto');
  return vp.save();
})()
