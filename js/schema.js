/* MAT VECTOR — schema.js: técnicas, parámetros, presets, paletas y formatos */
(function (G) {
'use strict';
// t: r=deslizador (por defecto), s=selector, b=interruptor. a=avanzado. v=visible si…
const TECH = {
  lineal: { n: '01', l: 'Lineal', p: [
    { k: 'modo', t: 's', l: 'Modo', o: [['bordes', 'Contornos'], ['centro', 'Ejes centrales'], ['contorno', 'Contornos tonales'], ['continua', 'Línea continua']], d: 'bordes' },
    { k: 'fuente', t: 's', l: 'Línea continua a partir de', o: [['bordes', 'Contornos'], ['puntos', 'Tono (TSP)']], d: 'bordes', v: p => p.modo === 'continua' },
    { k: 'sensibilidad', l: 'Sensibilidad', min: 0, max: 100, st: 1, d: 55, v: p => p.modo === 'bordes' || (p.modo === 'continua' && p.fuente !== 'puntos') },
    { k: 'suavizado', l: 'Suavizado', min: .5, max: 6, st: .1, d: 1.6 },
    { k: 'umbral', l: 'Umbral de trazo', min: .05, max: .95, st: .01, d: .45, v: p => p.modo === 'centro' },
    { k: 'niveles', l: 'Niveles', min: 1, max: 14, st: 1, d: 4, v: p => p.modo === 'contorno' },
    { k: 'puntos', l: 'Puntos de la línea', min: 500, max: 12000, st: 100, d: 3500, v: p => p.modo === 'continua' && p.fuente === 'puntos' },
    { k: 'gamma', l: 'Contraste tonal', min: .5, max: 3, st: .05, d: 1.4, a: 1, v: p => p.modo === 'continua' && p.fuente === 'puntos' },
    { k: 'blanco', l: 'Umbral de blanco', min: 0, max: .6, st: .01, d: .06, a: 1, v: p => p.modo === 'continua' && p.fuente === 'puntos' },
    { k: 'minimo', l: 'Detalle mínimo', min: 0, max: 80, st: 1, d: 10, u: 'u' } ] },
  manchas: { n: '02', l: 'Manchas', p: [
    { k: 'fuente', t: 's', l: 'Segmentación', o: [['lum', 'Luminosidad'], ['color', 'Color']], d: 'lum' },
    { k: 'niveles', l: 'Manchas / niveles', min: 1, max: 6, st: 1, d: 2 },
    { k: 'umbral', l: 'Umbral', min: .1, max: .9, st: .01, d: .5 },
    { k: 'suavizado', l: 'Simplificación', min: 1, max: 12, st: .1, d: 3.5 },
    { k: 'union', l: 'Unión de superficies', min: 0, max: 20, st: .5, d: 3, u: 'u' },
    { k: 'islas', l: 'Eliminar islas <', min: 0, max: 400, st: 5, d: 60, u: 'u²' },
    { k: 'curvas', t: 'b', l: 'Contornos curvos', d: true, a: 1 },
    { k: 'distribucion', t: 's', l: 'Umbrales', o: [['auto', 'Automáticos'], ['uniforme', 'Uniformes']], d: 'auto', a: 1, v: p => p.fuente === 'lum' },
    { k: 'semilla', l: 'Semilla', min: 1, max: 99, st: 1, d: 1, a: 1, v: p => p.fuente === 'color' } ] },
  grises: { n: '03', l: 'Escala de grises', p: [
    { k: 'niveles', l: 'Niveles tonales', min: 2, max: 10, st: 1, d: 4 },
    { k: 'distribucion', t: 's', l: 'Umbrales', o: [['auto', 'Automáticos'], ['uniforme', 'Uniformes'], ['manual', 'Manuales']], d: 'auto' },
    { k: 'umbrales', t: 'thr', l: 'Valores', v: p => p.distribucion === 'manual' },
    { k: 'suavizado', l: 'Suavizado', min: .5, max: 8, st: .1, d: 1.5 },
    { k: 'islas', l: 'Eliminar islas <', min: 0, max: 300, st: 5, d: 25, u: 'u²', a: 1 } ] },
  bn: { n: '04', l: 'Blanco y negro', p: [
    { k: 'metodo', t: 's', l: 'Umbral', o: [['global', 'Global'], ['adaptativo', 'Adaptativo']], d: 'global' },
    { k: 'umbral', l: 'Umbral', min: .02, max: .98, st: .01, d: .5 },
    { k: 'contraste', l: 'Contraste', min: .5, max: 3, st: .05, d: 1.2 },
    { k: 'ventana', l: 'Ventana adaptativa', min: 5, max: 120, st: 1, d: 35, u: 'u', v: p => p.metodo === 'adaptativo' },
    { k: 'c', l: 'Corrección local', min: 0, max: .2, st: .005, d: .035, v: p => p.metodo === 'adaptativo' },
    { k: 'invertir', t: 'b', l: 'Invertir', d: false },
    { k: 'silueta', t: 'b', l: 'Silueta (rellenar huecos)', d: false },
    { k: 'salida', t: 's', l: 'Salida', o: [['relleno', 'Superficie'], ['contorno', 'Solo contorno']], d: 'relleno' },
    { k: 'suavizado', l: 'Suavizado', min: .5, max: 6, st: .1, d: 1.2, a: 1 },
    { k: 'limpieza', l: 'Limpieza <', min: 0, max: 300, st: 5, d: 20, u: 'u²', a: 1 } ] },
  color: { n: '05', l: 'Color', p: [
    { k: 'modo', t: 's', l: 'Paleta', o: [['auto', 'Automática'], ['manual', 'Editada'], ['rotuladores', 'Rotuladores']], d: 'auto' },
    { k: 'colores', l: 'Colores', min: 2, max: 16, st: 1, d: 6, v: p => p.modo === 'auto' },
    { k: 'paleta', t: 'pal', l: 'Colores' },
    { k: 'papel', t: 'b', l: 'Ignorar color del papel', d: true },
    { k: 'suavizado', l: 'Suavizado', min: .5, max: 8, st: .1, d: 1.5 },
    { k: 'union', l: 'Unión', min: 0, max: 12, st: .5, d: 0, u: 'u', a: 1 },
    { k: 'islas', l: 'Eliminar islas <', min: 0, max: 300, st: 5, d: 30, u: 'u²', a: 1 },
    { k: 'semilla', l: 'Semilla', min: 1, max: 99, st: 1, d: 1, a: 1 } ] },
  rayado: { n: '06', l: 'Rayado', p: [
    { k: 'estilo', t: 's', l: 'Estilo', o: [['paralelo', 'Paralelo'], ['cruzado', 'Cruzado'], ['multi', 'Multidireccional'], ['contorno', 'Siguiendo contornos'], ['flujo', 'Curvo orgánico']], d: 'cruzado' },
    { k: 'separacion', l: 'Separación', min: 2, max: 30, st: .5, d: 8, u: 'u' },
    { k: 'niveles', l: 'Niveles tonales', min: 1, max: 8, st: 1, d: 4 },
    { k: 'angulo', l: 'Ángulo', min: -90, max: 90, st: 1, d: 45, u: '°' },
    { k: 'delta', l: 'Giro por nivel', min: 5, max: 90, st: 1, d: 37, u: '°', v: p => p.estilo === 'multi' },
    { k: 'blanco', l: 'Umbral de blanco', min: 0, max: .6, st: .01, d: .1 },
    { k: 'gamma', l: 'Curva tonal', min: .4, max: 3, st: .05, d: 1.1, a: 1 },
    { k: 'longitud', l: 'Longitud máxima', min: 0, max: 200, st: 1, d: 0, u: 'u', a: 1 },
    { k: 'ondulacion', l: 'Ondulación', min: 0, max: 8, st: .1, d: 0, u: 'u', a: 1 },
    { k: 'suavizado', l: 'Suavizado tonal', min: .5, max: 6, st: .1, d: 1.2, a: 1 },
    { k: 'minimo', l: 'Segmento mínimo', min: 0, max: 20, st: .5, d: 2, u: 'u', a: 1 } ] },
  puntillismo: { n: '07', l: 'Puntillismo', p: [
    { k: 'distribucion', t: 's', l: 'Distribución', o: [['organica', 'Orgánica (Voronoi)'], ['aleatoria', 'Aleatoria'], ['regular', 'Regular']], d: 'organica' },
    { k: 'puntos', l: 'Puntos', min: 300, max: 40000, st: 100, d: 7000, v: p => p.distribucion !== 'regular' },
    { k: 'separacion', l: 'Separación', min: 2, max: 30, st: .5, d: 6, u: 'u', v: p => p.distribucion === 'regular' },
    { k: 'forma', t: 's', l: 'Forma', o: [['punto', 'Punto'], ['circulo', 'Círculo'], ['trazo', 'Trazo corto']], d: 'punto' },
    { k: 'tamano', l: 'Tamaño', min: .5, max: 12, st: .1, d: 2.5, u: 'u', v: p => p.forma !== 'punto' },
    { k: 'variable', t: 'b', l: 'Tamaño según tono', d: true, v: p => p.forma !== 'punto' || p.distribucion === 'regular' },
    { k: 'gamma', l: 'Contraste tonal', min: .4, max: 3, st: .05, d: 1.3 },
    { k: 'blanco', l: 'Umbral de blanco', min: 0, max: .6, st: .01, d: .05, a: 1 },
    { k: 'relajacion', l: 'Relajación', min: 0, max: 20, st: 1, d: 8, a: 1, v: p => p.distribucion === 'organica' },
    { k: 'semilla', l: 'Semilla', min: 1, max: 99, st: 1, d: 1, a: 1 } ] },
  artistico: { n: '08', l: 'Dibujo artístico', p: [
    { k: 'estilo', t: 's', l: 'Técnica', o: [['grabado', 'Grabado'], ['aguafuerte', 'Aguafuerte'], ['carboncillo', 'Carboncillo'], ['lapiz', 'Lápiz'], ['tinta', 'Tinta'], ['plumilla', 'Plumilla'], ['botanica', 'Ilustración botánica'], ['arquitectura', 'Dibujo arquitectónico'], ['gestual', 'Dibujo gestual'], ['topografico', 'Dibujo topográfico']], d: 'grabado' },
    { k: 'densidad', l: 'Densidad', min: 0, max: 100, st: 1, d: 55 },
    { k: 'detalle', l: 'Detalle', min: 0, max: 100, st: 1, d: 55 },
    { k: 'separacion', l: 'Separación de trazo', min: 2, max: 25, st: .5, d: 6, u: 'u' },
    { k: 'angulo', l: 'Ángulo', min: -90, max: 90, st: 1, d: 30, u: '°' },
    { k: 'aleatoriedad', l: 'Gesto / aleatoriedad', min: 0, max: 100, st: 1, d: 30 },
    { k: 'semilla', l: 'Semilla', min: 1, max: 99, st: 1, d: 1, a: 1 } ] },
  tramas: { n: '09', l: 'Tramas y patrones', p: [
    { k: 'estilo', t: 's', l: 'Patrón', o: [['ondas', 'Ondas'], ['zigzag', 'Trama adaptativa'], ['reticula', 'Retícula'], ['curvas', 'Curvas de nivel'], ['organicas', 'Líneas orgánicas'], ['espiral', 'Espiral'], ['circulos', 'Círculos'], ['geometrico', 'Geométrico']], d: 'ondas' },
    { k: 'separacion', l: 'Separación', min: 3, max: 40, st: .5, d: 8, u: 'u' },
    { k: 'amplitud', l: 'Amplitud', min: 0, max: 1.5, st: .01, d: .85 },
    { k: 'frecuencia', l: 'Frecuencia', min: .2, max: 8, st: .05, d: 1.6, v: p => ['ondas', 'zigzag', 'espiral', 'circulos'].includes(p.estilo) },
    { k: 'angulo', l: 'Ángulo', min: -90, max: 90, st: 1, d: 0, u: '°', v: p => !['espiral', 'circulos', 'reticula', 'curvas'].includes(p.estilo) },
    { k: 'cx', l: 'Centro X', min: 0, max: 1, st: .01, d: .5, v: p => p.estilo === 'espiral' || p.estilo === 'circulos' },
    { k: 'cy', l: 'Centro Y', min: 0, max: 1, st: .01, d: .5, v: p => p.estilo === 'espiral' || p.estilo === 'circulos' },
    { k: 'gamma', l: 'Curva tonal', min: .4, max: 3, st: .05, d: 1, a: 1 },
    { k: 'omitir', t: 'b', l: 'Omitir zonas blancas', d: false, a: 1 },
    { k: 'blanco', l: 'Umbral de blanco', min: 0, max: .6, st: .01, d: .05, a: 1 } ] },
  manual: { n: '—', l: 'Edición manual', p: [] }
};
const POST = [
  { k: 'simplificar', l: 'Simplificar', min: 0, max: 4, st: .05, d: .25, u: 'u' },
  { k: 'suavizar', l: 'Suavizar trazos', min: 0, max: 3, st: 1, d: 0 },
  { k: 'unir', l: 'Unir trazados a <', min: 0, max: 20, st: .5, d: 0, u: 'u' },
  { k: 'minimo', l: 'Eliminar trazos <', min: 0, max: 60, st: 1, d: 0, u: 'u' },
  { k: 'ortogonal', t: 'b', l: 'Ortogonalizar', d: false },
  { k: 'continua', t: 'b', l: 'Unir todo en una línea', d: false }
];
function defaults(tech) { const o = {}; for (const q of TECH[tech].p) if (q.d !== undefined) o[q.k] = q.d; if (tech === 'color') o.paleta = []; if (tech === 'grises') o.umbrales = []; return o; }
function postDefaults() { const o = {}; for (const q of POST) o[q.k] = q.d; return o; }

/* Paletas de rotuladores (editables en Biblioteca) */
const PENS = [
  { id: 'basicos8', name: 'Rotuladores básicos · 8', colors: ['#111111', '#d7262e', '#1f5fbf', '#1e8a4a', '#f2c230', '#ef7d1a', '#7a3fa0', '#7a4a2a'] },
  { id: 'fineliner', name: 'Calibrados negros', colors: ['#111111', '#3a3a3a', '#6e6e6e'] },
  { id: 'tierras', name: 'Tierras y sepia', colors: ['#2b211b', '#6b4a2f', '#a7754a', '#d0a77a', '#5c6b4a'] },
  { id: 'cmyk', name: 'CMYK', colors: ['#00a0e3', '#e5007e', '#ffe500', '#111111'] }
];

/* Presets: composiciones de una o varias capas. */
const L = (tech, params, extra) => Object.assign({ tech, params: Object.assign(defaults(tech), params || {}), post: Object.assign(postDefaults(), (extra && extra.post) || {}) }, extra || {}, { post: Object.assign(postDefaults(), (extra && extra.post) || {}) });
const PRESETS = [
  { id: 'p01', name: 'Contorno limpio', cat: 'Lineal', layers: [L('lineal', { modo: 'bordes', sensibilidad: 52, suavizado: 2 }, { name: 'Contornos', post: { simplificar: .4, suavizar: 1, unir: 2, minimo: 8 } })] },
  { id: 'p02', name: 'Línea fina detallada', cat: 'Lineal', layers: [L('lineal', { modo: 'bordes', sensibilidad: 72, suavizado: 1.1, minimo: 5 }, { name: 'Líneas', pen: .2 })] },
  { id: 'p03', name: 'Ejes centrales', cat: 'Lineal', layers: [L('lineal', { modo: 'centro', umbral: .42, suavizado: 1.4 }, { name: 'Ejes', post: { suavizar: 1, unir: 2 } })] },
  { id: 'p04', name: 'Línea continua', cat: 'Lineal', layers: [L('lineal', { modo: 'continua', fuente: 'puntos', puntos: 4000, gamma: 1.5 }, { name: 'Línea continua', post: { suavizar: 1 } })] },
  { id: 'p05', name: 'Manchas de tinta', cat: 'Manchas', layers: [L('manchas', { niveles: 1, umbral: .45, suavizado: 4, union: 4, islas: 80 }, { name: 'Manchas' })] },
  { id: 'p06', name: 'Manchas en tres valores', cat: 'Manchas', layers: [L('manchas', { niveles: 3, suavizado: 3, union: 3, islas: 60 }, { name: 'Manchas' })] },
  { id: 'p07', name: 'Grises · 4 niveles', cat: 'Grises', layers: [L('grises', { niveles: 4 }, { name: 'Grises' })] },
  { id: 'p08', name: 'Grises · 8 niveles', cat: 'Grises', layers: [L('grises', { niveles: 8, suavizado: 1 }, { name: 'Grises' })] },
  { id: 'p09', name: 'Alto contraste', cat: 'Blanco y negro', layers: [L('bn', { metodo: 'global', umbral: .48, contraste: 1.6 }, { name: 'Negro' })] },
  { id: 'p10', name: 'Umbral adaptativo', cat: 'Blanco y negro', layers: [L('bn', { metodo: 'adaptativo', ventana: 30, c: .03, limpieza: 30 }, { name: 'Negro' })] },
  { id: 'p11', name: 'Silueta', cat: 'Blanco y negro', layers: [L('bn', { metodo: 'global', umbral: .55, silueta: true, contraste: 1.5, limpieza: 120 }, { name: 'Silueta' })] },
  { id: 'p12', name: 'Color · 6 tintas', cat: 'Color', layers: [L('color', { colores: 6 }, { name: 'Color' })] },
  { id: 'p13', name: 'Paleta de rotuladores', cat: 'Color', layers: [L('color', { modo: 'rotuladores', paleta: PENS[0].colors.map(c => ({ c, o: c, on: true })), suavizado: 2.2, islas: 60 }, { name: 'Rotuladores' })] },
  { id: 'p14', name: 'Rayado paralelo', cat: 'Rayado', layers: [L('rayado', { estilo: 'paralelo', separacion: 5, niveles: 4, angulo: 30 }, { name: 'Rayado' })] },
  { id: 'p15', name: 'Rayado cruzado', cat: 'Rayado', layers: [L('rayado', { estilo: 'cruzado', separacion: 7, niveles: 4 }, { name: 'Rayado' })] },
  { id: 'p16', name: 'Rayado de contorno', cat: 'Rayado', layers: [L('rayado', { estilo: 'contorno', niveles: 5, suavizado: 2 }, { name: 'Contorno tonal', post: { suavizar: 1 } })] },
  { id: 'p17', name: 'Líneas de flujo', cat: 'Rayado', layers: [L('rayado', { estilo: 'flujo', separacion: 6, blanco: .08 }, { name: 'Flujo', post: { suavizar: 1 } })] },
  { id: 'p18', name: 'Puntillismo orgánico', cat: 'Puntillismo', layers: [L('puntillismo', { distribucion: 'organica', puntos: 9000 }, { name: 'Puntos', pen: .35 })] },
  { id: 'p19', name: 'Puntillismo de trazos', cat: 'Puntillismo', layers: [L('puntillismo', { distribucion: 'organica', puntos: 6000, forma: 'trazo', tamano: 2.2 }, { name: 'Trazos' })] },
  { id: 'p20', name: 'Semitono de círculos', cat: 'Puntillismo', layers: [L('puntillismo', { distribucion: 'regular', separacion: 9, forma: 'circulo', tamano: 4.2, variable: true }, { name: 'Círculos' })] },
  { id: 'p21', name: 'Grabado', cat: 'Artístico', layers: [L('artistico', { estilo: 'grabado', densidad: 60, separacion: 5, angulo: 8 }, { name: 'Grabado', pen: .25 })] },
  { id: 'p22', name: 'Aguafuerte', cat: 'Artístico', layers: [L('artistico', { estilo: 'aguafuerte', separacion: 5.5 }, { name: 'Aguafuerte', pen: .25 })] },
  { id: 'p23', name: 'Carboncillo', cat: 'Artístico', layers: [L('artistico', { estilo: 'carboncillo', densidad: 55, separacion: 5, aleatoriedad: 40 }, { name: 'Carboncillo', pen: .35 })] },
  { id: 'p24', name: 'Lápiz', cat: 'Artístico', layers: [L('artistico', { estilo: 'lapiz', separacion: 5, aleatoriedad: 35 }, { name: 'Lápiz', pen: .2 })] },
  { id: 'p25', name: 'Tinta', cat: 'Artístico', layers: [L('artistico', { estilo: 'tinta', densidad: 40 }, { name: 'Tinta' })] },
  { id: 'p26', name: 'Plumilla', cat: 'Artístico', layers: [L('artistico', { estilo: 'plumilla', separacion: 5 }, { name: 'Plumilla', pen: .2 })] },
  { id: 'p27', name: 'Ilustración botánica', cat: 'Artístico', layers: [L('artistico', { estilo: 'botanica', detalle: 70 }, { name: 'Botánica', pen: .2 })] },
  { id: 'p28', name: 'Dibujo arquitectónico', cat: 'Artístico', layers: [L('artistico', { estilo: 'arquitectura', separacion: 7 }, { name: 'Arquitectura', pen: .25 })] },
  { id: 'p29', name: 'Dibujo gestual', cat: 'Artístico', layers: [L('artistico', { estilo: 'gestual', aleatoriedad: 45 }, { name: 'Gesto', pen: .4 })] },
  { id: 'p30', name: 'Topográfico', cat: 'Artístico', layers: [L('artistico', { estilo: 'topografico', densidad: 55, detalle: 40 }, { name: 'Curvas', post: { suavizar: 1 } })] },
  { id: 'p31', name: 'Ondas moduladas', cat: 'Tramas', layers: [L('tramas', { estilo: 'ondas', separacion: 7 }, { name: 'Ondas' })] },
  { id: 'p32', name: 'Espiral', cat: 'Tramas', layers: [L('tramas', { estilo: 'espiral', separacion: 5, amplitud: 1, frecuencia: 2.2 }, { name: 'Espiral' })] },
  { id: 'p33', name: 'Retícula tonal', cat: 'Tramas', layers: [L('tramas', { estilo: 'reticula', separacion: 7, amplitud: .9 }, { name: 'Retícula' })] },
  { id: 'p34', name: 'Trama adaptativa', cat: 'Tramas', layers: [L('tramas', { estilo: 'zigzag', separacion: 6, frecuencia: 2.5 }, { name: 'Zigzag' })] },
  { id: 'p35', name: 'Contorno + manchas + rayado', cat: 'Composición', layers: [
    L('rayado', { estilo: 'cruzado', separacion: 6, niveles: 3, blanco: .15 }, { name: 'Sombras rayadas', pen: .25 }),
    L('manchas', { niveles: 1, umbral: .32, suavizado: 3, islas: 80 }, { name: 'Manchas negras' }),
    L('lineal', { modo: 'bordes', sensibilidad: 48, suavizado: 2 }, { name: 'Contornos', post: { suavizar: 1, unir: 2, minimo: 8 } })] },
  { id: 'p36', name: 'Retrato a plumilla', cat: 'Composición', layers: [
    L('rayado', { estilo: 'flujo', separacion: 5, blanco: .12 }, { name: 'Modelado', pen: .2, post: { suavizar: 1 } }),
    L('lineal', { modo: 'bordes', sensibilidad: 45, suavizado: 2.2 }, { name: 'Perfil', pen: .3, post: { suavizar: 1, unir: 2, minimo: 12 } })] },
  { id: 'p37', name: 'Paisaje en capas de color', cat: 'Composición', layers: [
    L('color', { colores: 6, suavizado: 3, islas: 80, papel: false }, { name: 'Color' }),
    L('lineal', { modo: 'contorno', niveles: 3, suavizado: 2 }, { name: 'Contornos', color: '#222222', pen: .2 })] }
];
const PAPERS = { A6: [105, 148], A5: [148, 210], A4: [210, 297], A3: [297, 420], Carta: [216, 279] };
G.MVSchema = { TECH, POST, PRESETS, PENS, PAPERS, defaults, postDefaults };
})(typeof self !== 'undefined' ? self : globalThis);
