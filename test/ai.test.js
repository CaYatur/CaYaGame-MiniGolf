'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMG } = require('./helpers');
const MG = loadMG();

function play(id, level, seed) {
  const H = MG.compileHole(MG.HOLES[id]); const rnd = MG.U.rng(seed);
  let pos = { x: H.tee.x, y: H.tee.y }, t = 0, n = 0;
  while (n < 10) {
    const s = MG.AI.chooseShot(H, pos, t, level, rnd);
    const r = MG.simulateShot(H, pos, s.a, s.p, t + s.wait); n++; t = r.t1;
    if (r.result === 'sunk') return n;
    if (r.result === 'water' || r.result === 'out') { n++; continue; }
    pos = { x: r.x, y: r.y };
  }
  return n;
}

test('uzaklık haritası deliğe yaklaştıkça küçülür, engel arkası uzaktır', () => {
  const H = MG.compileHole(MG.HOLES['meadow-5']);
  const f = MG.AI.field(H);
  assert.equal(f(H.cup.x, H.cup.y), 0);
  assert.ok(f(H.tee.x, H.tee.y) > MG.U.dist(H.tee.x, H.tee.y, H.cup.x, H.cup.y), 'zikzak dolaşmalı');
  assert.ok(f(800, 320) < f(H.tee.x, H.tee.y));
});

test('zor bilgisayar oyuncu birkaç deliği par civarında bitirir', () => {
  let over = 0;
  for (const id of ['meadow-1', 'meadow-2', 'beach-2', 'neon-1']) { const n = play(id, 'hard', 5); over += n - MG.HOLES[id].par; assert.ok(n <= MG.HOLES[id].par + 2, id + ': ' + n); }
  assert.ok(over <= 2, 'toplam par farkı ' + over);
});

test('aynı tohumla aynı seçim; kolay seviye daha titrek', () => {
  const H = MG.compileHole(MG.HOLES['meadow-4']);
  const a = MG.AI.chooseShot(H, H.tee, 0, 'easy', MG.U.rng(3));
  const b = MG.AI.chooseShot(H, H.tee, 0, 'easy', MG.U.rng(3));
  assert.deepEqual(a, b);
  const p = MG.AI.chooseShot(H, H.tee, 0, 'perfect', MG.U.rng(3));
  assert.equal(p.a, MG.U.round(p.ideal.a, 4));
});
