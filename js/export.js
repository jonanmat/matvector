/* MAT VECTOR — export.js: SVG, DXF, PDF, PNG, JSON, ZIP. Todas las salidas en milímetros reales. */
(function (G) {
'use strict';
const f3 = v => (Math.round(v * 1000) / 1000).toString();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
/* polilínea → curvas Bézier cúbicas (Catmull-Rom centrípeta simplificada) */
function bezD(p, close) {
  const n = p.length >> 1; if (n < 3) return null;
  const P = i => close ? [p[2 * ((i + n) % n)], p[2 * ((i + n) % n) + 1]] : [p[2 * Math.max(0, Math.min(n - 1, i))], p[2 * Math.max(0, Math.min(n - 1, i)) + 1]];
  let d = 'M' + f3(p[0]) + ' ' + f3(p[1]); const m = close ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), e = P(i + 2);
    d += 'C' + f3(b[0] + (c[0] - a[0]) / 6) + ' ' + f3(b[1] + (c[1] - a[1]) / 6) + ' ' + f3(c[0] - (e[0] - b[0]) / 6) + ' ' + f3(c[1] - (e[1] - b[1]) / 6) + ' ' + f3(c[0]) + ' ' + f3(c[1]);
  }
  return close ? d + 'Z' : d;
}
function pathD(list, close, bez) {
  let d = '';
  for (const p of list) {
    if (p.length < 4) continue;
    if (bez) { const b = bezD(p, close); if (b) { d += b; continue; } }
    d += 'M' + f3(p[0]) + ' ' + f3(p[1]);
    for (let i = 2; i < p.length; i += 2) d += 'L' + f3(p[i]) + ' ' + f3(p[i + 1]);
    if (close) d += 'Z';
  }
  return d;
}
/* scene = { paper:{w,h}, meta:{}, layers:[{ name, color, pen, groups:[{name,color,strokes,fills,fillColor}] }] } (mm) */
function svg(scene) {
  const { w, h } = scene.paper; let o = '';
  o += '<?xml version="1.0" encoding="UTF-8"?>\n';
  o += `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f3(w)}mm" height="${f3(h)}mm" viewBox="0 0 ${f3(w)} ${f3(h)}">\n`;
  o += `<title>${esc(scene.title || 'MAT VECTOR')}</title>\n<metadata>${esc(JSON.stringify(scene.meta || {}))}</metadata>\n`;
  if (scene.background) o += `<rect width="${f3(w)}" height="${f3(h)}" fill="${scene.background}"/>\n`;
  scene.layers.forEach((L, li) => {
    const op = L.style && L.style.alpha < 1 ? ` opacity="${L.style.alpha}"` : '';
    o += `<g id="capa-${li + 1}" inkscape:groupmode="layer" inkscape:label="${esc(L.name)}"${L.tool ? ` data-herramienta="${esc(L.tool)}"` : ''}${op}>\n`;
    for (const g of L.groups) {
      const col = g.color || L.color;
      if (g.fills && g.fills.length) {
        const d = g.fills.map(f => pathD(f, true, scene.bezier)).join('');
        if (d) o += `<path d="${d}" fill="${g.fillColor || col}" fill-rule="evenodd" stroke="none" data-grupo="${esc(g.name || '')}"/>\n`;
      }
      if (g.strokes && g.strokes.length) {
        const d = pathD(g.strokes, false, scene.bezier);
        if (d) o += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f3(L.pen || .3)}" stroke-linecap="round" stroke-linejoin="round" data-grupo="${esc(g.name || '')}"/>\n`;
      }
    }
    o += '</g>\n';
  });
  return o + '</svg>\n';
}
/* DXF R12 (AC1009), unidades mm, eje Y hacia arriba */
const ACI = [[1, [255, 0, 0]], [2, [255, 255, 0]], [3, [0, 255, 0]], [4, [0, 255, 255]], [5, [0, 0, 255]], [6, [255, 0, 255]], [7, [0, 0, 0]], [8, [128, 128, 128]], [9, [192, 192, 192]], [30, [255, 127, 0]], [40, [255, 191, 0]], [14, [127, 0, 0]], [94, [0, 127, 0]], [154, [0, 63, 127]], [200, [127, 0, 255]]];
function aci(hex) { const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; let best = 7, bd = Infinity; for (const [i, [R, Gg, B]] of ACI) { const d = (r - R) ** 2 + (g - Gg) ** 2 + (b - B) ** 2; if (d < bd) { bd = d; best = i; } } return best; }
function dxfName(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 31) || 'CAPA'; }
function dxf(scene) {
  const { w, h } = scene.paper, out = [], P = (c, v) => out.push(c, v);
  const names = scene.layers.map((L, i) => dxfName((i + 1) + '_' + L.name));
  P(0, 'SECTION'); P(2, 'HEADER'); P(9, '$ACADVER'); P(1, 'AC1009'); P(9, '$INSUNITS'); P(70, 4);
  P(9, '$EXTMIN'); P(10, 0); P(20, 0); P(9, '$EXTMAX'); P(10, f3(w)); P(20, f3(h)); P(0, 'ENDSEC');
  P(0, 'SECTION'); P(2, 'TABLES'); P(0, 'TABLE'); P(2, 'LTYPE'); P(70, 1); P(0, 'LTYPE'); P(2, 'CONTINUOUS'); P(70, 0); P(3, 'Solid line'); P(72, 65); P(73, 0); P(40, 0); P(0, 'ENDTAB');
  P(0, 'TABLE'); P(2, 'LAYER'); P(70, names.length);
  scene.layers.forEach((L, i) => { P(0, 'LAYER'); P(2, names[i]); P(70, 0); P(62, aci(L.color || '#000000')); P(6, 'CONTINUOUS'); });
  P(0, 'ENDTAB'); P(0, 'ENDSEC');
  P(0, 'SECTION'); P(2, 'ENTITIES');
  const poly = (ly, p, closed, col) => {
    if (p.length < 4) return;
    P(0, 'POLYLINE'); P(8, ly); if (col != null) P(62, col); P(66, 1); P(10, 0); P(20, 0); P(30, 0); P(70, closed ? 1 : 0);
    for (let i = 0; i < p.length; i += 2) { P(0, 'VERTEX'); P(8, ly); P(10, f3(p[i])); P(20, f3(h - p[i + 1])); P(30, 0); }
    P(0, 'SEQEND'); P(8, ly);
  };
  scene.layers.forEach((L, i) => {
    for (const g of L.groups) {
      const col = g.color && g.color !== L.color ? aci(g.color) : null;
      for (const s of g.strokes || []) poly(names[i], s, false, col);
      for (const f of g.fills || []) for (const r of f) poly(names[i], r, true, g.fillColor ? aci(g.fillColor) : col);
    }
  });
  P(0, 'ENDSEC'); P(0, 'EOF');
  let s = ''; for (let i = 0; i < out.length; i += 2) s += out[i] + '\n' + out[i + 1] + '\n';
  return s;
}
/* PDF 1.4 vectorial, una página del tamaño del papel */
async function pdf(scene) {
  const { w, h } = scene.paper, k = 72 / 25.4, W = w * k, H = h * k, n2 = v => (Math.round(v * 100) / 100).toString();
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => n2(v)).join(' '); };
  const parts = ['1 J 1 j\n'];
  if (scene.background) parts.push(rgb(scene.background) + ' rg 0 0 ' + n2(W) + ' ' + n2(H) + ' re f\n');
  for (const L of scene.layers) for (const g of L.groups) {
    const col = g.color || L.color || '#000000';
    if (g.fills && g.fills.length) {
      let s = rgb(g.fillColor || col) + ' rg\n';
      for (const f of g.fills) for (const r of f) { if (r.length < 6) continue; s += n2(r[0] * k) + ' ' + n2(H - r[1] * k) + ' m\n'; for (let i = 2; i < r.length; i += 2) s += n2(r[i] * k) + ' ' + n2(H - r[i + 1] * k) + ' l\n'; s += 'h\n'; }
      parts.push(s + 'f*\n');
    }
    if (g.strokes && g.strokes.length) {
      let s = rgb(col) + ' RG ' + n2((L.pen || .3) * k) + ' w\n', c = 0;
      for (const p of g.strokes) {
        if (p.length < 4) continue;
        s += n2(p[0] * k) + ' ' + n2(H - p[1] * k) + ' m\n'; for (let i = 2; i < p.length; i += 2) s += n2(p[i] * k) + ' ' + n2(H - p[i + 1] * k) + ' l\n';
        if (++c % 400 === 0) { s += 'S\n'; parts.push(s); s = ''; }
      }
      parts.push(s + 'S\n');
    }
  }
  const enc = new TextEncoder();
  let content = enc.encode(parts.join('')), filter = '';
  if (typeof CompressionStream !== 'undefined') {
    try { const cs = new Blob([content]).stream().pipeThrough(new CompressionStream('deflate')); content = new Uint8Array(await new Response(cs).arrayBuffer()); filter = '/Filter /FlateDecode '; } catch (e) { /* sin compresión */ }
  }
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(W)} ${n2(H)}] /Contents 4 0 R /Resources << >> >>`,
    null,
    `<< /Title (${(scene.title || 'MAT VECTOR').replace(/[()\\]/g, '').replace(/[^\x20-\x7e]/g, '?')}) /Producer (MAT VECTOR) /Creator (MAT VECTOR) >>`
  ];
  const chunks = [], offs = []; let pos = 0;
  const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); pos += u.length; };
  push('%PDF-1.4\n'); push(new Uint8Array([37, 226, 227, 207, 211, 10]));
  objs.forEach((o, i) => {
    offs.push(pos);
    if (i === 3) { push(`4 0 obj\n<< ${filter}/Length ${content.length} >>\nstream\n`); push(content); push('\nendstream\nendobj\n'); }
    else push(`${i + 1} 0 obj\n${o}\nendobj\n`);
  });
  const xref = pos;
  let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`; for (const o of offs) x += String(o).padStart(10, '0') + ' 00000 n \n';
  push(x + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}
/* textura de herramienta: patrón de grano (papel/mina/tinta) en el color de la herramienta */
const INK = new Map();
function inkTile(color, type, grain) {
  const key = color + '|' + type + '|' + grain; if (INK.has(key)) return INK.get(key);
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), id = x.createImageData(N, N), d = id.data;
  const n = parseInt(String(color).replace('#', ''), 16), R = n >> 16 & 255, Gc = n >> 8 & 255, B = n & 255;
  let s = 1234567; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = 16, grid = new Float32Array(g * g); for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const vn = (u, v) => { const x0 = Math.floor(u) % g, y0 = Math.floor(v) % g, fx = u - Math.floor(u), fy = v - Math.floor(v), x1 = (x0 + 1) % g, y1 = (y0 + 1) % g; const a = grid[y0 * g + x0], b = grid[y0 * g + x1], cc = grid[y1 * g + x0], dd = grid[y1 * g + x1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy; };
  for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
    let a;
    if (type === 'boli') a = rnd() < grain * .22 ? .35 : 1 - rnd() * grain * .3;
    else { const tooth = vn(xx / 8, y / 8) * .55 + vn(xx / 3 + 7, y / 3 + 3) * .3 + rnd() * .35, streak = (type === 'portaminas' || type === 'lapiz') ? vn((xx + y * .35) / 2, 0) * .25 : 0; a = 1 - grain * Math.min(1, Math.max(0, tooth + streak - .25) * 1.25); }
    const o = 4 * (y * N + xx); d[o] = R; d[o + 1] = Gc; d[o + 2] = B; d[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }
  x.putImageData(id, 0, 0); INK.set(key, c); return c;
}
/* devuelve el estilo de relleno/trazo; unitMM = milímetros por unidad del contexto */
function inkPaint(ctx, color, st, unitMM) {
  if (!st || !(st.grain > 0)) return color;
  const p = ctx.createPattern(inkTile(color, st.type, st.grain), 'repeat'), s = .12 / (unitMM || 1);
  try { if (p.setTransform) p.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0])); } catch (e) { }
  return p;
}
/* PNG de alta resolución (raster solo para visualización; el vector va en SVG/PDF/DXF) */
async function png(scene, dpi) {
  const { w, h } = scene.paper; let s = dpi / 25.4; const maxPx = 16e6;
  if (w * s * h * s > maxPx) s = Math.sqrt(maxPx / (w * h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  const x = c.getContext('2d'); x.fillStyle = scene.background || '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  x.setTransform(s, 0, 0, s, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const L of scene.layers) for (const g of L.groups) {
    const col = g.color || L.color, st = L.style;
    x.globalAlpha = st ? st.alpha : 1; x.globalCompositeOperation = st ? st.blend : 'source-over';
    if (g.fills && g.fills.length) { const p = new Path2D(); for (const f of g.fills) for (const r of f) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); } x.fillStyle = inkPaint(x, g.fillColor || col, st, 1); x.fill(p, 'evenodd'); }
    if (g.strokes && g.strokes.length) { const p = new Path2D(); for (const q of g.strokes) { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); } x.strokeStyle = inkPaint(x, col, st, 1); x.lineWidth = L.pen || .3; x.stroke(p); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
  return await new Promise(r => c.toBlob(r, 'image/png'));
}
function geometryJSON(scene, extra) {
  const r = v => Math.round(v * 1000) / 1000;
  return JSON.stringify(Object.assign({ format: 'matvector.geometry', version: 1, units: 'mm', paper: scene.paper, title: scene.title, meta: scene.meta,
    layers: scene.layers.map(L => ({ name: L.name, color: L.color, pen: L.pen, tool: L.tool || null, groups: L.groups.map(g => ({ name: g.name, color: g.color || L.color, fillColor: g.fillColor, strokes: (g.strokes || []).map(p => Array.from(p, r)), fills: (g.fills || []).map(f => f.map(q => Array.from(q, r))) })) })) }, extra || {}));
}
/* ZIP sin compresión (store) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const f of files) {
    const data = f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : typeof f.data === 'string' ? enc.encode(f.data) : new Uint8Array(f.data);
    const name = enc.encode(f.name), crc = crc32(data), lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = cen.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
G.MVExport = { svg, dxf, pdf, png, geometryJSON, zip, crc32, inkPaint, inkTile };
})(typeof self !== 'undefined' ? self : globalThis);
