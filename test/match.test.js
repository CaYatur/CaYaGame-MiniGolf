'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMG } = require('./helpers');
const MG = loadMG();

const two = () => new MG.Match({ mode: 'course', holes: MG.holesFor('course', 'meadow'), players: [{ id: 'a', name: 'Ayşe' }, { id: 'b', name: 'Bora' }] });

test('sıra her vuruşta bitirmemiş sonraki oyuncuya geçer', () => {
  const m = two();
  assert.equal(m.current().id, 'a');
  m.apply('a', { result: 'rest', x: 300, y: 315 });
  assert.equal(m.current().id, 'b');
  m.apply('b', { result: 'sunk' });
  assert.equal(m.byId('b').scores[0], 1);
  assert.equal(m.current().id, 'a');
  m.apply('a', { result: 'rest', x: 500, y: 300 });
  assert.equal(m.current().id, 'a', 'b bitirdi, sıra yine a');
  m.apply('a', { result: 'sunk' });
  assert.equal(m.phase, 'hole-end');
  assert.equal(m.byId('a').scores[0], 3);
  // sıradaki delik en iyi skorla başlar
  m.nextHole();
  assert.equal(m.holeIdx, 1);
  assert.equal(m.current().id, 'b');
  assert.deepEqual(m.byId('a').pos, { x: MG.HOLES['meadow-2'].tee[0], y: MG.HOLES['meadow-2'].tee[1] });
});

test('su cezası: +1 vuruş, top yerinde kalır; yanlış oyuncunun vuruşu yok sayılır', () => {
  const m = two();
  const pos = Object.assign({}, m.byId('a').pos);
  const info = m.apply('a', { result: 'water', x: 1, y: 1 });
  assert.equal(info.penalty, true);
  assert.equal(m.byId('a').strokes, 2);
  assert.deepEqual(m.byId('a').pos, pos);
  assert.equal(m.byId('a').water, 1);
  assert.equal(m.apply('a', { result: 'rest', x: 1, y: 1 }), null, 'sıra b de değilken a vuramaz');
});

test('vuruş sınırında top alınır', () => {
  const m = new MG.Match({ holes: ['meadow-1'], players: [{ id: 'a' }] });
  const max = m.maxStrokes();
  assert.equal(max, 7);
  for (let i = 0; i < 20 && m.phase === 'play'; i++) m.apply('a', { result: 'rest', x: 200, y: 315 });
  assert.equal(m.byId('a').scores[0], max);
  assert.equal(m.byId('a').picked, 1);
  assert.equal(m.phase, 'hole-end');
  assert.equal(m.nextHole(), false);
  assert.equal(m.phase, 'end');
});

test('antrenmanda sınır yok', () => {
  const m = new MG.Match({ holes: ['meadow-1'], players: [{ id: 'a' }], practice: true });
  for (let i = 0; i < 12; i++) m.apply('a', { result: 'rest', x: 200, y: 315 });
  assert.equal(m.phase, 'play');
});

test('sıralama, kazanan, beraberlik ve ayrılan oyuncu', () => {
  const m = new MG.Match({ holes: ['meadow-1', 'meadow-2'], players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
  m.apply('a', { result: 'sunk' }); m.apply('b', { result: 'rest', x: 300, y: 315 }); m.apply('c', { result: 'rest', x: 300, y: 315 });
  m.apply('b', { result: 'sunk' }); m.removePlayer('c');
  assert.equal(m.phase, 'hole-end');
  m.nextHole();
  assert.equal(m.current().id, 'a');
  m.apply('a', { result: 'rest', x: 300, y: 465 }); m.apply('b', { result: 'sunk' });
  m.apply('a', { result: 'sunk' });
  m.nextHole();
  assert.equal(m.phase, 'end');
  const st = m.standings();
  assert.equal(st[2].id, 'c', 'ayrılan sonda');
  assert.equal(m.total(m.byId('a')), 3); assert.equal(m.total(m.byId('b')), 3);
  assert.equal(m.winner(), null, 'aynı vuruş, aynı su, aynı tek vuruş: berabere');
  m.byId('b').water = 1;
  assert.equal(m.winner().id, 'a', 'eşitlikte daha az su');
});

test('JSON gidiş-dönüş aynı maçı verir', () => {
  const m = two();
  m.apply('a', { result: 'rest', x: 300.123, y: 315 }); m.apply('b', { result: 'water' });
  const j = JSON.parse(JSON.stringify(m.toJSON()));
  const k = MG.Match.fromJSON(j);
  assert.deepEqual(k.toJSON(), m.toJSON());
  assert.equal(k.current().id, m.current().id);
  k.apply(k.current().id, { result: 'sunk' });
  assert.equal(k.byId('a').done, true);
  assert.ok(JSON.stringify(m.toJSON()).length < 4000);
});

test('delik listeleri: parkur, 18 delik, büyük tur, günlük (aynı gün aynı)', () => {
  assert.equal(MG.holesFor('course', 'beach').length, 9);
  const f18 = MG.holesFor('front18', 'neon');
  assert.equal(f18.length, 18); assert.equal(f18[0], 'neon-1'); assert.equal(f18[9], 'meadow-1');
  assert.equal(MG.holesFor('grand').length, 36);
  const d1 = MG.holesFor('daily', '2026-12-20'), d2 = MG.holesFor('daily', '2026-12-20'), d3 = MG.holesFor('daily', '2026-12-21');
  assert.deepEqual(d1, d2); assert.notDeepEqual(d1, d3); assert.equal(new Set(d1).size, 9);
});

test('skor adları', () => {
  assert.equal(MG.scoreName(1, 3), 'score.ace');
  assert.equal(MG.scoreName(2, 4), 'score.eagle');
  assert.equal(MG.scoreName(2, 3), 'score.birdie');
  assert.equal(MG.scoreName(3, 3), 'score.par');
  assert.equal(MG.scoreName(4, 3), 'score.bogey');
  assert.equal(MG.scoreName(5, 3), 'score.double');
  assert.equal(MG.scoreName(7, 3), 'score.over');
});
