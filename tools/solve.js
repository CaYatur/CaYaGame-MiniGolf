#!/usr/bin/env node
'use strict';
/*
 * Delik çözücü (geliştirme aracı): her delik için par içinde bitiren bir vuruş dizisi arar ve
 * js/solutions.js dosyasına yazar. Oyun bu çözümleri menü arka planında oynatır; testler de her deliğin
 * gerçekten par içinde bitirilebildiğini bu çözümleri yeniden oynatarak denetler.
 *
 *   node tools/solve.js            # hepsi
 *   node tools/solve.js meadow-5   # tek delik (öteki çözümler korunur)
 */
const fs = require('node:fs');
const path = require('node:path');
const MG = require('../js/util.js');
require('../js/physics.js');
require('../js/courses.js');

const OUT = path.join(__dirname, '..', 'js', 'solutions.js');
const P = MG.PHYS;
const CELL = 10;

function field(H) {
  const b = H.bounds; const W = Math.ceil((b.x1 - b.x0) / CELL) + 1; const Hh = Math.ceil((b.y1 - b.y0) / CELL) + 1;
  const cost = new Float32Array(W * Hh).fill(-1);
  const cx = (i) => b.x0 + i * CELL; const cy = (j) => b.y0 + j * CELL;
  const tmp = { x: 0, y: 0, t: 0 };
  const statics = H.segs.slice();
  H.movers.forEach((m) => { if (m.type === 'windmill') { /* bloklar zaten segs içinde */ } });
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const x = cx(i), y = cy(j);
    if (!MG.U.inPoly(H.shape, x, y)) continue;
    const s = MG.surfaceAt(H, x, y);
    if (s.water) continue;
    let blocked = false;
    for (const sg of statics) { MG.U.closest(x, y, sg.ax, sg.ay, sg.bx, sg.by, tmp); if (MG.U.dist(x, y, tmp.x, tmp.y) < P.R * 0.9) { blocked = true; break; } }
    for (const p of H.posts) if (MG.U.dist(x, y, p.x, p.y) < p.r + P.R * 0.9) blocked = true;
    if (blocked) continue;
    cost[j * W + i] = s.type === 'sand' ? 3 : s.type === 'ice' ? 0.8 : 1;
  }
  const dist = new Float64Array(W * Hh).fill(Infinity);
  const idx = (x, y) => { const i = Math.round((x - b.x0) / CELL), j = Math.round((y - b.y0) / CELL); return i >= 0 && j >= 0 && i < W && j < Hh ? j * W + i : -1; };
  const heap = [];
  const push = (k, d) => { if (d < dist[k]) { dist[k] = d; heap.push([d, k]); } };
  const start = idx(H.cup.x, H.cup.y); push(start, 0);
  const portalsByB = H.portals.map((p) => ({ a: idx(p.a.x, p.a.y), b: idx(p.b.x, p.b.y) }));
  while (heap.length) {
    let bi = 0; for (let q = 1; q < heap.length; q++) if (heap[q][0] < heap[bi][0]) bi = q;
    const [d, k] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    if (d > dist[k]) continue;
    const i = k % W, j = (k / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
      const nk = nj * W + ni; if (cost[nk] < 0) continue;
      push(nk, d + cost[nk] * (di && dj ? 1.414 : 1) * CELL);
    }
    for (const p of portalsByB) if (p.b >= 0 && Math.abs(p.b - k) < 1 + W && (p.b === k)) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ak = p.a + dj * W + di; if (ak >= 0 && ak < dist.length) push(ak, d + 5); }
  }
  // portal b hücresi engelli olabilir: çevresine bak
  return (x, y) => { const k = idx(x, y); if (k < 0) return 1e6; let best = dist[k]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const kk = k + dj * W + di; if (kk >= 0 && kk < dist.length && dist[kk] < best) best = dist[kk] + CELL; } return best; };
}

function solve(def, opts = {}) {
  const H = MG.compileHole(def);
  const f = field(H);
  const hasMovers = H.movers.length > 0;
  const angles = opts.angles || 120;
  const powers = [0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.47, 0.54, 0.62, 0.7, 0.78, 0.86, 0.93, 1];
  const waits = hasMovers ? [0, 0.35, 0.7, 1.05, 1.4, 1.75] : [0];
  const beam = opts.beam || 10;
  const maxDepth = opts.maxDepth || def.par + 1;
  let states = [{ x: H.tee.x, y: H.tee.y, t: 0, shots: [] }];
  let sims = 0;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const cands = [];
    for (const st of states) {
      for (const w of waits) {
        for (let ai = 0; ai < angles; ai++) {
          const a = MG.U.round((ai / angles) * Math.PI * 2 - Math.PI, 4);
          for (const p of powers) {
            const t0 = MG.U.round(st.t + w, 3);
            const r = MG.simulateShot(H, st, a, p, t0); sims++;
            const shots = st.shots.concat([[a, p, t0]]);
            if (r.result === 'sunk') return { shots, sims, strokes: depth };
            if (r.result !== 'rest') continue;
            cands.push({ x: r.x, y: r.y, t: MG.U.round(r.t1, 3), shots, h: f(r.x, r.y) + r.time * 2 });
          }
        }
      }
    }
    cands.sort((A, B) => A.h - B.h);
    const pick = [];
    for (const c of cands) { if (pick.every((q) => MG.U.dist(q.x, q.y, c.x, c.y) > 18)) pick.push(c); if (pick.length >= beam) break; }
    states = pick;
    if (!states.length) break;
  }
  return { shots: null, sims, strokes: Infinity };
}

function main() {
  const only = process.argv.slice(2);
  let existing = {};
  if (fs.existsSync(OUT)) { try { delete require.cache[require.resolve(OUT)]; require(OUT); existing = Object.assign({}, MG.SOLUTIONS || {}); } catch (e) { existing = {}; } }
  const out = only.length ? existing : {};
  const report = [];
  for (const c of MG.COURSES) for (const h of c.holes) {
    if (only.length && !only.includes(h.id) && !only.includes(c.id)) continue;
    const t = Date.now();
    let r = solve(h);
    if (!r.shots) r = solve(h, { angles: 240, beam: 16, maxDepth: h.par + 2 });
    out[h.id] = r.shots;
    report.push(`${h.id.padEnd(10)} par ${h.par}  çözüm ${r.strokes === Infinity ? 'YOK' : r.strokes}  (${r.sims} sim, ${Date.now() - t} ms)`);
    console.log(report[report.length - 1]);
  }
  const body = Object.keys(out).sort().map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(out[k])},`).join('\n');
  fs.writeFileSync(OUT, `/*\n * tools/solve.js ile üretildi: her deliği par içinde bitiren bir vuruş dizisi [açı, güç, delik saati].\n * Menü arka planı bunları oynatır; testler her deliğin çözülebildiğini bunlarla denetler.\n */\n(function (root) {\n  'use strict';\n  var MG = root.MG = root.MG || {};\n  MG.SOLUTIONS = {\n${body}\n  };\n  if (typeof module === 'object' && module.exports) module.exports = MG;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
}

if (require.main === module) main();
module.exports = { solve, field };
