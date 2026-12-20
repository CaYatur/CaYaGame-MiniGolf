#!/usr/bin/env node
'use strict';
/*
 * Geliştirme aracı: deliklerin oyundaki çizimini PNG olarak kaydeder (tarayıcı gerekmez).
 *   node tools/shot.js out/ meadow-1 beach-3      # tek tek, 1280x720
 *   node tools/shot.js out/ --sheet               # bütün deliklerin bir arada önizlemesi
 *   node tools/shot.js out/ --solution neon-9     # çözüm yolu ve topun son yeriyle
 */
const fs = require('node:fs');
const path = require('node:path');
const { RasterCanvas } = require('./raster');

globalThis.document = { createElement: () => new RasterCanvas(1, 1) };
const MG = require('../js/util.js');
['physics', 'courses', 'data', 'match', 'render', 'solutions'].forEach((f) => require('../js/' + f + '.js'));

const args = process.argv.slice(2);
const out = args[0] || 'out';
fs.mkdirSync(out, { recursive: true });
const flags = new Set(args.filter((a) => a.startsWith('--')));
let ids = args.slice(1).filter((a) => !a.startsWith('--'));
if (!ids.length) ids = Object.keys(MG.HOLES);

function render(id, w, h, opts = {}) {
  const c = new RasterCanvas(w, h);
  const r = new MG.Renderer(c);
  r.inset = opts.inset || { top: 20, bottom: 20, left: 20, right: 20 };
  r.resize(w, h, 1);
  const H = MG.compileHole(MG.HOLES[id]);
  r.setHole(H);
  const balls = [];
  let trail = null; let t = opts.t || 0.8;
  if (opts.solution && MG.SOLUTIONS[id]) {
    let pos = { x: H.tee.x, y: H.tee.y };
    trail = [];
    for (const [a, p, t0] of MG.SOLUTIONS[id]) { const res = MG.simulateShot(H, pos, a, p, t0, { path: true }); trail = trail.concat(res.path); pos = { x: res.x, y: res.y }; t = res.t1; }
    balls.push({ x: pos.x, y: pos.y, ball: 'sun' });
  }
  balls.push({ x: H.tee.x, y: H.tee.y, ball: 'white', active: true, label: opts.label || null });
  const parts = new MG.Particles();
  if (opts.fx) { parts.emit('confetti', H.cup.x, H.cup.y, { n: 30, speed: 160, colors: ['#facc15', '#22c55e', '#ec4899', '#38bdf8'], size: 3 }); parts.update(0.25); }
  r.draw({ t, now: 1.3, balls, trail: trail ? trail.map((p) => [p[0], p[1]]) : null, parts, aim: opts.aim ? { x: H.tee.x, y: H.tee.y, angle: -0.2, power: 0.62, path: [[H.tee.x + 30, H.tee.y - 6], [H.tee.x + 60, H.tee.y - 12], [H.tee.x + 90, H.tee.y - 18]] } : null });
  return c;
}

if (flags.has('--sheet')) {
  const cols = 4; const tw = 400, th = 250; const list = ids;
  const rows = Math.ceil(list.length / cols);
  const sheet = new RasterCanvas(cols * tw, rows * th);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, sheet.width, sheet.height);
  list.forEach((id, i) => { const c = render(id, tw - 8, th - 8, { inset: { top: 6, bottom: 6, left: 6, right: 6 }, solution: flags.has('--solution') }); ctx.drawImage(c, (i % cols) * tw + 4, Math.floor(i / cols) * th + 4); process.stdout.write('.'); });
  sheet.toPNG(path.join(out, 'sheet.png'));
  console.log('\n' + path.join(out, 'sheet.png'));
} else {
  for (const id of ids) {
    const c = render(id, 1280, 720, { solution: flags.has('--solution'), aim: flags.has('--aim'), fx: flags.has('--fx'), label: flags.has('--label') ? 'Çağan' : null });
    const f = path.join(out, id + '.png'); c.toPNG(f); console.log(f);
  }
}
