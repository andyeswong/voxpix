// Example of the editor API (window.voxpix): makes models/mundo-exterior/barril.voxpix.json.
// Barril de 6 x 6 x 8: doce duelas de madera ocre con la panza en el medio, dos aros de hierro oscuro con
// remaches de latón y la tapa de tablas con su tapón.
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
  vp.newModel('barril', 12, 12, 12);
  vp.palette(RAMPS);
  const V = new Map();
  const put = (x, y, z, m) => { if (m === null) V.delete(`${x},${y},${z}`); else V.set(`${x},${y},${z}`, [x, y, z, m]); };
  // Distancia al eje del barril, centrado entre las celdas (x e y de -3 a 2)
  const rxy = (x, y) => Math.hypot(x + 0.5, y + 0.5);
  // La panza: los extremos (z 0 y 7) más estrechos que el cuerpo
  const radio = (z) => (z === 0 || z === 7 ? 2.6 : 3.0);
  // Doce duelas alrededor, con el tono alterno; se pintan un tono por encima para que de frente queden ocres
  const duela = (x, y) => Math.floor(((Math.atan2(y + 0.5, x + 0.5) + Math.PI) / (2 * Math.PI)) * 12);
  const AROS = [1, 6];
  for (let z = 0; z <= 7; z++) {
    const r = radio(z);
    for (let y = -3; y <= 2; y++) for (let x = -3; x <= 2; x++) {
      const d = rxy(x, y);
      if (d > r) continue;
      const borde = d > r - 1.1;
      if (z === 7) {
        // La tapa: el canto de las duelas alrededor y tablas en x dentro, alternando
        put(x, y, z, borde ? 'tabla:2' : ((x + 8) % 2 === 0 ? 'tabla:3' : 'tabla:2'));
        continue;
      }
      if (!borde) { put(x, y, z, 'tabla:1'); continue; }
      if (AROS.includes(z)) { put(x, y, z, 'hierro:2'); continue; }
      // La veta: algún vóxel suelto un tono más oscuro dentro de la duela
      const base = duela(x, y) % 2 === 0 ? 3 : 4;
      put(x, y, z, `tabla:${hash(x, y, z, 7) < 120 ? base - 1 : base}`);
    }
  }
  // El tapón, en la tapa, un poco fuera del centro
  put(1, 0, 7, 'tabla:1');
  // Remaches de latón en los aros: uno por cara en cada aro, desplazados entre el de abajo y el de arriba
  for (const [z, pares] of [[1, [[-2, -3], [1, 2], [-3, 1], [2, -2]]], [6, [[1, -3], [-2, 2], [-3, -2], [2, 1]]]])
    for (const [x, y] of pares) put(x, y, z, 'laton:3');
  vp.voxels([...V.values()]);
  return vp.save();
})()
