#!/usr/bin/env node
'use strict';
/*
 * Par ayarı (geliştirme aracı): her deliği bilgisayar oyuncuyla birkaç kez oynatır, ortalama vuruşu ve
 * tam vuruş (ace) payını gösterir. Par, "normal" seviyenin ortalamasına göre seçilir.
 *   node tools/par.js [delik ya da parkur kimlikleri] [--n 12]
 */
const MG = require('../js/util.js');
require('../js/physics.js');
require('../js/courses.js');
require('../js/ai.js');

function play(def, level, seed) {
  const H = MG.compileHole(def);
  const rnd = MG.U.rng(seed);
  let pos = { x: H.tee.x, y: H.tee.y }; let t = 0; let strokes = 0;
  while (strokes < 10) {
    const s = MG.AI.chooseShot(H, pos, t, level, rnd);
    const r = MG.simulateShot(H, pos, s.a, s.p, t + s.wait);
    strokes++; t = r.t1;
    if (r.result === 'sunk') return strokes;
    if (r.result === 'water' || r.result === 'out') { strokes++; continue; }
    pos = { x: r.x, y: r.y };
  }
  return strokes;
}

const args = process.argv.slice(2);
const nIdx = args.indexOf('--n'); const N = nIdx >= 0 ? Number(args[nIdx + 1]) : 10;
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--n');
const levels = ['easy', 'normal', 'hard'];
let tot = { par: 0 };
for (const c of MG.COURSES) {
  let cp = 0;
  for (const h of c.holes) {
    if (only.length && !only.includes(h.id) && !only.includes(c.id)) continue;
    const row = [h.id.padEnd(10), 'par ' + h.par];
    for (const lv of levels) {
      const res = []; for (let i = 0; i < N; i++) res.push(play(h, lv, 1000 + i));
      const avg = res.reduce((a, b) => a + b, 0) / N; const aces = res.filter((x) => x === 1).length;
      row.push(`${lv} ${avg.toFixed(2)} (ace ${aces}/${N})`);
      tot[lv] = (tot[lv] || 0) + avg;
    }
    cp += h.par; tot.par += h.par;
    console.log(row.join('  '));
  }
  if (cp) console.log(`-- ${c.id} par ${cp}`);
}
console.log('Toplam', JSON.stringify(Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
