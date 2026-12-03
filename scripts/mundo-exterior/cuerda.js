// Example of the editor API (window.voxpix): makes models/mundo-exterior/cuerda.voxpix.json.
// Rollo de cuerda de 6 x 6 x 2, plano: una espiral de dos vueltas abajo, la vuelta de arriba más pequeña, el hueco
// oscuro en el centro y el cabo suelto que baja por delante hasta el suelo.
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
  vp.newModel('cuerda', 10, 10, 6);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  // La espiral: el radio crece una vuelta (1 vóxel) cada giro; la vuelta en la que cae la celda alterna el tono
  const turn = (x, y) => {
    const cx = x + 0.5, cy = y + 0.5;
    const a = (Math.atan2(cy, cx) + Math.PI) / (2 * Math.PI);
    return Math.floor(Math.hypot(cx, cy) - a * 1.2);
  };
  for (let y = -3; y <= 2; y++) for (let x = -3; x <= 2; x++) {
    const d = Math.hypot(x + 0.5, y + 0.5);
    if (d > 3.0) continue;
    if (d < 0.8) { put(x, y, 0, 'cuerda:0'); continue; }   // el hueco del centro
    put(x, y, 0, turn(x, y) % 2 === 0 ? 'cuerda:2' : 'cuerda:1');
    if (d <= 2.2) put(x, y, 1, turn(x, y) % 2 === 0 ? 'cuerda:2' : 'cuerda:1');
  }
  // El cabo: sale de la vuelta de arriba por delante y cae en la esquina, hasta el suelo
  put(1, -2, 1, 'cuerda:2');
  put(2, -3, 0, 'cuerda:2');
  vp.voxels([...V.values()]);
  return vp.save();
})()
