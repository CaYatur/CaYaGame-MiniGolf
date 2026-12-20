'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMG, lane } = require('./helpers');
const MG = loadMG();
const P = MG.PHYS;

test('top güçle orantılı yol alır ve sürtünmeyle durur', () => {
  const H = lane(MG);
  let prev = 0;
  for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const r = MG.simulateShot(H, H.tee, 0, p, 0);
    assert.equal(r.result, 'rest');
    const d = r.x - H.tee.x;
    assert.ok(d > prev, `güç ${p}: ${d} > ${prev}`);
    assert.ok(Math.abs(r.y - H.tee.y) < 0.001, 'düz giden top sapmamalı');
    prev = d;
  }
  assert.ok(prev > 500 && prev < 1500, 'tam güce yakın vuruş ' + prev);
});

test('aynı vuruş her seferinde aynı sonucu verir (belirlenimci)', () => {
  const H = MG.compileHole(MG.HOLES['castle-6']);
  const a = MG.simulateShot(H, H.tee, 0.13, 0.77, 1.234, { path: true });
  const b = MG.simulateShot(MG.compileHole(MG.HOLES['castle-6']), H.tee, 0.13, 0.77, 1.234, { path: true });
  assert.deepEqual([a.result, a.x, a.y, a.time, a.bounces], [b.result, b.x, b.y, b.time, b.bounces]);
  assert.deepEqual(a.path, b.path);
});

test('duvardan seker: yansıma açısı korunur, hız düşer', () => {
  const H = MG.compileHole({ id: 'box', shape: MG.U.rect(0, 0, 400, 400), tee: [100, 200], cup: [5000, 5000] });
  const sim = new MG.Sim(H); sim.reset(200, 200, 0); sim.shoot(0, 0.6);
  const v0 = sim.vx; let hit = null;
  for (let i = 0; i < 600 && !hit; i++) { const ev = sim.step(); hit = ev.find((e) => e.e === 'wall'); }
  assert.ok(hit, 'duvara çarpmalı');
  assert.ok(sim.vx < 0, 'geri dönmeli');
  assert.ok(Math.abs(sim.vx) < v0, 'hız azalmalı');
  assert.ok(Math.abs(sim.vy) < 1, 'dik çarpışmada yan hız oluşmamalı');
});

test('kum topu çimden çok daha çabuk durdurur, buz daha uzağa kaydırır', () => {
  const grass = MG.simulateShot(lane(MG), { x: 100, y: 100 }, 0, 0.6, 0);
  const sand = MG.simulateShot(lane(MG, { zones: [{ type: 'sand', rect: [0, 0, 2000, 200] }] }), { x: 100, y: 100 }, 0, 0.6, 0);
  const ice = MG.simulateShot(lane(MG, { zones: [{ type: 'ice', rect: [0, 0, 2000, 200] }] }), { x: 100, y: 100 }, 0, 0.6, 0);
  assert.ok(sand.x - 100 < (grass.x - 100) * 0.5, `kum ${sand.x} çim ${grass.x}`);
  assert.ok(ice.x > grass.x * 1.4, `buz ${ice.x} çim ${grass.x}`);
});

test('eğim topu aşağı iter; durgun top eğimde kalmaz', () => {
  const H = lane(MG, { zones: [{ type: 'slope', rect: [0, 0, 2000, 200], dir: [0, 300] }] });
  const r = MG.simulateShot(H, { x: 1000, y: 40 }, 0, 0.03, 0);
  assert.ok(r.y > 150, 'top yokuş aşağı inmeli: ' + r.y);
  const gentle = lane(MG, { zones: [{ type: 'slope', rect: [0, 0, 2000, 200], dir: [0, 40] }] });
  const g = MG.simulateShot(gentle, { x: 1000, y: 40 }, 0, 0.03, 0);
  assert.ok(g.y < 60, 'hafif eğimde sürtünme topu tutar');
});

test('su: sonuç water, vuruş başladığı yere dönülecek', () => {
  const H = lane(MG, { zones: [{ type: 'water', rect: [400, 0, 100, 200] }] });
  const r = MG.simulateShot(H, H.tee, 0, 0.9, 0);
  assert.equal(r.result, 'water');
  assert.ok(r.x >= 400 && r.x <= 500);
  const bridged = lane(MG, { zones: [{ type: 'water', rect: [400, 0, 100, 200] }], bridges: [{ rect: [400, 70, 100, 60], axis: 'x' }] });
  assert.equal(MG.simulateShot(bridged, bridged.tee, 0, 0.9, 0).result, 'rest', 'köprüden geçer');
});

test('yavaş top deliğe düşer, çok hızlı top kenardan döner', () => {
  const H = lane(MG, { cup: [300, 100] });
  let slow = null;
  for (let p = 0.3; p <= 0.7 && !slow; p += 0.01) { const r = MG.simulateShot(H, H.tee, 0, p, 0); if (r.result === 'sunk') slow = p; }
  assert.ok(slow, 'uygun güçte top düşmeli');
  const fast = MG.simulateShot(H, H.tee, 0, 1, 0, { events: true });
  assert.notEqual(fast.result, 'sunk');
  assert.ok(fast.events.some((e) => e.e === 'lip'), 'kenardan dönme olayı');
  // deliğin içine yavaşça yuvarlanan top durmaz, düşer
  const edge = MG.simulateShot(H, { x: 300 - P.CUP_R - 4, y: 100 }, 0, 0.06, 0);
  assert.equal(edge.result, 'sunk');
});

test('ışınlayıcı topu öteki ağza taşır, tünel gecikmeyle ve yönünü çevirerek çıkarır', () => {
  const tele = lane(MG, { walls: [{ rect: [600, 0, 40, 200] }], portals: [{ kind: 'tele', a: [400, 100], b: [800, 100] }] });
  const r = MG.simulateShot(tele, tele.tee, 0, 0.6, 0, { events: true });
  assert.ok(r.events.some((e) => e.e === 'tele'));
  assert.ok(r.x > 800, 'duvarın ötesine geçmeli');
  assert.ok(r.touched.tele);
  const tun = lane(MG, { shape: MG.U.rect(0, 0, 1000, 1000), walls: [{ rect: [500, 0, 40, 1000] }], portals: [{ kind: 'tunnel', a: [300, 100], b: [800, 800], out: 90, delay: 0.5 }] });
  const s = MG.simulateShot(tun, { x: 100, y: 100 }, 0, 0.6, 0, { events: true });
  const tin = s.events.find((e) => e.e === 'tunnel-in'), tout = s.events.find((e) => e.e === 'tunnel-out');
  assert.ok(tin && tout && tout.t - tin.t >= 0.49, 'tünelde yarım saniye');
  assert.ok(s.y > 800 && Math.abs(s.x - 800) < 5, 'aşağı doğru çıkar');
});

test('yel değirmeni kanadı girişi açıp kapatır', () => {
  const def = { id: 'm', shape: MG.U.rect(0, 200, 1000, 200), tee: [100, 300], cup: [900, 300], movers: [{ type: 'windmill', x: 500, y: 300, w: 120, h: 200, face: 'W', tunnel: 40, speed: 1.5 }] };
  const H = MG.compileHole(def);
  let open = null, shut = null;
  for (let t = 0; t < 6 && (open === null || shut === null); t += 0.05) { if (MG.windmillBlocked(def.movers[0], t)) shut = shut ?? t; else open = open ?? t; }
  assert.ok(open !== null && shut !== null, 'hem açık hem kapalı an olmalı');
  // kapalı kanadın önüne gelen top geri seker
  let tShut = 0; for (let t = 0; t < 6; t += 0.01) { let ok = true; for (let k = 0; k <= 40; k++) if (!MG.windmillBlocked(def.movers[0], t + k * 0.005)) ok = false; if (ok) { tShut = t; break; } }
  const r = MG.simulateShot(H, { x: 425, y: 300 }, 0, 0.12, tShut, { events: true });
  assert.ok(r.events.some((e) => e.e === 'gate'), 'kapalı kanat topu geri itmeli');
  assert.ok(r.x < 436);
});

test('dönen kol ve kayan blok topu iter; çarpma topu topu hızlandırır', () => {
  const sp = MG.compileHole({ id: 's', shape: MG.U.rect(0, 0, 600, 600), tee: [100, 300], cup: [5000, 5000], movers: [{ type: 'spinner', x: 300, y: 300, len: 120, speed: 3 }] });
  // kolun süpürdüğü yerde top duramaz: kol gelip iter
  const r = MG.simulateShot(sp, { x: 300, y: 380 }, 0, 0.01, 0);
  assert.equal(r.result, 'rest');
  assert.ok(MG.U.dist(r.x, r.y, 300, 300) > 120 + P.R, 'top kolun erişiminden çıkmalı: ' + MG.U.dist(r.x, r.y, 300, 300));
  const bump = lane(MG, { posts: [[400, 100, 20, 'bumper']] });
  const sb = new MG.Sim(bump); sb.reset(100, 100, 0); sb.shoot(0, 0.7);
  let ev; let speedIn = 0, speedOut = 0;
  for (let i = 0; i < 600; i++) { const v = Math.hypot(sb.vx, sb.vy); ev = sb.step(); if (ev.some((e) => e.e === 'bumper')) { speedIn = v; speedOut = Math.hypot(sb.vx, sb.vy); break; } }
  assert.ok(speedOut > speedIn, `çarpma topu: ${speedIn} -> ${speedOut}`);
});

test('top hiçbir delikte sahadan kaçmaz (rastgele 1440 vuruş)', () => {
  const rnd = MG.U.rng(99); let outs = 0;
  for (const id of Object.keys(MG.HOLES)) {
    const H = MG.compileHole(MG.HOLES[id]);
    for (let i = 0; i < 40; i++) {
      const r = MG.simulateShot(H, H.tee, rnd() * Math.PI * 2 - Math.PI, 0.2 + rnd() * 0.8, rnd() * 5);
      if (r.result === 'out') outs++;
      if (r.result === 'rest') assert.ok(MG.U.inPoly(H.shape, r.x, r.y), id + ' içinde durmalı');
    }
  }
  assert.equal(outs, 0);
});
