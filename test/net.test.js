'use strict';
/*
 * Çevrimiçi katman: CaYaGame odalarını taklit eden sahte bir sunucu üzerinde (mesajları JSON olarak taşır,
 * host'u yönetir, ortak durumu tutar; oyun kodunu çalıştırmaz).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMG, playSolution } = require('./helpers');
const { makeHub } = require('./support/fakehub');
const MG = loadMG();

function room(n) {
  const hub = makeHub(); const nets = []; const shots = [];
  for (let i = 0; i < n; i++) {
    const id = 'P' + i; const G = hub.join(id, 'Oyuncu ' + i);
    const net = new MG.Net(G, { shot: (msg) => shots.push([id, msg]) });
    nets.push(net);
  }
  nets.forEach((x) => x.enter()); hub.deliver();
  // Oda sahibi dışındakiler hazır olmadan maç başlamaz: misafirler hazır olur
  nets.slice(1).forEach((x) => x.setMy('ready', true)); hub.deliver();
  return { hub, nets, shots };
}

/** Sırası gelen oyuncu, kendi bilgisayarında vuruşu simüle edip sonucu bildirir. */
function takeTurn(r, a, p) {
  const m = r.nets[0].match || r.nets[1].match;
  const cur = r.nets.find((n) => n.myTurn());
  assert.ok(cur, 'sırası gelen biri olmalı');
  const msg = cur.shoot(a, p, 0); r.hub.deliver();
  const H = MG.compileHole(MG.HOLES[cur.match.holes[cur.match.holeIdx]]);
  const res = MG.simulateShot(H, msg.from, a, p, 0);
  cur.report(msg, res); r.hub.deliver(); r.hub.deliver();
  return { cur, res, msg, m };
}

test('host ayarı yazar ve turu başlatır; herkes aynı maçı görür', () => {
  const r = room(3);
  assert.equal(r.nets[0].isHost, true);
  r.nets[0].setCfg({ kind: 'course', course: 'beach' }); r.hub.deliver();
  assert.equal(r.nets[2].cfg.course, 'beach');
  r.nets[1].setMy('ball', 'coral'); r.hub.deliver();
  assert.equal(r.nets[0].startMatch(1), true); r.hub.deliver();
  r.nets.forEach((n) => { assert.ok(n.match); assert.equal(n.match.holes[0], 'beach-1'); assert.equal(n.match.players.length, 3); });
  assert.equal(r.nets[2].match.byId('P1').ball, 'coral');
  assert.equal(r.nets[1].startMatch(1), false, 'host olmayan başlatamaz');
});

test('vuruş herkese gider; sonuç host’ta uygulanır ve sıra geçer', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  // önce host vurur
  assert.equal(r.nets[0].myTurn(), true); assert.equal(r.nets[1].myTurn(), false);
  const t1 = takeTurn(r, 0, 0.3);
  assert.equal(r.shots.filter((s) => s[0] === 'P1').length, 1, 'öteki oyuncu vuruşu canlandırır');
  assert.equal(r.nets[1].match.byId('P0').strokes, 1);
  assert.ok(Math.abs(r.nets[1].match.byId('P0').pos.x - t1.res.x) < 0.01);
  // şimdi host olmayan vurur
  assert.equal(r.nets[1].myTurn(), true);
  takeTurn(r, 0, 0.3);
  assert.equal(r.nets[0].match.byId('P1').strokes, 1);
  assert.equal(r.nets[0].match.current().id, 'P0');
  // eski ya da sahte sonuç yok sayılır
  const before = JSON.stringify(r.nets[0].match.toJSON());
  r.nets[1].G.rooms.send({ t: 'res', pid: 'P1', h: 0, n: 0, result: 'sunk', x: 0, y: 0 }); r.hub.deliver();
  assert.equal(JSON.stringify(r.nets[0].match.toJSON()), before);
});

test('bir delik çözümlerle oynanır, delik sonu beklenir, sonraki deliğe geçilir', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  const sol = MG.SOLUTIONS['meadow-1'];
  // ikisi de çözümün ilk vuruşunu (tek vuruş) dener
  for (let k = 0; k < 2; k++) { const s = sol[0]; takeTurn(r, s[0], s[1]); }
  const m = r.nets[1].match;
  if (m.phase === 'play') { while (r.nets[0].match.phase === 'play') takeTurn(r, Math.atan2(315 - r.nets[0].match.current().pos.y, 840 - r.nets[0].match.current().pos.x), 0.4); }
  assert.equal(r.nets[1].match.phase, 'hole-end');
  for (let i = 0; i < 6 * 10; i++) { r.nets.forEach((n) => n.tick(0.1)); r.hub.deliver(); }
  assert.equal(r.nets[1].match.holeIdx, 1);
  assert.equal(r.nets[1].match.phase, 'play');
});

test('süre dolarsa bir vuruş sayılır ve sıra geçer', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  takeTurn(r, 0, 0.2);
  assert.equal(r.nets[1].myTurn(), true);
  for (let i = 0; i < 62; i++) { r.nets.forEach((n) => n.tick(1)); r.hub.deliver(); }
  assert.equal(r.nets[1].match.byId('P1').strokes, 1, 'süre aşımı bir vuruş');
  assert.equal(r.nets[1].match.current().id, 'P0');
  assert.ok(r.nets[1].timeLeft() > 50, 'yeni sıranın süresi baştan');
});

test('host ayrılınca sıradaki host olur, maç kaldığı yerden sürer', () => {
  const r = room(3);
  r.nets[0].startMatch(1); r.hub.deliver();
  takeTurn(r, 0, 0.25); // P0
  takeTurn(r, 0, 0.25); // P1
  // P2'nin sırasıyken host ayrılır
  r.nets[0].dispose(); r.hub.leave('P0'); r.hub.deliver(); r.hub.deliver();
  assert.equal(r.nets[1].isHost, true);
  const m = r.nets[1].match;
  assert.equal(m.byId('P0').left, true);
  assert.equal(m.current().id, 'P2');
  takeTurn({ hub: r.hub, nets: [r.nets[1], r.nets[2]] }, 0, 0.25);
  assert.equal(r.nets[2].match.byId('P2').strokes, 1);
  assert.equal(r.nets[2].match.current().id, 'P1');
  // ayrılanın sırası atlanır; yeni host süre ve delik geçişini yönetir
  for (let i = 0; i < 70; i++) { r.nets[1].tick(1); r.nets[2].tick(1); r.hub.deliver(); }
  assert.ok(r.nets[2].match.byId('P1').strokes >= 2);
});

test('sonradan gelen oyuncu durumu ister ve maçı izleyici olarak alır', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  takeTurn(r, 0, 0.3);
  const G = r.hub.join('P9', 'Geç'); const late = new MG.Net(G, {});
  late.enter(); r.hub.deliver(); r.hub.deliver();
  assert.ok(late.match, 'maç durumu gelmeli');
  assert.equal(late.match.byId('P9'), null, 'izleyici maçta oyuncu değil');
  assert.equal(late.myTurn(), false);
});

test('maç bitince host odaya döner; mesajlar küçük', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  r.nets[0].toLobby(); r.hub.deliver();
  assert.equal(r.nets[1].match, null);
  assert.ok(r.hub.maxMsg < 2000, 'en büyük ileti ' + r.hub.maxMsg);
});

test('onState önce inFlight kilidini temizler; match kancasında myTurn hemen true olur', () => {
  const hub = makeHub();
  const G0 = hub.join('P0', 'Host');
  const G1 = hub.join('P1', 'Misafir');
  let sawMyTurnInHook = false;
  const n0 = new MG.Net(G0, {});
  const n1 = new MG.Net(G1, {
    match(m) { if (m && m.current() && m.current().id === 'P1' && n1.myTurn()) sawMyTurnInHook = true; },
  });
  n0.enter(); n1.enter(); hub.deliver();
  n1.setMy('ready', true); hub.deliver();
  n0.startMatch(1); hub.deliver();
  const msg = n0.shoot(0, 0.3, 0); hub.deliver();
  assert.ok(n1.inFlight, 'P1 vuruşun uçtuğunu bilmeli');
  const H = MG.compileHole(MG.HOLES[n0.match.holes[0]]);
  const res = MG.simulateShot(H, msg.from, 0, 0.3, 0);
  n0.report(msg, res); hub.deliver(); hub.deliver();
  assert.equal(sawMyTurnInHook, true, 'durum gelince match kancasında myTurn true olmalı');
  assert.equal(n1.myTurn(), true);
});

test('bağlantısı kopan oyuncunun sırası 15 sn, uçuşu 8 sn içinde geçilir; yeniden bağlanınca devam eder', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  takeTurn(r, 0, 0.25); // P0 vurdu, sıra P1'de
  assert.equal(r.nets[1].myTurn(), true);
  // P1 bağlantısı kopar -> 15 sn sonra sıra geçer (60 sn beklemez)
  r.hub.disconnect('P1');
  assert.equal(r.nets[0].isConnected('P1'), false);
  for (let i = 0; i < 16; i++) { r.nets[0].tick(1); r.hub.deliver(); }
  assert.equal(r.nets[0].match.byId('P1').strokes, 1);
  assert.equal(r.nets[0].match.current().id, 'P0');
  // P1 geri bağlanır ve sıra tekrar ona gelince vurabilir
  r.hub.reconnect('P1'); r.hub.deliver();
  assert.equal(r.nets[0].isConnected('P1'), true);
  takeTurn(r, 0, 0.25); // P0
  assert.equal(r.nets[1].myTurn(), true);
  // P1 vurur ama sonucu yollamadan bağlantısı kopar -> 8 sn içinde geçilir
  r.nets[1].shoot(0, 0.25, 0); r.hub.deliver();
  r.hub.disconnect('P1');
  for (let i = 0; i < 9; i++) { r.nets[0].tick(1); r.hub.deliver(); }
  assert.equal(r.nets[0].inFlight, null);
  assert.equal(r.nets[0].match.current().id, 'P0');
});

test('ayrılan oyuncu aynı kimlikle geri gelirse sonraki delikte oyuna döner', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  r.nets[1].dispose(); r.hub.leave('P1'); r.hub.deliver();
  assert.equal(r.nets[0].match.byId('P1').left, true);
  // P1 aynı kimlikle geri katılır
  const G1 = r.hub.join('P1', 'Oyuncu 1');
  const n1b = new MG.Net(G1, {}); n1b.enter(); r.hub.deliver(); r.hub.deliver();
  assert.equal(r.nets[0].match.byId('P1').left, false, 'left bayrağı kalkmalı');
  // 1. deliği P0 bitirir, 2. delikte P1 yeniden oynar
  r.nets[0].match.nextHole(); r.nets[0].publish(); r.hub.deliver();
  assert.equal(n1b.match.holeIdx, 1);
  assert.equal(n1b.match.byId('P1').done, false);
});

test('eski host sonuç uygulanmadan düşerse yeni host kendi son vuruşunu uygular', () => {
  const r = room(2);
  r.nets[0].startMatch(1); r.hub.deliver();
  takeTurn(r, 0, 0.2); // P0 vurdu -> sıra P1
  const msg = r.nets[1].shoot(0, 0.25, 0); r.hub.deliver();
  const H = MG.compileHole(MG.HOLES[r.nets[1].match.holes[0]]);
  const res = MG.simulateShot(H, msg.from, 0, 0.25, 0);
  // P1 sonucu yollar ama teslim olmadan host (P0) düşer
  r.nets[1].report(msg, res);
  r.nets[0].dispose(); r.hub.leave('P0'); r.hub.deliver(); r.hub.deliver();
  assert.equal(r.nets[1].isHost, true);
  assert.equal(r.nets[1].inFlight, null);
  assert.equal(r.nets[1].match.byId('P1').strokes, 1);
  assert.equal(r.nets[1].myTurn(), true);
});

test('hazır olmayan bağlı misafir varken maç başlamaz; kopuk misafir engellemez; started oda özelliği yazılır', async () => {
  const hub = makeHub();
  const props = [];
  const G0 = hub.join('P0', 'Host'); const G1 = hub.join('P1', 'Misafir');
  G0.rooms.setProps = (p) => { props.push(p); return Promise.resolve({ ok: true }); };
  const n0 = new MG.Net(G0, {}); const n1 = new MG.Net(G1, {});
  n0.enter(); n1.enter(); hub.deliver();
  assert.equal(n0.allReady(), false, 'misafir hazır değil');
  assert.equal(n0.startMatch(1), false, 'hazır olmayan misafir varken başlamamalı');
  hub.deliver();
  assert.equal(n0.match, null);
  assert.equal(props.length, 0);
  // bağlantısı kopan misafir hazır olmasa da engellemez
  hub.disconnect('P1');
  assert.equal(n0.allReady(), true);
  hub.reconnect('P1');
  n1.setMy('ready', true); hub.deliver();
  assert.equal(n0.allReady(), true);
  assert.equal(n0.startMatch(1), true);
  hub.deliver();
  assert.deepEqual(props, [{ started: true }]);
  n0.toLobby(); hub.deliver();
  assert.deepEqual(props, [{ started: true }, { started: false }]);
  // tek başına (misafir yok) başlatılabilir
  n1.setMy('ready', false); hub.leave('P1'); hub.deliver();
  assert.equal(n0.allReady(), true);
  assert.equal(n0.startMatch(2), true);
});
