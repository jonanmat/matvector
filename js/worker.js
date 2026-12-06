/* MAT VECTOR — worker.js: procesamiento en segundo plano */
importScripts('engine.js');
let IMG = null, KEY = null;
function transferables(groups) {
  const t = [];
  for (const g of groups) { for (const s of g.strokes || []) t.push(s.buffer); for (const f of g.fills || []) for (const r of f) t.push(r.buffer); }
  return t;
}
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'image') { IMG = new MVEngine.Img(m.w, m.h, new Uint8ClampedArray(m.rgba), m.docW); KEY = m.key; self.postMessage({ type: 'image-ok', key: KEY }); return; }
    if (m.type === 'run') {
      if (!IMG || m.key !== KEY) { self.postMessage({ type: 'need-image', id: m.id }); return; }
      for (const job of m.jobs) {
        const r = MVEngine.run(IMG, job);
        self.postMessage({ type: 'result', id: m.id, layerId: job.layerId, hash: job.hash, groups: r.groups, meta: r.meta }, transferables(r.groups));
      }
      self.postMessage({ type: 'done', id: m.id }); return;
    }
    if (m.type === 'plot') {
      const r = MVEngine.plotPrepare(m.job);
      const t = []; for (const tl of r.tools) for (const p of tl.paths) t.push(p.buffer);
      self.postMessage({ type: 'plot', id: m.id, plot: r }, t); return;
    }
  } catch (err) { self.postMessage({ type: 'error', id: m.id, message: String(err && err.stack || err) }); }
};
