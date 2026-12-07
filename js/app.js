/* MAT VECTOR — app.js: interfaz, estado, proyectos, lienzo, plotter y exportación */
(() => {
'use strict';
const E = MVEngine, SC = MVSchema, X = MVExport, TI = MVTest, CAT = MVCatalog;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const deb = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const dec = st => st >= 1 ? 0 : st >= .1 ? 1 : st >= .01 ? 2 : 3;
const fmtN = n => Math.round(n).toLocaleString('es-ES');
const clone = o => JSON.parse(JSON.stringify(o));
const DOCW = 1000, VERSION = '1.4.0';
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'; document.body.append(probe);
const cssMemo = new Map(); let cssTheme = '';
const css = v => { const t = (document.documentElement.getAttribute('data-theme') || '') + matchMedia('(prefers-color-scheme: dark)').matches; if (t !== cssTheme) { cssMemo.clear(); cssTheme = t; } if (!cssMemo.has(v)) { probe.style.color = `var(${v})`; cssMemo.set(v, getComputedStyle(probe).color || '#888'); } return cssMemo.get(v); };
const tick = () => new Promise(r => setTimeout(r, 0));

function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms || 2400); }
let busyN = 0; function busy(d) { busyN = Math.max(0, busyN + d); $('#busy').hidden = !busyN; }

/* ---------------- almacenamiento local (IndexedDB) ---------------- */
const DB = {
  p: null,
  open() {
    return this.p || (this.p = new Promise(res => {
      try {
        const r = indexedDB.open('matvector', 1);
        r.onupgradeneeded = () => { const d = r.result; for (const s of ['projects', 'blobs', 'presets', 'palettes', 'kv']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
      } catch (e) { res(null); }
    }));
  },
  async req(store, mode, fn) {
    const d = await this.open(); if (!d) return null;
    return new Promise(res => { try { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q && 'result' in q ? q.result : null); t.onerror = t.onabort = () => res(null); } catch (e) { res(null); } });
  },
  get(s, k) { return this.req(s, 'readonly', st => st.get(k)); },
  put(s, k, v) { return this.req(s, 'readwrite', st => st.put(v, k)); },
  del(s, k) { return this.req(s, 'readwrite', st => st.delete(k)); },
  clear(s) { return this.req(s, 'readwrite', st => st.clear()); },
  async all(s) {
    const d = await this.open(); if (!d) return [];
    return new Promise(res => { try { const out = [], c = d.transaction(s, 'readonly').objectStore(s).openCursor(); c.onsuccess = () => { const r = c.result; if (r) { out.push(r.value); r.continue(); } else res(out); }; c.onerror = () => res([]); } catch (e) { res([]); } });
  }
};
const LS = { get(k, d) { try { const v = localStorage.getItem('mv.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('mv.' + k, JSON.stringify(v)); } catch (e) { } } };

/* ---------------- estado ---------------- */
const S = {
  view: 'home', p: null, master: null, img: null, docH: 750, geom: new Map(), cache: new Map(), prepCache: new Map(), geoC: null,
  active: null, tool: 'pan', vts: { doc: null, plot: null, edit: null }, split: false, splitX: .5, before: false,
  hist: [], fut: [], histL: [], futL: [], editing: false, sel: [], drawing: null, editMode: null, plot: null, sim: null,
  panes: { studio: 'tech', layers: 'layers', plotter: 'paper', lib: 'lproj' }, sheet: 'mid', adv: false, snapA: null,
  masks: new Map(), brush: { size: 40, mode: 0, }, userPresets: [], palettes: [], settings: LS.get('settings', { theme: 'auto', res: 900, resFinal: 1800 })
};
function newProject(name) {
  return { id: uid(), name: name || 'Proyecto', created: Date.now(), updated: Date.now(), version: 1,
    prep: { rot: 0, angle: 0, flip: false, persp: null, crop: [0, 0, 1, 1], exposure: 0, brightness: 0, contrast: 0, gamma: 1, black: 0, white: 1, mid: 1, shadows: 0, mids: 0, highs: 0, denoise: 0, sharpen: 0, bg: 'none', bgTol: .12, res: S.settings.res || 900, resFinal: S.settings.resFinal || 1800 },
    layers: [], view: { showImg: 0 },
    paper: { fmt: 'A4', orient: 'auto', w: 210, h: 297, margin: 12, scale: 1, fillMode: 'tonal', outline: true, overlap: .85, minSep: .2, hatchAngle: 45, dedupe: true, join: .15, optimize: true, order: 'color', minPath: 0, vDraw: 40, vTravel: 120, penTime: .25, showTravel: false, showHeat: false } };
}
function newLayer(tech, extra) {
  const L = { id: uid(), name: SC.TECH[tech].l, tech, params: SC.defaults(tech), post: SC.postDefaults(), color: '#111111', pen: .3, visible: true, locked: false, mask: null, frozen: null, src: null, fv: 0 };
  if (tech === 'lineal') Object.assign(L.post, { suavizar: 1, unir: 1.5, minimo: 4 });
  return Object.assign(L, extra || {});
}
function layerFromPreset(l) { return newLayer(l.tech, { name: l.name || SC.TECH[l.tech].l, params: Object.assign(SC.defaults(l.tech), clone(l.params || {})), post: Object.assign(SC.postDefaults(), clone(l.post || {})), color: l.color || '#111111', pen: l.pen || .3 }); }
const layerById = id => S.p && S.p.layers.find(l => l.id === id);
const active = () => layerById(S.active) || (S.p && S.p.layers[S.p.layers.length - 1]) || null;

/* ---------------- worker ---------------- */
class Pool {
  constructor() {
    this.w = null; this.key = null; this.seq = 0; this.cbs = new Map(); this.local = null;
    try { this.w = new Worker('js/worker.js'); this.w.onmessage = e => this.msg(e.data); this.w.onerror = e => { if (e.preventDefault) e.preventDefault(); this.fail(); }; } catch (e) { this.w = null; }
  }
  fail() { this.w = null; const c = [...this.cbs.values()]; this.cbs.clear(); c.forEach(x => x.fallback()); }
  msg(m) {
    if (m.type === 'image-ok') return;
    const c = this.cbs.get(m.id); if (!c) return;
    if (m.type === 'result') c.onResult(m);
    else if (m.type === 'done') { this.cbs.delete(m.id); c.resolve(); }
    else if (m.type === 'plot') { this.cbs.delete(m.id); c.resolve(m.plot); }
    else if (m.type === 'need-image') { this.key = null; c.retry(); }
    else if (m.type === 'error') { this.cbs.delete(m.id); console.error(m.message); c.reject(new Error(m.message.split('\n')[0])); }
  }
  sendImage(img) { if (this.key === img.key) return; const buf = img.rgba.slice().buffer; this.w.postMessage({ type: 'image', key: img.key, w: img.w, h: img.h, docW: DOCW, rgba: buf }, [buf]); this.key = img.key; }
  async runLocal(img, jobs, onResult) {
    if (!this.local || this.local.key !== img.key) this.local = { key: img.key, I: new E.Img(img.w, img.h, img.rgba, DOCW) };
    for (const j of jobs) { await tick(); const r = E.run(this.local.I, j); onResult({ layerId: j.layerId, hash: j.hash, groups: r.groups, meta: r.meta }); }
  }
  run(img, jobs, onResult) {
    if (!this.w) return this.runLocal(img, jobs, onResult);
    return new Promise((resolve, reject) => {
      const id = ++this.seq, go = () => { this.sendImage(img); this.w.postMessage({ type: 'run', id, key: img.key, jobs }); };
      this.cbs.set(id, { onResult, resolve, reject, retry: go, fallback: () => this.runLocal(img, jobs, onResult).then(resolve, reject) });
      go();
    });
  }
  plot(job) {
    if (!this.w) return Promise.resolve(E.plotPrepare(job));
    return new Promise((resolve, reject) => { const id = ++this.seq; this.cbs.set(id, { resolve, reject, fallback: () => resolve(E.plotPrepare(job)) }); this.w.postMessage({ type: 'plot', id, job }); });
  }
}
const WK = new Pool(); let WK2 = null;

/* ---------------- imagen: lectura y preparación no destructiva ---------------- */
async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { }
  try { return await createImageBitmap(blob); } catch (e) { }
  return await new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Formato de imagen no compatible en este navegador')); im.src = u; });
}
async function loadSVG(file) {
  const txt = await file.text(), doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), sv = doc.documentElement;
  if (!sv || sv.nodeName.toLowerCase() !== 'svg') throw new Error('SVG no válido');
  let vb = (sv.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  let w = parseFloat(sv.getAttribute('width')) || (vb.length === 4 ? vb[2] : 1000), h = parseFloat(sv.getAttribute('height')) || (vb.length === 4 ? vb[3] : 1000);
  const f = 2000 / Math.max(w, h); sv.setAttribute('width', Math.round(w * f)); sv.setAttribute('height', Math.round(h * f));
  if (vb.length !== 4) sv.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const blob = new Blob([new XMLSerializer().serializeToString(sv)], { type: 'image/svg+xml' });
  return await new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('No se pudo rasterizar el SVG')); im.src = u; });
}
function toMaster(src) {
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height, f = Math.min(1, 2400 / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * f)); c.height = Math.max(1, Math.round(h0 * f));
  const x = c.getContext('2d'); x.drawImage(src, 0, 0, c.width, c.height); return c;
}
const canvasBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
function hasAlpha(c) { const x = c.getContext('2d'), d = x.getImageData(0, 0, Math.min(c.width, 64), Math.min(c.height, 64)).data; for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true; return false; }

function rotCanvas(m, f, q) {
  const w = m.width * f, h = m.height * f, a = (q.rot * 90 + q.angle) * Math.PI / 180, c0 = Math.abs(Math.cos(a)), s0 = Math.abs(Math.sin(a));
  const W = Math.max(1, Math.round(w * c0 + h * s0)), H = Math.max(1, Math.round(w * s0 + h * c0));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.translate(W / 2, H / 2); x.rotate(a); x.scale(q.flip ? -1 : 1, 1); x.imageSmoothingQuality = 'high'; x.drawImage(m, -w / 2, -h / 2, w, h); return c;
}
function solve8(A, b) {
  const n = 8, M = A.map((r, i) => r.concat([b[i]]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}
function homog(src4, dst4) { const A = [], b = []; for (let i = 0; i < 4; i++) { const [x, y] = src4[i], [u, v] = dst4[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); } return solve8(A, b).concat([1]); }
function warpCanvas(src, quad) {
  const W = src.width, H = src.height, q = quad.map(([u, v]) => [u * W, v * H]), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const ow = Math.max(8, Math.round((d(q[0], q[1]) + d(q[3], q[2])) / 2)), oh = Math.max(8, Math.round((d(q[0], q[3]) + d(q[1], q[2])) / 2));
  const Hm = homog([[0, 0], [ow, 0], [ow, oh], [0, oh]], q);
  const sd = src.getContext('2d').getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = ow; c.height = oh;
  const x = c.getContext('2d'), out = x.createImageData(ow, oh), od = out.data;
  for (let v = 0; v < oh; v++) for (let u = 0; u < ow; u++) {
    const z = Hm[6] * u + Hm[7] * v + 1, sx = (Hm[0] * u + Hm[1] * v + Hm[2]) / z, sy = (Hm[3] * u + Hm[4] * v + Hm[5]) / z, o = 4 * (v * ow + u);
    if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) { od[o] = od[o + 1] = od[o + 2] = 255; od[o + 3] = 255; continue; }
    const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
    for (let ch = 0; ch < 4; ch++) {
      const a = sd[4 * (y0 * W + x0) + ch], b = sd[4 * (y0 * W + x1) + ch], cc = sd[4 * (y1 * W + x0) + ch], dd = sd[4 * (y1 * W + x1) + ch];
      od[o + ch] = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy;
    }
  }
  x.putImageData(out, 0, 0); return c;
}
function geomCanvas(res) {
  const q = S.p.prep, m = S.master, cf = Math.max(q.crop[2] - q.crop[0], q.crop[3] - q.crop[1]) || 1;
  const f = Math.min(1, (res / cf) / Math.max(m.width, m.height)), key = JSON.stringify([q.rot, q.angle, q.flip, q.persp, Math.round(f * 1000)]);
  if (S.geoC && S.geoC.key === key) return S.geoC;
  const rot = rotCanvas(m, f, q), warp = q.persp && !isIdentQuad(q.persp) ? warpCanvas(rot, q.persp) : rot;
  return (S.geoC = { key, rot, warp });
}
const isIdentQuad = p => !p || p.every((c, i) => Math.abs(c[0] - [0, 1, 1, 0][i]) < 1e-4 && Math.abs(c[1] - [0, 0, 1, 1][i]) < 1e-4);
function curveLUT(q) {
  const ys = [0, .25 + q.shadows * .2, .5 + q.mids * .2, .75 + q.highs * .2, 1], lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 255 * 4, k = Math.min(3, Math.floor(x)), t = x - k, p0 = ys[Math.max(0, k - 1)], p1 = ys[k], p2 = ys[k + 1], p3 = ys[Math.min(4, k + 2)];
    lut[i] = clamp(.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t), 0, 1);
  }
  return lut;
}
function tonalLUT(q) {
  const cl = curveLUT(q), lut = new Uint8ClampedArray(256), cf = Math.tan((clamp(q.contrast, -.99, .99) + 1) * Math.PI / 4);
  for (let i = 0; i < 256; i++) {
    let v = i / 255 * Math.pow(2, q.exposure); v += q.brightness * .3; v = (v - .5) * cf + .5;
    v = clamp((v - q.black) / Math.max(.01, q.white - q.black), 0, 1); v = Math.pow(v, 1 / q.mid);
    v = cl[clamp(Math.round(v * 255), 0, 255)]; v = Math.pow(clamp(v, 0, 1), 1 / q.gamma);
    lut[i] = Math.round(v * 255);
  }
  return lut;
}
function removeBg(d, w, h, q) {
  const n = w * h, tol = q.bgTol, vis = new Uint8Array(n), st = [];
  let ref = [255, 255, 255];
  if (q.bg === 'borde') { let r = 0, g = 0, b = 0, c = 0; const add = i => { r += d[4 * i]; g += d[4 * i + 1]; b += d[4 * i + 2]; c++; }; for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); } for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); } ref = [r / c, g / c, b / c]; }
  const ok = i => { const R = d[4 * i], G = d[4 * i + 1], B = d[4 * i + 2]; if (q.bg === 'claro') return (R + G + B) / 765 > 1 - tol * 2; if (q.bg === 'oscuro') return (R + G + B) / 765 < tol * 2; return Math.hypot(R - ref[0], G - ref[1], B - ref[2]) / 441 < tol; };
  const push = i => { if (!vis[i] && ok(i)) { vis[i] = 1; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = 255; d[4 * i + 3] = 0; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w); }
}
function tonal(d, w, h, q) {
  const lut = tonalLUT(q), n = w * h;
  for (let i = 0; i < n * 4; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
  if (q.denoise > 0 || q.sharpen > 0) {
    for (let c = 0; c < 3; c++) {
      let f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = d[4 * i + c];
      if (q.denoise > 0) f = E.gaussBlur(f, w, h, q.denoise);
      if (q.sharpen > 0) { const b = E.gaussBlur(f, w, h, 1.6); for (let i = 0; i < n; i++) f[i] = f[i] + q.sharpen * (f[i] - b[i]); }
      for (let i = 0; i < n; i++) d[4 * i + c] = f[i];
    }
  }
  if (q.bg !== 'none') removeBg(d, w, h, q);
}
function getPrep(final) {
  const q = S.p.prep, res = final ? q.resFinal : q.res, g = geomCanvas(res), W = g.warp.width, H = g.warp.height;
  const [x0, y0, x1, y1] = q.crop, sx = Math.round(x0 * W), sy = Math.round(y0 * H), sw = Math.max(8, Math.round((x1 - x0) * W)), sh = Math.max(8, Math.round((y1 - y0) * H));
  const sc = Math.min(1, res / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * sc)), h = Math.max(8, Math.round(sh * sc));
  const key = g.key + '|' + JSON.stringify([q.crop, w, h, q.exposure, q.brightness, q.contrast, q.gamma, q.black, q.white, q.mid, q.shadows, q.mids, q.highs, q.denoise, q.sharpen, q.bg, q.bgTol]);
  const slot = final ? 'final' : 'prev', hit = S.prepCache.get(slot);
  if (hit && hit.key === key) return hit;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(g.warp, sx, sy, sw, sh, 0, 0, w, h);
  const id = x.getImageData(0, 0, w, h); tonal(id.data, w, h, q); x.putImageData(id, 0, 0);
  const r = { key, w, h, rgba: id.data, canvas: c }; S.prepCache.set(slot, r); return r;
}

/* ---------------- máscaras ---------------- */
function b64enc(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function maskData(L) {
  if (!L.mask) return null; let c = S.masks.get(L.id);
  if (!c || c.src !== L.mask.b64) { c = { src: L.mask.b64, data: b64dec(L.mask.b64), ov: null }; S.masks.set(L.id, c); }
  return c;
}
function ensureMask(L) {
  if (L.mask) return maskData(L);
  const f = 384 / Math.max(DOCW, S.docH), w = Math.max(16, Math.round(DOCW * f)), h = Math.max(16, Math.round(S.docH * f)), data = new Uint8Array(w * h).fill(255);
  L.mask = { w, h, b64: b64enc(data), invert: false, v: 1 }; return maskData(L);
}
function maskOverlay(L) {
  const m = maskData(L); if (!m) return null;
  if (!m.ov) { const c = document.createElement('canvas'); c.width = L.mask.w; c.height = L.mask.h; m.ov = c; m.ovd = c.getContext('2d').createImageData(L.mask.w, L.mask.h); paintOverlay(L, m, 0, 0, L.mask.w, L.mask.h); }
  return m.ov;
}
function paintOverlay(L, m, x0, y0, x1, y1) {
  const { w } = L.mask, od = m.ovd.data, inv = L.mask.invert;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * w + x, v = inv ? 255 - m.data[i] : m.data[i], o = 4 * i; od[o] = 15; od[o + 1] = 5; od[o + 2] = 160; od[o + 3] = v < 128 ? 120 : 0; }
  m.ov.getContext('2d').putImageData(m.ovd, 0, 0, x0, y0, x1 - x0, y1 - y0);
}
function dab(L, dx, dy) {
  const m = ensureMask(L); maskOverlay(L);
  const { w, h } = L.mask, sx = w / DOCW, r = S.brush.size / 2 * sx, cx = dx * sx, cy = dy * sx, val = S.brush.mode ? 0 : 255, store = L.mask.invert ? 255 - val : val;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w, Math.ceil(cx + r + 1)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h, Math.ceil(cy + r + 1));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) m.data[y * w + x] = store;
  if (x1 > x0 && y1 > y0) paintOverlay(L, m, x0, y0, x1, y1);
}
function commitMask(L) { const m = maskData(L); L.mask.b64 = b64enc(m.data); m.src = L.mask.b64; L.mask.v = (L.mask.v || 0) + 1; schedule(); markDirty(); }

/* ---------------- procesamiento ---------------- */
function layerHash(L, key) { return key + '|' + JSON.stringify([L.tech, L.params, L.post, L.mask ? [L.mask.v, L.mask.invert, L.mask.b64.length] : 0, L.fv || 0]); }
function makeJob(L, hash) {
  const m = L.mask ? maskData(L) : null;
  return { layerId: L.id, hash, tech: L.tech, params: L.params, post: L.post, mask: m ? { w: L.mask.w, h: L.mask.h, data: m.data, invert: L.mask.invert } : null, groups: L.tech === 'manual' ? L.frozen : undefined };
}
function buildP2D(entry) {
  for (const g of entry.groups) {
    if (g.strokes && g.strokes.length) { const p = new Path2D(); for (const s of g.strokes) { p.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) p.lineTo(s[i], s[i + 1]); } g.ps = p; }
    if (g.fills && g.fills.length) { const p = new Path2D(); for (const f of g.fills) for (const r of f) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); } g.pf = p; }
  }
  return entry;
}
function cachePut(h, e) {
  S.cache.delete(h); S.cache.set(h, e);
  // presupuesto de memoria: ~6 M de puntos en caché (importante en iPhone)
  const live = new Set([...S.geom.values()]); let tot = 0; for (const v of S.cache.values()) tot += (v.meta && v.meta.points) || 0;
  for (const [k, v] of S.cache) { if (S.cache.size <= 4 || (tot <= 6e6 && S.cache.size <= 40)) break; if (live.has(v)) continue; S.cache.delete(k); tot -= (v.meta && v.meta.points) || 0; }
}
let procT, inflight = false, again = false;
function schedule(ms) { clearTimeout(procT); procT = setTimeout(process, ms == null ? 90 : ms); }
async function process() {
  if (!S.p || !S.master) return;
  if (inflight) { again = true; return; }
  inflight = true; busy(1);
  try {
    const img = getPrep(false); S.img = img; const nd = DOCW * img.h / img.w;
    if (Math.abs(nd - S.docH) > .01) { S.docH = nd; fitView(); }
    const jobs = [];
    for (const L of S.p.layers) {
      if (!L.visible) continue;
      const h = layerHash(L, img.key), cur = S.geom.get(L.id); if (cur && cur.hash === h) continue;
      const c = S.cache.get(h); if (c) { S.geom.set(L.id, c); continue; }
      jobs.push(makeJob(L, h));
    }
    draw();
    if (jobs.length) await WK.run(img, jobs, r => {
      const e = buildP2D({ hash: r.hash, groups: r.groups, meta: r.meta }); cachePut(r.hash, e);
      const L = layerById(r.layerId); if (L && layerHash(L, img.key) === r.hash) S.geom.set(L.id, e);
      draw(); onLayerResult(L);
    });
  } catch (e) { console.error(e); toast('Error de procesamiento: ' + e.message); }
  finally {
    inflight = false; busy(-1);
    if (again) { again = false; process(); } else { draw(); updInfo(); if (S.p) saveSoon(); if (S.view === 'plotter') schedulePlot(); if (S.view === 'layers') renderLayers(); }
  }
}
function onLayerResult(L) {
  if (!L || L.id !== S.active) return;
  const el = $('#metaLine'); const g = S.geom.get(L.id); if (el && g) el.textContent = metaText(g.meta);
  if (S.view === 'studio' && S.panes.studio === 'tech' && (L.tech === 'color' || L.tech === 'grises' || (L.tech === 'manchas' && L.params.fuente === 'color'))) renderSpecial(L);
}
const metaText = m => m ? `${fmtN(m.paths)} trazados · ${m.fills ? fmtN(m.fills) + ' superficies · ' : ''}${fmtN(m.points)} puntos · ${m.ms} ms${m.truncated ? ' · recortado' : ''}` : '';
async function computeFinal(layers, onProg) {
  const img = getPrep(true), out = new Map(), jobs = [];
  for (const L of layers) { const h = layerHash(L, img.key), c = S.cache.get(h); if (c) out.set(L.id, c); else jobs.push(makeJob(L, h)); }
  let n = 0;
  if (jobs.length) await WK.run(img, jobs, r => { const e = buildP2D({ hash: r.hash, groups: r.groups, meta: r.meta }); cachePut(r.hash, e); out.set(r.layerId, e); onProg && onProg(++n / jobs.length); });
  return out;
}

/* ---------------- historial y guardado ---------------- */
function snap() { return JSON.stringify(S.p); }
function pushHistory(label) {
  if (!S.p) return; const s = snap(); if (S.hist.length && S.hist[S.hist.length - 1] === s) return;
  S.hist.push(s); S.histL.push({ l: typeof label === 'string' ? label : 'Cambio', t: Date.now() }); const lim = s.length > 1.5e6 ? 8 : 60;
  while (S.hist.length > lim) { S.hist.shift(); S.histL.shift(); } S.fut = []; S.futL = []; updUndo(); markDirty();
}
function beginEdit(label) { if (!S.editing) { pushHistory(typeof label === 'string' ? label : 'Ajuste'); S.editing = true; } }
function endEdit() { S.editing = false; }
function restore(s) { const id = S.p.id; S.p = JSON.parse(s); S.p.id = id; if (!layerById(S.active)) S.active = S.p.layers.length ? S.p.layers[S.p.layers.length - 1].id : null; S.sel = []; refreshPanels(); schedule(0); markDirty(); updUndo(); }
function undo() { if (!S.hist.length) return; S.fut.push(snap()); S.futL.push(S.histL.pop() || { l: 'Cambio', t: Date.now() }); restore(S.hist.pop()); }
function redo() { if (!S.fut.length) return; S.hist.push(snap()); S.histL.push(S.futL.pop() || { l: 'Cambio', t: Date.now() }); restore(S.fut.pop()); }
function historyDialog() {
  if (!S.p) return;
  const t = ts => new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const past = S.histL.map((h, i) => ({ h, k: i - S.hist.length })).reverse(), fut = S.futL.map((h, i) => ({ h, k: S.futL.length - i })).slice().reverse().reverse();
  const row = (lab, sub, k, cur) => `<li data-k="${k}" style="grid-template-columns:minmax(0,1fr) auto${cur ? ';box-shadow:inset 3px 0 0 var(--acc)' : ''}"><div><b>${esc(lab)}</b><small>${esc(sub)}</small></div><small>${k === 0 ? 'actual' : k < 0 ? 'deshacer ' + (-k) : 'rehacer ' + k}</small></li>`;
  dialog(`<h2>Historial</h2><p>Toca un paso para volver a ese estado. ${S.hist.length + S.fut.length ? 'Pasos guardados en esta sesión: ' + (S.hist.length + S.fut.length) + '.' : 'Aún no hay cambios en esta sesión.'}</p><ul class="list">${S.futL.map((h, i) => row('Después de: ' + h.l, t(h.t), S.futL.length - i, false)).join('')}${row('Estado actual', S.p.layers.length + ' capas', 0, true)}${past.map(({ h, k }) => row('Antes de: ' + h.l, t(h.t), k, false)).join('')}</ul><div class="btns"><button class="btn q" data-x>Cerrar</button></div>`, b => {
    $$('li[data-k]', b).forEach(li => li.onclick = () => { const k = +li.dataset.k; closeDialog(); for (let i = 0; i < Math.abs(k); i++) k < 0 ? undo() : redo(); if (k) toast(k < 0 ? 'Deshechos ' + (-k) + ' pasos' : 'Rehechos ' + k + ' pasos'); });
    $('[data-x]', b).onclick = closeDialog;
  });
}
function updUndo() { $('#bUndo').disabled = !S.hist.length; $('#bRedo').disabled = !S.fut.length; }
const saveSoon = deb(saveProject, 1200);
function markDirty() { if (S.p) saveSoon(); }
async function saveProject() {
  if (!S.p) return; S.p.updated = Date.now();
  let thumb = ''; try { thumb = renderThumb(180).toDataURL('image/jpeg', .75); } catch (e) { }
  await DB.put('projects', S.p.id, { id: S.p.id, name: S.p.name, created: S.p.created, updated: S.p.updated, thumb, layers: S.p.layers.length, json: JSON.stringify(S.p) });
}
function renderThumb(size, geomMap, layers) {
  const c = document.createElement('canvas'), f = size / Math.max(DOCW, S.docH); c.width = Math.round(DOCW * f); c.height = Math.round(S.docH * f);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.setTransform(f, 0, 0, f, 0, 0);
  drawLayerSet(x, (layers || S.p.layers).filter(l => l.visible).map(l => ({ L: l, g: (geomMap || S.geom).get(l.id) })), 1 / f * .9, f);
  return c;
}

/* ---------------- proyectos ---------------- */
async function importFile(file) {
  if (!file) return;
  if (/\.(matvector|json)$/i.test(file.name)) return importProject(file);
  busy(1);
  try {
    const src = (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) ? await loadSVG(file) : await decode(file);
    const p = newProject(file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Proyecto');
    p.layers = [layerFromPreset(SC.PRESETS[0].layers[0])];
    await openNew(p, toMaster(src), file.size < 60e6 ? file : null);
  } catch (e) { console.error(e); toast(/heic|heif/i.test(file.name) ? 'HEIC no compatible aquí. En iPhone usa Galería: se convierte a JPEG automáticamente.' : (e.message || 'No se pudo abrir la imagen'), 4200); }
  finally { busy(-1); }
}
async function openNew(p, master, orig) {
  S.p = p; S.master = master; resetSession(); S.active = p.layers.length ? p.layers[p.layers.length - 1].id : null;
  const mb = await canvasBlob(master, hasAlpha(master) ? 'image/png' : 'image/jpeg', .93);
  await DB.put('blobs', p.id, { master: mb, orig: orig || null });
  await saveProject(); setView('studio'); fitView(true); schedule(0);
}
function resetSession() { S.hist = []; S.fut = []; S.histL = []; S.futL = []; S.geom.clear(); S.cache.clear(); S.prepCache.clear(); S.geoC = null; S.masks.clear(); S.sel = []; S.plot = null; stopSim(); S.snapA = null; S.editMode = null; S.split = false; updUndo(); $('#pname').value = S.p.name; }
async function openProject(id) {
  busy(1);
  try {
    const rec = await DB.get('projects', id), b = await DB.get('blobs', id);
    if (!rec || !b) { toast('Proyecto no disponible'); return; }
    S.master = toMaster(await decode(b.master)); S.p = JSON.parse(rec.json); resetSession();
    S.active = S.p.layers.length ? S.p.layers[S.p.layers.length - 1].id : null;
    const img = getPrep(false); S.docH = DOCW * img.h / img.w;
    setView('studio'); fitView(true); schedule(0);
  } catch (e) { console.error(e); toast('No se pudo abrir el proyecto'); } finally { busy(-1); }
}
async function importProject(file) {
  try {
    const j = JSON.parse(await file.text()); if (j.format !== 'matvector.project') throw new Error('Formato no reconocido');
    const blob = await (await fetch(j.image)).blob(); const src = await decode(blob);
    const p = j.project; p.id = uid(); p.name = (p.name || 'Proyecto') + ' (importado)';
    await openNew(p, toMaster(src), null); toast('Proyecto importado');
  } catch (e) { toast('No se pudo importar: ' + e.message); }
}
async function openTest(id) {
  busy(1); await tick();
  try {
    const c = TI.render(id, 1500), p = newProject(TI.SCENES[id].name + ' · prueba');
    const pre = { retrato: 'p36', gato: 'p35', hoja: 'p27', edificio: 'p28', paisaje: 'p37', ilustracion: 'p12' }[id];
    p.layers = SC.PRESETS.find(x => x.id === pre).layers.map(layerFromPreset);
    await openNew(p, c, null);
  } finally { busy(-1); }
}
async function projectFile() {
  const b = await DB.get('blobs', S.p.id), r = new FileReader();
  const data = await new Promise(res => { r.onload = () => res(r.result); r.readAsDataURL(b.master); });
  return new Blob([JSON.stringify({ format: 'matvector.project', version: 1, app: 'MAT VECTOR ' + VERSION, saved: new Date().toISOString(), project: S.p, image: data })], { type: 'application/json' });
}

/* ---------------- lienzo ---------------- */
const cv = $('#cv'), cx = cv.getContext('2d'); let DPR = 1, CW = 0, CH = 0;
function resize() { const r = $('#stage').getBoundingClientRect(); DPR = Math.min(3, window.devicePixelRatio || 1); CW = r.width; CH = r.height; cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR); if (S.sim) S.sim.reset = true; draw(); }
new ResizeObserver(resize).observe($('#stage'));
const WIDE = matchMedia('(min-width: 900px)');
function sheetPx() { return $('#sheet').hidden || WIDE.matches ? 0 : $('#sheet').getBoundingClientRect().height; }
function sheetW() { return !$('#sheet').hidden && WIDE.matches ? $('#sheet').getBoundingClientRect().width : 0; }
function fitRect(w, h) { const top = 46, bot = sheetPx() + 8, side = sheetW(), aw = CW - side - 24, ah = Math.max(80, CH - top - bot - 8), z = Math.min(aw / w, ah / h); return { z, x: (CW - side - w * z) / 2, y: top + (ah - h * z) / 2 + 4 }; }
WIDE.addEventListener('change', () => setTimeout(() => fitView(), 50));
function fitView(force) {
  if (!S.p) return;
  if (S.editMode) { const s = editSrc(); S.vts.edit = fitRect(DOCW, DOCW * s.height / s.width); }
  else if (S.view === 'plotter') { const d = paperDims(); S.vts.plot = fitRect(d.w, d.h); }
  else S.vts.doc = fitRect(DOCW, S.docH);
  draw();
}
const VT = () => S.editMode ? (S.vts.edit || (S.vts.edit = { z: 1, x: 0, y: 0 })) : S.view === 'plotter' ? (S.vts.plot || (fitView(), S.vts.plot)) : (S.vts.doc || (S.vts.doc = fitRect(DOCW, S.docH)));
function penUnits(pen) { return pen / mapping().k; }
/* estilo de la herramienta física de la capa (textura, transparencia, mezcla) */
function toolType(L) { const m = L && L.tool && CAT.byId(L.tool.id); return m ? m.type : (L && L.ttype) || 'fineliner'; }
function styleOf(L) { if (S.settings.texture === false) return null; const t = toolType(L), d = CAT.TYPES[t]; return d ? { type: t, alpha: d.alpha, blend: d.blend, grain: d.grain } : null; }
function toolLabel(L) { if (L.tool) { const m = CAT.byId(L.tool.id); if (m) return m.brand + ' ' + m.model + (L.tool.n ? ' · ' + L.tool.n : ''); } return (CAT.TYPES[toolType(L)] || {}).l || ''; }
function styleForColor(hex) {
  hex = (hex || '').toLowerCase();
  for (const L of S.p.layers) { if (!L.visible) continue; if ((L.color || '').toLowerCase() === hex) return styleOf(L); const m = L.tool && CAT.byId(L.tool.id); if (m && m.colors.some(c => c.h === hex)) return styleOf(L); }
  return styleOf(null);
}
function nameForColor(hex) {
  hex = (hex || '').toLowerCase();
  for (const L of S.p.layers) { const m = L.tool && CAT.byId(L.tool.id); if (m) { const c = m.colors.find(c => c.h === hex); if (c) return m.brand + ' ' + m.model + ' · ' + c.n; } }
  const g = CAT.colorName(hex); return g ? g.model.brand + ' ' + g.model.model + ' · ' + g.color.n : '';
}
function drawLayerSet(c, set, minW, z) {
  c.lineCap = 'round'; c.lineJoin = 'round'; const k = mapping().k;
  for (const { L, g } of set) {
    if (!g) continue; const st = styleOf(L);
    c.globalAlpha = st ? st.alpha : 1; c.globalCompositeOperation = st ? st.blend : 'source-over';
    for (const gr of g.groups) {
      if (gr.pf) { c.fillStyle = X.inkPaint(c, gr.fillColor || gr.color || L.color, st, k); c.fill(gr.pf, 'evenodd'); }
      if (gr.ps) { c.strokeStyle = X.inkPaint(c, gr.color || L.color, st, k); c.lineWidth = Math.max(penUnits(L.pen), minW); c.stroke(gr.ps); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
let rafId = 0; function draw() { if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; drawNow(); }); }
function drawNow() {
  const c = cx; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = css('--stage'); c.fillRect(0, 0, cv.width, cv.height);
  if (!S.p || !S.img || S.view === 'home' || S.view === 'lib') return;
  if (S.editMode) return drawEdit();
  if (S.view === 'plotter') return drawPlot();
  const { z, x, y } = VT(), D = DPR, H = S.docH;
  c.setTransform(D * z, 0, 0, D * z, D * x, D * y);
  c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(2 / z, 3 / z, DOCW, H);
  c.fillStyle = '#fff'; c.fillRect(0, 0, DOCW, H);
  const set = S.p.layers.filter(l => l.visible).map(L => ({ L, g: S.geom.get(L.id) })), minW = .75 / z;
  if (S.before) { c.drawImage(S.img.canvas, 0, 0, DOCW, H); }
  else {
    if (S.p.view.showImg > 0) { c.globalAlpha = S.p.view.showImg; c.drawImage(S.img.canvas, 0, 0, DOCW, H); c.globalAlpha = 1; }
    if (S.split) {
      const sx = clamp((S.splitX * CW - x) / z, 0, DOCW);
      c.save(); c.beginPath(); c.rect(0, 0, sx, H); c.clip(); c.fillStyle = '#fff'; c.fillRect(0, 0, DOCW, H);
      if (S.snapA) drawLayerSet(c, S.snapA, minW); else c.drawImage(S.img.canvas, 0, 0, DOCW, H); c.restore();
      c.save(); c.beginPath(); c.rect(sx, 0, DOCW - sx, H); c.clip(); drawLayerSet(c, set, minW); c.restore();
    } else drawLayerSet(c, set, minW);
  }
  const A = active();
  if (A && S.view === 'studio' && (S.tool === 'mask' || S.panes.studio === 'mask') && A.mask) { const ov = maskOverlay(A); if (ov) { c.imageSmoothingEnabled = false; c.drawImage(ov, 0, 0, DOCW, H); c.imageSmoothingEnabled = true; } }
  if (S.sel.length) {
    c.strokeStyle = '#0F05A0'; c.fillStyle = 'rgba(15,5,160,.22)'; c.lineWidth = 2 / z;
    for (const s of S.sel) { const g = S.geom.get(s.lid); if (!g) continue; const gr = g.groups[s.gi]; if (!gr) continue; const p = new Path2D(); if (s.k === 's') { const q = gr.strokes[s.i]; p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); c.stroke(p); } else { for (const r of gr.fills[s.i]) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); } c.fill(p, 'evenodd'); c.stroke(p); } }
  }
  if (S.drawing && S.drawing.length > 2) { c.strokeStyle = A ? A.color : '#000'; c.lineWidth = Math.max(penUnits(A ? A.pen : .3), minW); c.beginPath(); c.moveTo(S.drawing[0], S.drawing[1]); for (let i = 2; i < S.drawing.length; i += 2) c.lineTo(S.drawing[i], S.drawing[i + 1]); c.stroke(); }
  c.setTransform(D, 0, 0, D, 0, 0);
  if (S.split && !S.before) { const sx = S.splitX * CW; c.fillStyle = '#0F05A0'; c.fillRect(sx - 1, 0, 2, CH); c.fillRect(sx - 14, CH / 2 - 14, 28, 28); c.fillStyle = '#fff'; c.font = '600 11px Helvetica Neue,Helvetica,Arial'; c.textAlign = 'center'; c.fillText('A│B', sx, CH / 2 + 4); c.textAlign = 'left'; c.fillStyle = css('--ink'); c.fillText(S.snapA ? 'A · instantánea' : 'A · original', 12, 44); c.textAlign = 'right'; c.fillText('B · actual', CW - 12, 44); c.textAlign = 'left'; }
  if (S.tool === 'mask' && S.view === 'studio' && hoverPt) { c.strokeStyle = '#0F05A0'; c.lineWidth = 1; c.beginPath(); c.arc(hoverPt[0], hoverPt[1], S.brush.size / 2 * z, 0, Math.PI * 2); c.stroke(); }
}
function editSrc() { const g = geomCanvas(S.p.prep.res); return S.editMode === 'crop' ? g.warp : g.rot; }
function drawEdit() {
  const c = cx, src = editSrc(), EH = DOCW * src.height / src.width, { z, x, y } = VT(), D = DPR, q = S.p.prep;
  c.setTransform(D * z, 0, 0, D * z, D * x, D * y); c.drawImage(src, 0, 0, DOCW, EH);
  c.setTransform(D, 0, 0, D, 0, 0); const P = (u, v) => [x + u * DOCW * z, y + v * EH * z];
  if (S.editMode === 'crop') {
    const [a, b] = P(q.crop[0], q.crop[1]), [e, f] = P(q.crop[2], q.crop[3]), [o0, o1] = P(0, 0), [o2, o3] = P(1, 1);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.rect(o0, o1, o2 - o0, o3 - o1); c.rect(a, b, e - a, f - b); c.fill('evenodd');
    c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(a + .5, b + .5, e - a, f - b);
    c.strokeStyle = 'rgba(255,255,255,.5)'; for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(a + (e - a) * i / 3, b); c.lineTo(a + (e - a) * i / 3, f); c.moveTo(a, b + (f - b) * i / 3); c.lineTo(e, b + (f - b) * i / 3); c.stroke(); }
    c.fillStyle = '#0F05A0'; for (const [hx, hy] of cropHandles()) c.fillRect(hx - 7, hy - 7, 14, 14);
  } else {
    const pts = (q.persp || [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([u, v]) => P(u, v));
    c.strokeStyle = '#0F05A0'; c.lineWidth = 1.5; c.beginPath(); pts.forEach(([u, v], i) => i ? c.lineTo(u, v) : c.moveTo(u, v)); c.closePath(); c.stroke();
    c.fillStyle = '#fff'; for (const [u, v] of pts) { c.beginPath(); c.arc(u, v, 10, 0, Math.PI * 2); c.fill(); c.stroke(); }
  }
}
function cropHandles() { const s = editSrc(), EH = DOCW * s.height / s.width, { z, x, y } = VT(), q = S.p.prep.crop, X = u => x + u * DOCW * z, Y = v => y + v * EH * z, mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2; return [[X(q[0]), Y(q[1]), 'tl'], [X(q[2]), Y(q[1]), 'tr'], [X(q[2]), Y(q[3]), 'br'], [X(q[0]), Y(q[3]), 'bl'], [X(mx), Y(q[1]), 't'], [X(q[2]), Y(my), 'r'], [X(mx), Y(q[3]), 'b'], [X(q[0]), Y(my), 'l']]; }
let hoverPt = null;

/* ---------------- gestos ---------------- */
const PT = new Map(); let gest = null, act = null, lastTap = { t: 0, x: 0, y: 0 };
const toDoc = (px, py) => { const { z, x, y } = VT(); return [(px - x) / z, (py - y) / z]; };
cv.addEventListener('pointerdown', e => {
  if (!S.p) return; cv.setPointerCapture(e.pointerId); PT.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (PT.size === 2) { cancelAct(); const [a, b] = [...PT.values()], v = VT(); gest = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v0: { ...v } }; return; }
  if (PT.size > 2) return;
  startAct(e.offsetX, e.offsetY, e);
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' || e.pointerType === 'pen') { hoverPt = [e.offsetX, e.offsetY]; if (S.tool === 'mask') draw(); }
  if (!PT.has(e.pointerId)) return; PT.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (gest && PT.size >= 2) {
    const [a, b] = [...PT.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v = VT(), z = clamp(gest.v0.z * d / gest.d0, .02, 400);
    v.z = z; v.x = m[0] - (gest.m0[0] - gest.v0.x) * z / gest.v0.z; v.y = m[1] - (gest.m0[1] - gest.v0.y) * z / gest.v0.z; if (S.sim) S.sim.reset = true; draw(); return;
  }
  moveAct(e.offsetX, e.offsetY);
});
const up = e => { if (!PT.has(e.pointerId)) return; PT.delete(e.pointerId); if (gest) { if (PT.size < 2) gest = null; return; } endAct(e.offsetX, e.offsetY); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { hoverPt = null; if (S.tool === 'mask') draw(); });
cv.addEventListener('wheel', e => { if (!S.p) return; e.preventDefault(); const v = VT(), f = Math.exp(-e.deltaY * .0015), z = clamp(v.z * f, .02, 400); v.x = e.offsetX - (e.offsetX - v.x) * z / v.z; v.y = e.offsetY - (e.offsetY - v.y) * z / v.z; v.z = z; if (S.sim) S.sim.reset = true; draw(); }, { passive: false });
function cancelAct() { if (act && act.type === 'draw') S.drawing = null; if (act && act.type === 'mask') { endEdit(); commitMask(act.L); } if (act && (act.type === 'crop' || act.type === 'persp')) { endEdit(); S.prepCache.clear(); } act = null; draw(); }
function startAct(px, py) {
  const now = performance.now(), dbl = now - lastTap.t < 300 && Math.hypot(px - lastTap.x, py - lastTap.y) < 24; lastTap = { t: now, x: px, y: py };
  if (S.editMode) {
    if (S.editMode === 'crop') {
      const h = cropHandles().find(([hx, hy]) => Math.hypot(hx - px, hy - py) < 26);
      beginEdit('Recorte'); act = { type: 'crop', h: h ? h[2] : 'move', p0: [px, py], c0: S.p.prep.crop.slice() }; return;
    }
    const s = editSrc(), EH = DOCW * s.height / s.width, { z, x, y } = VT(); S.p.prep.persp = S.p.prep.persp || [[0, 0], [1, 0], [1, 1], [0, 1]];
    let bi = -1, bd = 40; S.p.prep.persp.forEach(([u, v], i) => { const d = Math.hypot(x + u * DOCW * z - px, y + v * EH * z - py); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) { beginEdit('Perspectiva'); act = { type: 'persp', i: bi }; } else act = { type: 'pan', p0: [px, py], v0: { ...VT() } };
    return;
  }
  if (S.split && S.view === 'studio' && Math.abs(px - S.splitX * CW) < 28) { act = { type: 'split' }; return; }
  const t = S.view === 'plotter' ? 'pan' : S.tool;
  if (t === 'pan') { if (dbl) { fitView(); act = null; return; } act = { type: 'pan', p0: [px, py], v0: { ...VT() } }; return; }
  const L = active();
  if (t === 'mask') { if (!L) return; if (L.locked) return toast('Capa bloqueada'); beginEdit('Máscara de zonas'); act = { type: 'mask', L }; dab(L, ...toDoc(px, py)); draw(); return; }
  if (t === 'select') { act = { type: 'tap', p0: [px, py] }; return; }
  if (t === 'draw') { S.drawing = toDoc(px, py); act = { type: 'draw' }; return; }
}
function moveAct(px, py) {
  if (!act) return;
  if (act.type === 'pan') { const v = VT(); v.x = act.v0.x + px - act.p0[0]; v.y = act.v0.y + py - act.p0[1]; if (S.sim) S.sim.reset = true; draw(); }
  else if (act.type === 'split') { S.splitX = clamp(px / CW, .02, .98); draw(); }
  else if (act.type === 'mask') { dab(act.L, ...toDoc(px, py)); draw(); }
  else if (act.type === 'draw') { const [dx, dy] = toDoc(px, py), d = S.drawing, n = d.length; if (Math.hypot(dx - d[n - 2], dy - d[n - 1]) > 1.2 / VT().z) { d.push(dx, dy); draw(); } }
  else if (act.type === 'crop') {
    const s = editSrc(), EH = DOCW * s.height / s.width, { z } = VT(), du = (px - act.p0[0]) / (DOCW * z), dv = (py - act.p0[1]) / (EH * z), c = act.c0.slice(), h = act.h, mn = .03;
    if (h === 'move') { const w = c[2] - c[0], hh = c[3] - c[1]; c[0] = clamp(c[0] + du, 0, 1 - w); c[1] = clamp(c[1] + dv, 0, 1 - hh); c[2] = c[0] + w; c[3] = c[1] + hh; }
    else { if (h.includes('l')) c[0] = clamp(c[0] + du, 0, c[2] - mn); if (h.includes('r')) c[2] = clamp(c[2] + du, c[0] + mn, 1); if (h.includes('t')) c[1] = clamp(c[1] + dv, 0, c[3] - mn); if (h.includes('b')) c[3] = clamp(c[3] + dv, c[1] + mn, 1); }
    S.p.prep.crop = c; draw();
  } else if (act.type === 'persp') {
    const s = editSrc(), EH = DOCW * s.height / s.width, { z, x, y } = VT(); S.p.prep.persp[act.i] = [clamp((px - x) / (DOCW * z), -.2, 1.2), clamp((py - y) / (EH * z), -.2, 1.2)]; draw();
  }
}
function endAct(px, py) {
  const a = act; act = null; if (!a) return;
  if (a.type === 'mask') { endEdit(); commitMask(a.L); }
  else if (a.type === 'crop' || a.type === 'persp') { endEdit(); S.prepCache.clear(); markDirty(); }
  else if (a.type === 'tap') { if (Math.hypot(px - a.p0[0], py - a.p0[1]) < 10) selectAt(px, py); }
  else if (a.type === 'draw') { finishDrawing(); }
}
function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = clamp(t, 0, 1); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function inRings(rings, x, y) { let inside = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (r[j] - r[i]) * (y - yi) / (yj - yi) + r[i]) inside = !inside; } return inside; }
function selectAt(px, py) {
  const [x, y] = toDoc(px, py), tol = 12 / VT().z; let best = null, bd = tol;
  for (let li = S.p.layers.length - 1; li >= 0; li--) {
    const L = S.p.layers[li]; if (!L.visible || L.locked) continue; const g = S.geom.get(L.id); if (!g) continue;
    g.groups.forEach((gr, gi) => {
      (gr.strokes || []).forEach((q, i) => { for (let k = 2; k < q.length; k += 2) { const d = distSeg(x, y, q[k - 2], q[k - 1], q[k], q[k + 1]); if (d < bd) { bd = d; best = { lid: L.id, gi, k: 's', i }; } } });
    });
    if (!best) g.groups.forEach((gr, gi) => (gr.fills || []).forEach((f, i) => { if (!best && inRings(f, x, y)) best = { lid: L.id, gi, k: 'f', i }; }));
    if (best) break;
  }
  if (best) { const ix = S.sel.findIndex(s => s.lid === best.lid && s.gi === best.gi && s.k === best.k && s.i === best.i); if (ix >= 0) S.sel.splice(ix, 1); else S.sel.push(best); }
  else S.sel = [];
  updSel(); draw();
}
function updSel() { const b = $('#bDel'); b.hidden = !S.sel.length; b.textContent = 'Eliminar ' + S.sel.length; if (S.view === 'layers' && S.panes.layers === 'edit') renderEdit(); }
function freeze(L) {
  if (L.tech === 'manual') return;
  const g = S.geom.get(L.id); if (!g) return;
  L.src = { tech: L.tech, params: clone(L.params), post: clone(L.post) };
  L.frozen = g.groups.map(gr => ({ name: gr.name, color: gr.color, fillColor: gr.fillColor, tone: gr.tone, level: gr.level, strokes: gr.strokes.map(s => Array.from(s, v => Math.round(v * 100) / 100)), fills: gr.fills.map(f => f.map(r => Array.from(r, v => Math.round(v * 100) / 100))) }));
  L.tech = 'manual'; L.post = Object.assign(SC.postDefaults(), { simplificar: 0 }); L.fv = (L.fv || 0) + 1;
}
function unfreeze(L) { if (!L.src) return; pushHistory(); L.tech = L.src.tech; L.params = L.src.params; L.post = L.src.post; L.src = null; L.frozen = null; L.fv++; schedule(0); refreshPanels(); }
function deleteSel() {
  if (!S.sel.length) return; pushHistory('Eliminar ' + S.sel.length + ' elementos');
  const by = new Map(); for (const s of S.sel) { if (!by.has(s.lid)) by.set(s.lid, []); by.get(s.lid).push(s); }
  for (const [lid, list] of by) {
    const L = layerById(lid); if (!L) continue; freeze(L);
    list.sort((a, b) => b.i - a.i);
    for (const s of list) { const gr = L.frozen[s.gi]; if (!gr) continue; if (s.k === 's') gr.strokes.splice(s.i, 1); else gr.fills.splice(s.i, 1); }
    L.fv++;
  }
  S.sel = []; updSel(); schedule(0); refreshPanels(); toast('Elementos eliminados · capa convertida en editable');
}
function finishDrawing() {
  const d = S.drawing; S.drawing = null; if (!d || d.length < 6) { draw(); return; }
  pushHistory('Trazo a mano'); let L = active();
  if (!L || L.tech !== 'manual' || L.locked) { L = newLayer('manual', { name: 'Edición manual', frozen: [{ name: 'Trazos', strokes: [] }] }); S.p.layers.push(L); S.active = L.id; }
  if (!L.frozen.length) L.frozen.push({ name: 'Trazos', strokes: [] });
  L.frozen[0].strokes.push(E.chaikin(E.rdp(d, .35), false, 1).map(v => Math.round(v * 100) / 100)); L.fv++;
  schedule(0); refreshPanels();
}

/* ---------------- plotter ---------------- */
function paperDims() {
  const P = S.p.paper; let w, h; if (P.fmt === 'custom') { w = +P.w || 210; h = +P.h || 297; } else[w, h] = SC.PAPERS[P.fmt];
  const land = P.orient === 'h' || (P.orient === 'auto' && S.docH < DOCW); if (land ? w < h : w > h) [w, h] = [h, w];
  return { w, h };
}
function mapping() { const { w, h } = paperDims(), m = S.p.paper.margin, aw = w - 2 * m, ah = h - 2 * m, k = Math.min(aw / DOCW, ah / S.docH) * (S.p.paper.scale || 1); return { w, h, m, k, ox: m + (aw - DOCW * k) / 2, oy: m + (ah - S.docH * k) / 2 }; }
function plotJob(layers, geo) {
  const d = paperDims();
  return { docW: DOCW, docH: S.docH, paper: Object.assign({}, S.p.paper, { w: d.w, h: d.h }),
    layers: layers.map(L => ({ color: L.color, pen: L.pen, groups: ((geo || S.geom).get(L.id) || { groups: [] }).groups.map(g => ({ name: g.name, color: g.color, fillColor: g.fillColor, tone: g.tone, level: g.level, strokes: g.strokes, fills: g.fills })) })) };
}
let plotSeq = 0;
const schedulePlot = deb(async () => {
  if (!S.p || S.view !== 'plotter') return; const my = ++plotSeq; busy(1);
  try { const r = await WK.plot(plotJob(S.p.layers.filter(l => l.visible))); if (my !== plotSeq) return; for (const t of r.tools) { const p = new Path2D(); for (const q of t.paths) { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); } t.p2d = p; } S.plot = r; buildSim(); renderPlotPanes(); draw(); }
  catch (e) { console.error(e); toast('Error al preparar el trazado'); } finally { busy(-1); }
}, 220);
function drawPlot() {
  const c = cx, { z, x, y } = VT(), D = DPR, d = paperDims(), P = S.p.paper;
  c.setTransform(D * z, 0, 0, D * z, D * x, D * y);
  c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(1.2 / z * 2, 2 / z, d.w, d.h); c.fillStyle = '#fff'; c.fillRect(0, 0, d.w, d.h);
  c.setLineDash([3 / z, 3 / z]); c.strokeStyle = '#c8c8c8'; c.lineWidth = 1 / z; c.strokeRect(P.margin, P.margin, d.w - 2 * P.margin, d.h - 2 * P.margin); c.setLineDash([]);
  const r = S.plot; if (!r) return;
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (S.sim && S.sim.on) drawSim(c, z);
  else for (const t of r.tools) { const st = styleForColor(t.color); c.globalAlpha = st ? st.alpha : 1; c.globalCompositeOperation = st ? st.blend : 'source-over'; c.strokeStyle = X.inkPaint(c, t.color, st, 1); c.lineWidth = Math.max(t.pen, .7 / z); c.stroke(t.p2d); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  if (P.showTravel && !(S.sim && S.sim.on)) { c.strokeStyle = 'rgba(15,5,160,.6)'; c.lineWidth = .6 / z; c.beginPath(); let px = 0, py = 0; for (const t of r.tools) for (const q of t.paths) { c.moveTo(px, py); c.lineTo(q[0], q[1]); px = q[q.length - 2]; py = q[q.length - 1]; } c.stroke(); }
  if (P.showHeat && r.tinyPts) { c.strokeStyle = '#0F05A0'; c.lineWidth = 1 / z; c.beginPath(); for (let i = 0; i < r.tinyPts.length; i += 2) { c.moveTo(r.tinyPts[i] + 2.5 / z, r.tinyPts[i + 1]); c.arc(r.tinyPts[i], r.tinyPts[i + 1], 2.5 / z, 0, Math.PI * 2); } c.stroke(); }
  if (P.showHeat) { const H = r.heat; for (let j = 0; j < H.rows; j++) for (let i = 0; i < H.cols; i++) { const v = H.data[j * H.cols + i]; if (v > .9) { c.fillStyle = `rgba(15,5,160,${clamp((v - .9) * .5, .12, .6)})`; c.fillRect(i * H.cell, j * H.cell, H.cell, H.cell); } } }
}
function buildSim() {
  stopSim(); const r = S.plot; if (!r) return; const P = S.p.paper, list = []; let t = 0, x = 0, y = 0;
  r.tools.forEach((tl, ti) => { for (const q of tl.paths) { const tr = Math.hypot(q[0] - x, q[1] - y); t += tr / P.vTravel + P.penTime; const L = E.pathLen(q); list.push({ ti, q, t0: t, t1: t + L / P.vDraw, L }); t += L / P.vDraw; x = q[q.length - 2]; y = q[q.length - 1]; } });
  S.sim = { on: false, play: false, t: 0, total: t, list, idx: 0, speed: S.sim && S.sim.speed || 20, cv: null, reset: true, drawn: 0 };
}
function stopSim() { if (S.sim) { S.sim.play = false; S.sim.on = false; } cancelAnimationFrame(simRaf); }
let simRaf = 0, simLast = 0;
function simLoop(ts) {
  const s = S.sim; if (!s || !s.play) return; const dt = simLast ? (ts - simLast) / 1000 : 0; simLast = ts;
  s.t = Math.min(s.total, s.t + dt * s.speed); if (s.t >= s.total) s.play = false; draw(); updSimUI(); if (s.play) simRaf = requestAnimationFrame(simLoop);
}
function drawSim(c, z) {
  const s = S.sim, r = S.plot, { x, y } = VT();
  if (!s.cv || s.cv.width !== cv.width || s.cv.height !== cv.height) { s.cv = document.createElement('canvas'); s.cv.width = cv.width; s.cv.height = cv.height; s.reset = true; }
  const o = s.cv.getContext('2d');
  if (s.reset || s.vt !== JSON.stringify(VT())) { o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, s.cv.width, s.cv.height); s.drawn = 0; s.reset = false; s.vt = JSON.stringify(VT()); }
  let idx = 0; while (idx < s.list.length && s.list[idx].t1 <= s.t) idx++;
  if (idx < s.drawn) { o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, s.cv.width, s.cv.height); s.drawn = 0; }
  o.setTransform(DPR * z, 0, 0, DPR * z, DPR * x, DPR * y); o.lineCap = 'round'; o.lineJoin = 'round';
  for (let i = s.drawn; i < idx; i++) { const it = s.list[i], tl = r.tools[it.ti], q = it.q, st = styleForColor(tl.color); o.globalAlpha = st ? st.alpha : 1; o.globalCompositeOperation = st ? st.blend : 'source-over'; o.strokeStyle = X.inkPaint(o, tl.color, st, 1); o.lineWidth = Math.max(tl.pen, .7 / z); o.beginPath(); o.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) o.lineTo(q[k], q[k + 1]); o.stroke(); }
  o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; s.drawn = idx; s.idx = idx;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(s.cv, 0, 0); c.restore();
  let hx = 0, hy = 0; const it = s.list[idx];
  if (it) {
    const tl = r.tools[it.ti], q = it.q;
    if (s.t >= it.t0) {
      let rem = (s.t - it.t0) / (it.t1 - it.t0) * it.L; c.strokeStyle = tl.color; c.lineWidth = Math.max(tl.pen, .7 / z); c.beginPath(); c.moveTo(q[0], q[1]); hx = q[0]; hy = q[1];
      for (let k = 2; k < q.length && rem > 0; k += 2) { const L = Math.hypot(q[k] - q[k - 2], q[k + 1] - q[k - 1]); if (L <= rem) { c.lineTo(q[k], q[k + 1]); hx = q[k]; hy = q[k + 1]; rem -= L; } else { const f = rem / L; hx = q[k - 2] + (q[k] - q[k - 2]) * f; hy = q[k - 1] + (q[k + 1] - q[k - 1]) * f; c.lineTo(hx, hy); rem = 0; } }
      c.stroke();
    } else { const pv = s.list[idx - 1], sx = pv ? pv.q[pv.q.length - 2] : 0, sy = pv ? pv.q[pv.q.length - 1] : 0, st = pv ? pv.t1 : 0, f = clamp((s.t - st) / Math.max(1e-6, it.t0 - st), 0, 1); hx = sx + (q[0] - sx) * f; hy = sy + (q[1] - sy) * f; }
  } else if (s.list.length) { const l = s.list[s.list.length - 1].q; hx = l[l.length - 2]; hy = l[l.length - 1]; }
  c.strokeStyle = '#0F05A0'; c.lineWidth = 1.2 / z; c.beginPath(); c.arc(hx, hy, 4 / z, 0, Math.PI * 2); c.moveTo(hx - 9 / z, hy); c.lineTo(hx + 9 / z, hy); c.moveTo(hx, hy - 9 / z); c.lineTo(hx, hy + 9 / z); c.stroke();
}
const fmtT = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ' h ' : '') + (h || m ? String(m).padStart(h ? 2 : 1, '0') + ' min ' : '') + String(ss).padStart(2, '0') + ' s'; };

/* ---------------- controles ---------------- */
function ctl(def, val, set, opts) {
  opts = opts || {};
  const id = 'c' + uid(), w = document.createElement('div');
  if (def.t === 's') {
    w.className = 'sel'; w.innerHTML = `<label for="${id}">${esc(def.l)}</label><select id="${id}">${def.o.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    $('select', w).onchange = e => { pushHistory(def.l); set(e.target.value, true); };
  } else if (def.t === 'b') {
    w.className = 'sel'; w.innerHTML = `<label for="${id}">${esc(def.l)}</label><span class="sw"><input type="checkbox" id="${id}"${val ? ' checked' : ''}><span></span></span>`;
    $('input', w).onchange = e => { pushHistory(def.l); set(e.target.checked, true); };
  } else {
    const st = def.st || 1, d = dec(st);
    w.className = 'row'; w.innerHTML = `<div class="top"><label for="${id}">${esc(def.l)}</label><span><input class="val" inputmode="decimal" aria-label="${esc(def.l)} valor" value="${(+val).toFixed(d)}">${def.u ? `<span class="unit">${esc(def.u)}</span>` : ''}</span></div><input type="range" id="${id}" min="${def.min}" max="${def.max}" step="${st}" value="${val}">`;
    const r = $('input[type=range]', w), v = $('.val', w);
    const be = () => beginEdit(def.l); r.addEventListener('pointerdown', be); r.addEventListener('keydown', be); r.addEventListener('touchstart', be, { passive: true });
    r.oninput = () => { v.value = (+r.value).toFixed(d); set(+r.value, false); };
    r.onchange = () => { endEdit(); set(+r.value, true); };
    v.onchange = () => { const n = clamp(parseFloat(String(v.value).replace(',', '.')) || 0, def.min, def.max); pushHistory(def.l); r.value = n; v.value = n.toFixed(d); set(n, true); };
  }
  return w;
}
const pane = id => $('#p-' + id);

/* ---------------- ESTUDIO: técnica ---------------- */
function renderTech() {
  const el = pane('tech'), L = active(); el.innerHTML = '';
  if (!L) { el.innerHTML = '<p class="note">Este proyecto no tiene capas. Añade una en Capas.</p>'; return; }
  const top = document.createElement('div'); top.className = 'sel';
  top.innerHTML = `<label for="lsel">Capa activa</label><select id="lsel">${S.p.layers.slice().reverse().map(l => `<option value="${l.id}"${l.id === L.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select>`;
  $('select', top).onchange = e => { S.active = e.target.value; S.sel = []; refreshPanels(); draw(); };
  el.append(top);
  const tech = L.tech === 'manual' && L.src ? L.src.tech : L.tech;
  const chips = document.createElement('div'); chips.className = 'chips'; chips.setAttribute('role', 'toolbar'); chips.setAttribute('aria-label', 'Técnicas');
  for (const [k, t] of Object.entries(SC.TECH)) { if (k === 'manual') continue; const b = document.createElement('button'); b.className = 'chip'; b.setAttribute('aria-pressed', k === tech); b.innerHTML = `<small>${t.n}</small><span>${t.l}</span>`; b.onclick = () => setTech(L, k); chips.append(b); }
  el.append(chips);
  requestAnimationFrame(() => { const on = $('.chip[aria-pressed=true]', chips); if (on) chips.scrollLeft = on.offsetLeft - 16; });
  if (L.tech === 'manual') {
    const n = document.createElement('div');
    n.innerHTML = `<p class="note">${L.src ? 'Capa congelada: contiene ediciones manuales sobre la geometría. Restaurar los parámetros descarta esas ediciones.' : 'Capa de edición manual: dibuja con la herramienta lápiz.'}</p>${L.src ? '<div class="btns"><button class="btn" id="bUnf">Restaurar parámetros</button></div>' : ''}`;
    el.append(n); if (L.src) $('#bUnf', n).onclick = () => unfreeze(L);
  } else {
    const defs = SC.TECH[L.tech].p.filter(d => (!d.v || d.v(L.params)));
    for (const d of defs.filter(d => !d.a)) el.append(paramCtl(L, d));
    const adv = document.createElement('div'); adv.className = 'adv'; adv.innerHTML = `<span>Ajustes avanzados</span><span class="sw"><input type="checkbox" aria-label="Ajustes avanzados"${S.adv ? ' checked' : ''}><span></span></span>`;
    $('input', adv).onchange = e => { S.adv = e.target.checked; renderTech(); }; el.append(adv);
    if (S.adv) for (const d of defs.filter(d => d.a)) el.append(paramCtl(L, d));
  }
  if (S.adv || L.tech === 'manual') {
    const h = document.createElement('h3'); h.textContent = 'Trazados'; el.append(h);
    for (const d of SC.POST) el.append(ctl(d, L.post[d.k], (v, fin) => { L.post[d.k] = v; schedule(fin ? 0 : 140); markDirty(); }));
  }
  const meta = document.createElement('p'); meta.className = 'note'; meta.id = 'metaLine'; const g = S.geom.get(L.id); meta.textContent = g ? metaText(g.meta) : ''; el.append(meta);
  const bb = document.createElement('div'); bb.className = 'btns';
  bb.innerHTML = '<button class="btn q" id="bAddL"><svg><use href="#i-plus"/></svg>Nueva capa</button><button class="btn q" id="bSaveTech">Guardar técnica</button><button class="btn q" id="bSnap">Fijar como A</button><button class="btn q" id="bHist">Historial</button>';
  el.append(bb);
  $('#bAddL').onclick = () => addLayerDialog(); $('#bHist').onclick = historyDialog; $('#bSaveTech').onclick = () => saveLayerPreset(L);
  $('#bSnap').onclick = () => { S.snapA = S.p.layers.filter(l => l.visible).map(l => ({ L: Object.assign({}, l), g: S.geom.get(l.id) })); S.split = true; $('#bSplit').setAttribute('aria-pressed', 'true'); toast('Instantánea A fijada · compara con la vista dividida'); draw(); };
}
function paramCtl(L, d) {
  if (d.t === 'pal') { const w = document.createElement('div'); w.id = 'specialBox'; setTimeout(() => renderSpecial(L), 0); return w; }
  if (d.t === 'thr') { const w = document.createElement('div'); w.id = 'thrBox'; setTimeout(() => renderThr(L), 0); return w; }
  return ctl(d, L.params[d.k], (v, fin) => {
    L.params[d.k] = v; schedule(fin ? 0 : 120); markDirty();
    if (d.t === 's' || d.t === 'b' || (d.k === 'niveles' && L.tech === 'grises' && fin)) { if (d.k === 'niveles' && L.tech === 'grises') L.params.umbrales = []; renderTech(); }
  });
}
function setTech(L, k) {
  if (L.tech === k) return; pushHistory('Técnica: ' + SC.TECH[k].l);
  if (L.tech === 'manual' && L.src) { L.src = null; L.frozen = null; }
  const keepName = L.name !== SC.TECH[L.tech === 'manual' ? 'manual' : L.tech].l;
  L.tech = k; L.params = SC.defaults(k); delete L.params._solo; if (!keepName) L.name = SC.TECH[k].l; L.fv++;
  schedule(0); refreshPanels();
}
function renderSpecial(L) {
  const box = $('#specialBox'); const g = S.geom.get(L.id);
  if (L.tech === 'grises') { const lv = g && g.meta && g.meta.levels; const tb = $('#tonalBar'); if (tb && lv) tb.innerHTML = lv.map(l => `<i style="background:${l.gray}" title="${l.t.toFixed(2)}"></i>`).join(''); return; }
  if (!box) return;
  const pal = L.params.modo === 'auto' ? (g && g.meta && g.meta.palette || []) : (L.params.paleta || []).map((e, i) => Object.assign({ share: g && g.meta && g.meta.palette && g.meta.palette[i] ? g.meta.palette[i].share : 0 }, e));
  let h = '';
  if (L.params.modo === 'rotuladores') {
    const mods = CAT.CATALOG.filter(m => m.colors.length >= 3), cur = L.tool && L.tool.id;
    h += `<div class="sel"><label for="penSel">Paleta física</label><select id="penSel"><option value="">Elegir…</option><optgroup label="Catálogo">${mods.map(m => `<option value="cat:${m.id}"${cur === m.id ? ' selected' : ''}>${esc(m.brand + ' ' + m.model)} · ${m.colors.length}</option>`).join('')}</optgroup>${S.palettes.length ? `<optgroup label="Mis paletas">${S.palettes.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}</select></div>`;
  }
  const nm = hx => { const m = L.tool && CAT.byId(L.tool.id); const c = m && m.colors.find(c => c.h === String(hx).toLowerCase()); return c ? c.n : ''; };
  h += `<div class="pal" role="list">${pal.map((e, i) => `<div class="c${e.on === false ? ' off' : ''}" role="listitem" title="${esc(nm(e.o))}"><i style="background:${esc(e.o)}" data-i="${i}" tabindex="0" role="button" aria-label="Color ${esc(nm(e.o) || e.o)}"></i>${nm(e.o) ? `<span style="font-size:9px;line-height:1.1;text-align:center;color:var(--ink)">${esc(nm(e.o))}</span>` : ''}${Math.round((e.share || 0) * 100)}%</div>`).join('')}</div>`;
  h += `<p class="note">Toca un color para sustituirlo, desactivarlo o agruparlo con otro.${L.params.modo === 'auto' ? ' Editar un color fija la paleta.' : ''}</p>`;
  box.innerHTML = h;
  const ps = $('#penSel', box); if (ps) ps.onchange = () => {
    const v = ps.value; if (!v) return; pushHistory('Paleta de rotuladores');
    if (v.startsWith('cat:')) { const m = CAT.byId(v.slice(4)); L.params.paleta = m.colors.map(c => ({ c: c.h, o: c.h, on: true })); L.tool = { id: m.id, n: null }; L.ttype = null; if (!m.w.some(w => Math.abs(w - L.pen) < 1e-6)) L.pen = m.w[0]; }
    else { const pp = S.palettes.find(p => p.id === v); if (!pp) return; L.params.paleta = pp.colors.map(c => ({ c, o: c, on: true })); }
    L.fv++; schedule(0); markDirty(); toast('Paleta aplicada');
  };
  $$('.pal i', box).forEach(el => el.onclick = () => colorDialog(L, +el.dataset.i, pal));
}
function colorDialog(L, i, pal) {
  const e = pal[i]; if (!e) return;
  dialog(`<h2>Color ${i + 1}</h2><p>Área: ${Math.round((e.share || 0) * 100)} %. Original ${esc(e.c)}.</p>
  <div class="sel"><label for="cpk">Sustituir por</label><input type="color" id="cpk" value="${esc(e.o)}" style="width:80px;height:44px;border:1px solid var(--line);background:none;padding:0"></div>
  <div class="sel"><label for="con">Activo</label><span class="sw"><input type="checkbox" id="con"${e.on !== false ? ' checked' : ''}><span></span></span></div>
  <h3>Agrupar con</h3><div class="pal">${pal.map((p, k) => k === i ? '' : `<div class="c"><i style="background:${esc(p.o)}" data-k="${k}" role="button" tabindex="0"></i></div>`).join('')}</div>
  <div class="btns"><button class="btn pri" data-ok>Aplicar</button><button class="btn q" data-reset>Restablecer</button><button class="btn q" data-x>Cancelar</button></div>`, box => {
    let target = e.o;
    $$('.pal i', box).forEach(el => el.onclick = () => { target = pal[+el.dataset.k].o; $('#cpk', box).value = target; });
    $('#cpk', box).oninput = ev => target = ev.target.value;
    const apply = reset => {
      pushHistory();
      if (L.params.modo === 'auto') { L.params.paleta = pal.map(p => ({ c: p.c, o: p.o, on: p.on !== false })); L.params.modo = 'manual'; }
      const en = L.params.paleta[i]; if (reset) { en.o = en.c; en.on = true; } else { en.o = target; en.on = $('#con', box).checked; }
      L.fv++; schedule(0); markDirty(); closeDialog(); renderTech();
    };
    $('[data-ok]', box).onclick = () => apply(false); $('[data-reset]', box).onclick = () => apply(true); $('[data-x]', box).onclick = closeDialog;
  });
}
function renderThr(L) {
  const box = $('#thrBox'); if (!box) return; const g = S.geom.get(L.id), N = L.params.niveles;
  if (!L.params.umbrales || L.params.umbrales.length !== N) L.params.umbrales = g && g.meta && g.meta.levels && g.meta.levels.length === N ? g.meta.levels.map(l => +l.t.toFixed(3)) : [...Array(N)].map((_, i) => +((i + 1) / (N + 1)).toFixed(3));
  box.innerHTML = '<div class="tonal" id="tonalBar"></div>';
  L.params.umbrales.forEach((t, i) => box.append(ctl({ l: 'Umbral ' + (i + 1), min: .01, max: .99, st: .005 }, t, (v, fin) => { L.params.umbrales[i] = v; schedule(fin ? 0 : 140); markDirty(); })));
  renderSpecial(L);
}

/* ---------------- ESTUDIO: preparar ---------------- */
function renderPrep() {
  const el = pane('prep'), q = S.p.prep; el.innerHTML = '';
  const h = t => { const e = document.createElement('h3'); e.textContent = t; el.append(e); };
  const R = (k, l, min, max, st, u) => el.append(ctl({ l, min, max, st, u }, q[k], (v, fin) => { q[k] = v; if (['rot', 'angle'].includes(k)) S.geoC = null; schedule(fin ? 0 : 160); markDirty(); if (k.match(/shadows|mids|highs/)) drawCurve(); }));
  h('Encuadre');
  const b = document.createElement('div'); b.className = 'btns';
  b.innerHTML = `<button class="btn" data-m="crop" aria-pressed="${S.editMode === 'crop'}">Recortar</button><button class="btn" data-m="persp" aria-pressed="${S.editMode === 'persp'}">Perspectiva</button><button class="btn q" data-r="-1" aria-label="Girar a la izquierda">↺ 90°</button><button class="btn q" data-r="1" aria-label="Girar a la derecha">↻ 90°</button><button class="btn q" data-f>Voltear</button><button class="btn q" data-reset>Restablecer</button>`;
  el.append(b);
  $$('[data-m]', b).forEach(x => x.onclick = () => setEditMode(S.editMode === x.dataset.m ? null : x.dataset.m));
  $$('[data-r]', b).forEach(x => x.onclick = () => { pushHistory(); q.rot = (q.rot + +x.dataset.r + 4) % 4; q.crop = [0, 0, 1, 1]; q.persp = null; afterGeom(); });
  $('[data-f]', b).onclick = () => { pushHistory(); q.flip = !q.flip; afterGeom(); };
  $('[data-reset]', b).onclick = () => { pushHistory(); Object.assign(q, { rot: 0, angle: 0, flip: false, persp: null, crop: [0, 0, 1, 1] }); afterGeom(); };
  if (S.editMode === 'crop') {
    const a = document.createElement('div'); a.className = 'btns';
    a.innerHTML = [['Libre', 0], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['A ↕', 1 / Math.SQRT2], ['A ↔', Math.SQRT2]].map(([l, r]) => `<button class="btn q" data-a="${r}">${l}</button>`).join('') + '<button class="btn pri" data-done>Aplicar</button>';
    el.append(a); $$('[data-a]', a).forEach(x => x.onclick = () => { const r = +x.dataset.a; if (!r) return; pushHistory(); const s = editSrc(), W = s.width, H = s.height; let w = W, hh = W / r; if (hh > H) { hh = H; w = H * r; } q.crop = [(W - w) / 2 / W, (H - hh) / 2 / H, (W + w) / 2 / W, (H + hh) / 2 / H]; S.prepCache.clear(); draw(); markDirty(); });
    $('[data-done]', a).onclick = () => setEditMode(null);
  }
  if (S.editMode === 'persp') { const a = document.createElement('div'); a.className = 'btns'; a.innerHTML = '<button class="btn q" data-pr>Sin perspectiva</button><button class="btn pri" data-done>Aplicar</button>'; el.append(a); $('[data-done]', a).onclick = () => setEditMode(null); $('[data-pr]', a).onclick = () => { pushHistory(); q.persp = null; draw(); }; el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'Arrastra las cuatro esquinas sobre los vértices del plano que quieras enderezar.' })); }
  R('angle', 'Ángulo fino', -45, 45, .1, '°');
  h('Tono'); R('exposure', 'Exposición', -2, 2, .01, 'EV'); R('brightness', 'Brillo', -1, 1, .01); R('contrast', 'Contraste', -.9, .9, .01); R('gamma', 'Gamma', .3, 3, .01);
  h('Niveles'); R('black', 'Negro', 0, .9, .005); R('mid', 'Medios', .3, 3, .01); R('white', 'Blanco', .1, 1, .005);
  h('Curvas'); const cvs = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); cvs.setAttribute('class', 'curve'); cvs.id = 'curveSvg'; cvs.setAttribute('viewBox', '0 0 100 100'); cvs.setAttribute('preserveAspectRatio', 'none'); el.append(cvs); drawCurve();
  R('shadows', 'Sombras', -1, 1, .01); R('mids', 'Medios tonos', -1, 1, .01); R('highs', 'Luces', -1, 1, .01);
  h('Detalle'); R('sharpen', 'Nitidez', 0, 2, .01); R('denoise', 'Reducción de ruido', 0, 4, .05, 'px');
  h('Fondo'); el.append(ctl({ t: 's', l: 'Eliminación de fondo', o: [['none', 'No'], ['borde', 'Color del borde'], ['claro', 'Fondo claro'], ['oscuro', 'Fondo oscuro']] }, q.bg, v => { q.bg = v; schedule(0); markDirty(); renderPrep(); }));
  if (q.bg !== 'none') R('bgTol', 'Tolerancia', .01, .45, .005);
  el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'La eliminación de fondo trabaja por color conectado al borde de la imagen; funciona mejor con fondos lisos.' }));
  h('Resolución de proceso');
  el.append(ctl({ l: 'Vista previa', min: 400, max: 2000, st: 50, u: 'px' }, q.res, (v, fin) => { q.res = v; if (fin) { S.geoC = null; schedule(0); } markDirty(); }));
  el.append(ctl({ l: 'Exportación', min: 800, max: 3200, st: 100, u: 'px' }, q.resFinal, v => { q.resFinal = v; markDirty(); }));
  h('Vista'); el.append(ctl({ l: 'Mostrar imagen bajo el dibujo', min: 0, max: 1, st: .01 }, S.p.view.showImg, v => { S.p.view.showImg = v; draw(); markDirty(); }));
}
function afterGeom() { S.geoC = null; S.prepCache.clear(); schedule(0); markDirty(); if (S.editMode) fitView(); renderPrep(); }
function drawCurve() { const s = $('#curveSvg'); if (!s) return; const l = tonalLUT(S.p.prep); let d = ''; for (let i = 0; i < 256; i += 3) d += (i ? 'L' : 'M') + (i / 2.55).toFixed(1) + ' ' + (100 - l[i] / 2.55).toFixed(1); s.innerHTML = `<path d="M0 100L100 0" stroke="var(--line)" fill="none" vector-effect="non-scaling-stroke"/><path d="${d}" stroke="var(--ink)" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; }
function setEditMode(m) {
  S.editMode = m; if (m === 'persp' && !S.p.prep.persp) S.p.prep.persp = [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (!m && isIdentQuad(S.p.prep.persp)) S.p.prep.persp = null;
  if (!m) { S.geoC = null; S.prepCache.clear(); schedule(0); }
  $('#tools').hidden = !!m || S.view !== 'studio' && S.view !== 'layers'; fitView(); renderPrep();
}

/* ---------------- ESTUDIO: zonas (máscara) ---------------- */
function renderMask() {
  const el = pane('mask'), L = active(); el.innerHTML = '';
  if (!L) return;
  el.innerHTML = `<p class="note">Pinta sobre el lienzo para decidir dónde actúa <b>${esc(L.name)}</b>. Así puedes aplicar técnicas distintas en zonas distintas de la misma imagen.</p>`;
  const seg = document.createElement('div'); seg.className = 'btns';
  seg.innerHTML = `<button class="btn" data-b="1" aria-pressed="${S.brush.mode === 1}">Quitar zona</button><button class="btn" data-b="0" aria-pressed="${S.brush.mode === 0}">Añadir zona</button>`;
  $$('[data-b]', seg).forEach(b => b.onclick = () => { S.brush.mode = +b.dataset.b; setTool('mask'); renderMask(); }); el.append(seg);
  el.append(ctl({ l: 'Tamaño del pincel', min: 4, max: 300, st: 1, u: 'u' }, S.brush.size, v => { S.brush.size = v; }));
  const b = document.createElement('div'); b.className = 'btns';
  b.innerHTML = '<button class="btn q" data-a="inv">Invertir</button><button class="btn q" data-a="all">Toda la imagen</button><button class="btn q" data-a="none">Vaciar</button><button class="btn q" data-a="del">Quitar máscara</button>';
  $$('[data-a]', b).forEach(x => x.onclick = () => {
    pushHistory(); const a = x.dataset.a;
    if (a === 'del') { L.mask = null; S.masks.delete(L.id); }
    else { const m = ensureMask(L); if (a === 'inv') L.mask.invert = !L.mask.invert; else { m.data.fill(a === 'all' ? (L.mask.invert ? 0 : 255) : (L.mask.invert ? 255 : 0)); } L.mask.b64 = b64enc(m.data); m.src = L.mask.b64; m.ov = null; L.mask.v++; }
    schedule(0); draw(); markDirty();
  });
  el.append(b);
}

/* ---------------- ESTUDIO: presets ---------------- */
function renderPresets() {
  const el = pane('presets'); const all = S.userPresets.map(p => Object.assign({ cat: 'Mis presets', user: true }, p)).concat(SC.PRESETS);
  el.innerHTML = `<div class="btns"><button class="btn q" id="bSaveComp">Guardar composición actual</button></div><p class="note">Las miniaturas se calculan con tu imagen. Tocar aplica la composición; ＋ añade sus capas encima.</p><div class="grid" id="preGrid">${all.map(p => `<button data-id="${esc(p.id)}" aria-label="${esc(p.name)}"><canvas width="160" height="160"></canvas><span>${esc(p.name)}</span><small>${esc(p.cat)} · ${p.layers.length} capa${p.layers.length > 1 ? 's' : ''}</small></button>`).join('')}</div>`;
  $('#bSaveComp').onclick = saveCompPreset;
  $$('#preGrid button').forEach(b => {
    const p = all.find(x => x.id === b.dataset.id);
    const add = document.createElement('span'); add.textContent = '＋ añadir capas'; add.style.cssText = 'font-size:12px;color:var(--mute);padding:4px 10px 0;display:block'; add.onclick = ev => { ev.stopPropagation(); applyPreset(p, true); }; b.append(add);
    b.onclick = () => applyPreset(p, false);
  });
  thumbs(all);
}
let thumbRun = 0;
async function thumbs(list) {
  const my = ++thumbRun; if (!S.img) return;
  if (!WK2) WK2 = new Pool();
  const f = 240 / Math.max(S.img.w, S.img.h), w = Math.max(16, Math.round(S.img.w * f)), h = Math.max(16, Math.round(S.img.h * f));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(S.img.canvas, 0, 0, w, h);
  const img = { key: 'th' + S.img.key, w, h, rgba: x.getImageData(0, 0, w, h).data };
  for (const p of list) {
    if (my !== thumbRun || S.panes.studio !== 'presets' || S.view !== 'studio') return;
    const btn = $(`#preGrid button[data-id="${CSS.escape(p.id)}"] canvas`); if (!btn) continue;
    const ls = p.layers.map(l => Object.assign(layerFromPreset(l), {}));
    const geo = new Map();
    await WK2.run(img, ls.map(L => ({ layerId: L.id, hash: L.id, tech: L.tech, params: L.params, post: L.post })), r => geo.set(r.layerId, buildP2D({ groups: r.groups })));
    const t = btn.getContext('2d'), fs = 160 / Math.max(DOCW, DOCW * h / w); t.setTransform(1, 0, 0, 1, 0, 0); t.fillStyle = '#fff'; t.fillRect(0, 0, 160, 160);
    t.setTransform(fs, 0, 0, fs, (160 - DOCW * fs) / 2, (160 - DOCW * h / w * fs) / 2);
    drawLayerSet(t, ls.map(L => ({ L: Object.assign({}, L, { pen: .1 }), g: geo.get(L.id) })), 1.1 / fs);
  }
}
function applyPreset(p, add) {
  pushHistory('Preset: ' + p.name); const ls = p.layers.map(layerFromPreset);
  if (add) S.p.layers.push(...ls); else { S.p.layers = ls; S.masks.clear(); S.geom.clear(); }
  S.active = ls[ls.length - 1].id; schedule(0); markDirty(); toast((add ? 'Añadido: ' : 'Aplicado: ') + p.name);
  S.panes.studio = 'tech'; refreshPanels();
}
async function saveCompPreset() {
  const name = await ask('Guardar composición', 'Nombre del preset', S.p.name); if (!name) return;
  const p = { id: 'u' + uid(), name, layers: S.p.layers.filter(l => l.tech !== 'manual').map(l => ({ tech: l.tech, name: l.name, params: clone(l.params), post: clone(l.post), color: l.color, pen: l.pen })) };
  if (!p.layers.length) return toast('No hay capas paramétricas que guardar');
  await DB.put('presets', p.id, p); S.userPresets.unshift(p); toast('Preset guardado'); if (S.panes.studio === 'presets') renderPresets();
}
async function saveLayerPreset(L) {
  if (L.tech === 'manual') return toast('Las capas manuales no se guardan como técnica');
  const name = await ask('Guardar técnica', 'Nombre', L.name); if (!name) return;
  const p = { id: 'u' + uid(), name, layers: [{ tech: L.tech, name: L.name, params: clone(L.params), post: clone(L.post), color: L.color, pen: L.pen }] };
  await DB.put('presets', p.id, p); S.userPresets.unshift(p); toast('Técnica guardada en Biblioteca');
}

/* ---------------- CAPAS ---------------- */
const PENS_MM = [.05, .1, .15, .2, .25, .3, .35, .4, .5, .6, .7, .8, 1, 1.2, 1.5, 2];
function renderLayers() {
  const el = pane('layers'); if (!S.p) return; el.innerHTML = '';
  const list = document.createElement('div'); list.setAttribute('role', 'list');
  for (const L of S.p.layers.slice().reverse()) {
    const g = S.geom.get(L.id), r = document.createElement('div'); r.className = 'lrow' + (L.id === S.active ? ' act' : '') + (L.visible ? '' : ' hid'); r.setAttribute('role', 'listitem');
    const tl = toolLabel(L);
    r.innerHTML = `<button class="ib" data-a="vis" aria-label="${L.visible ? 'Ocultar' : 'Mostrar'} ${esc(L.name)}"><svg><use href="#i-${L.visible ? 'eye' : 'eyeoff'}"/></svg></button><button class="ib" data-a="lock" aria-label="${L.locked ? 'Desbloquear' : 'Bloquear'}"><svg><use href="#i-${L.locked ? 'lock' : 'unlock'}"/></svg></button><button class="col" data-a="tool" style="background:${esc(L.color)}" aria-label="Herramienta y color de ${esc(L.name)}"></button><div class="nm" data-a="sel"><b>${esc(L.name)}${L.src ? ' · editada' : ''}${L.mask ? ' · zona' : ''}</b><small>${esc(SC.TECH[L.tech].l)}${g ? ' · ' + (g.meta.paths ? fmtN(g.meta.paths) + ' trazados' : '') + (g.meta.paths && g.meta.fills ? ' · ' : '') + (g.meta.fills ? fmtN(g.meta.fills) + ' superficies' : '') : ''}</small><small class="tl">${esc(tl)}</small></div><button class="pen" data-a="tool" aria-label="Cambiar herramienta">${L.pen} mm</button>`;
    $('[data-a=vis]', r).onclick = () => { pushHistory('Visibilidad'); L.visible = !L.visible; schedule(0); renderLayers(); draw(); };
    $('[data-a=lock]', r).onclick = () => { pushHistory('Bloqueo'); L.locked = !L.locked; renderLayers(); };
    $('[data-a=sel]', r).onclick = () => { if (S.active === L.id) renameLayer(L); else { S.active = L.id; S.sel = []; renderLayers(); draw(); } };
    $$('[data-a=tool]', r).forEach(b => b.onclick = () => toolDialog(L));
    list.append(r);
  }
  el.append(list);
  if (!S.p.layers.length) el.append(Object.assign(document.createElement('p'), { className: 'empty', textContent: 'Sin capas. Añade una técnica o una capa de dibujo manual.' }));
  const L = active(), b = document.createElement('div'); b.className = 'btns';
  b.innerHTML = `<button class="btn pri" data-a="add"><svg><use href="#i-plus"/></svg>Capa</button><button class="btn q" data-a="man"><svg><use href="#i-pen"/></svg>Manual</button>` + (L ? `<button class="btn q" data-a="tech">Técnica</button><button class="btn q" data-a="dup"><svg><use href="#i-copy"/></svg>Duplicar</button><button class="btn q" data-a="up" aria-label="Subir"><svg><use href="#i-up"/></svg></button><button class="btn q" data-a="down" aria-label="Bajar"><svg><use href="#i-down"/></svg></button>${(S.geom.get(L.id) || { groups: [] }).groups.length > 1 && L.tech !== 'manual' ? '<button class="btn q" data-a="split">Separar grupos</button>' : ''}${L.tech === 'manual' && L.src ? '<button class="btn q" data-a="unf">Restaurar</button>' : L.tech !== 'manual' ? '<button class="btn q" data-a="frz"><svg><use href="#i-snow"/></svg>Congelar</button>' : ''}<button class="btn q" data-a="ren">Renombrar</button><button class="btn q" data-a="del" aria-label="Eliminar capa"><svg><use href="#i-trash"/></svg></button>` : '');
  el.append(b);
  el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'La capa superior de la lista se dibuja encima. Toca el nombre de la capa activa para renombrarla. Congelar convierte el resultado en geometría editable.' }));
  $$('[data-a]', b).forEach(x => x.onclick = () => layerAction(x.dataset.a));
}
/* ---------------- herramientas físicas (catálogo) ---------------- */
function drawSample(cv, color, pen, type) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, d = CAT.TYPES[type] || CAT.TYPES.fineliner, st = S.settings.texture === false ? null : { type, alpha: d.alpha, blend: d.blend, grain: d.grain }, mm = W / 90;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.setTransform(mm, 0, 0, mm, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = pen;
  x.globalAlpha = st ? st.alpha : 1; x.globalCompositeOperation = st ? st.blend : 'source-over'; x.strokeStyle = X.inkPaint(x, color, st, 1);
  const p = new Path2D(); p.moveTo(3, 12); for (let t = 0; t <= 40; t += .5) p.lineTo(3 + t, 12 - Math.sin(t / 4) * 6);
  for (let i = 0; i < 9; i++) { p.moveTo(50 + i * 1.6, 4); p.lineTo(44 + i * 1.6, 20); } for (let i = 0; i < 9; i++) { p.moveTo(44 + i * 1.6, 4); p.lineTo(50 + i * 1.6, 20); }
  for (let i = 0; i < 26; i++) { const a = i * .9; p.moveTo(79 + Math.cos(a) * (2 + i * .26), 12 + Math.sin(a) * (2 + i * .26)); p.lineTo(79 + Math.cos(a + .9) * (2 + (i + 1) * .26), 12 + Math.sin(a + .9) * (2 + (i + 1) * .26)); }
  x.stroke(p); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
}
function toolDialog(L) {
  const st = { f: 'todos', id: L.tool && L.tool.id || null, w: L.pen, h: L.color, n: L.tool && L.tool.n || null, custom: !L.tool && !!L.ttype, ttype: toolType(L) };
  const types = [['todos', 'Todos']].concat(Object.entries(CAT.TYPES).map(([k, v]) => [k, v.l]));
  const render = box => {
    const m = st.id && CAT.byId(st.id);
    let h = `<h2>Herramienta</h2><p>${esc(L.name)} · elige una herramienta real para el color, el grosor y la textura del trazo.</p><canvas id="tSample" width="720" height="192" style="width:100%;height:auto;border:1px solid var(--ink);display:block;margin:6px 0 12px;background:#fff"></canvas>`;
    if (m && !st.custom) {
      h += `<div class="sel"><span><b style="font-weight:800">${esc(m.brand)} ${esc(m.model)}</b><br><small class="note">${esc(CAT.TYPES[m.type].l)}${m.note ? ' · ' + esc(m.note) : ''}</small></span><button class="btn q" data-back>Cambiar</button></div>
      <h3>Grosor de trazo</h3><div class="opt">${m.w.map(w => `<button data-w="${w}" aria-pressed="${Math.abs(w - st.w) < 1e-6}">${String(w).replace('.', ',')} mm</button>`).join('')}</div>
      <h3>Color · ${m.colors.length}</h3><div class="pal" style="border:0">${m.colors.map(c => `<div class="c${c.h === st.h ? ' on' : ''}"><i style="background:${c.h}" data-h="${c.h}" data-n="${esc(c.n)}" role="button" tabindex="0" aria-label="${esc(c.n)}"></i>${esc(c.n)}</div>`).join('')}</div>`;
    } else if (st.custom) {
      h += `<div class="sel"><label for="tCol">Color</label><input type="color" id="tCol" value="${esc(st.h)}" style="width:80px;height:44px;border:1px solid var(--ink);background:none;padding:0"></div>
      <div class="sel"><label for="tW">Grosor</label><select id="tW">${PENS_MM.map(v => `<option value="${v}"${Math.abs(v - st.w) < 1e-6 ? ' selected' : ''}>${v} mm</option>`).join('')}</select></div>
      <div class="sel"><label for="tT">Tipo de trazo</label><select id="tT">${Object.entries(CAT.TYPES).map(([k, v]) => `<option value="${k}"${k === st.ttype ? ' selected' : ''}>${v.l}</option>`).join('')}</select></div>
      <div class="btns"><button class="btn q" data-cat>Ver catálogo de marcas</button></div>`;
    } else {
      h += `<div class="chips" style="margin-bottom:8px">${types.map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${st.f === k}"><span>${l}</span></button>`).join('')}</div><ul class="list">${CAT.CATALOG.filter(x => st.f === 'todos' || x.type === st.f).map(x => `<li data-id="${x.id}" style="grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(x.brand)} ${esc(x.model)}</b><small>${esc(CAT.TYPES[x.type].l)} · ${x.w.map(w => String(w).replace('.', ',')).join(' / ')} mm · ${x.colors.length} color${x.colors.length > 1 ? 'es' : ''}</small><span style="display:flex;gap:2px;margin-top:5px;flex-wrap:wrap">${x.colors.slice(0, 14).map(c => `<i style="width:14px;height:14px;background:${c.h};display:inline-block;border:1px solid var(--line)"></i>`).join('')}</span></div><svg style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2"><use href="#i-down" transform="rotate(-90 12 12)"/></svg></li>`).join('')}</ul><div class="btns"><button class="btn" data-custom>Personalizado</button></div>`;
    }
    h += `<div class="btns"><button class="btn pri" data-ok>Aplicar a la capa</button><button class="btn q" data-x>Cancelar</button></div><p class="note">Colores aproximados a la tinta o mina sobre papel blanco; no son valores oficiales del fabricante. La textura se simula en pantalla y en PNG; SVG, PDF y DXF guardan el color, el grosor y el nombre de la herramienta.</p>`;
    box.innerHTML = h;
    const typ = st.custom ? st.ttype : (m ? m.type : st.ttype);
    drawSample($('#tSample', box), st.h, st.w, typ);
    $$('[data-f]', box).forEach(b => b.onclick = () => { st.f = b.dataset.f; render(box); });
    $$('li[data-id]', box).forEach(li => li.onclick = () => { const mm = CAT.byId(li.dataset.id); st.id = mm.id; st.custom = false; if (!mm.w.some(w => Math.abs(w - st.w) < 1e-6)) st.w = mm.w[Math.min(mm.w.length - 1, Math.floor(mm.w.length / 2))]; if (!mm.colors.some(c => c.h === st.h)) { st.h = mm.colors[0].h; st.n = mm.colors[0].n; } render(box); });
    $$('[data-w]', box).forEach(b => b.onclick = () => { st.w = +b.dataset.w; render(box); });
    $$('.pal i[data-h]', box).forEach(i => i.onclick = () => { st.h = i.dataset.h; st.n = i.dataset.n; render(box); });
    const back = $('[data-back]', box); if (back) back.onclick = () => { st.id = null; render(box); };
    const cu = $('[data-custom]', box); if (cu) cu.onclick = () => { st.custom = true; render(box); };
    const ca = $('[data-cat]', box); if (ca) ca.onclick = () => { st.custom = false; st.id = null; render(box); };
    const tc = $('#tCol', box); if (tc) tc.oninput = e => { st.h = e.target.value; drawSample($('#tSample', box), st.h, st.w, st.ttype); };
    const tw = $('#tW', box); if (tw) tw.onchange = e => { st.w = +e.target.value; drawSample($('#tSample', box), st.h, st.w, st.ttype); };
    const tt = $('#tT', box); if (tt) tt.onchange = e => { st.ttype = e.target.value; drawSample($('#tSample', box), st.h, st.w, st.ttype); };
    $('[data-ok]', box).onclick = () => {
      if (!st.custom && !st.id) { toast('Elige un modelo o «Personalizado»'); return; }
      pushHistory('Herramienta');
      if (st.custom) { L.tool = null; L.ttype = st.ttype; } else { L.tool = { id: st.id, n: st.n }; L.ttype = null; }
      L.color = st.h; L.pen = st.w; closeDialog(); renderLayers(); draw(); markDirty(); if (S.view === 'plotter') schedulePlot(); toast(toolLabel(L));
    };
    $('[data-x]', box).onclick = closeDialog;
  };
  dialog('', render);
}
function layerAction(a) {
  const L = active(), i = L ? S.p.layers.indexOf(L) : -1;
  if (a === 'add') return addLayerDialog();
  if (a === 'man') { pushHistory(); const n = newLayer('manual', { name: 'Edición manual', frozen: [{ name: 'Trazos', strokes: [] }] }); S.p.layers.push(n); S.active = n.id; setTool('draw'); setView('studio'); toast('Dibuja con el dedo o el lápiz'); return; }
  if (!L) return;
  if (a === 'tech') { S.panes.studio = 'tech'; return setView('studio'); }
  if (a === 'ren') return renameLayer(L);
  pushHistory({ dup: 'Duplicar capa', up: 'Subir capa', down: 'Bajar capa', del: 'Eliminar capa', frz: 'Congelar capa', unf: 'Restaurar capa', split: 'Separar grupos' }[a] || 'Capas');
  if (a === 'dup') { const n = clone(L); n.id = uid(); n.name = L.name + ' copia'; S.p.layers.splice(i + 1, 0, n); S.active = n.id; }
  else if (a === 'up' && i < S.p.layers.length - 1) { [S.p.layers[i], S.p.layers[i + 1]] = [S.p.layers[i + 1], S.p.layers[i]]; }
  else if (a === 'down' && i > 0) { [S.p.layers[i], S.p.layers[i - 1]] = [S.p.layers[i - 1], S.p.layers[i]]; }
  else if (a === 'del') { S.p.layers.splice(i, 1); S.geom.delete(L.id); S.active = S.p.layers.length ? S.p.layers[Math.max(0, i - 1)].id : null; }
  else if (a === 'frz') { freeze(L); }
  else if (a === 'unf') { L.tech = L.src.tech; L.params = L.src.params; L.post = L.src.post; L.src = null; L.frozen = null; L.fv++; }
  else if (a === 'split') {
    const g = S.geom.get(L.id); const parts = g.groups.map(gr => { const n = clone(L); n.id = uid(); n.name = gr.name; n.params._solo = gr.name; if (gr.color) n.color = gr.color; else if (gr.fillColor) n.color = gr.fillColor; return n; });
    S.p.layers.splice(i, 1, ...parts); S.active = parts[parts.length - 1].id; toast(parts.length + ' capas independientes');
  }
  schedule(0); refreshPanels(); markDirty();
}
function addLayerDialog() {
  dialog(`<h2>Nueva capa</h2><p>Elige la técnica. Podrás cambiarla y combinarla con otras capas.</p><div class="opt">${Object.entries(SC.TECH).filter(([k]) => k !== 'manual').map(([k, t]) => `<button data-k="${k}"><small>${t.n}</small>${t.l}</button>`).join('')}<button data-k="manual"><small>—</small>Dibujo manual</button></div><div class="btns"><button class="btn q" data-x>Cancelar</button></div>`, box => {
    $$('[data-k]', box).forEach(b => b.onclick = () => {
      closeDialog(); pushHistory(); const k = b.dataset.k;
      const n = k === 'manual' ? newLayer('manual', { name: 'Edición manual', frozen: [{ name: 'Trazos', strokes: [] }] }) : newLayer(k);
      S.p.layers.push(n); S.active = n.id; S.panes.studio = 'tech'; schedule(0); markDirty(); setView('studio'); if (k === 'manual') setTool('draw');
    });
    $('[data-x]', box).onclick = closeDialog;
  });
}
async function renameLayer(L) { const n = await ask('Renombrar capa', 'Nombre', L.name); if (n) { pushHistory(); L.name = n; refreshPanels(); } }
function renderEdit() {
  const el = pane('edit'), L = active(); el.innerHTML = '';
  if (!L) return;
  el.innerHTML = `<p class="note">Usa la herramienta de selección (flecha) y toca trazos o superficies para seleccionarlos. Al eliminar, la capa se congela como geometría editable.</p>
  <div class="btns"><button class="btn" id="eSel"><svg><use href="#i-select"/></svg>Seleccionar</button><button class="btn q" id="eAll">Seleccionar todo en la capa</button><button class="btn q" id="eNone"${S.sel.length ? '' : ' disabled'}>Deseleccionar</button><button class="btn acc" id="eDel"${S.sel.length ? '' : ' disabled'}>Eliminar ${S.sel.length || ''}</button></div><h3>Trazados de «${esc(L.name)}»</h3>`;
  $('#eSel').onclick = () => setTool('select'); $('#eNone').onclick = () => { S.sel = []; updSel(); draw(); }; $('#eDel').onclick = deleteSel;
  $('#eAll').onclick = () => { const g = S.geom.get(L.id); if (!g) return; S.sel = []; g.groups.forEach((gr, gi) => { gr.strokes.forEach((_, i) => S.sel.push({ lid: L.id, gi, k: 's', i })); gr.fills.forEach((_, i) => S.sel.push({ lid: L.id, gi, k: 'f', i })); }); updSel(); draw(); };
  for (const d of SC.POST) el.append(ctl(d, L.post[d.k], (v, fin) => { L.post[d.k] = v; schedule(fin ? 0 : 140); markDirty(); }));
  const g = S.geom.get(L.id); el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: g ? metaText(g.meta) : '' }));
}

/* ---------------- PLOTTER: paneles ---------------- */
function renderPaper() {
  const el = pane('paper'), P = S.p.paper; el.innerHTML = ''; const d = paperDims(), m = mapping();
  const set = (k, rerender) => (v, fin) => { P[k] = v; if (fin) schedulePlot(); else draw(); markDirty(); if (rerender) { fitView(); renderPaper(); } };
  el.append(ctl({ t: 's', l: 'Formato', o: [['A6', 'A6 · 105 × 148'], ['A5', 'A5 · 148 × 210'], ['A4', 'A4 · 210 × 297'], ['A3', 'A3 · 297 × 420'], ['Carta', 'Carta · 216 × 279'], ['custom', 'Personalizado']] }, P.fmt, set('fmt', true)));
  el.append(ctl({ t: 's', l: 'Orientación', o: [['auto', 'Según la imagen'], ['v', 'Vertical'], ['h', 'Horizontal']] }, P.orient, set('orient', true)));
  if (P.fmt === 'custom') { el.append(ctl({ l: 'Ancho', min: 30, max: 1200, st: 1, u: 'mm' }, P.w, set('w', true))); el.append(ctl({ l: 'Alto', min: 30, max: 1200, st: 1, u: 'mm' }, P.h, set('h', true))); }
  el.append(ctl({ l: 'Márgenes', min: 0, max: 60, st: .5, u: 'mm' }, P.margin, set('margin')));
  el.append(ctl({ l: 'Escala dentro del área útil', min: .1, max: 1, st: .01 }, P.scale, set('scale')));
  const s = document.createElement('div'); s.className = 'stats';
  s.innerHTML = `<div><b>${d.w} × ${d.h}</b><small>Papel, mm</small></div><div><b>${(d.w - 2 * P.margin).toFixed(0)} × ${(d.h - 2 * P.margin).toFixed(0)}</b><small>Área útil, mm</small></div><div><b>${(DOCW * m.k).toFixed(1)} × ${(S.docH * m.k).toFixed(1)}</b><small>Dibujo, mm</small></div><div><b>${(1 / m.k).toFixed(2)}</b><small>u por mm</small></div>`;
  el.append(s);
}
function renderRoute() {
  const el = pane('route'), P = S.p.paper; el.innerHTML = '';
  const set = (k, rr) => (v, fin) => { P[k] = v; if (fin || typeof v !== 'number') schedulePlot(); markDirty(); if (rr) renderRoute(); if (k === 'showTravel' || k === 'showHeat') draw(); };
  const st = document.createElement('div'); st.id = 'plotStats'; el.append(st); fillPlotStats();
  const h = t => el.append(Object.assign(document.createElement('h3'), { textContent: t }));
  h('Superficies rellenas');
  el.append(ctl({ t: 's', l: 'Convertir rellenos en', o: [['tonal', 'Rayado tonal'], ['solido', 'Rayado sólido'], ['contorno', 'Solo contorno'], ['omitir', 'Omitir']] }, P.fillMode, set('fillMode', true)));
  el.append(ctl({ t: 'b', l: 'Contornear superficies' }, P.outline, set('outline')));
  el.append(ctl({ l: 'Solape del rayado', min: .3, max: 1.5, st: .01, u: '× punta' }, P.overlap, set('overlap')));
  el.append(ctl({ l: 'Separación mínima entre líneas', min: 0, max: 3, st: .05, u: 'mm' }, P.minSep, set('minSep')));
  el.append(ctl({ l: 'Ángulo del rayado', min: -90, max: 90, st: 1, u: '°' }, P.hatchAngle, set('hatchAngle')));
  h('Optimización');
  el.append(ctl({ t: 'b', l: 'Optimizar recorridos' }, P.optimize, set('optimize')));
  el.append(ctl({ t: 'b', l: 'Eliminar duplicados' }, P.dedupe, set('dedupe')));
  el.append(ctl({ t: 'b', l: 'Rayado continuo en zigzag' }, P.zigzag !== false, set('zigzag')));
  el.append(ctl({ t: 'b', l: 'No dibujar bajo superficies superiores' }, P.occlude !== false, set('occlude')));
  el.append(ctl({ l: 'Unir trazados a menos de', min: 0, max: 3, st: .05, u: 'mm' }, P.join, set('join')));
  el.append(ctl({ l: 'Eliminar trazos menores de', min: 0, max: 5, st: .05, u: 'mm' }, P.minPath, set('minPath')));
  el.append(ctl({ t: 's', l: 'Orden', o: [['color', 'Por color y herramienta'], ['capa', 'Por capa']] }, P.order, set('order')));
  h('Máquina');
  el.append(ctl({ l: 'Velocidad de dibujo', min: 5, max: 200, st: 1, u: 'mm/s' }, P.vDraw, set('vDraw')));
  el.append(ctl({ l: 'Velocidad de desplazamiento', min: 10, max: 400, st: 1, u: 'mm/s' }, P.vTravel, set('vTravel')));
  el.append(ctl({ l: 'Subida + bajada de pluma', min: 0, max: 2, st: .01, u: 's' }, P.penTime, set('penTime')));
  h('Vista');
  el.append(ctl({ t: 'b', l: 'Mostrar desplazamientos' }, P.showTravel, set('showTravel')));
  el.append(ctl({ t: 'b', l: 'Mapa de densidad y trazos diminutos' }, P.showHeat, set('showHeat')));
  const b = document.createElement('div'); b.className = 'btns';
  b.innerHTML = '<button class="btn pri" id="bPlotSvg">SVG para plotter</button><button class="btn q" id="bJob">Trabajo MATPLOT (.json)</button>';
  el.append(b); $('#bPlotSvg').onclick = () => quickExport('svg', 'plotter'); $('#bJob').onclick = exportJob;
  el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'Compatibilidad preparada para MATPLOT y Bambu Lab A1. La generación de G-code permanece desactivada hasta validar el sistema de control de la máquina.' }));
}
function fillPlotStats() {
  const st = $('#plotStats'); if (!st) return; const r = S.plot;
  if (!r) { st.innerHTML = '<p class="note">Calculando recorrido…</p>'; return; }
  const P = S.p.paper, T = r.totals, time = T.draw / P.vDraw + T.travel / P.vTravel + T.lifts * P.penTime;
  st.innerHTML = `<div class="stats"><div><b>${(T.draw / 1000).toFixed(1)} m</b><small>Longitud de dibujo</small></div><div><b>${fmtT(time)}</b><small>Tiempo estimado</small></div><div><b>${fmtN(T.lifts)}</b><small>Levantamientos de pluma</small></div><div><b>${(T.travel / 1000).toFixed(2)} m</b><small>Desplazamiento en vacío</small></div></div>` +
    r.tools.map(t => `<div class="sel"><span style="display:flex;gap:10px;align-items:center"><i style="width:18px;height:18px;background:${esc(t.color)};border:1px solid var(--line);display:inline-block"></i>${esc(nameForColor(t.color) || 'Herramienta ' + t.id)} · ${t.pen} mm</span><small style="color:var(--mute);font-variant-numeric:tabular-nums">${(t.stats.draw / 1000).toFixed(1)} m · ${fmtN(t.stats.lifts)} trazos${t.dupes ? ' · ' + t.dupes + ' dup.' : ''}</small></div>`).join('') +
    r.warnings.map(w => `<div class="warn">${esc(w.msg)}</div>`).join('');
}
function renderSim() {
  const el = pane('sim'); el.innerHTML = ''; const s = S.sim;
  if (!s) { el.innerHTML = '<p class="note">Calculando recorrido…</p>'; return; }
  el.innerHTML = `<div class="btns"><button class="btn pri" id="sPlay"><svg><use href="#i-${s.play ? 'pause' : 'play'}"/></svg>${s.play ? 'Pausa' : 'Reproducir'}</button><button class="btn q" id="sStop">Ver dibujo completo</button></div>
  <div class="row"><div class="top"><label for="sPos">Progreso</label><span id="sTime" style="font-variant-numeric:tabular-nums"></span></div><input type="range" id="sPos" min="0" max="1000" step="1" value="0"></div>`;
  el.append(ctl({ t: 's', l: 'Velocidad de simulación', o: [['1', 'Tiempo real'], ['5', '× 5'], ['20', '× 20'], ['100', '× 100'], ['500', '× 500']] }, String(s.speed), v => { s.speed = +v; }));
  el.append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'La cruz roja indica la posición de la pluma; la simulación sigue el orden optimizado y los tiempos de la máquina configurada.' }));
  $('#sPlay').onclick = () => { s.on = true; s.play = !s.play; if (s.t >= s.total) { s.t = 0; s.reset = true; } simLast = 0; if (s.play) simRaf = requestAnimationFrame(simLoop); renderSim(); draw(); };
  $('#sStop').onclick = () => { s.on = false; s.play = false; renderSim(); draw(); };
  $('#sPos').oninput = e => { s.on = true; s.play = false; s.t = e.target.value / 1000 * s.total; s.reset = true; draw(); updSimUI(); };
  updSimUI();
}
function updSimUI() { const s = S.sim; if (!s) return; const t = $('#sTime'), p = $('#sPos'); if (t) t.textContent = fmtT(s.t) + ' / ' + fmtT(s.total); if (p && document.activeElement !== p) p.value = Math.round(s.t / (s.total || 1) * 1000); if (!s.play && $('#sPlay') && $('#sPlay').textContent.includes('Pausa')) renderSim(); }
function renderPlotPanes() { if (S.view !== 'plotter') return; if (S.panes.plotter === 'route') fillPlotStats(); else if (S.panes.plotter === 'sim') renderSim(); else renderPaper(); updInfo(); }

/* ---------------- exportación ---------------- */
let DL = null;
async function downloads() { if (DL !== null) return DL; DL = false; try { if (window.claude && typeof window.claude.use === 'function') DL = (await window.claude.use('downloads')) || false; } catch (e) { DL = false; } return DL; }
const DL_OK = new Set('gif png jpg jpeg webp mp4 webm txt json md docx pptx epub csv html svg pdf xlsx zip'.split(' '));
async function saveFile(name, blob, share) {
  const dl = await downloads();
  if (dl) {
    let n = name, data = blob; const ext = name.split('.').pop().toLowerCase();
    if (!DL_OK.has(ext)) { data = await X.zip([{ name, data: blob }]); n = name + '.zip'; }
    try { await dl.save({ filename: n, data }); toast('Archivo entregado: ' + n); } catch (e) { const c = e && e.code; if (c !== 'declined') toast(c === 'host_unavailable' ? 'Este visor no puede guardar archivos: ábrelo en el navegador' : 'No se pudo guardar (' + (c || 'error') + ')', 3800); }
    return;
  }
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (share && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
}
const safeName = s => (String(s || 'mat-vector').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'mat-vector');
function sceneFromGeo(layers, geo, title) {
  const m = mapping(), mp = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = m.ox + a[i] * m.k; o[i + 1] = m.oy + a[i + 1] * m.k; } return o; };
  return { title, paper: { w: m.w, h: m.h }, meta: metaInfo(), layers: layers.map(L => ({ name: L.name, color: L.color, pen: L.pen, style: styleOf(L), tool: toolLabel(L), groups: ((geo.get(L.id) || { groups: [] }).groups).map(g => ({ name: g.name, color: g.color, fillColor: g.fillColor, strokes: g.strokes.map(mp), fills: g.fills.map(f => f.map(mp)) })) })) };
}
function sceneFromPlot(r, title) { return { title, paper: { w: r.paper.w, h: r.paper.h }, meta: metaInfo(), layers: r.tools.map(t => ({ name: `Herramienta ${t.id} ${nameForColor(t.color) || t.color} ${t.pen}mm`, color: t.color, pen: t.pen, style: styleForColor(t.color), tool: nameForColor(t.color), groups: [{ name: 'recorrido', strokes: t.paths }] })) }; }
function metaInfo() { return { app: 'MAT VECTOR ' + VERSION, project: S.p.name, date: new Date().toISOString(), units: 'mm', paper: paperDims(), layers: S.p.layers.map(l => ({ name: l.name, tech: l.tech, params: l.params, pen: l.pen, color: l.color, tool: toolLabel(l) })) }; }
function exportDialog() {
  if (!S.p) return toast('Abre un proyecto primero');
  const o = Object.assign({ fmt: 'svg', scope: 'all', geo: 'surf', final: true, dpi: 300, bez: false }, LS.get('exp', {}));
  const F = [['svg', 'SVG', 'vectorial'], ['pdf', 'PDF', 'vectorial'], ['dxf', 'DXF', 'CAD R12'], ['png', 'PNG', 'alta resolución'], ['json', 'JSON', 'geometría'], ['matvector', 'Proyecto', 'editable']];
  const opt = (k, list) => `<div class="opt" data-k="${k}">${list.map(([v, l, s]) => `<button data-v="${v}" aria-pressed="${String(o[k]) === String(v)}">${l}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  dialog(`<h2>Exportar</h2><p>${esc(S.p.name)} · ${paperDims().w} × ${paperDims().h} mm</p>
  <h3>Formato</h3>${opt('fmt', F)}
  <div id="exMore"><h3>Capas</h3>${opt('scope', [['all', 'Todas juntas'], ['active', 'Capa activa'], ['each', 'Cada capa', 'por separado']])}
  <h3>Geometría</h3>${opt('geo', [['surf', 'Superficies', 'rellenos vectoriales'], ['plot', 'Plotter', 'rayado y orden optimizado']])}
  <h3>Resolución</h3>${opt('final', [['true', 'Máxima', S.p.prep.resFinal + ' px'], ['false', 'Vista previa', S.p.prep.res + ' px']])}
  <div id="exBez"><h3>Curvas (SVG)</h3>${opt('bez', [['false', 'Polilíneas', 'máxima compatibilidad'], ['true', 'Bézier', 'curvas suaves']])}</div><div id="exDpi"><h3>PNG</h3>${opt('dpi', [['150', '150 ppp'], ['300', '300 ppp'], ['600', '600 ppp']])}</div></div>
  <div class="prog" id="exProg" hidden><i></i></div>
  <div class="btns"><button class="btn pri" data-go="share">Compartir</button><button class="btn" data-go="save">Guardar</button><button class="btn q" data-x>Cerrar</button></div>
  <p class="note">SVG, PDF y DXF contienen solo geometría vectorial, en milímetros reales, sin imágenes incrustadas.</p>`, box => {
    const upd = () => { $('#exMore', box).hidden = o.fmt === 'matvector'; $('#exDpi', box).hidden = o.fmt !== 'png'; $('#exBez', box).hidden = o.fmt !== 'svg'; };
    $$('.opt', box).forEach(g => $$('button', g).forEach(b => b.onclick = () => { o[g.dataset.k] = (g.dataset.k === 'final' || g.dataset.k === 'bez') ? b.dataset.v === 'true' : g.dataset.k === 'dpi' ? +b.dataset.v : b.dataset.v; $$('button', g).forEach(x => x.setAttribute('aria-pressed', x === b)); upd(); }));
    upd();
    $$('[data-go]', box).forEach(b => b.onclick = async () => { LS.set('exp', o); $$('[data-go]', box).forEach(x => x.disabled = true); try { await runExport(o, b.dataset.go === 'share', f => { const pg = $('#exProg', box); pg.hidden = false; $('i', pg).style.width = Math.round(f * 100) + '%'; }); closeDialog(); } catch (e) { console.error(e); toast('Error al exportar: ' + e.message, 4000); $$('[data-go]', box).forEach(x => x.disabled = false); } });
    $('[data-x]', box).onclick = closeDialog;
  });
}
async function runExport(o, share, prog) {
  const base = safeName(S.p.name);
  if (o.fmt === 'matvector') { await saveProject(); return saveFile(base + '.matvector', await projectFile(), share); }
  const L0 = active(), layers = o.scope === 'active' && L0 ? [L0] : S.p.layers.filter(l => l.visible);
  if (!layers.length) throw new Error('no hay capas visibles');
  prog(.05);
  const geo = o.final ? await computeFinal(layers, f => prog(.05 + f * .6)) : S.geom;
  const groups = o.scope === 'each' ? layers.map(l => [l]) : [layers], files = [];
  for (const set of groups) {
    const title = set.length === 1 && o.scope !== 'all' ? set[0].name : S.p.name;
    const scene = o.geo === 'plot' ? sceneFromPlot(await WK.plot(plotJob(set, geo)), title) : sceneFromGeo(set, geo, title);
    if (o.fmt === 'png' || (o.fmt !== 'dxf' && o.geo !== 'plot')) scene.background = null;
    const nm = base + (o.scope === 'all' ? '' : '_' + safeName(set[0].name)) + (o.geo === 'plot' ? '_plotter' : '');
    let blob;
    if (o.fmt === 'svg') { scene.bezier = !!o.bez; } if (o.fmt === 'svg') blob = new Blob([X.svg(scene)], { type: 'image/svg+xml' });
    else if (o.fmt === 'dxf') blob = new Blob([X.dxf(scene)], { type: 'application/dxf' });
    else if (o.fmt === 'pdf') blob = await X.pdf(scene);
    else if (o.fmt === 'png') { scene.background = '#ffffff'; blob = await X.png(scene, o.dpi); }
    else blob = new Blob([X.geometryJSON(scene, { params: { prep: S.p.prep, paper: S.p.paper } })], { type: 'application/json' });
    files.push({ name: nm + '.' + o.fmt, data: blob });
    prog(.7 + .3 * files.length / groups.length);
  }
  if (files.length === 1) return saveFile(files[0].name, files[0].data, share);
  return saveFile(base + '_capas_' + o.fmt + '.zip', await X.zip(files), share);
}
async function quickExport(fmt, geo) { try { busy(1); await runExport({ fmt, scope: 'all', geo: geo === 'plotter' ? 'plot' : 'surf', final: true, dpi: 300 }, true, () => { }); } catch (e) { toast('Error: ' + e.message); } finally { busy(-1); } }
async function exportJob() {
  busy(1);
  try {
    const layers = S.p.layers.filter(l => l.visible), geo = await computeFinal(layers), r = await WK.plot(plotJob(layers, geo)), P = S.p.paper, T = r.totals, rd = v => Math.round(v * 1000) / 1000;
    const job = { format: 'matplot.job', version: 1, generator: 'MAT VECTOR ' + VERSION, created: new Date().toISOString(), units: 'mm', origin: 'top-left', y_axis: 'down',
      machine: { target: 'MATPLOT · Bambu Lab A1 (adaptación pen plotter)', gcode: false, note: 'G-code deshabilitado hasta validar el sistema de control de la máquina.', speeds: { draw_mm_s: P.vDraw, travel_mm_s: P.vTravel, pen_up_down_s: P.penTime } },
      paper: { w: r.paper.w, h: r.paper.h, margin: r.paper.margin }, tools: r.tools.map(t => ({ id: t.id, color: t.color, pen_mm: t.pen, name: nameForColor(t.color) || null, type: (styleForColor(t.color) || {}).type || null })),
      sequence: r.tools.map(t => ({ tool: t.id, paths: t.paths.map(p => Array.from(p, rd)) })),
      stats: { draw_mm: rd(T.draw), travel_mm: rd(T.travel), pen_lifts: T.lifts, est_seconds: Math.round(T.draw / P.vDraw + T.travel / P.vTravel + T.lifts * P.penTime) }, warnings: r.warnings.map(w => w.msg), project: S.p.name };
    await saveFile(safeName(S.p.name) + '_matplot.json', new Blob([JSON.stringify(job)], { type: 'application/json' }), true);
  } catch (e) { toast('Error: ' + e.message); } finally { busy(-1); }
}

/* ---------------- diálogos ---------------- */
let dlgKey = null;
function dialog(html, bind) { const d = $('#dlg'), b = $('#dlgBox'); b.innerHTML = html; d.hidden = false; bind && bind(b); const f = $('input,button', b); if (f) f.focus(); dlgKey = e => { if (e.key === 'Escape') closeDialog(); }; document.addEventListener('keydown', dlgKey); }
function closeDialog() { $('#dlg').hidden = true; $('#dlgBox').innerHTML = ''; document.removeEventListener('keydown', dlgKey); }
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });
function ask(title, label, val) {
  return new Promise(res => dialog(`<h2>${esc(title)}</h2><label class="note" for="askIn">${esc(label)}</label><input class="tin" id="askIn" value="${esc(val || '')}" autocomplete="off"><div class="btns"><button class="btn pri" data-ok>Aceptar</button><button class="btn q" data-x>Cancelar</button></div>`, b => {
    const i = $('#askIn', b); setTimeout(() => { i.focus(); i.select(); }, 30);
    const ok = () => { const v = i.value.trim(); closeDialog(); res(v || null); };
    $('[data-ok]', b).onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); }; $('[data-x]', b).onclick = () => { closeDialog(); res(null); };
  }));
}
function confirmDlg(title, msg, okLabel) { return new Promise(res => dialog(`<h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="btns"><button class="btn acc" data-ok>${esc(okLabel || 'Aceptar')}</button><button class="btn q" data-x>Cancelar</button></div>`, b => { $('[data-ok]', b).onclick = () => { closeDialog(); res(true); }; $('[data-x]', b).onclick = () => { closeDialog(); res(false); }; })); }

/* ---------------- INICIO y BIBLIOTECA ---------------- */
const APP_URL = 'https://jonanmat.github.io/matvector/';
function renderInstall() {
  const el = $('#install'), standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  const embedded = window.top !== window.self, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (standalone || LS.get('installHidden', false) || (!ios && !embedded)) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = embedded
    ? `<button class="ib x" aria-label="Cerrar aviso"><svg><use href="#i-x"/></svg></button><h2>Úsala como app</h2><ol><li>Abre <a href="${APP_URL}">${APP_URL.replace('https://', '')}</a> en <b>Safari</b>.</li><li>Toca <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>.</li><li>Deja activado <b>Abrir como app web</b> y toca <b>Añadir</b>.</li></ol>`
    : `<button class="ib x" aria-label="Cerrar aviso"><svg><use href="#i-x"/></svg></button><h2>Instálala como app</h2><ol><li>Toca <b>Compartir</b> (cuadrado con flecha).</li><li><b>Añadir a pantalla de inicio</b>.</li><li>Deja activado <b>Abrir como app web</b> y toca <b>Añadir</b>.</li></ol><p class="note">Se abrirá a pantalla completa, sin barras de Safari, y funcionará sin conexión.</p>`;
  $('.x', el).onclick = () => { LS.set('installHidden', true); el.hidden = true; };
}
async function renderHome() {
  renderInstall();
  const list = (await DB.all('projects')).sort((a, b) => b.updated - a.updated), ul = $('#recent');
  const ct = $('#cont'), last = list[0];
  if (last) { ct.hidden = false; ct.innerHTML = `<img alt="" src="${last.thumb && last.thumb.startsWith('data:image/') ? last.thumb : 'data:,'}"><div><small>Continuar</small><b>${esc(last.name)}</b><button class="btn pri">Abrir en Estudio</button></div>`; ct.onclick = () => openProject(last.id); } else ct.hidden = true;
  $('#recCount').textContent = list.length ? list.length + ' proyecto' + (list.length > 1 ? 's' : '') : '';
  ul.innerHTML = list.length ? list.slice(0, 8).map(projRow).join('') : '<li class="empty" style="display:block;cursor:default">Aún no hay proyectos. Importa una imagen o prueba con una de las imágenes de prueba.</li>';
  bindProjRows(ul);
  const g = $('#tests'); if (!g.childElementCount) {
    for (const t of TI.list) { const b = document.createElement('button'); b.setAttribute('aria-label', 'Abrir ' + t.name); const c = TI.render(t.id, 300); c.style.objectFit = 'cover'; b.append(c); b.insertAdjacentHTML('beforeend', `<span>${esc(t.name)}</span><small>Prueba sintética</small>`); b.onclick = () => openTest(t.id); g.append(b); await tick(); }
  }
}
const projRow = p => `<li data-id="${esc(p.id)}"><img class="th" alt="" src="${p.thumb && p.thumb.startsWith('data:image/') ? p.thumb : 'data:,'}"><div><b>${esc(p.name)}</b><small>${new Date(p.updated).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })} · ${p.layers} capa${p.layers === 1 ? '' : 's'}</small></div><button class="ib" data-del aria-label="Eliminar ${esc(p.name)}"><svg><use href="#i-x"/></svg></button></li>`;
function bindProjRows(ul) {
  $$('li[data-id]', ul).forEach(li => { li.onclick = e => { if (e.target.closest('[data-del]')) return; openProject(li.dataset.id); }; const d = $('[data-del]', li); if (d) d.onclick = async () => { if (!(await confirmDlg('Eliminar proyecto', 'Se eliminarán el proyecto y su imagen original de este dispositivo.', 'Eliminar'))) return; await DB.del('projects', li.dataset.id); await DB.del('blobs', li.dataset.id); if (S.p && S.p.id === li.dataset.id) { S.p = null; S.img = null; $('#pname').value = ''; } renderHome(); renderLib(); }; });
}
async function renderLib() {
  const pp = pane('lproj'), list = (await DB.all('projects')).sort((a, b) => b.updated - a.updated);
  pp.innerHTML = `<div class="btns"><label class="btn q">Importar proyecto .matvector<input type="file" accept=".matvector,application/json" hidden id="impProj"></label></div><ul class="list">${list.length ? list.map(projRow).join('') : '<li class="empty" style="display:block">Sin proyectos guardados.</li>'}</ul>`;
  bindProjRows(pp); $('#impProj').onchange = e => { const f = e.target.files[0]; e.target.value = ''; importProject(f); };
  const pr = pane('lpre');
  pr.innerHTML = `<h3>Mis presets</h3><ul class="list">${S.userPresets.length ? S.userPresets.map(p => `<li data-id="${esc(p.id)}" style="grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(p.name)}</b><small>${p.layers.map(l => esc(SC.TECH[l.tech].l)).join(' + ')}</small></div><button class="ib" data-del aria-label="Eliminar preset"><svg><use href="#i-x"/></svg></button></li>`).join('') : '<li class="empty" style="display:block">Guarda técnicas desde Estudio → Técnica, o composiciones desde Presets.</li>'}</ul><h3>Incluidos · ${SC.PRESETS.length}</h3><ul class="list">${SC.PRESETS.map(p => `<li style="grid-template-columns:minmax(0,1fr) auto;cursor:default"><div><b>${esc(p.name)}</b><small>${esc(p.cat)} · ${p.layers.map(l => esc(SC.TECH[l.tech].l)).join(' + ')}</small></div></li>`).join('')}</ul>`;
  $$('li[data-id] [data-del]', pr).forEach(b => b.onclick = async () => { const id = b.closest('li').dataset.id; await DB.del('presets', id); S.userPresets = S.userPresets.filter(p => p.id !== id); renderLib(); });
  const pl = pane('lpal');
  const brands = [...new Set(CAT.CATALOG.map(m => m.brand))];
  pl.innerHTML = `<p class="note">Catálogo de ${CAT.CATALOG.length} herramientas reales de ${brands.length} marcas. Asígnalas a una capa en Capas (toca el color de la capa) o úsalas como paleta en Color → Paleta: Rotuladores. Los colores son aproximados.</p>${brands.map(b => `<h3>${esc(b)}</h3>${CAT.CATALOG.filter(m => m.brand === b).map(m => `<div class="row"><div class="top"><b style="font-weight:700">${esc(m.model)}</b><small class="note" style="margin:0">${esc(CAT.TYPES[m.type].l)} · ${m.w.map(w => String(w).replace('.', ',')).join(' / ')} mm</small></div><div class="pal" style="border:0;padding-bottom:4px">${m.colors.map(c => `<div class="c" title="${esc(c.n)}"><i style="background:${c.h};width:28px;height:28px"></i></div>`).join('')}</div></div>`).join('')}`).join('')}<h3>Mis paletas</h3>${SC.PENS.concat(S.palettes).map(p => `<div class="row"><div class="top"><b style="font-weight:500">${esc(p.name)}</b>${p.user ? `<button class="ib" data-pdel="${esc(p.id)}" aria-label="Eliminar paleta"><svg><use href="#i-x"/></svg></button>` : '<small class="note" style="margin:0">incluida</small>'}</div><div class="pal" style="border:0">${p.colors.map(c => `<div class="c"><i style="background:${esc(c)}"></i>${esc(c)}</div>`).join('')}</div></div>`).join('')}<div class="btns"><button class="btn pri" id="newPal"><svg><use href="#i-plus"/></svg>Nueva paleta</button></div>`;
  $$('[data-pdel]', pl).forEach(b => b.onclick = async () => { await DB.del('palettes', b.dataset.pdel); S.palettes = S.palettes.filter(p => p.id !== b.dataset.pdel); renderLib(); });
  $('#newPal').onclick = paletteDialog;
  const ps = pane('lset'), st = S.settings;
  ps.innerHTML = '';
  ps.append(ctl({ t: 's', l: 'Apariencia', o: [['auto', 'Automática'], ['light', 'Claro'], ['dark', 'Oscuro']] }, st.theme, v => { st.theme = v; LS.set('settings', st); applyTheme(); }));
  ps.append(ctl({ t: 'b', l: 'Simular textura de la herramienta' }, st.texture !== false, v => { st.texture = v; LS.set('settings', st); draw(); }));
  ps.append(ctl({ l: 'Vista previa por defecto', min: 400, max: 2000, st: 50, u: 'px' }, st.res, v => { st.res = v; LS.set('settings', st); }));
  ps.append(ctl({ l: 'Exportación por defecto', min: 800, max: 3200, st: 100, u: 'px' }, st.resFinal, v => { st.resFinal = v; LS.set('settings', st); }));
  ps.insertAdjacentHTML('beforeend', `<h3>Instalar en el iPhone</h3><p class="note">Abre MAT VECTOR en Safari, toca Compartir y elige «Añadir a pantalla de inicio». Se abrirá a pantalla completa con su propio icono y funcionará sin conexión.</p>
  <h3>Unidades</h3><p class="note">Los parámetros de técnica se expresan en «u»: milésimas del ancho de la imagen, para que el resultado no dependa de la resolución. En Plotter todo se convierte a milímetros reales.</p>
  <h3>Privacidad</h3><p class="note">Las imágenes y proyectos se guardan solo en este dispositivo (IndexedDB). No hay servidores, cuentas ni suscripciones.</p>
  <h3>Motor</h3><p class="note">MAT VECTOR ${VERSION} · Canny, Zhang-Suen, marching squares, k-means CIELAB, Voronoi ponderado (Lloyd), líneas de flujo por tensor de estructura, rayado por barrido poligonal, optimización de recorrido por vecino más próximo, oclusión entre capas. Procesamiento en ${WK.w ? 'Web Worker' : 'hilo principal'}.</p>
  <div class="btns"><button class="btn q" id="wipe">Borrar todos los datos locales</button></div>`);
  $('#wipe').onclick = async () => { if (!(await confirmDlg('Borrar datos', 'Se eliminarán todos los proyectos, presets y paletas de este dispositivo.', 'Borrar todo'))) return; for (const s of ['projects', 'blobs', 'presets', 'palettes']) await DB.clear(s); S.userPresets = []; S.palettes = []; S.p = null; toast('Datos eliminados'); renderLib(); };
}
function paletteDialog() {
  const cols = ['#111111', '#d7262e', '#1f5fbf'];
  const body = () => `<h2>Nueva paleta</h2><label class="note" for="palN">Nombre</label><input class="tin" id="palN" value="Mis rotuladores"><h3>Colores</h3><div class="pal" id="palC">${cols.map((c, i) => `<div class="c"><i style="background:${c}"></i><input type="color" value="${c}" data-i="${i}" aria-label="Color ${i + 1}"></div>`).join('')}<div class="c"><button class="ib" id="palAdd" aria-label="Añadir color" style="border:1px dashed var(--line);width:40px;height:40px"><svg><use href="#i-plus"/></svg></button></div></div><div class="btns"><button class="btn pri" data-ok>Guardar</button><button class="btn q" data-x>Cancelar</button></div>`;
  const bind = b => {
    $$('#palC input', b).forEach(i => i.oninput = e => { cols[+i.dataset.i] = e.target.value; i.previousElementSibling.style.background = e.target.value; });
    $('#palAdd', b).onclick = () => { const n = $('#palN', b).value; cols.push('#888888'); b.innerHTML = body(); $('#palN', b).value = n; bind(b); };
    $('[data-ok]', b).onclick = async () => { const p = { id: 'pal' + uid(), name: $('#palN', b).value.trim() || 'Paleta', colors: cols.slice(), user: true }; await DB.put('palettes', p.id, p); S.palettes.push(p); closeDialog(); renderLib(); };
    $('[data-x]', b).onclick = closeDialog;
  };
  dialog(body(), bind);
}

/* ---------------- navegación, panel inferior, herramientas ---------------- */
function coach() {
  if (LS.get('coachDone', false) || S.view !== 'studio') return;
  const c = $('#coach'); c.hidden = false;
  c.innerHTML = '<b>Cómo moverte</b>Pellizca para ampliar y arrastra para desplazar. Doble toque: ajustar a la pantalla. Mantén <b style="display:inline">Original</b> para ver la foto. Arrastra la barra gris para agrandar el panel.<small>Toca para cerrar</small>';
  c.onclick = () => { c.hidden = true; LS.set('coachDone', true); };
}
function setView(v) {
  if (['studio', 'layers', 'plotter'].includes(v) && !S.p) { toast('Importa una imagen o abre un proyecto'); v = 'home'; }
  if (S.editMode && v !== 'studio') { S.editMode = null; S.geoC = null; S.prepCache.clear(); schedule(0); }
  if (v !== 'plotter') stopSim();
  S.view = v;
  $$('#tabs button').forEach(b => { if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#page-home').hidden = v !== 'home'; $('#page-lib').hidden = v !== 'lib';
  const work = ['studio', 'layers', 'plotter'].includes(v);
  $('#sheet').hidden = !work; $('#tools').hidden = !work || v === 'plotter' || !!S.editMode;
  $('#segStudio').hidden = v !== 'studio'; $('#segLayers').hidden = v !== 'layers'; $('#segPlot').hidden = v !== 'plotter';
  $('#bExport').disabled = !S.p; $('#bExport').hidden = !S.p; document.body.classList.toggle('has-p', !!S.p && v !== 'home' && v !== 'lib');
  if (v === 'home') renderHome(); if (v === 'lib') renderLib();
  if (work) { setSheet(S.sheet, true); refreshPanels(); if (v === 'plotter') { fitView(); schedulePlot(); } }
  if (v !== 'studio') $('#coach').hidden = true; else setTimeout(coach, 600);
  updInfo(); draw();
}
function refreshPanels() {
  if (!S.p) return;
  const seg = { studio: '#segStudio', layers: '#segLayers', plotter: '#segPlot' }[S.view]; if (!seg) return;
  const cur = S.panes[S.view];
  $$(seg + ' button').forEach(b => b.setAttribute('aria-selected', b.dataset.p === cur));
  $$('#sheetBody .pane').forEach(p => p.hidden = p.id !== 'p-' + cur);
  if (cur === 'tech') renderTech(); else if (cur === 'prep') renderPrep(); else if (cur === 'mask') renderMask(); else if (cur === 'presets') renderPresets();
  else if (cur === 'layers') renderLayers(); else if (cur === 'edit') renderEdit();
  else if (cur === 'paper') renderPaper(); else if (cur === 'route') renderRoute(); else if (cur === 'sim') renderSim();
  updTools(); updInfo();
}
['#segStudio', '#segLayers', '#segPlot'].forEach(s => $$(s + ' button').forEach(b => b.onclick = () => {
  S.panes[S.view] = b.dataset.p;
  if (b.dataset.p === 'mask') setTool('mask'); else if (S.tool === 'mask') setTool('pan');
  if (b.dataset.p !== 'prep' && S.editMode) setEditMode(null);
  if (b.dataset.p === 'sim' && S.sim) { S.sim.on = true; } else if (S.sim && S.view === 'plotter') { S.sim.on = false; S.sim.play = false; }
  refreshPanels(); draw(); $('#sheetBody').scrollTop = 0;
}));
$$('#segLib button').forEach(b => b.onclick = () => { S.panes.lib = b.dataset.p; $$('#segLib button').forEach(x => x.setAttribute('aria-selected', x === b)); $$('#page-lib .pane').forEach(p => p.hidden = p.id !== 'p-' + b.dataset.p); });
$$('#tabs button').forEach(b => b.onclick = () => setView(b.dataset.v));
function setTool(t) { S.tool = t; if (t !== 'select') { S.sel = []; updSel(); } updTools(); draw(); }
function updTools() { $$('#tools [data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === S.tool)); $('#bSplit').setAttribute('aria-pressed', S.split); }
$$('#tools [data-tool]').forEach(b => b.onclick = () => { setTool(b.dataset.tool); if (b.dataset.tool === 'mask' && S.view === 'studio') { S.panes.studio = 'mask'; refreshPanels(); } });
$('#bDel').onclick = deleteSel;
$('#bSplit').onclick = () => { S.split = !S.split; if (!S.split) S.snapA = null; updTools(); draw(); };
$('#bFit').onclick = () => fitView();
const bb = $('#bBefore'); const bOn = e => { e.preventDefault(); S.before = true; draw(); }, bOff = () => { S.before = false; draw(); };
bb.addEventListener('pointerdown', bOn); bb.addEventListener('pointerup', bOff); bb.addEventListener('pointerleave', bOff); bb.addEventListener('pointercancel', bOff);
bb.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') bOn(e); }); bb.addEventListener('keyup', bOff);
const SHEET = { min: () => ($('#tools').hidden ? 70 : 130), mid: () => Math.round(innerHeight * .44), max: () => Math.round(innerHeight * .78) };
function setSheet(s, quiet) { S.sheet = s; document.documentElement.style.setProperty('--sh', SHEET[s]() + 'px'); if (!quiet) setTimeout(() => { fitView(); }, 240); }
(() => {
  const g = $('#grab'), sh = $('#sheet'); let y0 = 0, h0 = 0, moved = false;
  g.addEventListener('pointerdown', e => { g.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = sh.getBoundingClientRect().height; moved = false; sh.classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (!g.hasPointerCapture(e.pointerId)) return; const d = y0 - e.clientY; if (Math.abs(d) > 4) moved = true; document.documentElement.style.setProperty('--sh', clamp(h0 + d, 90, innerHeight * .85) + 'px'); });
  g.addEventListener('pointerup', e => {
    sh.classList.remove('drag'); const h = sh.getBoundingClientRect().height;
    if (!moved) return setSheet(S.sheet === 'min' ? 'mid' : S.sheet === 'mid' ? 'max' : 'min');
    const best = Object.keys(SHEET).sort((a, b) => Math.abs(SHEET[a]() - h) - Math.abs(SHEET[b]() - h))[0]; setSheet(best);
  });
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSheet(S.sheet === 'min' ? 'mid' : S.sheet === 'mid' ? 'max' : 'min'); } });
  addEventListener('resize', () => { if (!$('#sheet').hidden) setSheet(S.sheet, true); });
})();
function updInfo() {
  const el = $('#info'); if (!S.p || !['studio', 'layers', 'plotter'].includes(S.view)) { el.textContent = ''; return; }
  const d = paperDims();
  if (S.view === 'plotter' && S.plot) { const T = S.plot.totals; el.textContent = `${S.p.paper.fmt === 'custom' ? 'Papel' : S.p.paper.fmt} · ${d.w} × ${d.h} mm\n${(T.draw / 1000).toFixed(1)} m · ${fmtN(T.lifts)} trazos`; el.style.whiteSpace = 'pre'; return; }
  let pa = 0, pt = 0, fa = 0; for (const L of S.p.layers) { if (!L.visible) continue; const g = S.geom.get(L.id); if (g) { pa += g.meta.paths; pt += g.meta.points; fa += g.meta.fills || 0; } }
  el.style.whiteSpace = 'pre'; el.textContent = `${fmtN(pa)} trazados${fa ? ' · ' + fmtN(fa) + ' superficies' : ''}\n${fmtN(pt)} puntos · ${(DOCW * mapping().k).toFixed(0)} × ${(S.docH * mapping().k).toFixed(0)} mm`;
}
$('#bUndo').onclick = () => { if (lp.fired) { lp.fired = false; return; } undo(); }; $('#bRedo').onclick = redo;
const lp = { t: 0, fired: false }; $('#bUndo').addEventListener('pointerdown', () => { lp.fired = false; clearTimeout(lp.t); lp.t = setTimeout(() => { lp.fired = true; historyDialog(); }, 550); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('#bUndo').addEventListener(ev, () => clearTimeout(lp.t))); $('#bExport').onclick = exportDialog;
$('#pname').onchange = e => { if (!S.p) return; S.p.name = e.target.value.trim() || 'Proyecto'; markDirty(); };
document.addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel.length) deleteSel();
});
$$('[data-imp]').forEach(i => i.onchange = e => { const f = e.target.files[0]; e.target.value = ''; importFile(f); });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) importFile(f); });
function applyTheme() { const t = S.settings.theme; if (t === 'auto') { if (!applyTheme.host) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', applyTheme.host); } else document.documentElement.setAttribute('data-theme', t); draw(); }
applyTheme.host = document.documentElement.getAttribute('data-theme');
new MutationObserver(() => { if (S.settings.theme === 'auto') { applyTheme.host = document.documentElement.getAttribute('data-theme'); } draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => draw());

/* ---------------- arranque ---------------- */
(async () => {
  applyTheme(); updUndo(); setView('home');
  S.userPresets = ((await DB.all('presets')) || []).sort((a, b) => (b.id > a.id ? 1 : -1));
  S.palettes = (await DB.all('palettes')) || [];
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { try {
    navigator.serviceWorker.register('sw.js').then(reg => { reg.addEventListener('updatefound', () => { const nw = reg.installing; if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Nueva versión instalada. Cierra y vuelve a abrir la app.', 5000); }); }); }).catch(() => { });
  } catch (e) { } }
  window.MV = { S, setView, openTest, process, runExport, saveFile, applyPreset, SC, E, X, fitView, schedulePlot, exportJob };
})();
})();
