'use strict';
/*
 * Sayfa akışı: index.html sahte bir tarayıcıda yüklenir, menülerden tur başlatılır, kareler çizilir.
 * sdk/v1/cayagame.js varsa (README: yerelde geliştirme) gerçek SDK ile iki sekmelik çevrimiçi oda da denenir.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./support/fakedom');

const ROOT = path.join(__dirname, '..');
const SDK = process.env.CAYAGAME_SDK || path.join(ROOT, 'sdk/v1/cayagame.js');
const hasSdk = fs.existsSync(SDK);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errText = (g) => g.errors.map((e) => (e && e.stack) || String(e)).join('\n');
const SOL = require('./helpers').loadMG().SOLUTIONS;

async function boot(opts) {
  const g = loadGame(ROOT, Object.assign({ quiet: true }, opts));
  await sleep(250); g.frame(3);
  return g;
}
const mg = (g) => g.window.__mg;

/** Top durana kadar kare ilerletir. */
async function settle(g, maxFrames = 2400) {
  for (let i = 0; i < maxFrames; i += 30) { g.frame(30); if (!mg(g).S || !mg(g).S.flight) break; }
  await sleep(1); g.frame(2);
}

/** Mevcut deliği kayıtlı çözümle oynar (vuruşlar çözümün delik saatinde yapılır). */
async function playHole(g) {
  const S = mg(g).S; const id = S.match.hole().id;
  for (const [a, p, t0] of SOL[id]) {
    for (let k = 0; k < 40 && !(mg(g).S.match.current() && mg(g).S.match.current().kind === 'human' && !mg(g).S.flight); k++) { g.frame(10); await sleep(20); }
    mg(g).shoot(a, p, t0);
    await settle(g);
    await sleep(500); g.frame(4);
  }
}

test('menü açılır, sürükleyerek vurulur, duraklatılır, çıkılır (SDK olmadan da)', async () => {
  const g = await boot({ sdk: null, lang: 'en-US' });
  try {
    assert.equal(g.$('menu').hidden, false, errText(g));
    assert.equal(g.$('me-name').textContent, 'You');
    assert.ok(mg(g).demo, 'menü arka planında çözüm oynamalı');
    g.frame(200);
    g.document.querySelector('[data-go="single"]').click();
    assert.equal(g.$('setup').hidden, false);
    assert.equal(g.$('course-list').children.length, 4);
    g.frame(4);
    g.click('start-round');
    assert.equal(g.$('hud').hidden, false);
    assert.equal(g.$('hud-hole').textContent, 'Hole 1/9');
    assert.equal(g.$('hud-name').textContent, 'First steps');
    // sapan: sola çekip bırak -> sağa vurur
    g.mouse('mousedown', 700, 400); g.mouse('mousemove', 560, 400); g.mouse('mousemove', 520, 402);
    g.frame(1);
    assert.ok(mg(g).S.aim, 'nişan görünmeli');
    assert.ok(Number(g.$('power-fill').style.width.replace('%', '')) > 20);
    g.mouse('mouseup', 520, 402);
    assert.ok(mg(g).S.flight, 'vuruş başlamalı');
    const x0 = mg(g).S.flight.shot.from.x;
    await settle(g);
    const me = mg(g).S.match.byId('me');
    assert.equal(me.strokes, 1);
    assert.ok(!me.pos || me.pos.x > x0 + 50, 'top sağa gitmeli');
    // kısa sürükleme vurmaz
    await sleep(500); g.frame(2);
    g.mouse('mousedown', 700, 400); g.mouse('mousemove', 703, 401); g.mouse('mouseup', 703, 401);
    assert.equal(mg(g).S.flight, null);
    // klavye: yön ve güç
    g.key('ArrowUp'); g.frame(20); g.key('ArrowUp', false);
    g.key('Space');
    assert.ok(mg(g).S.flight, 'Boşluk vurmalı');
    await settle(g);
    g.key('Escape');
    assert.equal(g.$('pause').hidden, false);
    g.click('pause-quit'); assert.equal(g.$('pause').hidden, false, 'ilk basış onay ister');
    g.click('pause-quit');
    assert.equal(g.$('menu').hidden, false);
    assert.equal(errText(g), '');
  } finally { g.dispose(); }
});

test('Çayır parkuru baştan sona: delik sonu, skor kartı, sonuç, kayıt, başarım, tekrar', async () => {
  const g = await boot({ sdk: hasSdk ? SDK : null, lang: 'tr' });
  try {
    g.document.querySelector('[data-go="single"]').click();
    g.click('start-round');
    for (let h = 0; h < 9; h++) {
      const S = mg(g).S;
      assert.equal(S.match.holeIdx, h, errText(g));
      await playHole(g);
      for (let k = 0; k < 30 && g.$('hole-end').hidden && g.$('results').hidden; k++) { g.frame(10); await sleep(60); }
      assert.equal(g.$('hole-end').hidden, false, 'delik sonu paneli ' + h);
      if (h === 0) { g.click('card-btn'); assert.equal(g.$('card').hidden, false); assert.ok(g.$('card-table').textContent.includes('Par')); g.click('card-close'); }
      g.click('he-next');
    }
    for (let k = 0; k < 30 && g.$('results').hidden; k++) { g.frame(10); await sleep(60); }
    assert.equal(g.$('results').hidden, false, 'sonuç ekranı');
    const m = mg(g).S.match;
    const me = m.byId('me');
    assert.ok(me.scores.every((s, i) => s <= MGpar(m, i)), 'çözümler par içinde');
    assert.equal(mg(g).profile.rounds, 1);
    assert.equal(mg(g).profile.best.meadow, m.total(me));
    assert.ok(mg(g).unlocked['first-hole'] && mg(g).unlocked['under-par'], 'başarımlar');
    assert.match(g.$('res-sub').textContent, /Par 27/);
    // kayıt depoya yazıldı (SDK'nın yerel kaydı ya da yedek)
    await sleep(30);
    const ls = g.window.localStorage; let saved = '';
    for (let i = 0; i < ls.length; i++) saved += ls.getItem(ls.key(i));
    assert.match(saved, /"rounds":1/);
    // tekrarlar
    g.click('res-replays');
    assert.equal(g.$('replay-bar').hidden, false);
    for (let i = 0; i < 300; i++) g.frame(1);
    g.click('rp-next'); g.click('rp-speed');
    for (let i = 0; i < 200; i++) g.frame(1);
    g.click('rp-close');
    assert.equal(g.$('results').hidden, false);
    g.click('res-menu');
    assert.equal(g.$('menu').hidden, false);
    assert.equal(errText(g), '');
  } finally { g.dispose(); }
});
const MGN = require('./helpers').loadMG();
function MGpar(m, i) { return MGN.HOLES[m.holes[i]].par; }

test('aynı cihazda iki kişi ve bilgisayar: sıra, bilgisayarın vuruşu, skor kartı', async () => {
  const g = await boot({ sdk: null, lang: 'en-US' });
  try {
    g.document.querySelector('[data-go="local"]').click();
    assert.equal(g.$('players-box').hidden, false);
    assert.equal(g.$('players-edit').children.length, 2);
    g.click('add-cpu');
    assert.equal(g.$('players-edit').children.length, 3);
    g.$('players-edit').querySelectorAll('input')[0].value = 'Ada';
    g.$('players-edit').querySelectorAll('input')[0].dispatch('input');
    g.click('start-round');
    const S = mg(g).S;
    assert.equal(S.match.players.length, 3);
    assert.equal(S.match.players[0].name, 'Ada');
    assert.equal(g.$('hud-players').children.length, 3);
    assert.match(g.$('turn-banner').textContent, /Ada/);
    mg(g).shoot(0, 0.3, 0); await settle(g); await sleep(600); g.frame(3);
    assert.equal(S.match.current().id, 'p1');
    mg(g).shoot(0, 0.25, S.clock); await settle(g); await sleep(600); g.frame(3);
    assert.equal(S.match.current().kind, 'cpu');
    for (let i = 0; i < 200 && S.match.byId('p2').strokes === 0; i++) { g.frame(10); await sleep(5); }
    assert.equal(S.match.byId('p2').strokes >= 1, true, 'bilgisayar vurmalı');
    g.key('KeyC'); assert.equal(g.$('card').hidden, false); g.key('Escape'); assert.equal(g.$('card').hidden, true);
    assert.equal(errText(g), '');
  } finally { g.dispose(); }
});

test('antrenman, günlük, kupalar, ayarlar, dil değişimi', async () => {
  const g = await boot({ sdk: hasSdk ? SDK : null, lang: 'en-US' });
  try {
    g.document.querySelector('[data-go="practice"]').click();
    assert.equal(g.$('practice-list').children.length, 36);
    for (let i = 0; i < 20; i++) g.frame(1);
    g.$('practice-list').children[35].click();
    assert.equal(mg(g).S.kind, 'practice');
    assert.equal(g.$('practice-btns').hidden, false);
    mg(g).shoot(0.1, 0.3, 0); await settle(g); await sleep(600);
    g.click('practice-reset');
    assert.equal(mg(g).S.match.byId('me').strokes, 0);
    g.click('practice-pick'); assert.equal(g.$('practice').hidden, false);
    g.$('practice').querySelector('[data-back]').click();
    g.document.querySelector('[data-go="daily"]').click();
    assert.equal(mg(g).S.kind, 'daily'); assert.equal(mg(g).S.match.holes.length, 9);
    g.key('Escape'); g.click('pause-quit'); g.click('pause-quit');
    g.document.querySelector('[data-go="progress"]').click();
    assert.equal(g.$('ach-list').children.length, 16);
    g.$('prog-tabs').children[1].click(); await sleep(30);
    assert.ok(g.$('board-list').children.length >= 1);
    g.$('prog-tabs').children[3].click();
    assert.equal(g.$('ball-list').children.length, 10);
    g.$('progress').querySelector('[data-back]').click();
    g.document.querySelector('[data-go="settings"]').click();
    g.$('set-balls').children[1].querySelector('button').click();
    assert.equal(mg(g).settings.ball, 'sun');
    g.$('set-balls').children[9].querySelector('button').click();
    assert.equal(mg(g).settings.ball, 'sun', 'kilitli top seçilemez');
    g.$('set-guide').children[2].click(); assert.equal(mg(g).settings.guide, 'long');
    g.$('settings').querySelector('[data-back]').click();
    const sel = g.$('lang'); sel.value = 'tr'; sel.dispatch('change');
    await sleep(80);
    assert.equal(g.document.querySelector('[data-go="single"]').children[0].textContent, 'Oyna');
    assert.equal(errText(g), '');
  } finally { g.dispose(); }
});

test('gerçek SDK ile iki sekme: oda, sırayla vuruş, host ayrılınca devam', { skip: !hasSdk && 'sdk/v1/cayagame.js yok' }, async () => {
  const A = await boot({ sdk: SDK, lang: 'tr' });
  const B = await boot({ sdk: SDK, lang: 'en-US' });
  try {
    A.$('name-input').value = 'Ayşe'; A.click('name-save');
    B.$('name-input').value = 'Bora'; B.click('name-save');
    await sleep(30);
    A.document.querySelector('[data-go="online"]').click(); await sleep(400);
    B.document.querySelector('[data-go="online"]').click(); await sleep(2300);
    A.frame(3); B.frame(3);
    assert.equal(A.$('room').hidden, false, errText(A));
    assert.equal(B.$('room').hidden, false, errText(B));
    assert.equal(A.$('room-players').children.length, 2);
    assert.equal(A.$('room-start').hidden, false);
    assert.equal(B.$('room-start').hidden, true);
    B.click('room-ready'); await sleep(60);
    A.click('room-start');
    for (let i = 0; i < 20; i++) { A.frame(2); B.frame(2); await sleep(15); }
    assert.equal(A.$('hud').hidden, false, 'A maçta');
    assert.equal(B.$('hud').hidden, false, 'B maçta');
    const mA = () => mg(A).S.match, mB = () => mg(B).S.match;
    assert.equal(mB().players.length, 2);
    const first = mA().current().name === 'Ayşe' ? A : B; const second = first === A ? B : A;
    assert.match(first.$('turn-banner').textContent, /Sıra sende|Your turn/);
    // ilk oyuncu vurur; öteki aynı vuruşu canlandırır
    mg(first).shoot(0, 0.35, 0);
    await sleep(40); A.frame(2); B.frame(2);
    assert.ok(mg(second).S.flight, 'öteki sekme vuruşu canlandırmalı');
    for (let i = 0; i < 120; i++) { A.frame(2); B.frame(2); await sleep(3); }
    await sleep(200); A.frame(2); B.frame(2);
    assert.equal(mg(second).S.match.players.find((p) => p.name === mg(first).S.match.current().name || true).strokes >= 0, true);
    assert.equal(mA().byId(mA().players[0].id).strokes + mA().byId(mA().players[1].id).strokes, 1, errText(A) + errText(B));
    // sıra ikinci oyuncuda
    assert.equal(mg(second).net.myTurn(), true);
    mg(second).shoot(0, 0.3, mg(second).S.clock);
    for (let i = 0; i < 120; i++) { A.frame(2); B.frame(2); await sleep(3); }
    await sleep(200); A.frame(2); B.frame(2);
    assert.equal(mB().players.reduce((s, p) => s + p.strokes, 0), 2);
    // host (A) ayrılır: B host olur ve maç sürer
    A.click('pause-btn'); A.click('pause-quit'); A.click('pause-quit');
    for (let i = 0; i < 40; i++) { B.frame(2); await sleep(25); }
    assert.equal(mg(B).net.isHost, true, 'B host olmalı');
    assert.equal(mB().players.find((p) => p.name === 'Ayşe').left, true);
    assert.equal(mg(B).net.myTurn(), true, 'sıra B de');
    mg(B).shoot(0, 0.3, mg(B).S.clock);
    for (let i = 0; i < 150; i++) { B.frame(2); await sleep(2); }
    await sleep(100); B.frame(2);
    assert.equal(mB().players.find((p) => p.name === 'Bora').strokes, 2);
    assert.equal(errText(A), ''); assert.equal(errText(B), '');
  } finally { A.dispose(); B.dispose(); }
});

test('SDK 1.0.3, Bildir düğmesi (oda ve maç içi) ve sekme değiştirme/dönüş sonrası oynanabilirlik', { skip: !hasSdk && 'sdk/v1/cayagame.js yok' }, async () => {
  const A = await boot({ sdk: SDK, lang: 'tr' });
  const B = await boot({ sdk: SDK, lang: 'en-US' });
  try {
    assert.equal(A.window.CaYaGame.version, '1.0.3');
    assert.equal(typeof A.window.CaYaGame.rooms.report, 'function');
    A.$('name-input').value = 'Ayşe'; A.click('name-save');
    B.$('name-input').value = 'Bora'; B.click('name-save');
    await sleep(30);
    A.document.querySelector('[data-go="online"]').click(); await sleep(400);
    B.document.querySelector('[data-go="online"]').click(); await sleep(2300);
    A.frame(3); B.frame(3);

    // Oda listesinde hem oda sahibi hem misafir yalnız öteki oyuncuda Bildir/Report düğmesini görür
    const aBtns = A.$('room-players').querySelectorAll('.report-btn');
    const bBtns = B.$('room-players').querySelectorAll('.report-btn');
    assert.equal(aBtns.length, 1, 'host yalnız misafiri bildirebilmeli');
    assert.equal(bBtns.length, 1, 'misafir yalnız hostu bildirebilmeli');
    assert.equal(aBtns[0].textContent, 'Bildir');
    assert.equal(bBtns[0].textContent, 'Report');

    // rooms.report(playerId) note verilmeden çağrılır; hata ve iptal güvenle yönetilir
    const callsA = [];
    const origReportA = A.window.CaYaGame.rooms.report;
    A.window.CaYaGame.rooms.report = function () { callsA.push(Array.prototype.slice.call(arguments)); return Promise.resolve({ ok: true }); };
    aBtns[0].click();
    await sleep(10);
    assert.equal(callsA.length, 1);
    assert.equal(callsA[0].length, 1, 'note parametresi geçilmemeli');
    assert.equal(callsA[0][0], B.window.CaYaGame.rooms.me);

    // İptal (CANCELLED) hata tostu çıkarmaz, gerçek hata güvenle yakalanır
    A.window.CaYaGame.rooms.report = function () { return Promise.reject(Object.assign(new Error('CANCELLED'), { code: 'CANCELLED' })); };
    aBtns[0].click(); await sleep(10);
    A.window.CaYaGame.rooms.report = function () { return Promise.reject(new Error('NETWORK')); };
    aBtns[0].click(); await sleep(10);
    assert.equal(A.$('toast').textContent, 'Bildirim gönderilemedi.');
    A.window.CaYaGame.rooms.report = origReportA;

    // Misafir hazır olmadan oda sahibi başlatamaz
    assert.equal(A.$('room-start').disabled, true, 'misafir hazır değilken Başlat kapalı olmalı');
    A.click('room-start');
    for (let i = 0; i < 6; i++) { A.frame(2); B.frame(2); await sleep(15); }
    assert.equal(A.$('hud').hidden, true, 'hazır olmayan misafir varken maç başlamamalı');
    assert.match(A.$('room-note').textContent, /hazır olması gerekiyor/);
    // Misafir hazır olur
    B.click('room-ready'); await sleep(60); A.frame(2);
    assert.equal(A.$('room-start').disabled, false);

    // Maçı başlat
    A.click('room-start');
    for (let i = 0; i < 20; i++) { A.frame(2); B.frame(2); await sleep(15); }
    assert.equal(A.$('hud').hidden, false);
    assert.equal(B.$('hud').hidden, false);

    // Maç içi HUD oyuncu listesinde de Bildir/Report düğmesi var (kendi dışında)
    assert.equal(A.$('hud-players').querySelectorAll('.report-btn').length, 1);
    assert.equal(B.$('hud-players').querySelectorAll('.report-btn').length, 1);

    // Sekme değiştirme hatası senaryosu:
    // Host (A) vurur -> Misafir (B) uçuşu başlatır -> Misafir başka sekmeye geçer (frame çalışmaz)
    // -> Host'ta vuruş biter ve durum güncellenir (sıra Misafir B'ye geçer) -> Misafir geri döner
    assert.equal(mg(A).net.myTurn(), true);
    assert.equal(mg(A).input.enabled, true);
    A.mouse('mousedown', 700, 400); A.mouse('mousemove', 560, 400); A.mouse('mouseup', 560, 400);
    await sleep(40); A.frame(2); B.frame(2);
    assert.ok(mg(B).S.flight, 'B sekmesinde uçuş başlamış olmalı');

    // B başka sekmeye geçer (hidden = true) ve kareler ilerlemez
    B.document.hidden = true;
    B.document.dispatch('visibilitychange');

    // Yalnız Host (A) kare ilerletir; vuruş biter ve yeni durum B'ye ulaşır
    for (let i = 0; i < 150 && mg(A).S.flight; i++) { A.frame(10); await sleep(2); }
    await sleep(120); A.frame(2);

    // Misafir (B) sekmeye geri döner
    B.document.hidden = false;
    B.document.dispatch('visibilitychange');
    await sleep(80); A.frame(2); B.frame(2);

    assert.equal(mg(B).net.myTurn(), true, 'geri dönünce sıra B de olmalı');
    assert.equal(mg(B).input.enabled, true, 'geri dönünce B girişi etkin olmalı');

    // B fare ile sürükleyip bırakarak gerçekten topuna vurabilmeli!
    B.mouse('mousedown', 700, 400); B.mouse('mousemove', 560, 400); B.mouse('mouseup', 560, 400);
    assert.ok(mg(B).S.flight, 'B geri döndükten sonra fareyle topa vurabilmeli');

    // B vurduktan hemen sonra tekrar başka sekmeye geçerse vuruş hızlıca tamamlanıp hosta gider
    B.document.hidden = true;
    B.document.dispatch('visibilitychange');
    await sleep(120); A.frame(5);
    assert.equal(mg(A).S.match.byId(B.window.CaYaGame.rooms.me).strokes, 1, 'arka plana geçince B vuruşu kaybolmamalı');
    assert.equal(mg(A).net.myTurn(), true, 'sıra tekrar hosta geçmeli');
    assert.equal(errText(A), ''); assert.equal(errText(B), '');
  } finally { A.dispose(); B.dispose(); }
});
