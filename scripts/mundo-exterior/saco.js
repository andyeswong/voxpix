// Example of the editor API (window.voxpix): makes models/mundo-exterior/saco.voxpix.json.
// Saco de arpillera de 5 x 5 x 6: abombado abajo, atado en el cuello con un anillo de cuerda marrón, la boca
// fruncida encima y el cabo de la cuerda cayendo por delante.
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
  vp.newModel('saco', 10, 10, 10);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  // La arpillera: tono del medio con motas claras y alguna arruga oscura (de frente baja un tono y queda beige)
  const tela = (x, y, z) => { const h = hash(x, y, z, 3); return h < 110 ? 'arena:1' : h < 380 ? 'arena:3' : 'arena:2'; };
  // Planta de cada altura: el saco se abomba abajo y se estrecha hacia el cuello
  const lleno = (x, y, z) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (z === 0) return !(ax === 2 && ay === 2);                    // base apoyada, sin esquinas
    if (z === 1) return true;                                       // la panza, desparramada
    if (z === 2) return !(ax === 2 && ay === 2);
    if (z === 3) return ax + ay <= 2;                               // los hombros
    return false;
  };
  for (let z = 0; z <= 3; z++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++)
    if (lleno(x, y, z)) put(x, y, z, tela(x, y, z));
  // El cuello atado (z 4): un anillo de cuerda de 3 x 3 alrededor de la tela fruncida
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(x, y, 4, x === 0 && y === 0 ? 'arena:1' : 'cuero:3');
  // La boca fruncida (z 5): picos de tela por encima del nudo, abierta en el centro
  for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 1], [0, 1], [-2, 1], [2, -1]]) put(x, y, 5, tela(x, y, 5));
  // El cabo de la cuerda, cayendo por delante sobre el hombro derecho
  // (un tono más oscuro arriba: su cara de encima sube uno y si no se confunde con la arpillera)
  put(1, -2, 4, 'cuero:2'); put(1, -2, 3, 'cuero:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
