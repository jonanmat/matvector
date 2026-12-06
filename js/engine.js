/* MAT VECTOR — engine.js
 * Motor de interpretación gráfica y vectorización. Sin dependencias.
 * Se ejecuta dentro de un Web Worker (worker.js) o, como respaldo, en el hilo principal.
 * Convenciones:
 *   - Los algoritmos trabajan en píxeles de la imagen de proceso (w × h).
 *   - La salida se entrega en "unidades de documento": ancho de imagen = 1000 u.
 *   - Un trazo es un array plano [x0,y0,x1,y1,...]. Un relleno es una lista de anillos (regla par-impar).
 */
(function (G) {
'use strict';
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ---------- aleatoriedad reproducible ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function noise1(seed) {
  const r = rng(seed), v = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) v[i] = r() * 2 - 1;
  return t => { const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f), a = v[i & 1023], b = v[(i + 1) & 1023]; return a + (b - a) * s; };
}

/* ---------- filtros básicos ---------- */
function boxBlur(src, w, h, r) {
  r = r | 0; if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += src[o + Math.min(x + r + 1, w - 1)] - src[o + Math.max(x - r, 0)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[clamp(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[Math.min(y + r + 1, h - 1) * w + x] - tmp[Math.max(y - r, 0) * w + x]; }
  }
  return out;
}
function gaussBlur(src, w, h, sigma) {
  if (!(sigma > 0.35)) return Float32Array.from(src);
  const nb = 3, wIdeal = Math.sqrt(12 * sigma * sigma / nb + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--; const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - nb * wl * wl - 4 * nb * wl - 3 * nb) / (-4 * wl - 4));
  let a = src;
  for (let i = 0; i < nb; i++) a = boxBlur(a, w, h, ((i < m ? wl : wu) - 1) / 2);
  return a;
}
function sobel(g, w, h) {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h), mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const a = g[i - w - 1], b = g[i - w], c = g[i - w + 1], d = g[i - 1], f = g[i + 1], gg = g[i + w - 1], hh = g[i + w], ii = g[i + w + 1];
    const sx = (c + 2 * f + ii) - (a + 2 * d + gg), sy = (gg + 2 * hh + ii) - (a + 2 * b + c);
    gx[i] = sx; gy[i] = sy; mag[i] = Math.sqrt(sx * sx + sy * sy);
  }
  return { gx, gy, mag };
}
function percentile(arr, q, positiveOnly) {
  const n = arr.length, step = Math.max(1, Math.floor(n / 60000)), s = [];
  for (let i = 0; i < n; i += step) { const v = arr[i]; if (!positiveOnly || v > 1e-6) s.push(v); }
  if (!s.length) return 0; s.sort((a, b) => a - b);
  return s[clamp(Math.floor(q * (s.length - 1)), 0, s.length - 1)];
}
/* Canny: sensibilidad 0..100 */
function canny(g, w, h, sens) {
  const { gx, gy, mag } = sobel(g, w, h);
  const ref = percentile(mag, 0.985, true) || 1;
  const hi = ref * (0.04 + 0.6 * Math.pow(1 - sens / 100, 1.6)), lo = hi * 0.42;
  const nms = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, m = mag[i]; if (m < lo) continue;
    let a = Math.atan2(gy[i], gx[i]) * 180 / PI; if (a < 0) a += 180;
    let n1, n2;
    if (a < 22.5 || a >= 157.5) { n1 = mag[i - 1]; n2 = mag[i + 1]; }
    else if (a < 67.5) { n1 = mag[i - w - 1]; n2 = mag[i + w + 1]; }
    else if (a < 112.5) { n1 = mag[i - w]; n2 = mag[i + w]; }
    else { n1 = mag[i - w + 1]; n2 = mag[i + w - 1]; }
    if (m >= n1 && m >= n2) nms[i] = m;
  }
  const e = new Uint8Array(w * h), st = [];
  for (let i = 0; i < w * h; i++) if (nms[i] >= hi) { e[i] = 1; st.push(i); }
  while (st.length) {
    const i = st.pop();
    for (let dy = -w; dy <= w; dy += w) for (let dx = -1; dx <= 1; dx++) {
      const j = i + dy + dx; if (j < 0 || j >= w * h || e[j]) continue;
      if (nms[j] >= lo) { e[j] = 1; st.push(j); }
    }
  }
  clearBorder(e, w, h); return e;
}
function clearBorder(b, w, h) {
  for (let x = 0; x < w; x++) { b[x] = 0; b[(h - 1) * w + x] = 0; }
  for (let y = 0; y < h; y++) { b[y * w] = 0; b[y * w + w - 1] = 0; }
}
/* Zhang-Suen */
function thin(b, w, h) {
  clearBorder(b, w, h);
  let list = []; for (let i = 0; i < w * h; i++) if (b[i]) list.push(i);
  let changed = true, it = 0; const del = [];
  while (changed && it++ < 80) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      del.length = 0;
      for (let k = 0; k < list.length; k++) {
        const i = list[k]; if (!b[i]) continue;
        const p2 = b[i - w], p3 = b[i - w + 1], p4 = b[i + 1], p5 = b[i + w + 1], p6 = b[i + w], p7 = b[i + w - 1], p8 = b[i - 1], p9 = b[i - w - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const A = (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0) + (!p6 && p7 ? 1 : 0) + (!p7 && p8 ? 1 : 0) + (!p8 && p9 ? 1 : 0) + (!p9 && p2 ? 1 : 0);
        if (A !== 1) continue;
        if (pass === 0) { if (p2 && p4 && p6) continue; if (p4 && p6 && p8) continue; }
        else { if (p2 && p4 && p8) continue; if (p2 && p6 && p8) continue; }
        del.push(i);
      }
      if (del.length) { changed = true; for (const i of del) b[i] = 0; }
    }
    if (changed) list = list.filter(i => b[i]);
  }
  return b;
}
/* seguimiento de cadenas de píxeles en un esqueleto */
function traceChains(b, w, h) {
  clearBorder(b, w, h);
  const off = [1, w, -1, -w, w + 1, w - 1, -w - 1, -w + 1];
  const vis = new Uint8Array(w * h), out = [];
  const deg = i => { let n = 0; for (let k = 0; k < 8; k++) if (b[i + off[k]]) n++; return n; };
  const walk = (i, pts) => {
    for (;;) {
      let nx = -1;
      for (let k = 0; k < 8; k++) { const j = i + off[k]; if (b[j] && !vis[j]) { nx = j; break; } }
      if (nx < 0) {
        // unir con un píxel ya visitado (cruce) para no dejar huecos
        for (let k = 0; k < 8; k++) { const j = i + off[k]; if (b[j] && vis[j] === 2) { pts.push(j % w + .5, (j / w | 0) + .5); break; } }
        break;
      }
      vis[nx] = 2; pts.push(nx % w + .5, (nx / w | 0) + .5); i = nx;
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < w * h; i++) {
      if (!b[i] || vis[i]) continue;
      if (pass === 0 && deg(i) !== 1) continue;
      vis[i] = 2;
      const f = [i % w + .5, (i / w | 0) + .5]; walk(i, f);
      const bk = []; walk(i, bk);
      const pts = bk.length ? reversePts(bk).concat(f) : f;
      if (pts.length >= 4) out.push(pts);
    }
  }
  return out;
}
/* suavizado de cadenas de píxeles (elimina el escalonado antes de simplificar) */
function smoothChain(p, it) {
  const n = p.length >> 1; if (n < 5) return p;
  const closed = Math.abs(p[0] - p[2 * n - 2]) < 1.5 && Math.abs(p[1] - p[2 * n - 1]) < 1.5;
  let a = Float64Array.from(p);
  for (let k = 0; k < it; k++) {
    const b = Float64Array.from(a);
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const i0 = closed ? (i - 1 + n) % n : i - 1, i1 = closed ? (i + 1) % n : i + 1;
      b[2 * i] = (a[2 * i0] + 2 * a[2 * i] + a[2 * i1]) / 4; b[2 * i + 1] = (a[2 * i0 + 1] + 2 * a[2 * i + 1] + a[2 * i1 + 1]) / 4;
    }
    a = b;
  }
  return Array.from(a);
}
function reversePts(p) { const o = new Array(p.length); for (let i = 0, n = p.length; i < n; i += 2) { o[n - 2 - i] = p[i]; o[n - 1 - i] = p[i + 1]; } return o; }

/* ---------- binarias: morfología e islas ---------- */
function binDilate(b, w, h, r) { if (r < 1) return b; const f = boxBlur(b, w, h, r), o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) o[i] = f[i] > 1e-3 ? 1 : 0; return o; }
function binErode(b, w, h, r) { if (r < 1) return b; const f = boxBlur(b, w, h, r), o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) o[i] = f[i] > 1 - 1e-3 ? 1 : 0; return o; }
function removeSmall(b, w, h, minA, val) {
  if (!(minA >= 1)) return b;
  const vis = new Uint8Array(w * h), st = new Int32Array(w * h), comp = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (vis[s] || b[s] !== val) continue;
    let sp = 0, cn = 0, border = false; st[sp++] = s; vis[s] = 1;
    while (sp) {
      const i = st[--sp]; comp[cn++] = i;
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
      if (x > 0 && !vis[i - 1] && b[i - 1] === val) { vis[i - 1] = 1; st[sp++] = i - 1; }
      if (x < w - 1 && !vis[i + 1] && b[i + 1] === val) { vis[i + 1] = 1; st[sp++] = i + 1; }
      if (y > 0 && !vis[i - w] && b[i - w] === val) { vis[i - w] = 1; st[sp++] = i - w; }
      if (y < h - 1 && !vis[i + w] && b[i + w] === val) { vis[i + w] = 1; st[sp++] = i + w; }
    }
    if (cn < minA && !(val === 0 && border)) for (let k = 0; k < cn; k++) b[comp[k]] = 1 - val;
  }
  return b;
}

/* ---------- marching squares (con orientación coherente) ---------- */
const MS = (() => {
  const EP = { T: [.5, 0], R: [1, .5], B: [.5, 1], L: [0, .5] }, CO = { TL: [0, 0], TR: [1, 0], BR: [1, 1], BL: [0, 1] }, BIT = { TL: 8, TR: 4, BR: 2, BL: 1 };
  const cornerOf = (a, b) => { const s = [a, b].sort().join(''); return { LT: 'TL', RT: 'TR', BR: 'BR', BL: 'BL' }[s] || 'TL'; };
  const orient = (c, a, b) => {
    const k = cornerOf(a, b), inside = (c & BIT[k]) !== 0, pa = EP[a], pb = EP[b], pc = CO[k];
    const cr = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
    return ((cr > 0) === inside) ? [a, b] : [b, a];
  };
  const P = { 1: [['L', 'B']], 2: [['B', 'R']], 3: [['L', 'R']], 4: [['T', 'R']], 6: [['T', 'B']], 7: [['T', 'L']], 8: [['T', 'L']], 9: [['T', 'B']], 11: [['T', 'R']], 12: [['L', 'R']], 13: [['B', 'R']], 14: [['L', 'B']] };
  const tab = [], sadIn = {}, sadOut = {};
  for (let c = 0; c < 16; c++) tab[c] = (P[c] || []).map(([a, b]) => orient(c, a, b));
  sadIn[5] = [['T', 'L'], ['B', 'R']].map(([a, b]) => orient(5, a, b)); sadOut[5] = [['T', 'R'], ['L', 'B']].map(([a, b]) => orient(5, a, b));
  sadIn[10] = [['T', 'R'], ['L', 'B']].map(([a, b]) => orient(10, a, b)); sadOut[10] = [['T', 'L'], ['B', 'R']].map(([a, b]) => orient(10, a, b));
  return { tab, sadIn, sadOut };
})();
function marching(f, w, h, iso) {
  const W = w + 2, H = h + 2, g = new Float32Array(W * H).fill(iso - 1);
  for (let y = 0; y < h; y++) g.set(f.subarray ? f.subarray(y * w, y * w + w) : f.slice(y * w, y * w + w), (y + 1) * W + 1);
  const next = new Int32Array(W * H * 2).fill(-1), px = new Float32Array(W * H * 2), py = new Float32Array(W * H * 2);
  const setPt = (id) => {
    const cell = id >> 1, x = cell % W, y = (cell / W) | 0;
    if ((id & 1) === 0) { const v0 = g[cell], v1 = g[cell + 1]; const t = (iso - v0) / (v1 - v0); px[id] = x + t; py[id] = y; }
    else { const v0 = g[cell], v1 = g[cell + W]; const t = (iso - v0) / (v1 - v0); px[id] = x; py[id] = y + t; }
  };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, tl = g[i], tr = g[i + 1], bl = g[i + W], br = g[i + W + 1];
    const c = (tl > iso ? 8 : 0) | (tr > iso ? 4 : 0) | (br > iso ? 2 : 0) | (bl > iso ? 1 : 0);
    if (c === 0 || c === 15) continue;
    let segs = MS.tab[c];
    if (c === 5 || c === 10) segs = ((tl + tr + bl + br) / 4 > iso ? MS.sadIn : MS.sadOut)[c];
    for (const [a, b] of segs) {
      const ea = a === 'T' ? i * 2 : a === 'B' ? (i + W) * 2 : a === 'L' ? i * 2 + 1 : (i + 1) * 2 + 1;
      const eb = b === 'T' ? i * 2 : b === 'B' ? (i + W) * 2 : b === 'L' ? i * 2 + 1 : (i + 1) * 2 + 1;
      next[ea] = eb; setPt(ea); setPt(eb);
    }
  }
  const used = new Uint8Array(W * H * 2), rings = [];
  for (let s = 0; s < next.length; s++) {
    if (next[s] < 0 || used[s]) continue;
    const r = []; let e = s, guard = 0;
    while (e >= 0 && !used[e] && guard++ < 4e6) { used[e] = 1; r.push(px[e] - .5, py[e] - .5); e = next[e]; }
    if (r.length >= 6) rings.push(r);
  }
  return rings;
}
/* corta anillos de isolínea en el borde de la imagen (evita trazos sobre el marco) */
function splitAtBorder(r, w, h) {
  const out = []; let cur = null; const n = r.length >> 1;
  const inside = i => { const x = r[2 * i], y = r[2 * i + 1]; return x >= .5 && y >= .5 && x <= w - .5 && y <= h - .5; };
  let start = 0; for (let i = 0; i < n; i++) if (!inside(i)) { start = i; break; }
  if (inside(start)) { const c = r.slice(); c.push(r[0], r[1]); return [c]; }
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (inside(i)) { if (!cur) cur = []; cur.push(r[2 * i], r[2 * i + 1]); }
    else if (cur) { if (cur.length >= 4) out.push(cur); cur = null; }
  }
  if (cur && cur.length >= 4) out.push(cur);
  return out;
}

/* ---------- geometría de polilíneas ---------- */
function rdp(p, eps) {
  const n = p.length >> 1; if (n < 3 || !(eps > 0)) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [0, n - 1], e2 = eps * eps;
  while (st.length) {
    const b = st.pop(), a = st.pop(); let md = -1, mi = -1;
    const ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, L2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const qx = p[2 * i] - ax, qy = p[2 * i + 1] - ay; let d;
      if (L2 === 0) d = qx * qx + qy * qy; else { let t = (qx * dx + qy * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = qx - t * dx, ey = qy - t * dy; d = ex * ex + ey * ey; }
      if (d > md) { md = d; mi = i; }
    }
    if (md > e2) { keep[mi] = 1; st.push(a, mi, mi, b); }
  }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[2 * i], p[2 * i + 1]); return o;
}
function rdpClosed(r, eps) {
  const n = r.length >> 1; if (n < 5 || !(eps > 0)) return r;
  let far = 1, fd = -1;
  for (let i = 1; i < n; i++) { const dx = r[2 * i] - r[0], dy = r[2 * i + 1] - r[1], d = dx * dx + dy * dy; if (d > fd) { fd = d; far = i; } }
  const A = rdp(r.slice(0, 2 * far + 2), eps), B = rdp(r.slice(2 * far).concat([r[0], r[1]]), eps);
  return A.concat(B.slice(2, B.length - 2));
}
function chaikin(p, closed, it) {
  for (let k = 0; k < it; k++) {
    const n = p.length >> 1; if (n < 3) return p; const o = [];
    if (!closed) o.push(p[0], p[1]);
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * j], y1 = p[2 * j + 1];
      o.push(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1, .25 * x0 + .75 * x1, .25 * y0 + .75 * y1);
    }
    if (!closed) o.push(p[2 * n - 2], p[2 * n - 1]);
    p = o;
  }
  return p;
}
function pathLen(p) { let L = 0; for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return L; }
function ringArea(r) { let a = 0; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) a += (r[2 * j] + r[2 * i]) * (r[2 * j + 1] - r[2 * i + 1]); return a / 2; }
function isClosed(p, eps) { const n = p.length; return n >= 8 && Math.abs(p[0] - p[n - 2]) <= eps && Math.abs(p[1] - p[n - 1]) <= eps; }
function ortho(p, tolDeg) {
  const t = Math.tan(tolDeg * PI / 180), q = p.slice(), n = q.length >> 1;
  for (let i = 0; i < n - 1; i++) {
    const dx = q[2 * i + 2] - q[2 * i], dy = q[2 * i + 3] - q[2 * i + 1];
    if (Math.abs(dy) <= Math.abs(dx) * t) { const m = (q[2 * i + 1] + q[2 * i + 3]) / 2; q[2 * i + 1] = q[2 * i + 3] = m; }
    else if (Math.abs(dx) <= Math.abs(dy) * t) { const m = (q[2 * i] + q[2 * i + 2]) / 2; q[2 * i] = q[2 * i + 2] = m; }
  }
  return q;
}
function smoothStroke(p, it) {
  if (it <= 0 || p.length < 6) return p;
  if (isClosed(p, 1e-6)) { const r = chaikin(p.slice(0, -2), true, it); r.push(r[0], r[1]); return r; }
  return chaikin(p, false, it);
}
function clipByMask(p, m, step) {
  const out = []; let cur = null; const n = p.length >> 1;
  const add = (x, y) => { if (m(x, y) >= .5) { (cur || (cur = [])).push(x, y); } else if (cur) { if (cur.length >= 4) out.push(cur); cur = null; } };
  for (let i = 0; i < n; i++) {
    const x = p[2 * i], y = p[2 * i + 1];
    if (i > 0) {
      const ax = p[2 * i - 2], ay = p[2 * i - 1], L = Math.hypot(x - ax, y - ay), k = Math.floor(L / step);
      for (let j = 1; j < k; j++) { const t = j / k; add(ax + (x - ax) * t, ay + (y - ay) * t); }
    }
    add(x, y);
  }
  if (cur && cur.length >= 4) out.push(cur);
  return out;
}

/* ---------- ordenación y unión de recorridos ---------- */
function bboxOf(paths) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of paths) for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}
class EndGrid {
  constructor(paths, cs) {
    this.cs = cs; this.m = new Map(); this.b = [Infinity, Infinity, -Infinity, -Infinity];
    paths.forEach((p, i) => { this.add(p[0], p[1], i * 2); this.add(p[p.length - 2], p[p.length - 1], i * 2 + 1); });
  }
  key(cx, cy) { return (cx + 32768) * 65536 + (cy + 32768); }
  add(x, y, v) {
    const cx = Math.floor(x / this.cs), cy = Math.floor(y / this.cs), k = this.key(cx, cy); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(v, x, y);
    const b = this.b; if (cx < b[0]) b[0] = cx; if (cy < b[1]) b[1] = cy; if (cx > b[2]) b[2] = cx; if (cy > b[3]) b[3] = cy;
  }
  nearest(x, y, alive, maxD) {
    const cs = this.cs, cx = Math.floor(x / cs), cy = Math.floor(y / cs), b = this.b;
    const ext = Math.max(Math.abs(cx - b[0]), Math.abs(cx - b[2]), Math.abs(cy - b[1]), Math.abs(cy - b[3]));
    const maxR = Math.min(ext, maxD === Infinity ? ext : Math.ceil(maxD / cs) + 1);
    let best = -1, bd = Infinity;
    const scan = (i, j) => {
      const a = this.m.get(this.key(i, j)); if (!a) return;
      for (let k = 0; k < a.length; k += 3) {
        if (!alive[a[k] >> 1]) continue;
        const dx = a[k + 1] - x, dy = a[k + 2] - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = a[k]; }
      }
    };
    for (let r = 0; r <= maxR; r++) {
      if (best >= 0 && (r - 1) * cs > Math.sqrt(bd)) break;
      if (r === 0) { scan(cx, cy); continue; }
      for (let d = -r; d <= r; d++) { scan(cx + d, cy - r); scan(cx + d, cy + r); }
      for (let d = -r + 1; d <= r - 1; d++) { scan(cx - r, cy + d); scan(cx + r, cy + d); }
    }
    if (best >= 0 && bd > maxD * maxD) return -1;
    return best;
  }
}
function joinPaths(paths, d) {
  if (!(d > 0) || paths.length < 2) return paths;
  const grid = new EndGrid(paths, Math.max(d, 1e-3)), alive = new Uint8Array(paths.length).fill(1), out = [];
  for (let i = 0; i < paths.length; i++) {
    if (!alive[i]) continue; alive[i] = 0;
    let cur = paths[i].slice ? Array.from(paths[i]) : paths[i];
    if (isClosed(cur, 1e-9)) { out.push(cur); continue; }
    for (let side = 0; side < 2; side++) {
      for (;;) {
        const x = cur[cur.length - 2], y = cur[cur.length - 1];
        const e = grid.nearest(x, y, alive, d); if (e < 0) break;
        const j = e >> 1; let q = Array.from(paths[j]); if (isClosed(q, 1e-9)) break;
        if (e & 1) q = reversePts(q);
        alive[j] = 0; cur = cur.concat(q.slice(2));
      }
      cur = reversePts(cur);
    }
    out.push(cur);
  }
  return out;
}
function orderPaths(paths, sx, sy, rotateClosed) {
  const n = paths.length; if (n < 2) return paths.slice();
  const bb = bboxOf(paths), area = Math.max(1e-6, (bb.x1 - bb.x0) * (bb.y1 - bb.y0));
  const grid = new EndGrid(paths, Math.max(1e-3, Math.sqrt(area / n) * 1.5)), alive = new Uint8Array(n).fill(1), out = [];
  let x = sx || 0, y = sy || 0;
  for (let k = 0; k < n; k++) {
    let e = grid.nearest(x, y, alive, Infinity);
    if (e < 0) { e = alive.indexOf(1) * 2; if (e < 0) break; }
    const j = e >> 1; alive[j] = 0; let p = paths[j];
    if (rotateClosed && isClosed(p, 1e-6) && p.length > 8) {
      let bi = 0, bd = Infinity; const m = (p.length >> 1) - 1;
      for (let i = 0; i < m; i++) { const d = (p[2 * i] - x) ** 2 + (p[2 * i + 1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }
      if (bi) { const core = Array.from(p.slice(0, -2)); const r = core.slice(2 * bi).concat(core.slice(0, 2 * bi)); r.push(r[0], r[1]); p = r; }
    } else if (e & 1) p = reversePts(Array.from(p));
    out.push(p); x = p[p.length - 2]; y = p[p.length - 1];
  }
  return out;
}
function joinAll(paths) {
  const o = orderPaths(paths, 0, 0, true); if (!o.length) return [];
  let r = Array.from(o[0]); for (let i = 1; i < o.length; i++) r = r.concat(Array.from(o[i])); return [r];
}

/* ---------- color ---------- */
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
function rgb2lab(r, g, b) {
  const R = LIN[r], Gg = LIN[g], B = LIN[b];
  const fx = lf((.4124 * R + .3576 * Gg + .1805 * B) / .95047), fy = lf(.2126 * R + .7152 * Gg + .0722 * B), fz = lf((.0193 * R + .1192 * Gg + .9505 * B) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function lf(t) { return t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
function lab2hex(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, inv = t => t * t * t > .008856 ? t * t * t : (t - 16 / 116) / 7.787;
  const X = inv(fx) * .95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const rl = 3.2406 * X - 1.5372 * Y - .4986 * Z, gl = -.9689 * X + 1.8758 * Y + .0415 * Z, bl = .0557 * X - .2040 * Y + 1.0570 * Z;
  const g = c => { c = c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - .055; return clamp(Math.round(c * 255), 0, 255); };
  return '#' + [rl, gl, bl].map(c => g(c).toString(16).padStart(2, '0')).join('');
}
function hex2rgb(h) { h = (h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hex2lab(h) { const [r, g, b] = hex2rgb(h); return rgb2lab(r, g, b); }
function grayHex(v) { const c = clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0'); return '#' + c + c + c; }
function kmeans(lab, alpha, n, k, rnd) {
  const idx = []; const step = Math.max(1, Math.floor(n / 40000));
  for (let i = 0; i < n; i += step) if (alpha[i]) idx.push(i);
  if (!idx.length) return new Float32Array(k * 3);
  const C = new Float32Array(k * 3);
  let f = idx[(rnd() * idx.length) | 0]; C[0] = lab[3 * f]; C[1] = lab[3 * f + 1]; C[2] = lab[3 * f + 2];
  const D = new Float32Array(idx.length).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let sum = 0;
    for (let s = 0; s < idx.length; s++) { const i = idx[s]; const dl = lab[3 * i] - C[3 * c - 3], da = lab[3 * i + 1] - C[3 * c - 2], db = lab[3 * i + 2] - C[3 * c - 1]; const d = dl * dl + da * da + db * db; if (d < D[s]) D[s] = d; sum += D[s]; }
    let r = rnd() * sum, pick = idx[idx.length - 1];
    for (let s = 0; s < idx.length; s++) { r -= D[s]; if (r <= 0) { pick = idx[s]; break; } }
    C[3 * c] = lab[3 * pick]; C[3 * c + 1] = lab[3 * pick + 1]; C[3 * c + 2] = lab[3 * pick + 2];
  }
  const acc = new Float64Array(k * 4);
  for (let it = 0; it < 14; it++) {
    acc.fill(0);
    for (let s = 0; s < idx.length; s++) {
      const i = idx[s], l = lab[3 * i], a = lab[3 * i + 1], b = lab[3 * i + 2]; let bi = 0, bd = Infinity;
      for (let c = 0; c < k; c++) { const d = (l - C[3 * c]) ** 2 + (a - C[3 * c + 1]) ** 2 + (b - C[3 * c + 2]) ** 2; if (d < bd) { bd = d; bi = c; } }
      acc[4 * bi] += l; acc[4 * bi + 1] += a; acc[4 * bi + 2] += b; acc[4 * bi + 3]++;
    }
    for (let c = 0; c < k; c++) if (acc[4 * c + 3]) { C[3 * c] = acc[4 * c] / acc[4 * c + 3]; C[3 * c + 1] = acc[4 * c + 1] / acc[4 * c + 3]; C[3 * c + 2] = acc[4 * c + 2] / acc[4 * c + 3]; }
  }
  // ordenar de oscuro a claro
  const ord = [...Array(k).keys()].sort((a, b) => C[3 * a] - C[3 * b]), S = new Float32Array(k * 3);
  ord.forEach((o, i) => { S[3 * i] = C[3 * o]; S[3 * i + 1] = C[3 * o + 1]; S[3 * i + 2] = C[3 * o + 2]; });
  return S;
}

/* ---------- contexto de imagen con cachés ---------- */
class Img {
  constructor(w, h, rgba, docW) { this.w = w; this.h = h; this.rgba = rgba; this.docW = docW || 1000; this.s = this.docW / w; this.c = new Map(); }
  px(u) { return u / this.s; }
  memo(k, f) { if (!this.c.has(k)) this.c.set(k, f()); return this.c.get(k); }
  lum() {
    return this.memo('lum', () => {
      const n = this.w * this.h, L = new Float32Array(n), d = this.rgba;
      for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = d[j + 3] < 128 ? 1 : (.2126 * d[j] + .7152 * d[j + 1] + .0722 * d[j + 2]) / 255;
      return L;
    });
  }
  alpha() { return this.memo('alpha', () => { const n = this.w * this.h, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = this.rgba[4 * i + 3] >= 128 ? 1 : 0; return a; }); }
  blurLum(sig) { sig = Math.round(sig * 10) / 10; return this.memo('bl' + sig, () => gaussBlur(this.lum(), this.w, this.h, sig)); }
  blurDark(sig) { sig = Math.round(sig * 10) / 10; return this.memo('bd' + sig, () => { const L = this.blurLum(sig), D = new Float32Array(L.length); for (let i = 0; i < L.length; i++) D[i] = 1 - L[i]; return D; }); }
  lab(sig) {
    sig = Math.round(sig * 10) / 10;
    return this.memo('lab' + sig, () => {
      const n = this.w * this.h, d = this.rgba, ch = [0, 1, 2].map(c => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = d[4 * i + c]; return gaussBlur(f, this.w, this.h, sig); });
      const lab = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const L = rgb2lab(clamp(ch[0][i] | 0, 0, 255), clamp(ch[1][i] | 0, 0, 255), clamp(ch[2][i] | 0, 0, 255)); lab[3 * i] = L[0]; lab[3 * i + 1] = L[1]; lab[3 * i + 2] = L[2]; }
      return lab;
    });
  }
  /* campo de orientación (tensor de estructura): tangente a los bordes */
  flow(s1, s2, defAng) {
    return this.memo('fl' + s1 + '_' + s2 + '_' + defAng, () => {
      const { w, h } = this, L = this.blurLum(s1), { gx, gy } = sobel(L, w, h), n = w * h;
      const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
      for (let i = 0; i < n; i++) { a[i] = gx[i] * gx[i]; b[i] = gy[i] * gy[i]; c[i] = gx[i] * gy[i]; }
      const A = gaussBlur(a, w, h, s2), B = gaussBlur(b, w, h, s2), C = gaussBlur(c, w, h, s2);
      const cx = new Float32Array(n), cy = new Float32Array(n), da = defAng * PI / 180, dx = Math.cos(da), dy = Math.sin(da);
      const ref = percentile(A.map((v, i) => v + B[i]), .9, true) || 1;
      for (let i = 0; i < n; i++) {
        const tr = A[i] + B[i], th = .5 * Math.atan2(2 * C[i], A[i] - B[i]) + PI / 2;
        let tx = Math.cos(th), ty = Math.sin(th);
        const disc = Math.sqrt((A[i] - B[i]) ** 2 + 4 * C[i] * C[i]), coh = tr > 0 ? disc / tr : 0;
        const wgt = clamp(coh * Math.min(1, tr / (ref * .05)), 0, 1);
        if (tx * dx + ty * dy < 0) { tx = -tx; ty = -ty; }
        let vx = tx * wgt + dx * (1 - wgt), vy = ty * wgt + dy * (1 - wgt); const m = Math.hypot(vx, vy) || 1;
        cx[i] = vx / m; cy[i] = vy / m;
      }
      return { cx, cy };
    });
  }
}
function sampler(f, w, h) { return (x, y) => f[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; }
function makeMask(m, img) {
  if (!m || !m.data) return null;
  const { w: mw, h: mh, data, invert } = m, sx = mw / img.w, sy = mh / img.h;
  const px = (x, y) => { const v = data[clamp((y * sy) | 0, 0, mh - 1) * mw + clamp((x * sx) | 0, 0, mw - 1)] / 255; return invert ? 1 - v : v; };
  const doc = (x, y) => px(x / img.s, y / img.s);
  return { px, doc };
}
function maskBin(bin, img, ctx) { if (!ctx.mask) return bin; const { w, h } = img; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ctx.mask.px(x + .5, y + .5) < .5) bin[y * w + x] = 0; return bin; }

/* binaria → anillos suaves */
function binToRings(bin, w, h, o) {
  let b = bin;
  if (o.close > 0) b = binErode(binDilate(b, w, h, o.close), w, h, o.close);
  if (o.open > 0) b = binDilate(binErode(b, w, h, o.open), w, h, o.open);
  if (b === bin) b = Uint8Array.from(bin);
  if (o.islands > 0) { removeSmall(b, w, h, o.islands, 1); removeSmall(b, w, h, o.islands, 0); }
  if (o.fillHoles) removeSmall(b, w, h, Infinity, 0);
  const f = new Float32Array(w * h); for (let i = 0; i < w * h; i++) f[i] = b[i];
  const fb = gaussBlur(f, w, h, Math.max(.7, o.smooth || 0));
  let rings = marching(fb, w, h, .5);
  const minA = Math.max(2, o.minArea || 0);
  rings = rings.map(r => rdpClosed(r, o.simplify || .45)).filter(r => r.length >= 6 && Math.abs(ringArea(r)) >= minA);
  if (o.chaikin) rings = rings.map(r => chaikin(r, true, o.chaikin));
  return rings;
}
function isolines(field, w, h, iso) { const out = []; for (const r of marching(field, w, h, iso)) for (const s of splitAtBorder(r, w, h)) out.push(s); return out; }

/* ---------- primitivas de trazado ---------- */
function sweep(w, h, angDeg, sp, off, cb) {
  const a = angDeg * PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const cs = [[0, 0], [w, 0], [0, h], [w, h]];
  let n0 = Infinity, n1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const [x, y] of cs) { const n = x * nx + y * ny, t = x * ux + y * uy; n0 = Math.min(n0, n); n1 = Math.max(n1, n); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  const start = n0 + (((off % sp) + sp) % sp);
  let li = 0;
  for (let o = start; o <= n1; o += sp) cb(o, ux, uy, nx, ny, t0, t1, li++);
}
/* líneas paralelas activas donde cond(x,y) es verdadero */
function hatchLines(img, cond, ang, sp, off, o) {
  const { w, h } = img, out = [], step = 1;
  const nz = o.wob ? noise1(o.seed || 7) : null;
  sweep(w, h, ang, sp, off, (o0, ux, uy, nx, ny, t0, t1, li) => {
    let cur = null, len = 0, k = 0;
    const flush = () => { if (cur && len >= (o.minSeg || 0) && cur.length >= 4) out.push(cur); cur = null; len = 0; };
    const alt = o.zig && (li & 1);
    for (let tt = t0; tt <= t1; tt += step) {
      const t = alt ? t1 - (tt - t0) : tt;
      let bx = nx * o0 + ux * t, by = ny * o0 + uy * t;
      if (o.bend) { const d = o.bend(o0, t); bx += nx * d; by += ny * d; }
      if (bx < 0 || by < 0 || bx >= w || by >= h) { flush(); continue; }
      if (cond(bx, by)) {
        let X = bx, Y = by;
        if (nz) { const d = o.wob * nz(t * (o.wobF || .05) + o0 * .37); X += nx * d; Y += ny * d; }
        if (!cur) { cur = [X, Y]; len = 0; k = 0; } else { len += step; if (++k % 2 === 0 || nz) cur.push(X, Y); }
        if (o.maxLen > 0 && len >= o.maxLen) { if (cur.length < 4 || cur[cur.length - 2] !== X) cur.push(X, Y); flush(); tt += o.gap || 0; }
      } else if (cur) { cur.push(bx, by); flush(); }
    }
    if (cur) { flush(); }
  });
  return out;
}
/* líneas de flujo con separación variable (Jobard–Lefer simplificado) */
function streamlines(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || 1.5), fl = img.flow(o.s1 || 2, o.s2 || 6, o.ang || 0), m = ctx.mask;
  const dark = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  const dsep = (x, y) => o.dmin + (o.dmax - o.dmin) * Math.pow(clamp(1 - dark(x, y), 0, 1), o.gamma || 1.4);
  const cs = Math.max(2, o.dmin), gw = Math.ceil(w / cs) + 1, gh = Math.ceil(h / cs) + 1, grid = new Array(gw * gh);
  const near = (x, y, r) => {
    const cx = (x / cs) | 0, cy = (y / cs) | 0, R = Math.ceil(r / cs), r2 = r * r;
    for (let j = Math.max(0, cy - R); j <= Math.min(gh - 1, cy + R); j++) for (let i = Math.max(0, cx - R); i <= Math.min(gw - 1, cx + R); i++) {
      const a = grid[j * gw + i]; if (!a) continue;
      for (let k = 0; k < a.length; k += 2) { const dx = a[k] - x, dy = a[k + 1] - y; if (dx * dx + dy * dy < r2) return true; }
    }
    return false;
  };
  const addPts = p => { for (let k = 0; k < p.length; k += 4) { const i = (p[k] / cs) | 0, j = (p[k + 1] / cs) | 0, id = j * gw + i; (grid[id] || (grid[id] = [])).push(p[k], p[k + 1]); } };
  const fv = (x, y) => { const i = clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1); return [fl.cx[i], fl.cy[i]]; };
  const hs = o.step || 1, maxSteps = Math.floor((o.maxLen || 400) / hs), test = o.test || .55;
  const nz = o.wob ? noise1(o.seed || 3) : null;
  const integ = (x0, y0, dir) => {
    const pts = []; let x = x0, y = y0, [px, py] = fv(x, y); px *= dir; py *= dir;
    for (let s = 0; s < maxSteps; s++) {
      let [vx, vy] = fv(x, y); if (vx * px + vy * py < 0) { vx = -vx; vy = -vy; }
      let [mx, my] = fv(x + vx * hs / 2, y + vy * hs / 2); if (mx * vx + my * vy < 0) { mx = -mx; my = -my; }
      if (nz) { const a = o.wob * nz(s * .08 + x0 * .01); const c = Math.cos(a), sn = Math.sin(a); const tx = mx * c - my * sn; my = mx * sn + my * c; mx = tx; }
      x += mx * hs; y += my * hs; px = mx; py = my;
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (dark(x, y) < o.cut) break;
      if (near(x, y, dsep(x, y) * test)) break;
      pts.push(x, y);
    }
    return pts;
  };
  const out = [], rnd = ctx.rnd, seeds = [];
  const ss = Math.max(1.5, o.dmin * .9);
  for (let y = ss / 2; y < h; y += ss) for (let x = ss / 2; x < w; x += ss) seeds.push(x + (rnd() - .5) * ss, y + (rnd() - .5) * ss);
  for (let i = seeds.length / 2 - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [seeds[2 * i], seeds[2 * j]] = [seeds[2 * j], seeds[2 * i]]; [seeds[2 * i + 1], seeds[2 * j + 1]] = [seeds[2 * j + 1], seeds[2 * i + 1]]; }
  const limit = o.maxLines || 20000;
  for (let k = 0; k < seeds.length && out.length < limit; k += 2) {
    const x = seeds[k], y = seeds[k + 1];
    if (x < 0 || y < 0 || x >= w || y >= h || dark(x, y) < o.cut) continue;
    if (near(x, y, dsep(x, y))) continue;
    const f = integ(x, y, 1), b = integ(x, y, -1);
    const p = reversePts(b).concat([x, y], f);
    if (pathLen(p) >= (o.minLen || 8)) { addPts(p); out.push(p); }
  }
  return out;
}
/* puntos según luminosidad: aleatorio, Voronoi ponderado (orgánico) o regular */
const BAYER = (() => { const b = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]; return (x, y) => (b[y & 7][x & 7] + .5) / 64; })();
function stipplePoints(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || .8), m = ctx.mask, rnd = ctx.rnd;
  const dens = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; const d = v < o.cut ? 0 : Math.pow(v, o.gamma || 1); return m ? d * m.px(x, y) : d; };
  const pts = [];
  if (o.dist === 'regular') {
    const sp = o.sp; let j = 0;
    for (let y = sp / 2; y < h; y += sp, j++) { let i = 0; for (let x = sp / 2 + (o.stagger && (j & 1) ? sp / 2 : 0); x < w; x += sp, i++) { const d = dens(x, y); if (o.sizeVar ? d > .03 : d > BAYER(i, j)) pts.push(x, y, d); } }
    return pts;
  }
  const N = o.n | 0; let tries = 0;
  while (pts.length / 3 < N && tries < N * 60) { tries++; const x = rnd() * w, y = rnd() * h, d = dens(x, y); if (rnd() < d) pts.push(x, y, d); }
  if (o.dist === 'organica' && pts.length > 6) {
    // relajación de Lloyd ponderada sobre una rejilla reducida
    const f = Math.min(1, 520 / Math.max(w, h)), W = Math.max(8, Math.round(w * f)), H = Math.max(8, Math.round(h * f)), DW = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) DW[y * W + x] = dens((x + .5) / f, (y + .5) / f);
    const n = pts.length / 3, P = new Float32Array(n * 2); for (let i = 0; i < n; i++) { P[2 * i] = pts[3 * i] * f; P[2 * i + 1] = pts[3 * i + 1] * f; }
    const cs = Math.max(1, Math.sqrt(W * H / n) * 1.2), gw = Math.ceil(W / cs) + 1, gh = Math.ceil(H / cs) + 1;
    const acc = new Float64Array(n * 3), its = o.iters == null ? 8 : o.iters;
    for (let it = 0; it < its; it++) {
      const head = new Int32Array(gw * gh).fill(-1), nxt = new Int32Array(n);
      for (let i = 0; i < n; i++) { const id = ((P[2 * i + 1] / cs) | 0) * gw + ((P[2 * i] / cs) | 0); nxt[i] = head[id]; head[id] = i; }
      acc.fill(0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const wv = DW[y * W + x]; if (wv < .004) continue;
        const px = x + .5, py = y + .5, cx = (px / cs) | 0, cy = (py / cs) | 0; let best = -1, bd = Infinity;
        for (let r = 0; r < 12; r++) {
          if (best >= 0 && (r - 1) * cs > Math.sqrt(bd)) break;
          for (let j = cy - r; j <= cy + r; j++) { if (j < 0 || j >= gh) continue; for (let i = cx - r; i <= cx + r; i++) {
            if (i < 0 || i >= gw || (Math.abs(i - cx) !== r && Math.abs(j - cy) !== r)) continue;
            for (let q = head[j * gw + i]; q >= 0; q = nxt[q]) { const d = (P[2 * q] - px) ** 2 + (P[2 * q + 1] - py) ** 2; if (d < bd) { bd = d; best = q; } }
          } }
        }
        if (best >= 0) { acc[3 * best] += px * wv; acc[3 * best + 1] += py * wv; acc[3 * best + 2] += wv; }
      }
      for (let i = 0; i < n; i++) if (acc[3 * i + 2] > 0) { P[2 * i] = acc[3 * i] / acc[3 * i + 2]; P[2 * i + 1] = acc[3 * i + 1] / acc[3 * i + 2]; }
    }
    for (let i = 0; i < n; i++) { pts[3 * i] = P[2 * i] / f; pts[3 * i + 1] = P[2 * i + 1] / f; pts[3 * i + 2] = dens(pts[3 * i], pts[3 * i + 1]); }
  }
  return pts;
}
function dotShapes(img, pts, o) {
  const out = [], fl = o.shape === 'trazo' ? img.flow(2, 6, o.ang || 45) : null, { w, h } = img;
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], d = pts[i + 2];
    if (o.shape === 'circulo') {
      const r = o.sizeVar ? o.rmin + (o.rmax - o.rmin) * d : o.rmax; if (r < .2) continue;
      const seg = clamp(Math.round(r * 3), 6, 24), p = [];
      for (let k = 0; k <= seg; k++) { const a = k / seg * TAU; p.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      out.push(p);
    } else if (o.shape === 'trazo') {
      const j = clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1), L = (o.sizeVar ? o.len * (.4 + .6 * d) : o.len) / 2;
      out.push([x - fl.cx[j] * L, y - fl.cy[j] * L, x + fl.cx[j] * L, y + fl.cy[j] * L]);
    } else out.push([x, y, x + .02, y]);
  }
  return out;
}
function tsp(pts, ms) {
  const n = pts.length / 3; if (n < 3) return [];
  const P = []; for (let i = 0; i < n; i++) P.push([pts[3 * i], pts[3 * i + 1], pts[3 * i] + 1e-4, pts[3 * i + 1]]);
  const ord = orderPaths(P, 0, 0, false), X = new Float64Array(n), Y = new Float64Array(n);
  ord.forEach((p, i) => { X[i] = p[0]; Y[i] = p[1]; });
  const d = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b]), t0 = now(), W = 60;
  let improved = true;
  while (improved && now() - t0 < ms) {
    improved = false;
    for (let i = 0; i < n - 3; i++) {
      for (let j = i + 2; j < Math.min(n - 1, i + W); j++) {
        if (d(i, i + 1) + d(j, j + 1) > d(i, j) + d(i + 1, j + 1) + 1e-9) {
          for (let a = i + 1, b = j; a < b; a++, b--) { let t = X[a]; X[a] = X[b]; X[b] = t; t = Y[a]; Y[a] = Y[b]; Y[b] = t; }
          improved = true;
        }
      }
      if (now() - t0 > ms) break;
    }
  }
  const out = []; for (let i = 0; i < n; i++) out.push(X[i], Y[i]); return [out];
}
function edgePaths(img, ctx, sig, sens, minLenPx) {
  const { w, h } = img; const e = canny(img.blurLum(sig), w, h, sens); maskBin(e, img, ctx); thin(e, w, h);
  return traceChains(e, w, h).filter(p => pathLen(p) >= minLenPx).map(p => rdp(smoothChain(p, 3), .5));
}
function levelThr(i, n, lo, gamma) { return lo + (1 - lo) * Math.pow(i / n, gamma || 1); }
const CROSS = [0, 90, 45, -45, 22.5, -67.5, 67.5, -22.5];
const FRACT = [0, .5, .25, .75, .125, .625, .375, .875];
function hatchSet(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || 1), m = ctx.mask, out = [];
  const dk = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  for (let i = 0; i < o.levels; i++) {
    const thr = levelThr(i + 1, o.levels + 1, o.lo, o.gamma), cond = (x, y) => dk(x, y) > thr;
    let ang = o.ang, off = 0;
    if (o.style === 'paralelo') off = FRACT[i % 8] * o.sp;
    else if (o.style === 'cruzado') ang = o.ang + CROSS[i % 8];
    else ang = o.ang + i * (o.delta || 37);
    out.push(...hatchLines(img, cond, ang, o.sp, off + (o.off || 0), { wob: o.wob, wobF: o.wobF, seed: 11 + i, maxLen: o.maxLen, gap: o.gap, minSeg: o.minSeg || 2, zig: o.zig, bend: o.bend }));
  }
  return out;
}
/* ondas moduladas (AM + FM) — base del grabado y tramas onduladas */
function waveLines(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || 1.2), m = ctx.mask, out = [];
  const dk = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  const tri = ph => { const t = (ph / TAU) % 1; return 4 * Math.abs(t - .5) - 1; };
  sweep(w, h, o.ang, o.sp, 0, (o0, ux, uy, nx, ny, t0, t1) => {
    let cur = null, ph = 0;
    const flush = () => { if (cur && cur.length >= 4) out.push(cur); cur = null; };
    for (let t = t0; t <= t1; t += 1) {
      const bx = nx * o0 + ux * t, by = ny * o0 + uy * t;
      if (bx < 0 || by < 0 || bx >= w || by >= h) { flush(); continue; }
      const d = Math.pow(dk(bx, by), o.gamma || 1);
      if (o.cutWhite && d < o.cut) { flush(); continue; }
      ph += TAU * (o.freq * (o.fm ? (.15 + d) : 1)) / o.sp;
      const amp = o.amp * o.sp * .5 * (o.am ? d : 1), v = o.shape === 'zigzag' ? tri(ph) : Math.sin(ph);
      const X = bx + nx * amp * v, Y = by + ny * amp * v;
      (cur || (cur = [])).push(X, Y);
    }
    flush();
  });
  return out;
}
function spiralLines(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || 1.2), m = ctx.mask, out = [];
  const dk = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  const cx = w * o.cx, cy = h * o.cy, maxR = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
  let cur = null, ph = 0; const flush = () => { if (cur && cur.length >= 4) out.push(cur); cur = null; };
  const ring = (r0, isSpiral) => { };
  if (o.mode === 'circulos') {
    for (let r = o.sp; r < maxR; r += o.sp) {
      const nseg = Math.max(24, Math.ceil(TAU * r)); ph = 0;
      for (let k = 0; k <= nseg; k++) {
        const a = k / nseg * TAU, bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r;
        if (bx < 0 || by < 0 || bx >= w || by >= h) { flush(); continue; }
        const d = dk(bx, by); ph += TAU * o.freq * (.15 + d) * (TAU * r / nseg) / o.sp;
        const rr = r + o.amp * o.sp * .5 * d * Math.sin(ph);
        (cur || (cur = [])).push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      flush();
    }
    return out;
  }
  let th = 0;
  while (true) {
    const r = o.sp * th / TAU; if (r > maxR) break;
    const bx = cx + Math.cos(th) * r, by = cy + Math.sin(th) * r;
    th += 1 / Math.max(r, 2);
    if (bx < 0 || by < 0 || bx >= w || by >= h) { flush(); continue; }
    const d = dk(bx, by); ph += TAU * o.freq * (.15 + d) / o.sp;
    const rr = r + o.amp * o.sp * .5 * d * Math.sin(ph);
    (cur || (cur = [])).push(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr);
  }
  flush();
  return out;
}
function gridSquares(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sp / 3), m = ctx.mask, out = [], C = o.sp, maxN = o.maxN;
  const dk = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  for (let y = 0; y < h; y += C) for (let x = 0; x < w; x += C) {
    const cx = x + C / 2, cy = y + C / 2, d = Math.pow(dk(cx, cy), o.gamma || 1), n = Math.round(d * maxN);
    for (let j = 0; j < n; j++) {
      const s = C * .47 * (1 - j / (maxN + .5)), p = [];
      if (o.shape === 'cruz') { out.push([cx - s, cy, cx + s, cy]); out.push([cx, cy - s, cx, cy + s]); break; }
      p.push(cx - s, cy - s, cx + s, cy - s, cx + s, cy + s, cx - s, cy + s, cx - s, cy - s); out.push(p);
    }
  }
  return out;
}
function shortStrokes(img, ctx, o) {
  const { w, h } = img, D = img.blurDark(o.sig || 1.5), fl = img.flow(o.s1 || 2, o.s2 || 8, o.ang || 30), rnd = ctx.rnd, m = ctx.mask, out = [];
  const dk = (x, y) => { const v = D[clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1)]; return m ? v * m.px(x, y) : v; };
  let tries = 0; const N = o.n | 0;
  while (out.length < N && tries < N * 40) {
    tries++; const x = rnd() * w, y = rnd() * h, d = dk(x, y);
    if (d < o.cut || rnd() > Math.pow(d, o.gamma || 1.3)) continue;
    const i = clamp(y | 0, 0, h - 1) * w + clamp(x | 0, 0, w - 1), ja = (rnd() - .5) * o.jit;
    let vx = fl.cx[i], vy = fl.cy[i]; const c = Math.cos(ja), s = Math.sin(ja); [vx, vy] = [vx * c - vy * s, vx * s + vy * c];
    if (o.cross && rnd() < d - .45) [vx, vy] = [-vy, vx];
    const L = o.len * (.55 + .9 * rnd()) * (.6 + .4 * d), bend = (rnd() - .5) * L * o.curv;
    const p = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4 - .5, b = bend * (1 - 4 * t * t); p.push(x + vx * L * t - vy * b, y + vy * L * t + vx * b); }
    out.push(p);
  }
  return out;
}

/* ---------- regiones (manchas, grises, B/N, color) ---------- */
function levelFills(img, ctx, L, thr, o) {
  const { w, h } = img, groups = [], T2 = thr.slice().sort((a, b) => a - b);
  for (let i = T2.length - 1; i >= 0; i--) {
    const t = T2[i], bin = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) bin[k] = L[k] < t ? 1 : 0;
    maskBin(bin, img, ctx);
    const rings = binToRings(bin, w, h, o); if (!rings.length) continue;
    const tone = clamp(((i ? T2[i - 1] : 0) + t) / 2, 0, 1);
    groups.push({ name: 'Nivel ' + (i + 1), fills: [rings], fillColor: o.black && i === 0 ? '#000000' : grayHex(tone), tone: o.black && i === 0 ? 1 : 1 - tone, level: i });
  }
  return groups;
}
function quantiles(L, n, alpha) {
  const s = []; const step = Math.max(1, Math.floor(L.length / 60000));
  for (let i = 0; i < L.length; i += step) if (!alpha || alpha[i]) if (L[i] < .985) s.push(L[i]);
  s.sort((a, b) => a - b); if (!s.length) return [...Array(n)].map((_, i) => (i + 1) / (n + 1));
  return [...Array(n)].map((_, i) => s[Math.min(s.length - 1, Math.floor((i + 1) / (n + 1) * s.length))]);
}
function colorRegions(img, ctx, p, o) {
  const { w, h } = img, n = w * h, lab = img.lab(o.sig), alpha = img.alpha();
  let entries;
  if (p.modo === 'auto' || !p.paleta || !p.paleta.length) {
    const C = img.memo('km' + o.sig + '_' + p.colores + '_' + p.semilla, () => kmeans(lab, alpha, n, p.colores, rng(p.semilla || 1)));
    entries = []; for (let c = 0; c < p.colores; c++) { const hx = lab2hex(C[3 * c], C[3 * c + 1], C[3 * c + 2]); entries.push({ c: hx, o: hx, on: true }); }
    if (p.modo !== 'auto' && p.paleta) entries = entries.map((e, i) => p.paleta[i] ? Object.assign({}, e, p.paleta[i]) : e);
  } else entries = p.paleta.map(e => ({ c: e.c, o: e.o || e.c, on: e.on !== false }));
  const act = entries.map((e, i) => i).filter(i => entries[i].on);
  const CL = entries.map(e => hex2lab(e.c)), lbl = new Int16Array(n).fill(-1), cnt = new Float64Array(entries.length);
  for (let i = 0; i < n; i++) {
    if (!alpha[i]) continue; const l = lab[3 * i], a = lab[3 * i + 1], b = lab[3 * i + 2]; let bi = -1, bd = Infinity;
    for (const c of act) { const q = CL[c], d = (l - q[0]) ** 2 + (a - q[1]) ** 2 + (b - q[2]) ** 2; if (d < bd) { bd = d; bi = c; } }
    lbl[i] = bi; if (bi >= 0) cnt[bi]++;
  }
  const outs = [...new Set(act.map(i => entries[i].o.toLowerCase()))], groups = [];
  for (const hx of outs) {
    const L0 = hex2lab(hx)[0]; if (p.papel && L0 > (o.paperL || 92)) continue;
    const bin = new Uint8Array(n); let any = 0;
    for (let i = 0; i < n; i++) if (lbl[i] >= 0 && entries[lbl[i]].o.toLowerCase() === hx) { bin[i] = 1; any++; }
    if (!any) continue; maskBin(bin, img, ctx);
    const rings = binToRings(bin, w, h, o); if (!rings.length) continue;
    groups.push({ name: hx, color: hx, fills: [rings], fillColor: hx, lum: L0 });
  }
  groups.sort((a, b) => b.lum - a.lum);
  const tot = cnt.reduce((a, b) => a + b, 0) || 1;
  return { groups, palette: entries.map((e, i) => ({ c: e.c, o: e.o, on: e.on, share: cnt[i] / tot })) };
}

/* ---------- técnicas ---------- */
const T = {};
T.lineal = (img, p, ctx) => {
  const { w, h } = img, minL = img.px(p.minimo || 0);
  let paths = [];
  if (p.modo === 'centro') {
    const L = img.blurLum(p.suavizado), bin = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) bin[i] = L[i] < p.umbral ? 1 : 0;
    maskBin(bin, img, ctx); removeSmall(bin, w, h, 6 + img.px(p.minimo || 0) * 2, 1);
    thin(bin, w, h); paths = traceChains(bin, w, h);
  } else if (p.modo === 'contorno') {
    const D = img.blurDark(p.suavizado * 1.5);
    for (let i = 0; i < p.niveles; i++) paths.push(...isolines(D, w, h, levelThr(i + .5, p.niveles, .08, 1)));
    if (ctx.mask) paths = paths.flatMap(q => clipByMask(q, ctx.mask.px, 1.5));
  } else {
    const e = canny(img.blurLum(p.suavizado), w, h, p.sensibilidad); maskBin(e, img, ctx); thin(e, w, h); paths = traceChains(e, w, h);
  }
  paths = paths.filter(q => pathLen(q) >= minL).map(q => rdp(p.modo === 'contorno' ? q : smoothChain(q, 3), .45));
  if (p.modo === 'continua') paths = joinAll(paths);
  return { groups: [{ name: 'Líneas', strokes: paths }] };
};
T.manchas = (img, p, ctx) => {
  const { w, h } = img, sig = p.suavizado, o = { close: Math.round(img.px(p.union)), islands: img.px(1) ** 2 * p.islas, smooth: 1.2, simplify: .6, chaikin: p.curvas ? 2 : 0, minArea: img.px(1) ** 2 * p.islas * .5 };
  if (p.fuente === 'color') {
    const r = colorRegions(img, ctx, { modo: 'auto', colores: p.niveles + 1, semilla: p.semilla, papel: true }, Object.assign({ sig: sig, paperL: 90 }, o));
    return { groups: r.groups, meta: { palette: r.palette } };
  }
  const L = img.blurLum(sig), q = quantiles(L, p.niveles + 1, img.alpha());
  const thr = [...Array(p.niveles)].map((_, i) => p.distribucion === 'uniforme' ? (i + 1) / (p.niveles + 1) * (p.umbral * 2) : q[i] * (p.umbral * 2));
  return { groups: levelFills(img, ctx, L, thr.map(t => clamp(t, .01, .99)), Object.assign({ black: true }, o)) };
};
T.grises = (img, p, ctx) => {
  const { w, h } = img, N = p.niveles, L = img.blurLum(p.suavizado);
  let thr;
  if (p.distribucion === 'manual' && p.umbrales && p.umbrales.length === N) thr = p.umbrales.slice();
  else if (p.distribucion === 'uniforme') thr = [...Array(N)].map((_, i) => (i + 1) / (N + 1));
  else thr = quantiles(L, N, img.alpha());
  thr = thr.map(t => clamp(t, .005, .995)).sort((a, b) => a - b);
  const o = { islands: img.px(1) ** 2 * p.islas, smooth: 1, simplify: .5, chaikin: 1, minArea: img.px(1) ** 2 * p.islas * .5 };
  const groups = levelFills(img, ctx, L, thr, o);
  return { groups, meta: { levels: thr.map((t, i) => ({ t, gray: grayHex(((i ? thr[i - 1] : 0) + t) / 2) })) } };
};
T.bn = (img, p, ctx) => {
  const { w, h } = img, L0 = img.blurLum(p.suavizado), L = new Float32Array(w * h), c = p.contraste;
  for (let i = 0; i < w * h; i++) L[i] = clamp((L0[i] - .5) * c + .5, 0, 1);
  const bin = new Uint8Array(w * h);
  if (p.metodo === 'adaptativo') {
    const M = boxBlur(L, w, h, Math.round(img.px(p.ventana))); for (let i = 0; i < w * h; i++) bin[i] = (L[i] < M[i] - p.c && L[i] < .97) || L[i] < p.umbral * .35 ? 1 : 0;
  } else for (let i = 0; i < w * h; i++) bin[i] = L[i] < p.umbral ? 1 : 0;
  if (p.invertir) for (let i = 0; i < w * h; i++) bin[i] = 1 - bin[i];
  maskBin(bin, img, ctx);
  const rings = binToRings(bin, w, h, { islands: img.px(1) ** 2 * p.limpieza, fillHoles: p.silueta, smooth: .9, simplify: .5, chaikin: 1, close: p.silueta ? 2 : 0 });
  if (p.salida === 'contorno') return { groups: [{ name: 'Contorno', strokes: rings.map(r => r.concat([r[0], r[1]])) }] };
  return { groups: [{ name: p.silueta ? 'Silueta' : 'Negro', fills: [rings], fillColor: '#000000', tone: 1 }] };
};
T.color = (img, p, ctx) => {
  const o = { sig: p.suavizado, islands: img.px(1) ** 2 * p.islas, close: Math.round(img.px(p.union || 0)), smooth: 1, simplify: .5, chaikin: 1, minArea: img.px(1) ** 2 * p.islas * .5 };
  const r = colorRegions(img, ctx, p, o);
  return { groups: r.groups, meta: { palette: r.palette } };
};
T.rayado = (img, p, ctx) => {
  const sp = img.px(p.separacion), base = { sp, ang: p.angulo, levels: p.niveles, lo: p.blanco, gamma: p.gamma, sig: p.suavizado, wob: p.ondulacion ? img.px(p.ondulacion) : 0, wobF: .03, maxLen: p.longitud ? img.px(p.longitud) : 0, gap: sp * .8, delta: p.delta, minSeg: img.px(p.minimo || 2) };
  let strokes;
  if (p.estilo === 'contorno') {
    const { w, h } = img, D = img.blurDark(p.suavizado * 2), K = Math.round(p.niveles * 4);
    strokes = []; for (let i = 0; i < K; i++) strokes.push(...isolines(D, w, h, levelThr(i + 1, K + 1, p.blanco, p.gamma)));
    if (ctx.mask) strokes = strokes.flatMap(q => clipByMask(q, ctx.mask.px, 1.5));
  } else if (p.estilo === 'flujo') {
    strokes = streamlines(img, ctx, { dmin: sp * .55, dmax: sp * 3.2, cut: p.blanco, gamma: p.gamma, ang: p.angulo, maxLen: p.longitud ? img.px(p.longitud) * 4 : img.px(260), minLen: img.px(6), sig: p.suavizado, s1: 2, s2: Math.max(3, img.px(8)), wob: p.ondulacion ? p.ondulacion * .02 : 0 });
  } else strokes = hatchSet(img, ctx, Object.assign(base, { style: p.estilo }));
  return { groups: [{ name: 'Rayado', strokes }] };
};
T.puntillismo = (img, p, ctx) => {
  const pts = stipplePoints(img, ctx, { dist: p.distribucion, n: p.puntos, gamma: p.gamma, cut: p.blanco, sp: img.px(p.separacion), iters: p.relajacion, sizeVar: p.variable });
  const strokes = dotShapes(img, pts, { shape: p.forma, rmin: img.px(p.tamano) * .25, rmax: img.px(p.tamano), len: img.px(p.tamano) * 3, sizeVar: p.variable, ang: 45 });
  return { groups: [{ name: 'Puntos', strokes }], meta: { count: pts.length / 3 } };
};
T.artistico = (img, p, ctx) => {
  const den = p.densidad / 100, det = p.detalle / 100, sep = img.px(p.separacion), ale = p.aleatoriedad / 100, g = [];
  const edges = (k = 1) => edgePaths(img, ctx, 2.4 - 1.6 * det, 30 + 50 * det * k, img.px(8 + 30 * (1 - det)));
  switch (p.estilo) {
    case 'grabado': {
      const lv = 2 + Math.round(den * 4), bend = (o0, t) => Math.sin(t * .004 + o0 * .002) * sep * 3 * (.4 + ale) + Math.sin(t * .011) * sep * .6 * ale;
      const L = []; for (let j = 0; j < lv; j++) L.push(...hatchLines(img, (() => { const D = img.blurDark(1.1), m = ctx.mask, thr = levelThr(j + 1, lv + 1, .06, 1.1); return (x, y) => (D[(y | 0) * img.w + (x | 0)] * (m ? m.px(x, y) : 1)) > thr; })(), p.angulo, sep, j * sep / (lv + 1) * .9, { bend, minSeg: 2, seed: j }));
      g.push({ name: 'Talla', strokes: L }); if (det > .55) g.push({ name: 'Perfil', strokes: edges(.6) }); break;
    }
    case 'aguafuerte':
      g.push({ name: 'Mordida', strokes: hatchSet(img, ctx, { style: 'cruzado', sp: sep, ang: p.angulo, levels: 2 + Math.round(den * 3), lo: .1, gamma: 1.1, sig: 1.2, wob: sep * .25 * (.3 + ale), wobF: .05, minSeg: 3 }) });
      g.push({ name: 'Línea', strokes: edges() }); break;
    case 'carboncillo':
      g.push({ name: 'Carbón', strokes: shortStrokes(img, ctx, { n: Math.round((img.w * img.h) / (sep * sep) * (.1 + den * .4)), len: sep * 4, jit: .25 + ale * .8, curv: .25, cut: .12, gamma: 1.6, cross: true, ang: p.angulo }) });
      if (det > .35) g.push({ name: 'Contorno', strokes: edges(.7) }); break;
    case 'lapiz':
      g.push({ name: 'Grafito', strokes: hatchSet(img, ctx, { style: 'multi', sp: sep * .8, ang: p.angulo, delta: 12, levels: 3 + Math.round(den * 3), lo: .08, gamma: 1.2, sig: 1, wob: sep * .3 * ale, wobF: .08, maxLen: sep * (6 + 8 * (1 - ale)), gap: sep * .7, minSeg: 3, zig: false }) });
      g.push({ name: 'Línea', strokes: edges(.9) }); break;
    case 'tinta': {
      const r = T.bn(img, { suavizado: 1.4, contraste: 1.2 + den, metodo: 'global', umbral: .25 + den * .25, invertir: false, limpieza: 30, silueta: false, salida: 'relleno', c: .05, ventana: 30 }, ctx);
      g.push(...r.groups); g.push({ name: 'Línea', strokes: edges() }); break;
    }
    case 'plumilla':
      g.push({ name: 'Plumilla', strokes: streamlines(img, ctx, { dmin: sep * .6, dmax: sep * 3.5, cut: .12 - den * .06, gamma: 1.2 + (1 - den), maxLen: img.px(120), minLen: img.px(5), sig: 1.2, s1: 2, s2: img.px(6), wob: ale * .03, ang: p.angulo }) });
      g.push({ name: 'Línea', strokes: edges() }); break;
    case 'botanica': {
      g.push({ name: 'Línea', strokes: edges(1.1).map(q => chaikin(q, false, 1)) });
      const pts = stipplePoints(img, ctx, { dist: 'organica', n: Math.round(800 + den * 7000), gamma: 1.6, cut: .2, iters: 6 });
      g.push({ name: 'Punteado', strokes: dotShapes(img, pts, { shape: 'punto' }) }); break;
    }
    case 'arquitectura': {
      const ed = edgePaths(img, ctx, 1.6 - det * .8, 45 + 40 * det, img.px(14)).map(q => ortho(rdp(q, 1.6), 9));
      g.push({ name: 'Arista', strokes: ed });
      g.push({ name: 'Sombra', strokes: hatchSet(img, ctx, { style: 'paralelo', sp: sep, ang: 45, levels: 1 + Math.round(den * 2), lo: .35, gamma: 1, sig: 2, minSeg: 3 }) }); break;
    }
    case 'gestual':
      g.push({ name: 'Gesto', strokes: streamlines(img, ctx, { dmin: sep * 1.4, dmax: sep * 6, cut: .15, gamma: 1, maxLen: img.px(600), minLen: img.px(25), sig: 3, s1: 4, s2: img.px(14), wob: .04 + ale * .1, ang: p.angulo }) });
      if (det > .4) g.push({ name: 'Acento', strokes: edges(.5) }); break;
    case 'topografico': {
      const D = img.blurDark(1.5 + (1 - det) * 5), K = Math.round(8 + den * 40), main = [], idx = [];
      for (let i = 0; i < K; i++) (i % 5 === 4 ? idx : main).push(...isolines(D, img.w, img.h, (i + 1) / (K + 1)));
      g.push({ name: 'Curvas', strokes: main }, { name: 'Índice', strokes: idx }); break;
    }
  }
  return { groups: g };
};
T.tramas = (img, p, ctx) => {
  const sp = img.px(p.separacion), base = { sp, amp: p.amplitud, freq: p.frecuencia, ang: p.angulo, gamma: p.gamma, cut: p.blanco, cutWhite: p.omitir, sig: 1.2 };
  let strokes;
  switch (p.estilo) {
    case 'ondas': strokes = waveLines(img, ctx, Object.assign(base, { am: true, fm: true })); break;
    case 'zigzag': strokes = waveLines(img, ctx, Object.assign(base, { am: true, fm: true, shape: 'zigzag' })); break;
    case 'reticula': strokes = gridSquares(img, ctx, { sp: sp * 2, maxN: Math.max(1, Math.round(p.amplitud * 6)), gamma: p.gamma, shape: 'cuadro' }); break;
    case 'curvas': { const D = img.blurDark(sp * .6), K = Math.min(40, Math.round(img.w / sp / 2)); strokes = []; for (let i = 0; i < K; i++) strokes.push(...isolines(D, img.w, img.h, levelThr(i + 1, K + 1, p.blanco, p.gamma))); if (ctx.mask) strokes = strokes.flatMap(q => clipByMask(q, ctx.mask.px, 1.5)); break; }
    case 'organicas': strokes = streamlines(img, ctx, { dmin: sp * .5, dmax: sp * 2.5, cut: p.omitir ? p.blanco : 0, gamma: p.gamma, ang: p.angulo, maxLen: img.px(400), minLen: img.px(10), sig: 1.5, s1: 3, s2: img.px(10), wob: p.amplitud * .05 }); break;
    case 'espiral': strokes = spiralLines(img, ctx, Object.assign(base, { cx: p.cx, cy: p.cy })); break;
    case 'circulos': strokes = spiralLines(img, ctx, Object.assign(base, { cx: p.cx, cy: p.cy, mode: 'circulos' })); break;
    case 'geometrico': strokes = gridSquares(img, ctx, { sp: sp * 2, maxN: 1, gamma: p.gamma, shape: 'cruz' }).concat(hatchSet(img, ctx, { style: 'cruzado', sp: sp * 2, ang: 45, levels: 2, lo: .45, gamma: 1, sig: 1, minSeg: 2 })); break;
    default: strokes = [];
  }
  if (p.estilo === 'reticula' || p.estilo === 'geometrico') {
    if (ctx.mask) strokes = strokes.flatMap(q => clipByMask(q, ctx.mask.px, 1));
  }
  return { groups: [{ name: 'Trama', strokes }] };
};
T.continua = (img, p, ctx) => {
  const pts = stipplePoints(img, ctx, { dist: 'organica', n: p.puntos, gamma: p.gamma, cut: p.blanco, iters: 6 });
  return { groups: [{ name: 'Línea continua', strokes: tsp(pts, 1200) }] };
};

/* ---------- ejecución de un trabajo de capa ---------- */
function run(img, job) {
  const t0 = now(), p = job.params || {}, ctx = { mask: makeMask(job.mask, img), rnd: rng((p.semilla || 1) * 9973 + 17) };
  let res;
  if (job.tech === 'manual') res = { groups: (job.groups || []).map(g => Object.assign({}, g, { strokes: (g.strokes || []).map(a => Array.from(a)), fills: (g.fills || []).map(f => f.map(r => Array.from(r))) })), doc: true };
  else if (job.tech === 'lineal' && p.modo === 'continua' && p.fuente === 'puntos') res = T.continua(img, p, ctx);
  else if (T[job.tech]) res = T[job.tech](img, p, ctx);
  else res = { groups: [] };
  if (p._solo != null) res.groups = res.groups.filter(g => g.name === p._solo);
  const s = img.s, post = job.post || {};
  let pts = 0, nPaths = 0, nFills = 0, trunc = false;
  for (const g of res.groups) {
    if (!res.doc) {
      g.strokes = (g.strokes || []).map(a => { const o = new Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; });
      g.fills = (g.fills || []).map(f => f.map(a => { const o = new Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; }));
    }
    let S = g.strokes || [];
    if (ctx.mask && job.tech === 'manual') S = S.flatMap(q => clipByMask(q, ctx.mask.doc, 1));
    if (post.simplificar > 0) S = S.map(q => isClosed(q, 1e-6) ? (r => r.concat([r[0], r[1]]))(rdpClosed(q.slice(0, -2), post.simplificar)) : rdp(q, post.simplificar));
    if (post.ortogonal) S = S.map(q => ortho(q, 8));
    if (post.unir > 0) S = joinPaths(S, post.unir);
    if (post.suavizar > 0) S = S.map(q => smoothStroke(q, post.suavizar | 0));
    if (post.minimo > 0) S = S.filter(q => q.length <= 4 && q[2] - q[0] < .1 ? true : pathLen(q) >= post.minimo);
    if (post.continua && S.length > 1) S = joinAll(S);
    if (post.simplificar > 0 || post.suavizar > 0) g.fills = g.fills.map(f => f.map(r => post.suavizar > 0 ? chaikin(rdpClosed(r, post.simplificar || .01), true, post.suavizar | 0) : rdpClosed(r, post.simplificar)));
    // límite de seguridad de memoria
    const out = []; for (const q of S) { if (pts > 2.5e6) { trunc = true; break; } pts += q.length >> 1; out.push(new Float32Array(q)); }
    g.strokes = out; nPaths += out.length;
    g.fills = g.fills.map(f => f.map(r => { pts += r.length >> 1; nFills++; return new Float32Array(r); }));
  }
  return { groups: res.groups, meta: Object.assign({}, res.meta || {}, { paths: nPaths, fills: nFills, points: pts, ms: Math.round(now() - t0), truncated: trunc }) };
}

/* ---------- preparación para plotter ---------- */
function hatchPolygon(rings, sp, angDeg, off, zig) {
  const a = angDeg * PI / 180, c = Math.cos(a), s = Math.sin(a), out = [], E = [];
  let y0 = Infinity, y1 = -Infinity;
  for (const r of rings) {
    const n = r.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = r[2 * j] * c + r[2 * j + 1] * s, ay = -r[2 * j] * s + r[2 * j + 1] * c, bx = r[2 * i] * c + r[2 * i + 1] * s, by = -r[2 * i] * s + r[2 * i + 1] * c;
      if (ay === by) continue; E.push(ay < by ? [ay, by, ax, bx] : [by, ay, bx, ax]);
      y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
    }
  }
  if (!E.length) return out;
  E.sort((p, q) => p[0] - q[0]);
  const act = []; let ei = 0, row = 0, last = null, prevOne = false;
  for (let y = y0 + (off || sp / 2); y < y1; y += sp, row++) {
    while (ei < E.length && E[ei][0] <= y) act.push(E[ei++]);
    const xs = [];
    for (let k = act.length - 1; k >= 0; k--) { const e = act[k]; if (e[1] <= y) { act.splice(k, 1); continue; } xs.push(e[2] + (y - e[0]) * (e[3] - e[2]) / (e[1] - e[0])); }
    xs.sort((p, q) => p - q);
    const spans = []; for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1e-6) spans.push([xs[k], xs[k + 1]]);
    for (let k = 0; k < spans.length; k++) {
      let [xa, xb] = spans[k]; if (row & 1) [xa, xb] = [xb, xa];
      const seg = [xa * c - y * s, xa * s + y * c, xb * c - y * s, xb * s + y * c];
      // trama continua en zigzag: une con la fila anterior si solo hay un tramo y el salto es corto
      if (zig && spans.length === 1 && prevOne && last && Math.hypot(seg[0] - last[last.length - 2], seg[1] - last[last.length - 1]) < sp * 2.2) { last.push(...seg); }
      else { last = seg; out.push(seg); }
    }
    prevOne = spans.length === 1; if (spans.length !== 1) last = spans.length ? last : null;
  }
  return out;
}
function plotPrepare(job) {
  const P = job.paper, pw = P.w, ph = P.h, m = P.margin, aw = pw - 2 * m, ah = ph - 2 * m;
  const k = Math.min(aw / job.docW, ah / job.docH) * (P.scale || 1), ox = m + (aw - job.docW * k) / 2, oy = m + (ah - job.docH * k) / 2;
  const tools = new Map(), warn = [];
  const toolFor = (color, pen) => { const key = color.toLowerCase() + '|' + pen; if (!tools.has(key)) tools.set(key, { id: tools.size + 1, color: color.toLowerCase(), pen, paths: [], order: 0 }); return tools.get(key); };
  const map = a => { const o = new Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = ox + a[i] * k; o[i + 1] = oy + a[i + 1] * k; } return o; };
  const stages = [];
  for (const L of job.layers) {
    const st = [], occ = [], put = (tool, arr) => { for (const q of arr) st.push([tool, q]); };
    // niveles anidados (grises/manchas): densidad incremental y ángulo rotado por nivel → rayado tonal cruzado
    const lv = L.groups.filter(g => g.level != null && g.tone != null).sort((a, b) => a.tone - b.tone);
    lv.forEach((g, i) => { g._inc = g.tone - (i ? lv[i - 1].tone : 0); g._rot = i * 60; });
    for (const g of L.groups) {
      const col = g.color || L.color, pen = L.pen || .3, t = toolFor(col, pen);
      for (const s of g.strokes || []) st.push([t, map(s)]);
      for (const f of g.fills || []) {
        const rings = f.map(map), fc = g.color || (g.tone != null ? L.color : (g.fillColor || col)), ft = toolFor(fc, pen);
        occ.push(rings); if (P.fillMode === 'omitir') continue;
        if (P.outline || P.fillMode === 'contorno') for (const r of rings) { const q = r.slice(); q.push(r[0], r[1]); st.push([ft, q]); }
        if (P.fillMode === 'contorno') continue;
        let D = 1;
        if (P.fillMode === 'tonal' && g.tone != null) D = clamp(g._inc != null ? g._inc : g.tone, 0, 1);
        if (D < .04) continue;
        const ang = (P.hatchAngle == null ? 45 : P.hatchAngle) + (P.fillMode === 'tonal' ? (g._rot || 0) : 0), ov = P.overlap || .85;
        if (P.fillMode === 'tonal' && g._inc == null && D > .6 && D < .97) {
          const sp2 = Math.max(P.minSep || 0, Math.min(12, pen * ov / (D * .55)));
          put(ft, hatchPolygon(rings, sp2, ang, sp2 / 2, P.zigzag !== false)); put(ft, hatchPolygon(rings, sp2, ang + 90, sp2 / 2, P.zigzag !== false));
        } else {
          const sp = Math.max(P.minSep || 0, Math.min(12, pen * ov / D));
          put(ft, hatchPolygon(rings, sp, ang, sp / 2, P.zigzag !== false));
        }
        if (P.fillMode === 'solido' && P.cross) put(ft, hatchPolygon(rings, pen * ov * 1.4, ang + 90, 0));
      }
    }
    stages.push({ st, occ });
  }
  // oclusión: lo que queda debajo de superficies de capas superiores no se dibuja (como en pantalla)
  let hidden = 0;
  if (P.occlude !== false && stages.some(s => s.occ.length)) {
    const res = .2, oc = Math.ceil(pw / res) + 1, orow = Math.ceil(ph / res) + 1, bm = new Uint8Array(oc * orow);
    const isOcc = (x, y) => { const i = (x / res) | 0, j = (y / res) | 0; return i >= 0 && j >= 0 && i < oc && j < orow && bm[j * oc + i] === 1; };
    for (let li = stages.length - 1; li >= 0; li--) {
      const S2 = stages[li];
      {
        const out = [];
        for (const [tool, q] of S2.st) {
          let cur = null; const n = q.length >> 1, step = res * .7;
          const add = (x, y) => { if (!isOcc(x, y)) (cur || (cur = [])).push(x, y); else if (cur) { if (cur.length >= 4 && (pathLen(cur) >= tool.pen * 1.25 || pathLen(q) < tool.pen * 1.25)) out.push([tool, rdp(cur, .01)]); else hidden++; cur = null; } };
          for (let i = 0; i < n; i++) {
            const x = q[2 * i], y = q[2 * i + 1];
            if (i > 0) { const ax = q[2 * i - 2], ay = q[2 * i - 1], L = Math.hypot(x - ax, y - ay), k = Math.floor(L / step); for (let j = 1; j < k; j++) add(ax + (x - ax) * j / k, ay + (y - ay) * j / k); }
            add(x, y);
          }
          if (cur && cur.length >= 4 && (pathLen(cur) >= tool.pen * 1.25 || pathLen(q) < tool.pen * 1.25)) out.push([tool, rdp(cur, .01)]); else if (cur) hidden++;
        }
        S2.st = out;
      }
      for (const rings of S2.occ) for (const sg of hatchPolygon(rings, res, 0, res / 2)) {
        const j = (sg[1] / res) | 0; if (j < 0 || j >= orow) continue;
        const a0 = Math.max(0, Math.round(Math.min(sg[0], sg[2]) / res)), a1 = Math.min(oc - 1, Math.round(Math.max(sg[0], sg[2]) / res) - 1);
        for (let i = a0; i <= a1; i++) bm[j * oc + i] = 1;
      }
    }
  }
  for (const s of stages) for (const [tool, q] of s.st) tool.paths.push(q);
  let list = [...tools.values()].filter(t => t.paths.length);
  const lumOf = hx => { const [r, g, b] = hex2rgb(hx); return .2126 * r + .7152 * g + .0722 * b; };
  if (P.order === 'color') list.sort((a, b) => lumOf(b.color) - lumOf(a.color) || a.pen - b.pen);
  let x = 0, y = 0, tot = { draw: 0, travel: 0, lifts: 0, paths: 0, tiny: 0 }; const tinyPts = [];
  const heatCell = P.heatCell || 2, cols = Math.ceil(pw / heatCell), rows = Math.ceil(ph / heatCell), heat = new Float32Array(cols * rows);
  for (const t of list) {
    let ps = t.paths;
    const before = ps.length;
    ps = ps.filter(q => q.length >= 4);
    if (P.dedupe) {
      const seen = new Set(), keep = [];
      for (const q of ps) {
        const qk = (v) => Math.round(v * 20);
        let h1 = q.length, h2 = q.length; const n = q.length;
        for (let i = 0; i < n; i += 2) { h1 = (h1 * 31 + qk(q[i]) * 7 + qk(q[i + 1])) | 0; h2 = (h2 * 31 + qk(q[n - 2 - i]) * 7 + qk(q[n - 1 - i])) | 0; }
        const key = Math.min(h1, h2) + ':' + Math.max(h1, h2) + ':' + n;
        if (seen.has(key)) continue; seen.add(key); keep.push(q);
      }
      t.dupes = ps.length - keep.length; ps = keep;
    }
    const minP = P.minPath || 0;
    t.tiny = 0; ps = ps.filter(q => { const L = pathLen(q); if (L < t.pen * 1.2 && !(q.length === 4 && L < .05)) { t.tiny++; if (tinyPts.length < 6000) tinyPts.push(q[0], q[1]); } return L >= minP || (q.length === 4 && minP < t.pen); });
    if (P.join > 0) ps = joinPaths(ps, P.join);
    if (P.optimize) ps = orderPaths(ps, x, y, true);
    let draw = 0, travel = 0;
    for (const q of ps) {
      travel += Math.hypot(q[0] - x, q[1] - y);
      for (let i = 2; i < q.length; i += 2) {
        const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L = Math.hypot(bx - ax, by - ay); draw += L;
        const n = Math.max(1, Math.ceil(L / heatCell));
        for (let j = 0; j < n; j++) { const tt = (j + .5) / n, cx = ((ax + (bx - ax) * tt) / heatCell) | 0, cy = ((ay + (by - ay) * tt) / heatCell) | 0; if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) heat[cy * cols + cx] += (L / n) * t.pen; }
      }
      x = q[q.length - 2]; y = q[q.length - 1];
    }
    t.paths = ps.map(q => new Float32Array(q)); t.stats = { draw, travel, lifts: ps.length, removed: before - ps.length };
    tot.draw += draw; tot.travel += travel; tot.lifts += ps.length; tot.paths += ps.length; tot.tiny += t.tiny;
  }
  const area = heatCell * heatCell; let over = 0; for (let i = 0; i < heat.length; i++) { heat[i] /= area; if (heat[i] > 1.5) over++; }
  if (hidden) { /* fragmentos ocultos descartados */ }
  if (tot.tiny) warn.push({ k: 'tiny', n: tot.tiny, msg: tot.tiny + ' trazos más cortos que la punta' });
  if (over) warn.push({ k: 'dense', n: over, msg: over + ' zonas de ' + heatCell + ' mm con densidad excesiva (cobertura >150 %)' });
  if (job.docW * k > aw + .01 || job.docH * k > ah + .01) warn.push({ k: 'bounds', msg: 'El dibujo excede el área útil' });
  return { paper: { w: pw, h: ph, margin: m }, map: { k, ox, oy }, tools: list.map(t => ({ id: t.id, color: t.color, pen: t.pen, paths: t.paths, stats: t.stats, dupes: t.dupes || 0, tiny: t.tiny })), totals: tot, warnings: warn, tinyPts, heat: { cols, rows, cell: heatCell, data: heat } };
}

const API = { run, plotPrepare, Img, hatchPolygon, orderPaths, joinPaths, rdp, chaikin, pathLen, marching, canny, thin, traceChains, kmeans, lab2hex, hex2lab, rgb2lab, gaussBlur, rng, version: '1.1.0', smoothChain };
G.MVEngine = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
