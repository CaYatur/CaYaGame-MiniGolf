'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMG, playSolution } = require('./helpers');
const MG = loadMG();
const P = MG.PHYS;

const ids = Object.keys(MG.HOLES);

test('4 parkur, her birinde 9 delik, kimlikler tek', () => {
  assert.equal(MG.COURSES.length, 4);
  MG.COURSES.forEach((c) => assert.equal(c.holes.length, 9, c.id));
  assert.equal(ids.length, 36);
  assert.equal(new Set(ids).size, 36);
  MG.COURSES.forEach((c) => { assert.ok(c.par >= 20 && c.par <= 34, c.id + ' par ' + c.par); });
});

test('her deliğin başlangıcı ve deliği sahada, engelin ve suyun dışında', () => {
  for (const id of ids) {
    const H = MG.compileHole(MG.HOLES[id]);
    for (const [name, p] of [['tee', H.tee], ['cup', H.cup]]) {
      assert.ok(MG.U.inPoly(H.shape, p.x, p.y), `${id} ${name} sahada`);
      const s = MG.surfaceAt(H, p.x, p.y);
      assert.equal(s.water, false, `${id} ${name} suda değil`);
      const tmp = {};
      for (const sg of H.segs) { MG.U.closest(p.x, p.y, sg.ax, sg.ay, sg.bx, sg.by, tmp); assert.ok(MG.U.dist(p.x, p.y, tmp.x, tmp.y) > P.R + 2, `${id} ${name} duvara yapışık`); }
      for (const q of H.posts) assert.ok(MG.U.dist(p.x, p.y, q.x, q.y) > q.r + P.R + 2, `${id} ${name} direğe yapışık`);
    }
    // başlangıçta top durabiliyor (eğimde kaymıyor)
    const r = MG.simulateShot(H, H.tee, 0, 0, 0);
    assert.ok(MG.U.dist(r.x, r.y, H.tee.x, H.tee.y) < 6, id + ' başlangıçta top yerinde kalmalı');
  }
});

test('her delik kayıtlı çözümle par içinde bitirilebiliyor', () => {
  for (const id of ids) {
    assert.ok(MG.SOLUTIONS[id] && MG.SOLUTIONS[id].length, id + ' çözüm yok');
    const r = playSolution(MG, id);
    assert.equal(r.result, 'sunk', id + ' çözüm deliğe girmeli');
    assert.ok(r.strokes <= MG.HOLES[id].par, `${id}: ${r.strokes} vuruş > par ${MG.HOLES[id].par}`);
  }
});

test('ışınlayıcı ve tünel ağızları sahada; hareketli engeller başlangıcı kapatmıyor', () => {
  for (const id of ids) {
    const H = MG.compileHole(MG.HOLES[id]);
    H.portals.forEach((p) => { assert.ok(MG.U.inPoly(H.shape, p.a.x, p.a.y) && MG.U.inPoly(H.shape, p.b.x, p.b.y), id + ' portal'); });
    assert.equal(MG.inMoverPath(H, H.tee.x, H.tee.y), false, id + ' başlangıç hareketli engelin yolunda');
  }
});

test('her parkurda en az bir özel öğe: kum, su, eğim, hareketli engel ya da ışınlayıcı', () => {
  const kinds = new Set();
  for (const id of ids) {
    const d = MG.HOLES[id];
    (d.zones || []).forEach((z) => kinds.add(z.type));
    (d.movers || []).forEach((m) => kinds.add(m.type));
    (d.portals || []).forEach((p) => kinds.add(p.kind));
    if (d.bridges) kinds.add('bridge');
    (d.posts || []).forEach((p) => kinds.add(p[3] || 'post'));
  }
  for (const k of ['sand', 'water', 'slope', 'ice', 'boost', 'windmill', 'spinner', 'slider', 'tele', 'tunnel', 'bridge', 'bumper', 'post']) assert.ok(kinds.has(k), 'eksik öğe: ' + k);
});
