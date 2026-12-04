// Example of the editor API (window.voxpix): makes models/construcciones/pozo.voxpix.json.
// Pozo de 16 x 16 x 24 (2 x 2 x 3 bloques): brocal redondo de piedra en sillares hasta z 7 con su albardilla, la boca
// abierta con agua al fondo, dos postes de madera sobre el brocal, un travesaño con el torno (cuerda enrollada y
// manivela de hierro), el cubo colgando sobre la boca y un tejadillo de tablas a dos aguas.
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
  vp.newModel('pozo', 32, 32, 32);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof m === 'function' ? m(x, y, z) : m); };

  // x e y de -8 a 7, centro del pozo en (-0.5, -0.5); r: distancia al centro
  const r = (x, y) => Math.hypot(x + 0.5, y + 0.5);
  // Piedra en sillares: hiladas de 2 de alto, juntas desfasadas según el ángulo; la junta un tono más oscura
  const st = (x, y, z) => {
    const ang = Math.floor(((Math.atan2(y + 0.5, x + 0.5) + Math.PI) / (2 * Math.PI)) * 12 + ((z >> 1) & 1) * 0.5);
    const k = hash(x, y, z, 11);
    if ((z & 1) === 0 && hash(ang, 0, z >> 1, 12) < 400 && k < 500) return 'piedra:2';
    return k < 300 ? 'piedra:2' : k < 950 ? 'piedra:3' : 'piedra:4';
  };

  // El brocal: anillo de radio 4.6 a 8 hasta z 6, con la albardilla (z 7) en piedra clara; la boca, de radio < 4.6
  for (let y = -8; y <= 7; y++) for (let x = -8; x <= 7; x++) {
    const d = r(x, y);
    if (d > 8 || d < 4.6) continue;
    for (let z = 0; z <= 6; z++) put(x, y, z, st(x, y, z));
    put(x, y, 7, d < 5.4 || d > 7.3 ? 'piedra:3' : 'piedra:4');
  }
  // Dentro de la boca: el agua al fondo (z 0..4, 3 por debajo de la albardilla para que se vea por encima del
  // brocal), oscura abajo y con la cara de arriba en el tono del medio y algún brillo
  for (let y = -8; y <= 7; y++) for (let x = -8; x <= 7; x++) {
    if (r(x, y) >= 4.6) continue;
    for (let z = 0; z <= 3; z++) put(x, y, z, 'agua:1');
    put(x, y, 4, hash(x, y, 4, 7) < 150 ? 'agua:3' : 'agua:2');
  }

  // Los dos postes (2 x 2) sobre el brocal, a los lados (x -7..-6 y 5..6, y -1..0), desde el suelo hasta z 19
  const post = (x, y, z) => (hash(x, y, z >> 2, 5) < 250 ? 'corteza:3' : 'corteza:2');
  box(-7, -1, 0, -6, 0, 19, post);
  box(5, -1, 0, 6, 0, 19, post);
  // El travesaño de arriba (z 18..19) de poste a poste, que sostiene el caballete
  box(-5, -1, 18, 4, 0, 19, (x, y, z) => (hash(x, 0, z, 6) < 300 ? 'corteza:3' : 'corteza:2'));
  // El torno: un rodillo de tabla clara (x -5..4, z 13..14) con la cuerda enrollada en el medio, que asoma uno
  box(-5, -1, 13, 4, 0, 14, 'tabla:3');
  box(-3, -2, 12, 2, 1, 15, (x, y, z) => ((x + z) & 1 ? 'cuerda:2' : 'cuerda:3'));
  // La manivela de hierro por fuera del poste derecho: eje en x 7, brazo bajando y el puño hacia delante
  put(7, -1, 13, 'hierro:2'); put(7, -1, 14, 'hierro:2');
  put(7, -2, 12, 'hierro:2'); put(7, -2, 11, 'hierro:2');
  put(7, -3, 11, 'tabla:3');
  // El cubo, colgado de la cuerda del rodillo: 3 x 3 (x -2..0, y -3..-1) de z 8 a 10, duelas de tabla con un aro de hierro en z 9 y el asa encima,
  // agua dentro
  box(-2, -3, 8, 0, -1, 10, (x, y, z) => (z === 9 ? 'hierro:2' : (x & 1 ? 'tabla:2' : 'tabla:3')));
  put(-1, -2, 10, 'agua:3');
  put(-2, -2, 11, 'hierro:2'); put(0, -2, 11, 'hierro:2'); put(-1, -2, 11, 'hierro:2');

  // El tejadillo de tablas a dos aguas: caballete a lo largo de x (y -1..0) y la pendiente en y. La cara de arriba de
  // la tabla en cada y, de 19 en la orilla (y -8 y 7) a 22 en el caballete; 2 de grueso, de x -8 a 7
  const roofTop = (y) => 19 + Math.round((Math.min(y + 8, 7 - y) * 3) / 7);
  const shingle = (x, y, z) => {
    const row = Math.min(y + 8, 7 - y) >> 1;
    if (((x + (row & 1) * 2) & 3) === 0) return 'tabla:2';
    return hash(x, y, z, 41) < 200 ? 'tabla:2' : 'tabla:3';
  };
  for (let y = -8; y <= 7; y++) {
    const t = roofTop(y);
    for (let x = -8; x <= 7; x++) for (let z = t - 1; z <= t; z++) put(x, y, z, shingle(x, y, z));
  }
  // El caballete: una cumbrera de madera oscura encima (z 23)
  for (let x = -8; x <= 7; x++) for (const y of [-1, 0]) put(x, y, roofTop(y) + 1, 'corteza:3');
  // Los hastiales: tablas de canto (corteza) bajo el tejadillo en x -7 y 6, de los postes al alero
  for (const x of [-7, 6]) for (let y = -6; y <= 5; y++) for (let z = 20; z <= roofTop(y) - 2; z++) put(x, y, z, 'corteza:2');

  vp.voxels([...V.values()]);
  return vp.save();
})()
