/* MAT VECTOR — testimages.js: imágenes de prueba sintéticas (generadas, sin derechos de terceros) */
(function (G) {
'use strict';
function rnd(seed) { let a = seed; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function grain(c, x, amt, seed) {
  const d = x.getImageData(0, 0, c.width, c.height), r = rnd(seed);
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - .5) * amt; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  x.putImageData(d, 0, 0);
}
const FILTER_OK = (() => { try { const c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch (e) { return false; } })();
/* desenfoque compatible: ctx.filter (Safari 18+, Chrome) o desenfoque propio en una capa aparte (Safari anteriores) */
function blurDraw(x, f, b) {
  if (FILTER_OK) { x.save(); x.filter = 'blur(' + b + 'px)'; f(x); x.restore(); return; }
  const W = x.canvas.width, H = x.canvas.height, o = document.createElement('canvas'); o.width = W; o.height = H;
  const ox = o.getContext('2d'); ox.setTransform(x.getTransform()); f(ox);
  const id = ox.getImageData(0, 0, W, H), d = id.data, n = W * H, s = b * Math.hypot(x.getTransform().a, x.getTransform().b);
  const ch = [0, 1, 2, 3].map(c => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = c < 3 ? d[4 * i + c] * d[4 * i + 3] / 255 : d[4 * i + 3]; return MVEngine.gaussBlur(a, W, H, s); });
  for (let i = 0; i < n; i++) { const al = ch[3][i]; d[4 * i + 3] = al; for (let c = 0; c < 3; c++) d[4 * i + c] = al > 0 ? ch[c][i] * 255 / al : 0; }
  ox.setTransform(1, 0, 0, 1, 0, 0); ox.putImageData(id, 0, 0); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(o, 0, 0); x.restore();
}
function rg(x, cx, cy, r0, r1, stops) { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
function lg(x, x0, y0, x1, y1, stops) { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }

const SCENES = {
  retrato: { name: 'Retrato', w: 900, h: 1150, draw(x, W, H) {
    x.fillStyle = lg(x, 0, 0, W, H, [[0, '#d9d4cc'], [1, '#8f8a84']]); x.fillRect(0, 0, W, H);
    // hombros
    x.fillStyle = lg(x, 0, 820, 0, H, [[0, '#2e3440'], [1, '#14171c']]);
    x.beginPath(); x.moveTo(90, H); x.bezierCurveTo(120, 900, 300, 840, 450, 840); x.bezierCurveTo(600, 840, 780, 900, 810, H); x.fill();
    // cuello
    x.fillStyle = lg(x, 360, 0, 540, 0, [[0, '#9c6f55'], [.5, '#c8977a'], [1, '#8a5f47']]); x.fillRect(370, 640, 160, 230);
    blurDraw(x, x => { x.fillStyle = 'rgba(60,30,20,.45)'; x.beginPath(); x.ellipse(450, 700, 90, 40, 0, 0, Math.PI * 2); x.fill(); }, 14);
    // cabello trasero
    x.fillStyle = '#231a15'; x.beginPath(); x.ellipse(450, 430, 250, 300, 0, Math.PI, 0); x.lineTo(700, 640); x.quadraticCurveTo(650, 520, 640, 430); x.lineTo(260, 430); x.quadraticCurveTo(250, 540, 200, 640); x.closePath(); x.fill();
    // cara
    x.fillStyle = rg(x, 400, 400, 40, 300, [[0, '#f1c7a6'], [.55, '#d79f7e'], [1, '#9b6247']]);
    x.beginPath(); x.ellipse(450, 470, 185, 245, 0, 0, Math.PI * 2); x.fill();
    blurDraw(x, x => { x.fillStyle = 'rgba(80,40,25,.35)'; x.beginPath(); x.ellipse(590, 500, 60, 200, -.1, 0, Math.PI * 2); x.fill(); }, 30);
    // flequillo
    x.fillStyle = '#2b201a'; x.beginPath(); x.moveTo(255, 420); x.bezierCurveTo(260, 200, 500, 150, 650, 300); x.bezierCurveTo(600, 260, 480, 250, 420, 330); x.bezierCurveTo(380, 280, 300, 330, 270, 470); x.fill();
    for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(90,70,55,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(300 + i * 8, 230 + Math.sin(i) * 20); x.quadraticCurveTo(320 + i * 7, 300, 280 + i * 6, 420); x.stroke(); }
    // cejas, ojos
    for (const s of [-1, 1]) {
      const ex = 450 + s * 80;
      x.strokeStyle = '#3a2a20'; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(ex - 45, 395); x.quadraticCurveTo(ex, 375 - (s > 0 ? 4 : 0), ex + 45, 392); x.stroke();
      blurDraw(x, x => { x.fillStyle = 'rgba(90,50,35,.5)'; x.beginPath(); x.ellipse(ex, 440, 55, 26, 0, 0, Math.PI * 2); x.fill(); }, 8);
      x.fillStyle = '#f4efe9'; x.beginPath(); x.ellipse(ex, 445, 36, 16, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4a3324'; x.beginPath(); x.arc(ex + 3, 445, 14, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#0d0907'; x.beginPath(); x.arc(ex + 3, 445, 6, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 8, 440, 3.5, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#2a1b12'; x.lineWidth = 4; x.beginPath(); x.ellipse(ex, 445, 38, 18, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
    }
    // nariz
    blurDraw(x, x => { x.fillStyle = 'rgba(110,60,40,.55)'; x.beginPath(); x.moveTo(470, 450); x.quadraticCurveTo(500, 540, 485, 575); x.lineTo(470, 575); x.quadraticCurveTo(480, 520, 455, 455); x.fill(); }, 6);
    x.fillStyle = 'rgba(70,35,25,.7)'; x.beginPath(); x.ellipse(430, 575, 12, 7, .3, 0, Math.PI * 2); x.ellipse(482, 575, 12, 7, -.3, 0, Math.PI * 2); x.fill();
    // boca
    x.fillStyle = '#a5544a'; x.beginPath(); x.moveTo(395, 638); x.quadraticCurveTo(450, 615, 510, 638); x.quadraticCurveTo(450, 680, 395, 638); x.fill();
    x.strokeStyle = '#5a2620'; x.lineWidth = 3; x.beginPath(); x.moveTo(395, 638); x.quadraticCurveTo(450, 648, 510, 638); x.stroke();
    // oreja
    x.fillStyle = '#c48a6b'; x.beginPath(); x.ellipse(268, 480, 22, 48, .15, 0, Math.PI * 2); x.fill();
  } },
  gato: { name: 'Animal', w: 1100, h: 900, draw(x, W, H) {
    x.fillStyle = lg(x, 0, 0, 0, H, [[0, '#e9e4d8'], [1, '#bdb6a6']]); x.fillRect(0, 0, W, H);
    blurDraw(x, x => { x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(560, 820, 330, 50, 0, 0, Math.PI * 2); x.fill(); }, 18);
    const fur = rg(x, 480, 380, 30, 420, [[0, '#d99a4e'], [.6, '#b26c2c'], [1, '#6e3e17']]);
    x.fillStyle = fur; x.beginPath(); x.ellipse(600, 620, 300, 200, 0, 0, Math.PI * 2); x.fill(); // cuerpo
    x.beginPath(); x.ellipse(420, 360, 190, 170, 0, 0, Math.PI * 2); x.fill(); // cabeza
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(420 + s * 160, 300); x.lineTo(420 + s * 150, 150); x.lineTo(420 + s * 60, 220); x.fill(); x.fillStyle = '#e7a7a0'; x.beginPath(); x.moveTo(420 + s * 140, 280); x.lineTo(420 + s * 138, 190); x.lineTo(420 + s * 80, 235); x.fill(); x.fillStyle = fur; }
    x.strokeStyle = 'rgba(70,35,10,.75)'; x.lineCap = 'round';
    for (let i = 0; i < 9; i++) { x.lineWidth = 14; x.beginPath(); x.moveTo(420 + 60 * Math.cos(i * .7), 380); x.stroke(); }
    for (let i = 0; i < 8; i++) { x.lineWidth = 18; x.beginPath(); x.moveTo(430 + i * 55, 470 + (i % 2) * 10); x.quadraticCurveTo(460 + i * 55, 600, 430 + i * 55, 780); x.stroke(); }
    for (let i = 0; i < 4; i++) { x.lineWidth = 10; x.beginPath(); x.moveTo(350 + i * 45, 205); x.lineTo(365 + i * 40, 270); x.stroke(); }
    x.fillStyle = '#f3ead8'; x.beginPath(); x.ellipse(420, 430, 95, 70, 0, 0, Math.PI * 2); x.fill();
    for (const s of [-1, 1]) {
      x.fillStyle = '#c9b23a'; x.beginPath(); x.ellipse(420 + s * 70, 340, 34, 26, s * .15, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.ellipse(420 + s * 70, 340, 7, 22, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(428 + s * 70, 332, 4, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = '#c96f70'; x.beginPath(); x.moveTo(400, 400); x.lineTo(440, 400); x.lineTo(420, 425); x.fill();
    x.strokeStyle = '#3a2412'; x.lineWidth = 3; x.beginPath(); x.moveTo(420, 425); x.lineTo(420, 445); x.quadraticCurveTo(400, 460, 385, 448); x.moveTo(420, 445); x.quadraticCurveTo(440, 460, 455, 448); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(420 + s * 60, 430 + i * 10); x.quadraticCurveTo(420 + s * 160, 410 + i * 20, 420 + s * 250, 420 + i * 30); x.stroke(); }
    x.strokeStyle = fur; x.lineWidth = 60; x.beginPath(); x.moveTo(880, 650); x.bezierCurveTo(1020, 600, 1000, 380, 900, 330); x.stroke();
  } },
  hoja: { name: 'Vegetación', w: 1000, h: 1000, draw(x, W, H) {
    x.fillStyle = '#f2f0ea'; x.fillRect(0, 0, W, H);
    const leaf = (cx, cy, L, Wd, ang, c1, c2) => {
      x.save(); x.translate(cx, cy); x.rotate(ang);
      x.fillStyle = lg(x, 0, -Wd, 0, Wd, [[0, c1], [1, c2]]);
      x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * .3, -Wd, L * .75, -Wd * .8, L, 0); x.bezierCurveTo(L * .75, Wd * .8, L * .3, Wd, 0, 0); x.fill();
      x.strokeStyle = 'rgba(240,250,220,.7)'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(L * .97, 0); x.stroke(); x.lineWidth = 2;
      for (let i = 1; i < 9; i++) { const t = i / 9 * L; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(t, 0); x.quadraticCurveTo(t + L * .07, s * Wd * .35, t + L * .12, s * Wd * .6 * Math.sin(Math.PI * t / L)); x.stroke(); } }
      x.restore();
    };
    x.strokeStyle = '#4e5d2a'; x.lineWidth = 10; x.beginPath(); x.moveTo(500, 980); x.bezierCurveTo(520, 700, 450, 500, 520, 120); x.stroke();
    const L = [[505, 820, 330, 90, -2.6, '#7aa548', '#2f5a1e'], [505, 760, 340, 95, -.45, '#6f9a3e', '#294f19'], [490, 600, 300, 85, -2.8, '#86b052', '#3a6a24'], [495, 520, 300, 80, -.3, '#7ea64b', '#2f5a1e'], [510, 380, 240, 70, -2.4, '#90b95e', '#3f6f28'], [515, 300, 230, 64, -.6, '#8ab559', '#3a6a24'], [520, 140, 180, 52, -1.6, '#9cc46a', '#4a7a2e']];
    for (const l of L) leaf(...l);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; x.fillStyle = rg(x, 520, 120, 2, 50, [[0, '#f6dd7a'], [1, '#d46a3a']]); x.beginPath(); x.ellipse(520 + Math.cos(a) * 34, 120 + Math.sin(a) * 34, 32, 16, a, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#6b3d1c'; x.beginPath(); x.arc(520, 120, 18, 0, Math.PI * 2); x.fill();
  } },
  edificio: { name: 'Arquitectura', w: 1200, h: 900, draw(x, W, H) {
    x.fillStyle = lg(x, 0, 0, 0, H * .6, [[0, '#8fb3d9'], [1, '#e1ebf3']]); x.fillRect(0, 0, W, H);
    x.fillStyle = '#9a9a96'; x.fillRect(0, 760, W, 140);
    // volumen en perspectiva: fachada iluminada + fachada en sombra
    const F = [[150, 180], [700, 120], [700, 780], [150, 760]], S = [[700, 120], [1020, 230], [1020, 770], [700, 780]];
    const poly = (p, f) => { x.fillStyle = f; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
    poly(F, lg(x, 150, 0, 700, 0, [[0, '#e8e3d9'], [1, '#d6cfc2']])); poly(S, lg(x, 700, 0, 1020, 0, [[0, '#8d877d'], [1, '#6f6a62']]));
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const quad = (Q, u0, v0, u1, v1) => { const p = (u, v) => lerp(lerp(Q[0], Q[1], u), lerp(Q[3], Q[2], u), v); return [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]; };
    for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) { const u = .06 + c * .155, v = .05 + r * .13; poly(quad(F, u, v, u + .09, v + .08), '#2a3a4e'); poly(quad(F, u, v, u + .09, v + .012), '#bfb6a6'); }
    for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) { const u = .08 + c * .23, v = .05 + r * .13; poly(quad(S, u, v, u + .13, v + .08), '#1d2733'); }
    poly(quad(F, .42, .86, .58, 1), '#3b2f26');
    x.strokeStyle = '#555'; x.lineWidth = 2; x.beginPath(); x.moveTo(150, 180); x.lineTo(700, 120); x.lineTo(1020, 230); x.stroke();
    for (let i = 0; i < 12; i++) { x.strokeStyle = 'rgba(60,60,60,.6)'; x.beginPath(); x.moveTo(0, 790 + i * 9); x.lineTo(W, 800 + i * 9); x.stroke(); }
    blurDraw(x, x => { x.fillStyle = 'rgba(40,40,40,.4)'; x.beginPath(); x.moveTo(1020, 770); x.lineTo(1200, 820); x.lineTo(1200, 900); x.lineTo(800, 900); x.fill(); }, 10);
  } },
  paisaje: { name: 'Paisaje', w: 1300, h: 850, draw(x, W, H) {
    x.fillStyle = lg(x, 0, 0, 0, 520, [[0, '#f0c38a'], [.6, '#f7e2c0'], [1, '#e8eef0']]); x.fillRect(0, 0, W, H);
    x.fillStyle = rg(x, 900, 260, 5, 120, [[0, '#fff6d8'], [.4, '#fde7b0'], [1, 'rgba(253,231,176,0)']]); x.fillRect(700, 100, 400, 330);
    const ridge = (base, amp, seed, col, f) => { const r = rnd(seed); x.fillStyle = col; x.beginPath(); x.moveTo(0, H); let y = base; for (let X = 0; X <= W; X += 10) { y += (r() - .5) * amp * f; y = y * .9 + base * .1; x.lineTo(X, y + Math.sin(X * .004 + seed) * amp); } x.lineTo(W, H); x.fill(); };
    ridge(380, 60, 3, '#a9a7b8', 1.2); ridge(440, 55, 7, '#7b7f93', 1.4); ridge(500, 40, 11, '#4f5a68', 1.6);
    x.fillStyle = lg(x, 0, 560, 0, H, [[0, '#9fb6c4'], [1, '#55707f']]); x.fillRect(0, 560, W, H - 560);
    for (let i = 0; i < 60; i++) { const r = rnd(i + 99); x.strokeStyle = 'rgba(255,255,255,' + (.2 + r() * .3) + ')'; x.lineWidth = 2; const y = 575 + r() * 260, X = r() * W; x.beginPath(); x.moveTo(X, y); x.lineTo(X + 40 + r() * 80, y); x.stroke(); }
    const r2 = rnd(5); for (let i = 0; i < 28; i++) { const X = 40 + i * 46 + r2() * 20, y = 560 + r2() * 10, hh = 70 + r2() * 90; x.fillStyle = '#26332b'; x.beginPath(); x.moveTo(X, y - hh); x.lineTo(X - hh * .25, y); x.lineTo(X + hh * .25, y); x.fill(); }
  } },
  ilustracion: { name: 'Ilustración', w: 1000, h: 1000, draw(x, W, H) {
    x.fillStyle = '#f1e9d8'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#e04f2f'; x.beginPath(); x.arc(500, 430, 300, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1d3557'; x.beginPath(); x.moveTo(0, 760); x.lineTo(260, 520); x.lineTo(470, 760); x.lineTo(700, 470); x.lineTo(1000, 760); x.lineTo(1000, 1000); x.lineTo(0, 1000); x.fill();
    x.fillStyle = '#457b9d'; x.beginPath(); x.moveTo(0, 860); x.bezierCurveTo(250, 780, 450, 900, 1000, 820); x.lineTo(1000, 1000); x.lineTo(0, 1000); x.fill();
    x.fillStyle = '#111'; x.save(); x.translate(560, 300); x.rotate(-.2); x.beginPath(); x.ellipse(0, 0, 90, 34, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(-20, -10); x.quadraticCurveTo(-60, -140, 40, -170); x.quadraticCurveTo(0, -90, 40, -10); x.fill(); x.beginPath(); x.arc(85, -14, 22, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(100, -14); x.lineTo(140, -6); x.lineTo(100, 0); x.fill(); x.restore();
    x.strokeStyle = '#f1e9d8'; x.lineWidth = 10; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(250 + i * 30, 160 + i * 6); x.lineTo(350 + i * 30, 160 + i * 6); x.stroke(); }
    x.fillStyle = '#f4a261'; x.font = 'bold 72px Helvetica, Arial, sans-serif'; x.fillText('MAT', 70, 140);
  } }
};
function render(id, maxSide) {
  const s = SCENES[id], f = Math.min(1, (maxSide || 1400) / Math.max(s.w, s.h));
  const c = document.createElement('canvas'); c.width = Math.round(s.w * f); c.height = Math.round(s.h * f);
  const x = c.getContext('2d'); x.scale(f, f); s.draw(x, s.w, s.h); x.setTransform(1, 0, 0, 1, 0, 0);
  grain(c, x, 10, id.length * 77);
  return c;
}
G.MVTest = { SCENES, render, list: Object.keys(SCENES).map(k => ({ id: k, name: SCENES[k].name })) };
})(typeof self !== 'undefined' ? self : globalThis);
