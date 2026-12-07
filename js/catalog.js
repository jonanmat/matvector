/* MAT VECTOR — catalog.js: herramientas de dibujo comerciales.
 * Los colores son aproximaciones en pantalla de la tinta/mina sobre papel blanco (no son valores oficiales del fabricante).
 * w = anchos de trazo nominales en mm (aproximados al trazo real, no al diámetro de la bola).
 * Tipos: definen cómo se simula la textura en pantalla y en PNG (transparencia, multiplicación, grano). */
(function (G) {
'use strict';
const TYPES = {
  boli:       { l: 'Bolígrafo',       alpha: .9,  blend: 'multiply', grain: .2 },
  gel:        { l: 'Gel',             alpha: 1,   blend: 'source-over', grain: 0 },
  roller:     { l: 'Roller',          alpha: .97, blend: 'multiply', grain: .04 },
  fineliner:  { l: 'Calibrado',       alpha: 1,   blend: 'source-over', grain: 0 },
  tecnico:    { l: 'Estilógrafo',     alpha: 1,   blend: 'source-over', grain: 0 },
  pluma:      { l: 'Pluma',           alpha: .9,  blend: 'multiply', grain: .06 },
  rotulador:  { l: 'Rotulador',       alpha: .8,  blend: 'multiply', grain: .05 },
  opaco:      { l: 'Rotulador opaco', alpha: 1,   blend: 'source-over', grain: .03 },
  portaminas: { l: 'Portaminas',      alpha: .78, blend: 'multiply', grain: .6 },
  lapiz:      { l: 'Lápiz de color',  alpha: .82, blend: 'multiply', grain: .5 }
};
const K = 'Negro';
const M = (id, brand, model, type, w, colors, note) => ({ id, brand, model, type, w, colors: colors.map(([n, h]) => ({ n, h })), note: note || '' });
const BASIC4 = [['Azul', '#2a3f9d'], [K, '#23232b'], ['Rojo', '#c3242e'], ['Verde', '#1e7b46']];
const GRAPHITE = [['2H', '#8a8a8f'], ['H', '#76767b'], ['HB', '#5d5d62'], ['B', '#4a4a50'], ['2B', '#3a3a40']];
const CATALOG = [
  M('bic-cristal', 'BIC', 'Cristal Original', 'boli', [.4], BASIC4, 'Punta 1,0 mm, trazo ≈0,4 mm'),
  M('bic-cristal-fine', 'BIC', 'Cristal Fine', 'boli', [.3], BASIC4, 'Punta 0,8 mm'),
  M('bic-4c', 'BIC', '4 Colours Original', 'boli', [.32], BASIC4),
  M('bic-intensity', 'BIC', 'Intensity Fine', 'fineliner', [.4], [[K, '#19191d'], ['Azul', '#2550b0'], ['Rojo', '#d0283a'], ['Verde', '#1d8a4a'], ['Violeta', '#64379a'], ['Rosa', '#e5579c'], ['Naranja', '#f07d24'], ['Azul claro', '#3ea3dc']]),
  M('pilot-g2', 'Pilot', 'G-2', 'gel', [.32, .39, .6], [[K, '#1b1b1f'], ['Azul', '#1c3f95'], ['Rojo', '#c8102e'], ['Verde', '#18803c'], ['Azul claro', '#2f8fd0'], ['Violeta', '#5b2c86'], ['Rosa', '#e0458f'], ['Naranja', '#f07a22'], ['Marrón', '#6b3e26'], ['Azul marino', '#1a2550'], ['Burdeos', '#7a1f35'], ['Turquesa', '#00a3a6']], 'Puntas 05 · 07 · 10'),
  M('pilot-v5', 'Pilot', 'V5 Hi-Tecpoint', 'roller', [.3], [[K, '#17171b'], ['Azul', '#1b3fa8'], ['Rojo', '#d0202f'], ['Verde', '#149048'], ['Violeta', '#6a2e8f'], ['Azul claro', '#3aa0dc'], ['Rosa', '#e2559b'], ['Naranja', '#f2801f']]),
  M('pilot-frixion', 'Pilot', 'FriXion Ball 0.7', 'gel', [.35], [[K, '#2a2a30'], ['Azul', '#2a4aa0'], ['Rojo', '#c9343b'], ['Verde', '#2a8a4c'], ['Azul claro', '#3e9ad3'], ['Violeta', '#6a3a96'], ['Rosa', '#e26aa3'], ['Naranja', '#ee8a3c']], 'Tinta borrable por calor'),
  M('pilot-hitecc', 'Pilot', 'Hi-Tec-C', 'gel', [.18, .25], [[K, '#141418'], ['Azul', '#203f9b'], ['Rojo', '#cc1f30'], ['Verde', '#157d40'], ['Azul-negro', '#1b2440'], ['Marrón', '#5a3a28'], ['Violeta', '#62338c'], ['Rosa', '#e2559b'], ['Naranja', '#f07d24'], ['Azul claro', '#3091d1']], 'Puntas 0,3 · 0,4'),
  M('uni-signo', 'Uni', 'uni-ball Signo UM-151', 'gel', [.2, .28], [[K, '#121216'], ['Azul-negro', '#1d2742'], ['Azul', '#1f43a1'], ['Rojo', '#c71d32'], ['Verde', '#128041'], ['Violeta', '#5a2b8a'], ['Marrón', '#5b3826'], ['Burdeos', '#7c1e3a']], 'Puntas 0,38 · 0,5'),
  M('uni-pin', 'Uni', 'PIN fineliner', 'fineliner', [.05, .1, .2, .3, .4, .5, .8], [[K, '#0e0e10'], ['Gris oscuro', '#4a4b4e'], ['Sepia', '#5c3e2b']]),
  M('uni-posca', 'Uni', 'Posca PC-1M', 'opaco', [.8], [[K, '#121212'], ['Rojo', '#d7262e'], ['Azul', '#1f4fb5'], ['Amarillo', '#ffd21f'], ['Verde', '#1e9a4a'], ['Naranja', '#f2791d'], ['Rosa', '#ef6aa9'], ['Violeta', '#6c3c99'], ['Marrón', '#6d4428'], ['Azul claro', '#4aa9e0'], ['Gris', '#8a8c8e'], ['Oro', '#b08d3c'], ['Plata', '#a7a9ab'], ['Blanco', '#f6f6f2']], 'Pintura acrílica opaca'),
  M('staedtler-pigment', 'Staedtler', 'pigment liner 308', 'fineliner', [.05, .1, .2, .3, .4, .5, .6, .7, .8, 1, 1.2], [[K, '#101012']]),
  M('staedtler-triplus', 'Staedtler', 'triplus fineliner 334', 'fineliner', [.3], [[K, '#18181c'], ['Azul', '#1f50b5'], ['Rojo', '#d22a2f'], ['Verde', '#1b8f47'], ['Amarillo', '#f7d21c'], ['Naranja', '#f37c22'], ['Violeta', '#6a3a9a'], ['Marrón', '#6e4629'], ['Gris', '#7c7f83'], ['Rosa', '#e9579a'], ['Rosa claro', '#f29bc3'], ['Azul claro', '#45a6dc'], ['Verde claro', '#7fc24a'], ['Azul marino', '#23356f'], ['Verde oliva', '#6f7a2e'], ['Lila', '#8f6bb8'], ['Burdeos', '#8b2438'], ['Turquesa', '#00a7b0']]),
  M('staedtler-mars', 'Staedtler', 'Mars micro 775', 'portaminas', [.3, .5, .7, .9], GRAPHITE),
  M('staedtler-noris-col', 'Staedtler', 'Noris colour', 'lapiz', [.8], [['Rojo', '#c9302c'], ['Azul', '#2b55b0'], ['Verde', '#2f8f45'], ['Amarillo', '#f2cc2a'], ['Naranja', '#ee7d2a'], ['Marrón', '#7a4b2d'], [K, '#2a2a2e'], ['Violeta', '#6d4a9c'], ['Rosa', '#e47aa8'], ['Azul claro', '#5fb0df'], ['Verde claro', '#8cc054'], ['Gris', '#8d8f92']]),
  M('stabilo-88', 'Stabilo', 'point 88', 'fineliner', [.4], [[K, '#1a1a1e'], ['Azul', '#1f4fa8'], ['Rojo', '#d1283a'], ['Verde', '#198a44'], ['Amarillo', '#f9d71c'], ['Naranja', '#f47d23'], ['Violeta', '#5e3a96'], ['Marrón', '#6d4429'], ['Gris', '#82858a'], ['Rosa', '#ea5a9b'], ['Azul ultramar', '#2b3f9c'], ['Azul claro', '#4aa8dd'], ['Verde claro', '#78c043'], ['Azul noche', '#1f2a52'], ['Carmín', '#b31d3c'], ['Ocre', '#b58a3a'], ['Lila', '#8d6ab7'], ['Turquesa', '#00a2ae'], ['Verde tierra', '#5d7a2d'], ['Rosa claro', '#f2a0c4']]),
  M('stabilo-68', 'Stabilo', 'Pen 68', 'rotulador', [1], [[K, '#202024'], ['Azul', '#2a5ab8'], ['Rojo', '#dc3440'], ['Verde', '#24994f'], ['Amarillo', '#fbe03a'], ['Naranja', '#f58a30'], ['Violeta', '#6c4aa2'], ['Marrón', '#7a4e30'], ['Gris', '#8c8f93'], ['Rosa', '#ee6aa6'], ['Azul claro', '#55b2e2'], ['Verde claro', '#86c852'], ['Turquesa', '#14aab5'], ['Carmín', '#c0284a']]),
  M('sakura-micron', 'Sakura', 'Pigma Micron', 'fineliner', [.2, .25, .3, .35, .45, .5], [[K, '#111113'], ['Sepia', '#5a3d2b'], ['Azul', '#1f43a0'], ['Rojo', '#c8232f'], ['Verde', '#1c7d44'], ['Violeta', '#5d3a8f'], ['Marrón', '#6a4428'], ['Gris frío', '#6f7479']], 'Puntas 005 · 01 · 02 · 03 · 05 · 08'),
  M('fc-pitt', 'Faber-Castell', 'Pitt Artist Pen', 'rotulador', [.3, .5, .7], [[K, '#151517'], ['Sepia', '#5b3a29'], ['Gris cálido', '#6f6a64'], ['Sanguina', '#9c3b2a'], ['Azul índigo', '#2c3b6d']], 'Puntas S · F · M, tinta china'),
  M('fc-polychromos', 'Faber-Castell', 'Polychromos', 'lapiz', [.8], [['Negro', '#2b2b2e'], ['Rojo carmín', '#b8232f'], ['Rojo escarlata', '#d63a2e'], ['Naranja', '#ef7b23'], ['Amarillo cadmio', '#f4c52a'], ['Verde hoja', '#3d8b3d'], ['Verde oliva', '#6b7a35'], ['Azul ultramar', '#2c44a2'], ['Azul celeste', '#4ea6d8'], ['Violeta', '#6a4598'], ['Magenta', '#c63a86'], ['Siena tostada', '#8a4a2b'], ['Ocre', '#b88a3e'], ['Gris cálido', '#8c857c'], ['Gris frío', '#80878f'], ['Sepia', '#5b4030']]),
  M('pentel-graphgear', 'Pentel', 'GraphGear 1000', 'portaminas', [.3, .5, .7, .9], GRAPHITE.slice(1)),
  M('pentel-sign', 'Pentel', 'Sign Pen S520', 'rotulador', [.8], [[K, '#1c1c22'], ['Azul', '#234ab0'], ['Rojo', '#cf2a34'], ['Verde', '#20914e']]),
  M('rotring-isograph', 'rOtring', 'Isograph', 'tecnico', [.1, .13, .18, .25, .35, .5, .7, 1], [[K, '#0d0d0f']], 'Estilógrafo de tinta china'),
  M('rotring-tikky', 'rOtring', 'Tikky Graphic', 'fineliner', [.1, .2, .3, .5, .7], [[K, '#121214']]),
  M('copic-multiliner', 'Copic', 'Multiliner', 'fineliner', [.03, .05, .1, .3, .5, .7], [[K, '#101012'], ['Sepia', '#5d4130'], ['Marrón', '#6b4a2e'], ['Gris frío', '#6d757d'], ['Gris cálido', '#7b746c'], ['Azul', '#23479c'], ['Vino', '#7b2132'], ['Oliva', '#5d6630']]),
  M('lamy-safari', 'Lamy', 'safari (pluma F)', 'pluma', [.45], [['Azul real', '#2650b5'], [K, '#1b1b1d'], ['Turmalina', '#1f8f8a'], ['Violeta', '#5a3a96']], 'Cartuchos T10'),
  M('muji-gel', 'Muji', 'Gel 0.38', 'gel', [.2], [[K, '#141417'], ['Azul', '#21459e'], ['Rojo', '#c92635'], ['Verde', '#178043'], ['Azul-negro', '#1d2640'], ['Marrón', '#5e3b27'], ['Violeta', '#5d3290'], ['Rosa', '#e2579d']])
];
const byId = id => CATALOG.find(m => m.id === id) || null;
function label(tool) { if (!tool) return ''; const m = byId(tool.id); if (!m) return ''; return m.brand + ' ' + m.model + (tool.n ? ' · ' + tool.n : ''); }
function colorName(hex) { hex = (hex || '').toLowerCase(); for (const m of CATALOG) for (const c of m.colors) if (c.h === hex) return { model: m, color: c }; return null; }
G.MVCatalog = { TYPES, CATALOG, byId, label, colorName };
})(typeof self !== 'undefined' ? self : globalThis);
