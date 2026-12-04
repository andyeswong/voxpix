// Example of the editor API (window.voxpix): makes models/construcciones/torre-portal.voxpix.json.
// Puerta fortificada de piedra de 48 x 40 x 48 (6 x 5 x 6 bloques): un solo bloque de muro con un paso abovedado de
// 16 de ancho que lo cruza de delante a atrás, libre en sus celdas hasta z 16; encima del paso el muro sigue macizo con
// el arco, y arriba las almenas corren de lado a lado a la misma altura. Estandartes rojos con rombos de oro en la
// fachada, farolas encendidas a los lados del paso (delante y detrás) y un rastrillo de hierro recogido en la bóveda.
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
  vp.newModel('torre-portal', 56, 48, 56);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // Rejilla de celdas de 8: x de -24 a 23, y de -20 a 19, z de 0 a 47. Un solo bloque de muro (y -19..19, la fila
  // y -20 para el zócalo, las ménsulas, los estandartes y las farolas) con el paso en x -8..7, sin nada de z 0 a 15 en
  // todo y. Encima del paso el muro sigue macizo desde z 16 con la bóveda, y el techo (z 38..39) y las almenas
  // corridas (z 40..47) van de lado a lado a la misma altura
  const TY0 = -19, TY1 = 19, TOP = 39, XA = -24, XB = 23;

  // Piedra en sillares: hiladas de 2 de alto, juntas desfasadas un tono más oscuras (nunca el tono 1); musgo al pie
  const st = (x, y, z) => {
    const k = hash(x, y, z, 11);
    if (z <= 2 && k < 70) return 'hierba:2';
    const joint = ((x + y + ((z >> 1) & 1) * 2) & 3) === 0 && (z & 1) === 0;
    if (joint) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };
  // Esquinas de sillería clara, a hiladas alternas de 4
  const quoin = (x, y, z) => (((z >> 2) & 1) === 0 ? 'piedra:4' : 'piedra:3');

  // El bloque entero de piedra, hueco por dentro (muros de 2, el techo en z 38..39), con las esquinas de fuera claras
  box(XA, TY0, 0, XB, TY1, TOP, (x, y, z) => {
    const ex = x <= XA + 1 || x >= XB - 1, ey = y <= TY0 + 1 || y >= TY1 - 1;
    return ex && ey ? quoin(x, y, z) : st(x, y, z);
  });
  // Por dentro: las dos mitades huecas junto al paso y el hueco de encima de la bóveda (no se ve, no se entra)
  box(XA + 2, TY0 + 2, 0, XB - 2, TY1 - 2, TOP - 2, null);
  // El paso, de delante a detrás: x -8..7, z 0..15, y sus muros de los lados (x -10..-9 y 8..9) hasta z 15
  box(-8, -20, 0, 7, 19, 15, null);
  for (const x of [-10, -9, 8, 9]) for (let y = TY0; y <= TY1; y++) for (let z = 0; z <= 15; z++) put(x, y, z, st(x, y, z));
  // El cuerpo macizo de encima del paso, de z 16 a 23, hasta las celdas de la bóveda (el resto es el muro hueco)
  box(-10, TY0, 16, 9, TY1, 23, st);

  // El zócalo de delante (y -20, z 0..1) a los lados del paso, con la cara de arriba en piedra clara
  for (const [x0, x1] of [[XA, -9], [8, XB]]) box(x0, -20, 0, x1, -20, 1, (x, y, z) => (z === 1 ? 'piedra:3' : st(x, y, z)));
  // Ménsulas bajo el parapeto, corridas en toda la fachada (y -20, z 38..39): una de cada 2 en x, como un matacán
  for (let x = XA; x <= XB; x++) { put(x, -20, 39, 'piedra:3'); if ((x & 1) === 0) put(x, -20, 38, 'piedra:3'); }
  // Una imposta corrida en z 30 que ata la fachada de lado a lado (y -20, piedra clara)
  for (let x = XA; x <= XB; x++) put(x, -20, 30, 'piedra:3');
  // Parapeto (z 40..43) en el borde del techo, 2 de grueso, y merlones encima (z 44..47). Delante y detrás, corridos
  // de lado a lado: 4 de merlón y 2 de almena, simétricos, con medio merlón en cada esquina; en los costados, 4 y 2
  box(XA, TY0, 40, XB, TY1, 47, (x, y, z) => {
    const onX = x <= XA + 1 || x >= XB - 1, onY = y <= TY0 + 1 || y >= TY1 - 1;
    if (!onX && !onY) return null;
    if (z <= 43) return z === 43 ? 'piedra:3' : st(x, y, z);
    const m = onY ? ((x - XA) % 6 !== 2 && (x - XA) % 6 !== 3) : (y - TY0) % 6 < 4;
    return m ? (z === 47 ? 'piedra:4' : st(x, y, z)) : null;
  });
  // Saeteras: en los costados y detrás (1 x 5), y dos en la fachada encima del arco
  for (const x of [XA, XB]) for (const y of [-9, 8]) for (const z0 of [8, 24]) box(x, y, z0, x, y, z0 + 4, 'carbon:2');
  for (const x of [-17, 16]) for (const z0 of [10, 26]) box(x, TY1, z0, x, TY1, z0 + 4, 'carbon:2');
  for (const x of [-5, 4]) { box(x, TY0, 24, x, TY0, 28, 'carbon:2'); box(x, TY1, 24, x, TY1, 28, 'carbon:2'); }

  // La bóveda: medio cañón rebajado que sube de 2 en los arranques a 6 en la clave (z 16..21), en todo el fondo
  const rise = (x) => Math.round(6 * Math.sqrt(1 - ((x + 0.5) / 8) ** 2));
  for (let x = -8; x <= 7; x++) for (let y = TY0; y <= TY1; y++) for (let z = 16; z < 16 + rise(x); z++) put(x, y, z, null);
  // Las dovelas: un anillo de 3 de piedra clara sobre el arco en las dos caras, con juntas cada 3 en x y la
  // clave en el tono más claro
  for (const y of [TY0, TY0 + 1, TY1 - 1, TY1]) for (let x = -8; x <= 7; x++) {
    const r = 16 + rise(x);
    for (let z = r; z <= r + 2; z++) put(x, y, z, x === -1 || x === 0 ? 'piedra:4' : (x + 9) % 3 === 0 ? 'piedra:2' : 'piedra:3');
  }
  // Las jambas del paso (x -10..-9 y 8..9) en sillería clara hasta z 15, delante y detrás
  for (const x of [-10, -9, 8, 9]) for (const y of [TY0, TY0 + 1, TY1 - 1, TY1]) for (let z = 2; z <= 15; z++) put(x, y, z, quoin(x, y, z));

  // El rastrillo, recogido en la bóveda (y -13..-12): barrotes de hierro cada 3 con las puntas asomando a z 16 y un
  // travesaño; no baja de z 16, el paso queda libre
  for (let x = -8; x <= 7; x++) for (const y of [-13, -12]) for (let z = 16; z < 16 + rise(x); z++) {
    if ((x + 8) % 3 === 1) put(x, y, z, z === 16 ? 'hierro:3' : 'hierro:2');
    else if (z === 18) put(x, y, z, 'hierro:2');
  }

  // Los estandartes, uno a cada lado del paso en la fachada (y -20): barra de madera en z 36 con remates de latón y la tela
  // de 8 de ancho de z 35 a 21, acabada en pico hasta z 18; dobladillo y bordes un tono más oscuros; una cadena de
  // rombos de oro de 4 de alto con un punto en el centro de cada uno y otro punto en el pico
  const banner = (cx) => {                                      // cx: la x de la mitad izquierda del centro
    box(cx - 4, -20, 36, cx + 5, -20, 36, 'tabla:3');
    put(cx - 5, -20, 36, 'laton:3'); put(cx + 6, -20, 36, 'laton:3');
    for (let z = 18; z <= 35; z++) {
      const half = z >= 21 ? 4 : z - 17;                        // 4 en lo recto; 3, 2 y 1 en el pico
      for (let d = -half; d <= half - 1; d++) {
        const border = z === 35 || d === -half || d === half - 1;
        let m = border ? 'tela:2' : 'tela:3';
        if (z <= 33 && z >= 23) {
          const k = (33 - z) % 4;                               // 0 y 4: punta del rombo; 2: lo más ancho
          const w = k === 0 ? 1 : k === 2 ? 3 : 2;
          if (d === -w || d === w - 1) m = 'oro:3';
          if (k === 2 && (d === -1 || d === 0)) m = 'oro:3';
        }
        if (z === 19 && (d === -1 || d === 0)) m = 'oro:3';
        put(cx + d, -20, z, m);
      }
    }
  };
  banner(-16); banner(16);

  // Las farolas a los lados del paso, en el muro junto a las jambas (delante y detrás): brazo de hierro que sale
  // del muro, la tapa de latón en dos tonos, la luz cálida (tono del medio: de frente se ve #ffe890) y la base con
  // su gota
  const lantern = (x0, yo, s) => {                              // yo: la capa de fuera del muro; s: hacia fuera
    put(x0, yo, 17, 'hierro:2'); put(x0 + 1, yo, 17, 'hierro:2'); put(x0, yo, 18, 'hierro:2');
    box(x0, yo, 16, x0 + 1, yo, 16, 'laton:3');
    box(x0, yo, 15, x0 + 1, yo, 15, 'laton:2');
    box(x0, yo, 11, x0 + 1, yo, 14, (x, y, z) => (z === 11 ? 'luz:1' : 'luz:2'));
    box(x0, yo, 10, x0 + 1, yo, 10, 'laton:2');
    put(x0, yo, 9, 'laton:1');
  };
  lantern(-12, -20, -1); lantern(10, -20, -1);
  // Detrás no hay zócalo: la farola, en la cara (y 19) se apoya en una ménsula; el farol sale a y 19 desde el muro
  // hundido uno (y 18) en ese hueco
  for (const x0 of [-12, 10]) { box(x0, 18, 9, x0 + 1, 19, 18, null); box(x0, 17, 9, x0 + 1, 17, 18, 'piedra:2'); lantern(x0, 19, 1); lantern(x0, 18, 1); }

  vp.voxels([...V.values()]);
  return vp.save();
})()
