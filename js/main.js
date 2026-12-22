/*
 * Mini Golf: oyunun akışı. Menüler, tur kurulumu, oyun döngüsü, bilgisayar rakipler, çevrimiçi oda,
 * skor kartı, tekrar izleme, başarımlar, skor tabloları ve kayıt.
 */
(async function () {
  'use strict';
  var G = window.CaYaGame; var MG = window.MG; var U = MG.U; var D = MG.D;
  await G.init({ languages: { default: 'tr', supported: ['tr', 'en'], files: 'locales/{lang}.json' } });

  var $ = function (id) { return document.getElementById(id); };
  var t = function (k, v) { return G.i18n.t(k, v); };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style') Object.keys(v).forEach(function (s) { e.style[s] = v[s]; });
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  var DEFAULT_AVATAR = 'assets/img/avatar.png';

  // ------------------------------------------------------------------ kayıtlı veri
  var settings = Object.assign({ sound: true, vol: 0.7, guide: 'short', names: true, reduced: false, vibrate: true, ball: 'white' }, G.storage.get('settings', {}) || {});
  var profile = Object.assign({ rounds: 0, holes: 0, strokes: 0, aces: 0, water: 0, best: {}, done: {}, cpuWins: 0, bestReplay: {} }, G.storage.get('profile', {}) || {});
  profile.best = profile.best || {}; profile.done = profile.done || {};
  function saveSettings() { G.storage.set('settings', settings).catch(function () {}); }
  function saveProfile() { G.storage.set('profile', profile).catch(function () {}); }
  var unlocked = {};
  try { var al = await G.achievements.list(); ((al && al.unlocked) || []).forEach(function (a) { unlocked[a.id] = true; }); } catch (e) { /* */ }
  var bestReplays = {};
  try { var sv = await G.save.load('replays'); if (sv && sv.data) bestReplays = sv.data; } catch (e) { /* */ }

  // ------------------------------------------------------------------ çizim, ses, giriş
  var canvas = $('game');
  var renderer = new MG.Renderer(canvas);
  var sound = new MG.Sound();
  var parts = new MG.Particles();
  var input = new MG.Input(canvas, renderer, {
    shoot: function (a, p) { onShoot(a, p); },
    aim: function (aim) { onAim(aim); },
    key: function (code) { return onKey(code); },
    anyDown: function () { sound.unlock(); },
  });
  document.addEventListener('keydown', function () { sound.unlock(); });

  function applySettings() {
    sound.muted = !settings.sound; sound.setVolume(settings.vol);
    renderer.reduced = settings.reduced; parts.reduced = settings.reduced;
    document.documentElement.classList.toggle('reduced', Boolean(settings.reduced));
    renderMe();
  }
  function resize() {
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var small = h < 520;
    playInset = { top: small ? 86 : 104, bottom: small ? 40 : 56, left: 12, right: 12 };
    renderer.inset = sceneInset(w, h);
    renderer.resize(w, h, window.devicePixelRatio || 1);
  }
  var playInset = null;
  /** Menüde ve kurulumda delik, düz yüzeyin açıkta bıraktığı alana sığar: geniş ekranda sağ, telefonda üst taraf. */
  function sceneInset(w, h) {
    // Telefonda ikiden çok oyuncu gösterge satırını uzatır; delik biraz aşağıdan başlar
    if (S && S.match && w < 560 && S.match.players.length > 2) return Object.assign({}, playInset, { top: playInset.top + 44 });
    if (S || (current !== 'menu' && current !== 'setup')) return playInset;
    if (w <= 700 || (w <= 1000 && h > w)) return { top: 62, bottom: Math.max(0, h - h * 0.27 - w * 0.12), left: 6, right: 6 };
    var r = $(current).querySelector('.side-wrap').getBoundingClientRect();
    return { top: 20, bottom: 20, left: Math.min(w * 0.72, r.right + (current === 'setup' ? 110 : 88)), right: 16 };
  }
  function layoutScene() { if (!playInset) return; renderer.inset = sceneInset(renderer.w, renderer.h); renderer.fit(); }
  window.addEventListener('resize', resize);

  function vibrate(ms) { if (settings.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* */ } }

  // ------------------------------------------------------------------ ekranlar
  var SCREENS = ['boot', 'menu', 'setup', 'practice', 'results', 'progress', 'help', 'settings', 'room'];
  var current = 'boot'; var backTo = 'menu';
  function show(id) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== id; });
    current = id;
    layoutScene();
    if (id === 'menu') { renderMe(); startDemo(); }
  }
  function overlay(id, on) { $(id).hidden = !on; }
  Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (b) {
    b.addEventListener('click', function () { sound.play('click'); if (current === 'settings' && S && S.paused) { show(null); overlay('pause', true); return; } show(backTo === current ? 'menu' : backTo); backTo = 'menu'; });
  });

  var toastTimer = null;
  function toast(text) {
    var tEl = $('toast'); tEl.textContent = text; tEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { tEl.classList.remove('show'); }, 2600);
  }
  var calloutTimer = null;
  function callout(text, cls, ms) {
    var c = $('callout'); c.textContent = text; c.className = 'callout ' + (cls || ''); c.hidden = false;
    clearTimeout(calloutTimer); calloutTimer = setTimeout(function () { c.hidden = true; }, ms || 1600);
  }

  // ------------------------------------------------------------------ dil, oyuncu kartı
  var langSel = $('lang');
  G.i18n.languages.forEach(function (l) { langSel.appendChild(el('option', { value: l, text: G.i18n.name(l) })); });
  langSel.value = G.i18n.lang;
  langSel.addEventListener('change', function () { G.i18n.set(langSel.value); });
  G.on('lang', function () { langSel.value = G.i18n.lang; G.i18n.apply(); rebuildTexts(); });

  function displayName() { return G.player.name || t('you'); }
  function ballColor(id) { return MG.ballDef(id).color; }
  function renderMe() {
    $('me-name').textContent = displayName();
    $('me-avatar').src = G.player.avatarOr(DEFAULT_AVATAR);
    $('me-stats').textContent = t('menu.stats', { rounds: profile.rounds, aces: profile.aces });
    $('sign-in').hidden = G.player.signedIn || G.env !== 'hub';
    $('guest-name').hidden = G.player.signedIn;
    if (!G.player.signedIn && document.activeElement !== $('name-input')) $('name-input').value = G.player.name || '';
    $('me-ball').style.background = ballColor(settings.ball);
    var day = U.dayKey(); var db = profile.best['daily:' + day];
    $('daily-hint').textContent = db ? t('daily.best', { score: db }) : '';
  }
  $('sign-in').addEventListener('click', function (e) { e.preventDefault(); G.ui.signIn(); });
  $('name-save').addEventListener('click', function () {
    G.player.setName($('name-input').value).then(function () { toast(t('toast.nameSaved')); renderMe(); }).catch(function () { toast(t('toast.nameBad')); });
  });
  G.on('player', renderMe);

  function rebuildTexts() {
    renderMe();
    if (current === 'setup') renderSetup();
    if (current === 'progress') renderProgress();
    if (current === 'settings') renderSettings();
    if (current === 'room') renderRoom();
    if (S && S.match) renderHud();
  }

  // ------------------------------------------------------------------ menü
  Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
    b.addEventListener('click', function () {
      sound.unlock(); sound.play('click');
      var go = b.getAttribute('data-go');
      if (go === 'single' || go === 'local') { setupState.mode = go; renderSetup(); show('setup'); }
      else if (go === 'daily') startDaily();
      else if (go === 'practice') { renderPractice(); show('practice'); }
      else if (go === 'progress') { renderProgress(); show('progress'); }
      else if (go === 'help') show('help');
      else if (go === 'settings') { renderSettings(); show('settings'); }
      else if (go === 'online') goOnline();
    });
  });

  // ------------------------------------------------------------------ kurulum
  var setupState = { mode: 'single', course: 'meadow', len: 9, cpus: 0, level: 'normal', players: null };
  function defaultPlayers() {
    return [
      { name: G.player.name || '', ball: settings.ball, kind: 'human' },
      { name: '', ball: settings.ball === 'coral' ? 'sky' : 'coral', kind: 'human' },
    ];
  }
  function seg(node, items, value, onPick) {
    clear(node);
    items.forEach(function (it) {
      node.appendChild(el('button', { type: 'button', class: 'seg-btn' + (it.id === value ? ' on' : ''), 'aria-pressed': String(it.id === value), text: it.label, onclick: function () { sound.play('click'); onPick(it.id); } }));
    });
  }
  function renderSetup() {
    var st = setupState; var local = st.mode === 'local';
    $('setup-title').textContent = t(local ? 'setup.titleLocal' : 'setup.titleSingle');
    var list = $('course-list'); clear(list);
    MG.COURSES.forEach(function (c) {
      var cv = el('canvas', { width: 320, height: 200 });
      var b = el('button', { type: 'button', class: 'course' + (st.course === c.id ? ' on' : ''), 'aria-pressed': String(st.course === c.id), onclick: function () { sound.play('click'); st.course = c.id; renderSetup(); } }, [
        cv, el('span', { text: t('courses.' + c.id) }),
      ]);
      list.appendChild(b);
      thumb(cv, c.holes[0], 320, 200);
      if (st.course !== c.id) return;
      // Seçili parkurun bilgisi tek yerde
      var best = profile.best[c.id]; var info = $('course-info'); clear(info);
      info.appendChild(el('p', { text: t('courses.' + c.id + 'Desc') }));
      info.appendChild(el('p', { text: t('setup.par', { par: c.par }) + ' · ' + t('setup.holesCount', { n: c.holes.length }) + ' · ' + (best ? t('setup.best', { score: best }) : t('setup.noBest')) }));
    });
    if (!S && (!demo || demo.id.split('-')[0] !== st.course)) startDemo(st.course);
    seg($('len-seg'), [{ id: 9, label: t('setup.len9') }, { id: 18, label: t('setup.len18') }, { id: 36, label: t('setup.len36') }], st.len, function (v) { st.len = v; renderSetup(); });
    $('cpu-box').hidden = local; $('players-box').hidden = !local;
    if (!local) {
      seg($('cpu-seg'), [{ id: 0, label: t('setup.none') }, { id: 1, label: '1' }, { id: 2, label: '2' }, { id: 3, label: '3' }], st.cpus, function (v) { st.cpus = v; renderSetup(); });
      $('level-seg').hidden = !st.cpus;
      seg($('level-seg'), D.CPU_LEVELS.map(function (l) { return { id: l, label: t('level.' + l) }; }), st.level, function (v) { st.level = v; renderSetup(); });
    } else {
      if (!st.players) st.players = defaultPlayers();
      var pe = $('players-edit'); clear(pe);
      st.players.forEach(function (p, i) {
        var dot = el('button', { type: 'button', class: 'ball-dot', 'aria-label': t('settings.ball'), style: { background: ballColor(p.ball) }, onclick: function () { var opts = availableBalls(); var k = opts.indexOf(p.ball); p.ball = opts[(k + 1) % opts.length]; renderSetup(); } });
        var row = [dot];
        if (p.kind === 'human') {
          var inp = el('input', { maxlength: 16, value: p.name, placeholder: t('setup.playerName', { n: i + 1 }), 'aria-label': t('setup.playerName', { n: i + 1 }) });
          inp.value = p.name; inp.addEventListener('input', function () { p.name = inp.value; });
          row.push(inp);
        } else {
          row.push(el('span', { class: 'nm', style: { flex: '1' }, text: cpuName(i) }));
          var ls = el('div', { class: 'seg' }); seg(ls, D.CPU_LEVELS.map(function (l) { return { id: l, label: t('level.' + l) }; }), p.level, function (v) { p.level = v; renderSetup(); });
          row.push(ls);
        }
        if (st.players.length > 2 || (st.players.length > 1 && p.kind === 'cpu')) row.push(el('button', { type: 'button', class: 'icon-btn', 'aria-label': t('setup.remove'), text: '×', onclick: function () { st.players.splice(i, 1); renderSetup(); } }));
        pe.appendChild(el('li', {}, row));
      });
      $('add-player').disabled = st.players.length >= D.MAX_PLAYERS; $('add-cpu').disabled = st.players.length >= D.MAX_PLAYERS;
    }
  }
  $('add-player').addEventListener('click', function () { var st = setupState; if (st.players.length < D.MAX_PLAYERS) { st.players.push({ name: '', ball: availableBalls()[st.players.length % availableBalls().length], kind: 'human' }); renderSetup(); } });
  $('add-cpu').addEventListener('click', function () { var st = setupState; if (st.players.length < D.MAX_PLAYERS) { st.players.push({ name: '', ball: availableBalls()[(st.players.length + 3) % availableBalls().length], kind: 'cpu', level: 'normal' }); renderSetup(); } });
  var CPU_NAMES = ['Robo', 'Bilye', 'Çivi', 'Pino', 'Zıpzıp', 'Kuzgun'];
  function cpuName(i) { return t('cpu') + ' ' + CPU_NAMES[i % CPU_NAMES.length]; }

  function holesForLen(course, len) { return len === 36 ? MG.holesFor('grand') : len === 18 ? MG.holesFor('front18', course) : MG.holesFor('course', course); }

  $('start-round').addEventListener('click', function () {
    sound.unlock(); sound.play('click');
    var st = setupState; var players;
    if (st.mode === 'local') {
      players = st.players.map(function (p, i) { return { id: 'p' + i, name: p.kind === 'cpu' ? cpuName(i) : (p.name.trim() || (i === 0 && G.player.name) || t('setup.playerName', { n: i + 1 })), ball: p.ball, kind: p.kind, level: p.level }; });
    } else {
      players = [{ id: 'me', name: displayName(), ball: settings.ball, kind: 'human' }];
      for (var i = 0; i < st.cpus; i++) players.push({ id: 'cpu' + i, name: cpuName(i + 1), ball: availableBalls()[(i + 2) % availableBalls().length] === settings.ball ? 'tangerine' : availableBalls()[(i + 2) % availableBalls().length], kind: 'cpu', level: st.level });
    }
    var holes = holesForLen(st.course, st.len);
    var kind = st.len === 36 ? 'grand' : st.len === 18 ? 'front18' : 'course';
    startLocal(new MG.Match({ mode: kind, holes: holes, players: players, seed: Date.now() % 100000 }), st.mode === 'local' ? 'local' : 'single', { course: st.course, len: st.len });
  });

  function startDaily() {
    var day = U.dayKey();
    var m = new MG.Match({ mode: 'daily', holes: MG.holesFor('daily', day), players: [{ id: 'me', name: displayName(), ball: settings.ball, kind: 'human' }], seed: U.hash(day) });
    startLocal(m, 'daily', { day: day });
  }

  // ------------------------------------------------------------------ küçük önizlemeler
  var thumbQueue = [];
  function thumb(cv, def, w, h) { thumbQueue.push(function () { try { MG.thumbnail(cv, def, { w: w, h: h, dpr: 1 }); } catch (e) { /* */ } }); }
  function drainThumbs() { var n = 0; while (thumbQueue.length && n < 3) { thumbQueue.shift()(); n++; } }

  function renderPractice() {
    var g = $('practice-list'); clear(g);
    MG.COURSES.forEach(function (c) {
      c.holes.forEach(function (h, i) {
        var cv = el('canvas', { width: 240, height: 150 });
        g.appendChild(el('button', { type: 'button', onclick: function () { sound.play('click'); startPractice(h.id); } }, [cv, el('span', { text: t('courses.' + c.id) + ' ' + (i + 1) + ' · ' + t('holes.' + h.id) + ' · ' + t('setup.par', { par: h.par }) })]));
        thumb(cv, h, 240, 150);
      });
    });
  }
  function startPractice(id) {
    var m = new MG.Match({ mode: 'practice', holes: [id], players: [{ id: 'me', name: displayName(), ball: settings.ball, kind: 'human' }], practice: true });
    startLocal(m, 'practice', {});
  }

  // ------------------------------------------------------------------ oyun oturumu
  var S = null;       // etkin oyun ya da tekrar
  var demo = null;    // menü arka planı
  var net = null;     // çevrimiçi oda

  function startLocal(match, kind, meta) {
    stopDemo();
    S = { kind: kind, match: match, meta: meta || {}, clock: 0, flight: null, replays: [], rnd: U.rng(match.seed || 7), newAch: [], holeLoaded: -1, paused: false, cpu: null, aim: null };
    show(null); overlay('hud', true); overlay('results', false);
    $('practice-btns').hidden = kind !== 'practice'; $('emotes').hidden = true;
    loadHole();
  }

  function loadHole() {
    var m = S.match;
    var def = m.hole();
    layoutScene();
    S.H = MG.compileHole(def); S.holeLoaded = m.holeIdx; S.clock = 0; S.flight = null; S.cpu = null; S.aim = null; S.preview = null; S.flag = 0; S.trail = null;
    S.replays[m.holeIdx] = S.replays[m.holeIdx] || [];
    renderer.setHole(S.H);
    parts.list.length = 0;
    overlay('hole-end', false);
    renderHud();
    callout(t('hud.hole', { n: m.holeIdx + 1, total: m.holes.length }) + ' · ' + t('holes.' + def.id), 'small', 1700);
    beginTurn();
  }

  function myIds() {
    if (!S) return [];
    if (S.kind === 'online') return [G.rooms.me];
    return S.match.players.filter(function (p) { return p.kind === 'human'; }).map(function (p) { return p.id; });
  }
  function isMe(id) { return S && S.kind !== 'local' ? myIds().indexOf(id) >= 0 : false; }

  function beginTurn() {
    if (!S || !S.match) return;
    var m = S.match;
    if (m.phase === 'end') { input.disable(); S.turnKey = null; endRound(); return; }
    if (m.phase === 'hole-end') { input.disable(); S.turnKey = null; holeEnd(); return; }
    var p = m.current(); if (!p) { input.disable(); S.turnKey = null; return; }
    renderHud();
    if (S.flight) { input.disable(); return; }
    if (S.kind === 'online') {
      if (net && net.myTurn()) {
        var key = m.holeIdx + ':' + m.shotNo + ':' + p.id;
        if (!input.enabled || S.turnKey !== key) {
          S.turnKey = key;
          input.enable(defaultAngle(p));
          sound.play('turn'); vibrate(30);
        }
      } else {
        S.turnKey = null;
        input.disable();
      }
      return;
    }
    input.disable();
    if (p.kind === 'cpu') { S.cpu = { wait: 0.7 + S.rnd() * 0.5, plan: null }; return; }
    input.enable(defaultAngle(p));
    if (S.kind === 'local' && m.active().filter(function (q) { return q.kind === 'human'; }).length > 1) sound.play('turn');
  }

  function defaultAngle(p) { var H = S.H; var pos = p.pos || { x: H.tee.x, y: H.tee.y }; return Math.atan2(H.cup.y - pos.y, H.cup.x - pos.x); }

  function onAim(aim) {
    if (!S || !S.match) return;
    var p = S.match.current(); if (!aim || !p || !p.pos) { S.aim = null; S.preview = null; updatePower(0); return; }
    S.aim = { x: p.pos.x, y: p.pos.y, angle: aim.angle, power: aim.power, pull: aim.pull };
    updatePower(aim.power);
    S.previewDirty = true;
  }
  function updatePower(p) { $('power-fill').style.width = Math.round(p * 100) + '%'; $('power-fill').className = p > 0.85 ? 'hot' : ''; }

  function computePreview() {
    if (!S || !S.aim || settings.guide === 'off') { if (S) S.preview = null; return; }
    var a = S.aim; var long = settings.guide === 'long';
    var r = MG.simulateShot(S.H, { x: a.x, y: a.y }, a.angle, a.power, S.clock, { path: true, events: true });
    var limitT = long ? 1.6 : 0.55; var hits = 0; var cut = r.path.length;
    for (var i = 0; i < r.events.length; i++) {
      var e = r.events[i];
      if (e.e === 'wall' || e.e === 'post' || e.e === 'bumper' || e.e === 'gate' || e.e === 'tele' || e.e === 'tunnel-in' || e.e === 'water' || e.e === 'out') { hits++; if (hits > (long ? 1 : 0)) { cut = Math.min(cut, Math.ceil(e.t * 30)); break; } }
    }
    cut = Math.min(cut, Math.ceil(limitT * 30));
    S.preview = r.path.slice(0, Math.max(2, cut)).filter(function (q, k) { return k % 2 === 0; });
  }

  function onShoot(a, p) {
    if (!S || !S.match) return;
    var m = S.match; var cur = m.current(); if (!cur || !cur.pos) return;
    sound.unlock();
    if (S.kind === 'online') {
      var msg = net && net.shoot(a, p, S.clock);
      if (!msg) return;
      launch(msg, true);
      return;
    }
    launch({ pid: cur.id, h: m.holeIdx, n: m.shotNo, a: a, p: p, t0: S.clock, from: { x: cur.pos.x, y: cur.pos.y } }, true);
  }

  /** Vuruşu canlandırmaya başlar. own: sonucu bu cihaz bildirecek mi. */
  function launch(shot, own) {
    var H = S.H;
    S.clock = shot.t0;
    var sim = new MG.Sim(H); sim.reset(shot.from.x, shot.from.y, shot.t0); sim.shoot(shot.a, shot.p);
    var pl = S.match.byId(shot.pid);
    S.flight = { shot: shot, sim: sim, acc: 0, own: own, ball: pl ? pl.ball : 'white', trail: [], splash: 0 };
    S.aim = null; S.preview = null; S.cpu = null; updatePower(0);
    if (S.replays && S.match && S.replays[S.match.holeIdx]) S.replays[S.match.holeIdx].push({ pid: shot.pid, a: shot.a, p: shot.p, t0: shot.t0, from: shot.from, ball: S.flight.ball });
    sound.play('putt', shot.p); vibrate(12);
    parts.emit('dust', shot.from.x, shot.from.y, { n: 6, speed: 40, color: 'rgba(255,255,255,0.7)', size: 2, life: 0.4 });
    renderHud();
  }

  function handleEvents(ev, flight) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i]; var sp = e.speed ? Math.min(1, e.speed / 600) : 0.5;
      switch (e.e) {
        case 'wall': sound.play('wall', sp); if (sp > 0.25) { parts.emit('dust', e.x, e.y, { n: 5, speed: 60, color: 'rgba(255,255,255,0.6)', size: 1.8, life: 0.35 }); vibrate(8); } break;
        case 'gate': sound.play('gate'); parts.emit('dust', e.x, e.y, { n: 8, speed: 80, color: '#fef3c7', size: 2, life: 0.4 }); break;
        case 'post': sound.play('post', sp); break;
        case 'bumper': sound.play('bumper'); if (e.ref) e.ref.flash = 1; parts.emit('ring', e.ref ? e.ref.x : e.x, e.ref ? e.ref.y : e.y, { size: e.ref ? e.ref.r : 10, color: '#f9a8d4', life: 0.4 }); parts.emit('spark', e.x, e.y, { n: 10, speed: 140, colors: ['#f472b6', '#fde68a'], size: 2.4, life: 0.5 }); vibrate(15); break;
        case 'surface': if (e.type === 'sand') { sound.play('sand'); parts.emit('dust', e.x, e.y, { n: 12, speed: 70, color: MG.THEMES[S.H.def.theme].sandDot, size: 2.4, life: 0.6 }); } break;
        case 'tele': sound.play('tele'); parts.emit('spark', e.x, e.y, { n: 16, speed: 120, colors: ['#22d3ee', '#ffffff'], size: 2.2, life: 0.5 }); parts.emit('spark', e.to.x, e.to.y, { n: 16, speed: 120, colors: ['#f472b6', '#ffffff'], size: 2.2, life: 0.5 }); break;
        case 'tunnel-in': sound.play('tunnel'); break;
        case 'tunnel-out': parts.emit('dust', e.x, e.y, { n: 8, speed: 70, color: 'rgba(0,0,0,0.5)', size: 2.5, life: 0.5 }); break;
        case 'lip': sound.play('lip'); callout(t('callout.lip'), 'small', 900); break;
        case 'water': case 'out':
          sound.play('splash'); vibrate(40);
          if (S.H.def.theme === 'neon') { parts.emit('spark', e.x, e.y, { n: 20, speed: 90, colors: ['#a78bfa', '#f0abfc'], size: 2, life: 0.8 }); }
          else { parts.emit('dust', e.x, e.y, { n: 22, speed: 120, colors: ['#bae6fd', '#ffffff', '#7dd3fc'], size: 2.6, life: 0.7, grav: 160 }); parts.emit('ring', e.x, e.y, { size: 5, color: 'rgba(255,255,255,0.8)', life: 0.9 }); }
          flight.splash = 1;
          break;
        case 'cup': sound.play('cup'); vibrate(30); break;
      }
    }
  }

  function finishFlight() {
    var f = S.flight; var sim = f.sim;
    var res = { result: sim.state === 'sunk' ? 'sunk' : sim.state === 'water' ? (sim.events.length && sim.events[sim.events.length - 1].e === 'out' ? 'out' : 'water') : 'rest', x: sim.x, y: sim.y, bounces: sim.bounces, touched: sim.touched };
    S.lastFlight = { trail: f.trail, ball: f.ball };
    if (sim.touched && sim.touched.tele && isMe(f.shot.pid)) award('teleport');
    if (S.kind === 'online') {
      S.flight = null;
      // host'un yeni durumu gelene kadar top durduğu yerde görünsün
      S.hold = { pid: f.shot.pid, h: f.shot.h, n: f.shot.n, x: res.result === 'rest' ? res.x : f.shot.from.x, y: res.result === 'rest' ? res.y : f.shot.from.y, gone: res.result === 'sunk' };
      S.pendingFx = { pid: f.shot.pid, res: res };
      if (f.own && net) net.report(f.shot, res);
      // Durum güncellemesi uçuş bitmeden (ör. sekme arka plandayken) geldiyse sırayı hemen devral
      if (S.match && (S.match.holeIdx !== f.shot.h || S.match.shotNo !== f.shot.n || S.match.phase !== 'play')) {
        S.hold = null;
        beginTurn();
      }
      return;
    }
    S.flight = null;
    var info = S.match.apply(f.shot.pid, res);
    afterResult(info, res, f.shot);
    setTimeout(function () { if (S && S.match && !S.flight) beginTurn(); }, info && info.sunk ? 1300 : 450);
  }

  /** Bir vuruş sonucunun ekrandaki karşılığı: çağrılar, sesler, başarımlar. */
  function afterResult(info, res, shot) {
    if (!info) return;
    var m = S.match; var p = m.byId(info.pid); var h = m.hole(); var mine = isMe(info.pid);
    var multi = m.players.length > 1;
    if (info.penalty) callout(t(res.result === 'out' ? 'callout.out' : 'callout.water'), 'bad', 1300);
    if (info.sunk) {
      var name = MG.scoreName(info.strokes, h.par); var diff = info.strokes - h.par;
      var label = name === 'score.over' ? t('score.over', { n: diff }) : t(name);
      var cls = info.strokes === 1 ? 'gold' : diff < 0 ? 'good' : diff > 0 ? 'bad' : '';
      callout(multi ? t('callout.holeDone', { name: p.name, result: label }) : label, cls, 1700);
      sound.play(info.strokes === 1 ? 'ace' : diff <= 0 ? 'cheer' : 'click');
      var c = S.H.cup;
      parts.emit('confetti', c.x, c.y, { n: info.strokes === 1 ? 60 : diff < 0 ? 36 : 16, speed: info.strokes === 1 ? 260 : 170, colors: ['#facc15', '#22c55e', '#ec4899', '#38bdf8', '#ffffff'], size: 3, life: 1.4, drag: 1.6 });
      if (mine && S.kind !== 'practice') {
        award('first-hole');
        if (info.strokes === 1) {
          profile.aces++; award('ace'); G.scores.submit('aces', profile.aces).catch(function () {});
          if (profile.aces >= 10) award('aces-10');
          if (res.bounces >= 2) award('bank-ace');
          if (S.H.movers.some(function (mv) { return mv.type === 'windmill'; })) award('miller');
          checkBallUnlocks();
        }
        if (info.strokes <= h.par - 2) award('eagle');
        profile.holes++; profile.strokes += info.strokes; saveProfile();
      }
    } else if (info.picked) callout(t('callout.picked'), 'bad', 1300);
    if (mine && info.penalty && S.kind !== 'practice') { profile.water++; }
    renderHud();
  }

  function holeEnd() {
    if (!S) return;
    var m = S.match; input.disable();
    if (S.kind === 'practice') {
      // antrenmanda delik yeniden başlar
      setTimeout(function () { if (S && S.kind === 'practice') { m.startHole(0); loadHole(); } }, 1500);
      return;
    }
    var me = m.players.filter(function (p) { return isMe(p.id); })[0] || m.players[0];
    var h = m.hole(); var sc = me.scores[m.holeIdx];
    $('he-title').textContent = t('holeEnd.title', { n: m.holeIdx + 1 });
    var name = typeof sc === 'number' ? (MG.scoreName(sc, h.par) === 'score.over' ? t('score.over', { n: sc - h.par }) : t(MG.scoreName(sc, h.par))) : '';
    $('he-result').textContent = m.players.length > 1 ? '' : t('hud.strokes', { n: sc }) + ' · ' + name;
    var card = $('he-card'); clear(card);
    if (m.players.length > 1 || m.holes.length > 1) card.appendChild(scoreTable(m, m.holeIdx));
    var last = m.holeIdx + 1 >= m.holes.length;
    $('he-next').textContent = t(last ? 'holeEnd.finish' : 'holeEnd.next');
    $('he-next').hidden = S.kind === 'online';
    $('he-replay').hidden = false;
    overlay('hole-end', true);
    S.autoNext = S.kind === 'online' ? null : (m.players.filter(function (p) { return p.kind === 'human'; }).length <= 1 ? 6 : null);
    $('he-auto').textContent = '';
  }
  $('he-next').addEventListener('click', function () { sound.play('click'); nextHole(); });
  $('he-replay').addEventListener('click', function () { sound.play('click'); if (!S) return; openReplay(S.replays, S.match.holes, S.match.holeIdx, true); });
  function nextHole() {
    if (!S || S.kind === 'online') return;
    overlay('hole-end', false); S.autoNext = null;
    if (S.match.nextHole()) loadHole(); else endRound();
  }

  // ------------------------------------------------------------------ gösterge
  function vsPar(d) { return d === 0 ? t('hud.even') : (d > 0 ? '+' : '') + d; }
  function renderHud() {
    if (!S || !S.match) return;
    var m = S.match; var h = m.hole();
    $('hud-hole').textContent = t('hud.hole', { n: m.holeIdx + 1, total: m.holes.length });
    $('hud-name').textContent = t('holes.' + h.id);
    $('hud-par').textContent = t('hud.par', { par: h.par });
    var box = $('hud-players'); clear(box);
    var cur = m.current();
    m.players.forEach(function (p) {
      var d = m.total(p) - m.parOf(p);
      var hasScore = m.parOf(p) > 0;
      var onlineDc = S.kind === 'online' && net && !p.left && !net.isConnected(p.id);
      var canReport = S.kind === 'online' && net && p.id !== G.rooms.me && typeof G.rooms.report === 'function';
      var pname = p.name || t('guest');
      var chip = el('div', { class: 'chip' + (cur === p && m.phase === 'play' ? ' turn' : '') + (p.done && !p.left ? ' done' : '') + (p.left ? ' left' : '') + (onlineDc ? ' dc' : '') }, [
        el('span', { class: 'me-ball', style: { background: ballColor(p.ball) } }),
        el('span', { class: 'nm', text: pname }),
        el('em', { text: p.left ? t('hud.left') : onlineDc ? t('hud.disconnected') : p.done ? t('hud.done') : t('hud.strokes', { n: p.strokes }) }),
        hasScore && S.kind !== 'practice' ? el('b', { class: 'vs ' + (d < 0 ? 'neg' : d > 0 ? 'pos' : ''), text: vsPar(d) }) : null,
        canReport ? el('button', { type: 'button', class: 'report-btn', 'aria-label': t('room.reportPlayer', { name: pname }), title: t('room.reportPlayer', { name: pname }), text: t('room.report'), onclick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); reportPlayer(p.id); } }) : null,
      ]);
      box.appendChild(chip);
    });
    box.hidden = m.players.length < 2 && S.kind !== 'single';
    var banner = $('turn-banner');
    var txt = '';
    if (m.phase === 'play' && cur) {
      if (S.kind === 'online') {
        var amIn = net && m.byId(G.rooms.me);
        txt = !amIn ? t('hud.watching') : cur.id === G.rooms.me ? t('hud.yourTurn') : t('hud.turnOf', { name: cur.name });
        if (net) txt += ' · ' + t('hud.time', { s: Math.ceil(net.timeLeft()) });
      } else if (cur.kind === 'cpu') txt = t('hud.cpuThinking', { name: cur.name });
      else if (S.kind === 'local' && m.players.length > 1) txt = t('hud.turnOf', { name: cur.name });
    }
    banner.hidden = !txt; banner.textContent = txt;
    var showHint = m.phase === 'play' && cur && cur.kind === 'human' && cur.strokes === 0 && m.holeIdx === 0;
    $('hud-hint').textContent = showHint ? t('hud.dragHint') + (window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? '' : ' · ' + t('hud.keyHint')) : '';
    $('hud-hint').hidden = !showHint;
  }

  // ------------------------------------------------------------------ skor kartı
  function scoreTable(m, curHole) {
    var tbl = el('table', { class: 'sc' });
    var n = m.holes.length;
    var head = [el('th', { text: t('card.hole') })];
    for (var i = 0; i < n; i++) head.push(el('th', { text: String(i + 1) }));
    head.push(el('th', { text: t('card.total') }));
    tbl.appendChild(el('tr', {}, head));
    var parRow = [el('td', { text: t('card.par') })];
    for (var j = 0; j < n; j++) parRow.push(el('td', { class: j === curHole ? 'cur' : '', text: String(MG.HOLES[m.holes[j]].par) }));
    parRow.push(el('td', { class: 'tot', text: String(m.parTotal()) }));
    tbl.appendChild(el('tr', { class: 'par' }, parRow));
    m.players.forEach(function (p) {
      var row = [el('td', {}, [el('span', { class: 'me-ball', style: { background: ballColor(p.ball), marginRight: '6px' } }), p.name || t('guest')])];
      for (var k = 0; k < n; k++) {
        var s = p.scores[k]; var par = MG.HOLES[m.holes[k]].par;
        var cls = typeof s !== 'number' ? '' : s === 1 ? 'ace' : s - par <= -2 ? 'eagle' : s - par === -1 ? 'birdie' : s - par === 1 ? 'bogey' : s - par >= 2 ? 'double' : '';
        row.push(el('td', { class: k === curHole ? 'cur' : '' }, [el('span', { class: 's ' + cls, text: typeof s === 'number' ? String(s) : (k === m.holeIdx && p.strokes && !p.done ? '(' + p.strokes + ')' : '·') })]));
      }
      var d = m.total(p) - m.parOf(p);
      row.push(el('td', { class: 'tot', text: m.total(p) + (m.parOf(p) ? ' (' + vsPar(d) + ')' : '') }));
      tbl.appendChild(el('tr', {}, row));
    });
    return tbl;
  }
  function openCard() {
    if (!S || !S.match) return;
    var box = $('card-table'); clear(box); box.appendChild(scoreTable(S.match, S.match.holeIdx));
    overlay('card', true);
  }
  $('card-btn').addEventListener('click', function () { sound.play('click'); openCard(); });
  $('card-close').addEventListener('click', function () { overlay('card', false); });

  // ------------------------------------------------------------------ duraklatma
  function pause(on) {
    if (!S || S.kind === 'replay') return;
    S.paused = on && S.kind !== 'online';
    overlay('pause', on);
    $('pause-restart').hidden = S.kind !== 'single' && S.kind !== 'practice' && S.kind !== 'daily';
    if (S.kind === 'single' || S.kind === 'daily') $('pause-restart').hidden = true;
    if (S.kind === 'practice') $('pause-restart').hidden = false;
    S.quitArmed = false; $('pause-quit').textContent = t('pause.quit');
  }
  $('pause-btn').addEventListener('click', function () { sound.play('click'); pause(true); });
  $('pause-resume').addEventListener('click', function () { sound.play('click'); pause(false); });
  $('pause-restart').addEventListener('click', function () { if (!S) return; pause(false); S.match.startHole(S.match.holeIdx); loadHole(); });
  $('pause-settings').addEventListener('click', function () { renderSettings(); overlay('pause', false); show('settings'); backTo = null; });
  $('pause-quit').addEventListener('click', function () {
    if (!S) return;
    if (S.kind === 'practice' || S.quitArmed) { quitRound(); return; }
    S.quitArmed = true; $('pause-quit').textContent = t('pause.quitConfirm');
  });
  function quitRound() {
    overlay('pause', false); overlay('hud', false); overlay('hole-end', false); overlay('card', false);
    if (S && S.kind === 'online') { leaveRoom(); return; }
    S = null; input.disable(); show('menu');
  }
  $('practice-reset').addEventListener('click', function () { if (S && S.kind === 'practice' && !S.flight) { S.match.startHole(0); loadHole(); } });
  $('practice-pick').addEventListener('click', function () { if (S) { S = null; input.disable(); overlay('hud', false); renderPractice(); show('practice'); } });

  function onKey(code) {
    if (code === 'Escape') {
      if (!$('card').hidden) { overlay('card', false); return true; }
      if (S && S.kind === 'replay') { closeReplay(); return true; }
      if (S && !$('hud').hidden) { pause($('pause').hidden); return true; }
      return false;
    }
    if (code === 'KeyC' && S && S.match && !$('hud').hidden) { if ($('card').hidden) openCard(); else overlay('card', false); return true; }
    if (code === 'KeyR' && S && S.kind === 'practice' && !S.flight) { S.match.startHole(0); loadHole(); return true; }
    if ((code === 'Enter' || code === 'Space') && !$('hole-end').hidden && S && S.kind !== 'online') { nextHole(); return true; }
    return false;
  }

  // ------------------------------------------------------------------ tur sonu
  function endRound() {
    if (!S) return;
    var m = S.match; input.disable();
    overlay('hole-end', false); overlay('hud', false);
    var st = m.standings(); var win = m.winner();
    var meP = m.players.filter(function (p) { return isMe(p.id); })[0];
    if (S.kind === 'local') meP = null;
    var title = $('res-title'), sub = $('res-sub');
    if (m.players.length === 1) { title.textContent = t('results.title'); sub.textContent = t('results.solo', { score: m.total(m.players[0]), par: m.parTotal() }); }
    else if (!win) { title.textContent = t('results.tie'); sub.textContent = ''; }
    else { title.textContent = meP && win.id === meP.id ? t('results.youWon') : t('results.won', { name: win.name }); sub.textContent = ''; }
    var ol = $('res-standings'); clear(ol);
    var newBest = false;
    var full = m.holes.length >= 9 && S.kind !== 'practice';
    if (meP && full && meP.scores.filter(function (x) { return typeof x === 'number'; }).length === m.holes.length) {
      var total = m.total(meP); var parT = m.parTotal();
      profile.rounds++;
      var key = S.kind === 'daily' ? 'daily:' + S.meta.day : m.mode === 'grand' ? 'grand' : m.mode === 'course' ? S.meta.course || MG.HOLES[m.holes[0]].course : null;
      if (S.kind === 'online' && m.mode === 'course') key = MG.HOLES[m.holes[0]].course;
      if (key && (!profile.best[key] || total < profile.best[key])) { profile.best[key] = total; newBest = true; storeBestReplay(key); }
      if (m.mode === 'course' || m.mode === 'grand') G.scores.submit(m.mode === 'grand' ? 'grand' : key, total).catch(function () {});
      if (m.mode === 'course' || m.mode === 'front18' || m.mode === 'grand') {
        m.holes.forEach(function (id) { profile.done[MG.HOLES[id].course] = profile.done[MG.HOLES[id].course] || 0; });
        var byCourse = {}; m.holes.forEach(function (id) { var c = MG.HOLES[id].course; byCourse[c] = (byCourse[c] || 0) + 1; });
        Object.keys(byCourse).forEach(function (c) { if (byCourse[c] >= 9) profile.done[c] = 1; });
        if (total < parT) award('under-par');
        if (meP.water === 0) award('dry-feet');
        if (m.holes.every(function (id, k) { return meP.scores[k] <= MG.HOLES[id].par; })) award('perfect');
        if (MG.COURSE_IDS.every(function (c) { return profile.done[c] === 1; })) { award('all-courses'); checkBallUnlocks(); }
        if (m.mode === 'grand') award('grand-tour');
      }
      if (S.kind === 'daily') award('daily');
      if (S.kind === 'single' && win && win.id === meP.id && m.players.some(function (p) { return p.kind === 'cpu' && p.level === 'hard'; })) { profile.cpuWins++; award('beat-cpu'); }
      if (S.kind === 'online' && win && win.id === meP.id && m.players.length >= 2) { award('online-win'); checkBallUnlocks(); }
    }
    if (S.kind === 'local' && m.players.filter(function (p) { return p.kind === 'human'; }).length >= 3 && m.holes.length >= 9) award('party');
    saveProfile();
    st.forEach(function (p, i) {
      var d = m.total(p) - m.parOf(p);
      var canReport = S.kind === 'online' && net && p.id !== G.rooms.me && typeof G.rooms.report === 'function';
      var pname = p.name || t('guest');
      ol.appendChild(el('li', {}, [
        el('span', { class: 'rank', text: String(i + 1) }), el('span', { class: 'me-ball', style: { background: ballColor(p.ball) } }),
        el('span', { class: 'nm', text: pname + (p.left ? ' · ' + t('hud.left') : '') }),
        newBest && meP && p.id === meP.id ? el('span', { class: 'badge', text: t('results.newBest') }) : null,
        el('b', { text: m.total(p) + ' (' + vsPar(d) + ')' }),
        canReport ? el('button', { type: 'button', class: 'btn small ghost report-btn', 'aria-label': t('room.reportPlayer', { name: pname }), text: t('room.report'), onclick: function () { reportPlayer(p.id); } }) : null,
      ]));
    });
    var un = $('res-unlocked'); clear(un);
    if (S.newAch.length) { un.appendChild(el('b', { text: t('results.unlocked') + ': ' })); S.newAch.forEach(function (id) { un.appendChild(el('span', { text: t('ach.' + id + '.name') })); }); }
    un.hidden = !S.newAch.length;
    $('res-again').hidden = S.kind === 'online';
    $('res-menu').classList.toggle('primary', S.kind === 'online');
    $('res-menu').textContent = t(S.kind === 'online' ? 'results.online' : 'results.menu');
    S.ended = true;
    show('results');
  }
  $('res-card').addEventListener('click', function () { if (S && S.match) openCard(); });
  $('res-replays').addEventListener('click', function () { if (S && S.match) openReplay(S.replays, S.match.holes, 0, false); });
  $('res-menu').addEventListener('click', function () {
    sound.play('click');
    if (S && S.kind === 'online') { S = null; if (net && net.isHost) net.toLobby(); showRoom(); return; }
    S = null; show('menu');
  });
  $('res-again').addEventListener('click', function () {
    sound.play('click'); if (!S) return;
    var m = S.match; var kind = S.kind; var meta = S.meta;
    var m2 = new MG.Match({ mode: m.mode, holes: m.holes, players: m.players.map(function (p) { return { id: p.id, name: p.name, ball: p.ball, kind: p.kind, level: p.level }; }), seed: Date.now() % 100000 });
    startLocal(m2, kind, meta);
  });

  function storeBestReplay(key) {
    if (!S || !S.replays) return;
    var me = S.match.players.filter(function (p) { return isMe(p.id); })[0]; if (!me) return;
    bestReplays[key] = { holes: S.match.holes.slice(), shots: S.replays.map(function (list) { return (list || []).filter(function (s) { return s.pid === me.id; }).map(function (s) { return [U.round(s.a, 4), U.round(s.p, 4), U.round(s.t0, 3), U.round(s.from.x, 2), U.round(s.from.y, 2)]; }); }), ball: me.ball, at: Date.now() };
    G.save.store('replays', bestReplays).catch(function () {});
  }

  // ------------------------------------------------------------------ başarımlar
  function award(id) {
    if (unlocked[id] || D.ACHIEVEMENTS.indexOf(id) < 0) return;
    unlocked[id] = true;
    if (S) S.newAch.push(id);
    G.achievements.unlock(id).catch(function () {});
    toast(t('toast.achievement', { name: t('ach.' + id + '.name') }));
  }
  function ballUnlocked(b) { return !b.unlock || unlocked[b.unlock]; }
  function availableBalls() { return D.BALLS.filter(ballUnlocked).map(function (b) { return b.id; }); }
  var knownBalls = availableBalls().length;
  function checkBallUnlocks() {
    var n = availableBalls();
    if (n.length > knownBalls) { var nb = n[n.length - 1]; setTimeout(function () { toast(t('toast.newBall', { name: t('balls.' + nb) })); }, 2800); }
    knownBalls = n.length;
  }

  // ------------------------------------------------------------------ tekrar izleme
  /** replays: delik başına vuruş listesi. holes: delik kimlikleri. */
  function openReplay(replays, holes, idx, fromHoleEnd) {
    var prev = S;
    stopDemo();
    S = { kind: 'replay', prev: prev, replays: replays, holes: holes, idx: idx, fromHoleEnd: fromHoleEnd, speed: 1, clock: 0, flight: null };
    overlay('hole-end', false); overlay('hud', false); overlay('card', false);
    if (current === 'results') { S.fromResults = true; show(null); }
    overlay('replay-bar', true);
    loadReplayHole();
  }
  function loadReplayHole() {
    var R = S;
    R.H = MG.compileHole(MG.HOLES[R.holes[R.idx]]); renderer.setHole(R.H); parts.list.length = 0;
    R.queue = (R.replays[R.idx] || []).slice(); R.balls = {}; R.wait = 0.6; R.flight = null; R.clock = 0;
    R.queue.forEach(function (s) { if (!R.balls[s.pid]) R.balls[s.pid] = { x: R.H.tee.x, y: R.H.tee.y, ball: s.ball, sunk: false }; });
    $('rp-title').textContent = t('replay.title', { n: R.idx + 1 }) + ' · ' + t('holes.' + R.holes[R.idx]) + (R.queue.length ? '' : ' · ' + t('replay.none'));
    $('rp-speed').textContent = R.speed + '×';
    $('rp-prev').disabled = R.idx <= 0; $('rp-next').disabled = R.idx >= R.holes.length - 1;
  }
  function closeReplay() {
    var R = S; overlay('replay-bar', false);
    S = R.prev;
    if (S && S.H && !R.fromResults) { renderer.setHole(S.H); overlay('hud', true); if (R.fromHoleEnd) overlay('hole-end', true); }
    else if (R.fromResults) { show('results'); if (S && S.H) renderer.setHole(S.H); }
    else if (R.fromProgress) { S = null; renderProgress(); show('progress'); }
  }
  $('rp-close').addEventListener('click', function () { sound.play('click'); closeReplay(); });
  $('rp-restart').addEventListener('click', function () { if (S && S.kind === 'replay') loadReplayHole(); });
  $('rp-speed').addEventListener('click', function () { if (S && S.kind === 'replay') { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : 1; $('rp-speed').textContent = S.speed + '×'; } });
  $('rp-prev').addEventListener('click', function () { if (S && S.kind === 'replay' && S.idx > 0) { S.idx--; loadReplayHole(); } });
  $('rp-next').addEventListener('click', function () { if (S && S.kind === 'replay' && S.idx < S.holes.length - 1) { S.idx++; loadReplayHole(); } });

  function updateReplay(dt) {
    var R = S;
    if (R.flight) return;
    R.clock += dt;
    if (!R.queue.length) return;
    R.wait -= dt; if (R.wait > 0) return;
    var s = R.queue.shift(); R.wait = 0.7;
    var b = R.balls[s.pid]; if (b) { b.x = s.from.x; b.y = s.from.y; }
    var sim = new MG.Sim(R.H); sim.reset(s.from.x, s.from.y, s.t0); sim.shoot(s.a, s.p);
    R.clock = s.t0;
    R.flight = { shot: s, sim: sim, acc: 0, ball: s.ball, trail: [], own: false };
    sound.play('putt', s.p);
  }

  // ------------------------------------------------------------------ menü arka planı (çözüm oynatma)
  var DEMO_HOLES = ['meadow-9', 'beach-3', 'castle-6', 'neon-2', 'meadow-7', 'beach-9', 'castle-9', 'neon-1', 'castle-4', 'neon-9'];
  function startDemo(course) {
    if (S) return;
    var pool = DEMO_HOLES.filter(function (h) { return !course || h.indexOf(course + '-') === 0; });
    var id = pool[Math.floor(Math.random() * pool.length)];
    var shots = (MG.SOLUTIONS && MG.SOLUTIONS[id]) || [];
    var H = MG.compileHole(MG.HOLES[id]);
    demo = { H: H, id: id, course: course, shots: shots.slice(), clock: 0, wait: 1.2, flight: null, ball: { x: H.tee.x, y: H.tee.y }, done: 0 };
    renderer.setHole(H); parts.list.length = 0;
  }
  function stopDemo() { demo = null; }
  function updateDemo(dt) {
    var d = demo; if (!d) return;
    if (d.flight) {
      d.flight.acc += dt;
      while (d.flight.acc >= MG.PHYS.DT) {
        d.flight.acc -= MG.PHYS.DT; var ev = d.flight.sim.step();
        if (ev.some(function (e) { return e.e === 'cup'; })) parts.emit('confetti', d.H.cup.x, d.H.cup.y, { n: 30, speed: 160, colors: ['#facc15', '#22c55e', '#ec4899', '#38bdf8'], size: 3, life: 1.2 });
        var st = d.flight.sim.state;
        if (st !== 'rolling' && st !== 'transit') { d.ball = { x: d.flight.sim.x, y: d.flight.sim.y, sunk: st === 'sunk' }; d.clock = d.flight.sim.t; d.flight = null; d.wait = 0.8; break; }
      }
      if (d.flight) d.clock = d.flight.sim.t;
      return;
    }
    d.clock += dt; d.wait -= dt;
    if (d.wait > 0) return;
    if (!d.shots.length) { if (++d.done > 1) { startDemo(d.course); } else d.wait = 2; return; }
    var s = d.shots.shift(); var target = s[2];
    if (d.clock < target) { d.wait = target - d.clock; return; }
    var sim = new MG.Sim(d.H); sim.reset(d.ball.x, d.ball.y, target); sim.shoot(s[0], s[1]);
    d.clock = target; d.flight = { sim: sim, acc: 0 };
  }

  // ------------------------------------------------------------------ döngü
  var lastT = 0;
  function frame(ts) {
    var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 1 / 60; lastT = ts;
    try { tick(dt, ts / 1000); } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }

  function stepFlight(f, dt, speed) {
    f.acc += dt * (speed || 1);
    var steps = 0;
    while (f.acc >= MG.PHYS.DT && steps < 40) {
      f.acc -= MG.PHYS.DT; steps++;
      var ev = f.sim.step();
      if (ev.length) handleEvents(ev, f);
      if (f.sim.state === 'rolling' && steps % 2 === 0) { f.trail.push([f.sim.x, f.sim.y]); if (f.trail.length > 22) f.trail.shift(); }
      var st = f.sim.state;
      if (st !== 'rolling' && st !== 'transit') return true;
    }
    return false;
  }

  function tick(dt, now) {
    drainThumbs();
    input.update(dt);
    parts.update(dt);
    if (net) net.tick(dt);
    var fr = { now: now, parts: parts, balls: [] };
    if (S && S.kind === 'replay') {
      updateReplay(dt);
      if (S.flight) {
        var ended = stepFlight(S.flight, dt, S.speed);
        S.clock = S.flight.sim.t;
        if (ended) { var bb = S.balls[S.flight.shot.pid]; if (bb) { bb.x = S.flight.sim.x; bb.y = S.flight.sim.y; bb.sunk = S.flight.sim.state === 'sunk'; if (S.flight.sim.state === 'water') { bb.x = S.flight.shot.from.x; bb.y = S.flight.shot.from.y; } } S.flight = null; }
      }
      fr.t = S.clock;
      Object.keys(S.balls).forEach(function (pid) { var b = S.balls[pid]; if (S.flight && S.flight.shot.pid === pid) return; if (!b.sunk) fr.balls.push({ x: b.x, y: b.y, ball: b.ball }); });
      if (S.flight) { fr.balls.push({ x: S.flight.sim.x, y: S.flight.sim.y, ball: S.flight.ball, active: true, spin: S.flight.sim.spin, hidden: S.flight.sim.state === 'transit' || inMill(S.H, S.flight.sim) }); fr.trail = S.flight.trail; }
      renderer.draw(fr);
      return;
    }
    if (S && S.match && S.H) {
      if (!S.paused) {
        if (S.flight) {
          var done = stepFlight(S.flight, dt, 1);
          S.clock = S.flight.sim.t;
          if (done) finishFlight();
        } else S.clock += dt;
        updateCpu(dt);
        if (S.autoNext != null && !$('hole-end').hidden) {
          S.autoNext -= dt; $('he-auto').textContent = t('holeEnd.auto', { s: Math.max(0, Math.ceil(S.autoNext)) });
          if (S.autoNext <= 0) nextHole();
        }
        if (S.previewDirty) { S.previewDirty = false; computePreview(); }
      }
      if (S.kind === 'online' && S.match.phase === 'play') { S.hudClock = (S.hudClock || 0) + dt; if (S.hudClock > 0.5) { S.hudClock = 0; renderHud(); } }
      drawGame(fr);
      return;
    }
    if (demo) { updateDemo(dt); fr.t = demo.clock; if (demo.flight) fr.balls.push({ x: demo.flight.sim.x, y: demo.flight.sim.y, ball: 'white', spin: demo.flight.sim.spin, hidden: demo.flight.sim.state === 'transit' || inMill(demo.H, demo.flight.sim) }); else if (!demo.ball.sunk) fr.balls.push({ x: demo.ball.x, y: demo.ball.y, ball: 'white' }); renderer.draw(fr); }
  }

  function inMill(H, sim) {
    for (var i = 0; i < H.movers.length; i++) { var mv = H.movers[i]; if (mv.type === 'windmill' && MG.inShape({ poly: mv.geom.tunnel }, sim.x, sim.y)) return true; }
    return false;
  }

  function drawGame(fr) {
    var m = S.match; var H = S.H; fr.t = S.clock;
    var cur = m.current(); var flying = S.flight;
    var showNames = settings.names && m.players.length > 1;
    var hold = S.hold && S.hold.n === m.shotNo && (S.hold.h === undefined || S.hold.h === m.holeIdx) ? S.hold : null;
    m.players.forEach(function (p) {
      if (p.left || !p.pos) return;
      if (flying && flying.shot.pid === p.id) return;
      if (hold && hold.pid === p.id) { if (!hold.gone) fr.balls.push({ x: hold.x, y: hold.y, ball: p.ball, alpha: 1, label: showNames ? p.name : null }); return; }
      var active = m.phase === 'play' && cur === p && !flying;
      fr.balls.push({ x: p.pos.x, y: p.pos.y, ball: p.ball, alpha: active || m.players.length === 1 ? 1 : 0.5, active: active, label: showNames ? p.name : null });
    });
    if (flying) {
      var sim = flying.sim; var pl = m.byId(flying.shot.pid);
      fr.balls.push({ x: sim.x, y: sim.y, ball: flying.ball, active: true, spin: sim.spin, hidden: sim.state === 'transit' || inMill(H, sim) || sim.state === 'water' || sim.state === 'sunk', label: showNames && pl ? pl.name : null });
      fr.trail = flying.trail; fr.trailColor = ballColor(flying.ball);
    }
    if (S.cpu && S.cpu.plan && cur) fr.aim = { x: cur.pos.x, y: cur.pos.y, angle: S.cpu.plan.a, power: Math.min(S.cpu.plan.p, (S.cpu.show || 0) * 1.6) };
    else if (S.aim) fr.aim = { x: S.aim.x, y: S.aim.y, angle: S.aim.angle, power: S.aim.power, pull: S.aim.pull, path: S.preview };
    // bayrak: top deliğe yaklaşınca kalkar
    var near = 0;
    fr.balls.forEach(function (b) { if (!b.hidden) { var d = U.dist(b.x, b.y, H.cup.x, H.cup.y); near = Math.max(near, U.clamp(1 - (d - 20) / 90, 0, 1)); } });
    S.flag = U.lerp(S.flag || 0, near, 0.1); fr.flag = S.flag;
    renderer.draw(fr);
  }

  // ------------------------------------------------------------------ bilgisayar oyuncu
  function updateCpu(dt) {
    var c = S.cpu; if (!c || S.flight) return;
    var m = S.match; var p = m.current(); if (!p || p.kind !== 'cpu' || m.phase !== 'play') { S.cpu = null; return; }
    if (!c.plan) {
      c.wait -= dt; if (c.wait > 0) return;
      c.plan = MG.AI.chooseShot(S.H, p.pos, S.clock, p.level || 'normal', S.rnd);
      c.at = S.clock + Math.max(0.6, c.plan.wait); c.show = 0;
      return;
    }
    c.show += dt;
    if (S.clock >= c.at) {
      launch({ pid: p.id, h: m.holeIdx, n: m.shotNo, a: c.plan.a, p: c.plan.p, t0: S.clock, from: { x: p.pos.x, y: p.pos.y } }, true);
    }
  }

  // ------------------------------------------------------------------ kupalar
  var progTab = 'ach'; var boardSel = 'meadow';
  Array.prototype.forEach.call($('prog-tabs').querySelectorAll('.tab'), function (b) {
    b.addEventListener('click', function () { progTab = b.getAttribute('data-tab'); renderProgress(); });
  });
  function renderProgress() {
    Array.prototype.forEach.call($('prog-tabs').querySelectorAll('.tab'), function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === progTab); });
    Array.prototype.forEach.call($('progress').querySelectorAll('.tab-body'), function (b) { b.hidden = b.getAttribute('data-body') !== progTab; });
    var list = $('ach-list'); clear(list);
    D.ACHIEVEMENTS.forEach(function (id) {
      var on = Boolean(unlocked[id]); var hidden = (id === 'perfect' || id === 'miller') && !on;
      list.appendChild(el('li', { class: on ? 'on' : '' }, [el('span', { class: 'medal', text: on ? '★' : '?' }), el('div', {}, [el('b', { text: hidden ? t('progress.hidden') : t('ach.' + id + '.name') }), el('small', { text: hidden ? '' : t('ach.' + id + '.desc') })])]));
    });
    seg($('board-seg'), D.BOARDS.map(function (b) { return { id: b, label: t('lb.' + b) }; }), boardSel, function (v) { boardSel = v; renderProgress(); });
    var bl = $('board-list'); clear(bl);
    if (progTab === 'boards') {
      G.scores.top(boardSel, { limit: 10 }).then(function (r) {
        clear(bl);
        if (r && r.local) { bl.appendChild(el('li', { text: t('progress.boardOffline') })); return; }
        var top = (r && r.top) || [];
        if (!top.length) bl.appendChild(el('li', { text: t('progress.boardEmpty') }));
        top.forEach(function (row) { bl.appendChild(el('li', { class: row.me ? 'me' : '' }, [el('span', { class: 'rank', text: String(row.rank) }), el('img', { src: row.avatar || DEFAULT_AVATAR, alt: '', width: 24, height: 24 }), el('span', { class: 'nm', text: row.name || t('guest') }), el('b', { text: G.i18n.number(row.score) })])); });
        if (r && r.me && r.me.rank > 10) bl.appendChild(el('li', { class: 'me' }, [el('span', { class: 'rank', text: String(r.me.rank) }), el('span', { class: 'nm', text: t('you') }), el('b', { text: G.i18n.number(r.me.score) })]));
      }).catch(function () { clear(bl); bl.appendChild(el('li', { text: t('progress.boardOffline') })); });
    }
    var dl = $('stats-list'); clear(dl);
    var stat = function (k, v) { dl.appendChild(el('div', {}, [el('dt', { text: k }), el('dd', { text: String(v) })])); };
    stat(t('progress.statRounds'), profile.rounds); stat(t('progress.statHoles'), profile.holes); stat(t('progress.statStrokes'), profile.strokes);
    stat(t('progress.statAces'), profile.aces); stat(t('progress.statWater'), profile.water);
    MG.COURSE_IDS.concat(['grand']).forEach(function (c) { if (profile.best[c]) stat(t('progress.statBest', { course: t('courses.' + c) }), profile.best[c]); });
    var br = $('best-replays'); clear(br);
    Object.keys(bestReplays).forEach(function (k) {
      if (k.indexOf('daily:') === 0) return;
      br.appendChild(el('button', { class: 'btn small', text: t('replay.watchBest') + ' · ' + t('courses.' + k), onclick: function () { watchBest(k); } }));
    });
    var bg = $('ball-list'); clear(bg); renderBallGrid(bg);
  }
  function watchBest(key) {
    var b = bestReplays[key]; if (!b) return;
    var replays = b.shots.map(function (list) { return list.map(function (s) { return { pid: 'me', a: s[0], p: s[1], t0: s[2], from: { x: s[3], y: s[4] }, ball: b.ball }; }); });
    show(null); openReplay(replays, b.holes, 0, false); S.fromProgress = true;
  }
  function renderBallGrid(node) {
    D.BALLS.forEach(function (b) {
      var ok = ballUnlocked(b);
      node.appendChild(el('li', {}, [el('button', { type: 'button', class: (settings.ball === b.id ? 'on' : '') + (ok ? '' : ' locked'), onclick: function () {
        if (!ok) { toast(t('toast.ballLocked')); return; }
        settings.ball = b.id; saveSettings(); renderMe(); sound.play('click');
        if (current === 'progress') renderProgress(); if (current === 'settings') renderSettings();
      } }, [el('span', { class: 'big-ball', style: { background: b.rainbow ? 'linear-gradient(135deg,#a5f3fc,#c084fc,#fde68a)' : b.color } }), el('b', { text: t('balls.' + b.id) }), ok ? null : el('small', { text: t('progress.unlockBy', { name: t('ach.' + b.unlock + '.name') }) })])]));
    });
  }

  // ------------------------------------------------------------------ ayarlar
  function renderSettings() {
    $('set-sound').checked = settings.sound; $('set-volume').value = String(Math.round(settings.vol * 100));
    $('set-names').checked = settings.names; $('set-reduced').checked = settings.reduced; $('set-vibrate').checked = settings.vibrate;
    seg($('set-guide'), [{ id: 'off', label: t('settings.guideOff') }, { id: 'short', label: t('settings.guideShort') }, { id: 'long', label: t('settings.guideLong') }], settings.guide, function (v) { settings.guide = v; saveSettings(); renderSettings(); });
    var bg = $('set-balls'); clear(bg); renderBallGrid(bg);
  }
  $('set-sound').addEventListener('change', function () { settings.sound = $('set-sound').checked; saveSettings(); applySettings(); });
  $('set-volume').addEventListener('input', function () { settings.vol = Number($('set-volume').value) / 100; saveSettings(); applySettings(); });
  $('set-names').addEventListener('change', function () { settings.names = $('set-names').checked; saveSettings(); });
  $('set-reduced').addEventListener('change', function () { settings.reduced = $('set-reduced').checked; saveSettings(); applySettings(); });
  $('set-vibrate').addEventListener('change', function () { settings.vibrate = $('set-vibrate').checked; saveSettings(); });

  // ------------------------------------------------------------------ çevrimiçi
  async function goOnline() {
    if (G.env !== 'hub' && G.env !== 'standalone') { toast(t('toast.offline')); return; }
    if (!G.player.name && !G.player.signedIn) {
      var typed = ($('name-input').value || '').trim();
      if (typed.length >= 2) { try { await G.player.setName(typed); } catch (e) { /* */ } }
      if (!G.player.name) { toast(t('room.nameFirst')); $('name-input').focus(); return; }
    }
    try {
      if (G.rooms.inRoom) enterRoom();
      else { await G.rooms.openLobby(); if (G.rooms.inRoom && !net) enterRoom(); }
    } catch (e) { toast(t('toast.offline')); }
  }
  function reportPlayer(playerId) {
    if (!playerId || playerId === G.rooms.me || !G.rooms || typeof G.rooms.report !== 'function') return;
    G.rooms.report(playerId).catch(function (e) {
      if (e && (e.code === 'CANCELLED' || e.code === 'CANCELED')) return;
      toast(t('room.reportError'));
    });
  }

  function fastForwardOwnFlight() {
    if (!S || S.kind !== 'online' || !S.flight || !S.flight.own) return;
    var sim = S.flight.sim;
    for (var i = 0; i < 6000 && (sim.state === 'rolling' || sim.state === 'transit'); i++) sim.step();
    S.clock = sim.t;
    finishFlight();
  }

  function onReturnToPage() {
    if (!net) return;
    if (S && S.kind === 'online' && S.flight && S.match) {
      var sh = S.flight.shot;
      if (S.match.holeIdx !== sh.h || S.match.shotNo !== sh.n || S.match.phase !== 'play') {
        S.flight = null;
        S.hold = null;
      }
    }
    net.resync();
    if (S && S.kind === 'online' && !S.flight) beginTurn();
  }

  G.on('room', function () { if (!net) enterRoom(); else net.resync(); });
  G.on('room-closed', function () { if (net) { toast(t('toast.roomClosed')); disposeNet(); S = null; overlay('hud', false); show('menu'); } });
  G.on('kicked', function () { if (net) { toast(t('toast.kicked')); disposeNet(); S = null; overlay('hud', false); show('menu'); } });
  G.on('resume', function () { onReturnToPage(); });
  G.on('visibility', function (d) { if (d && d.hidden) fastForwardOwnFlight(); else onReturnToPage(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) fastForwardOwnFlight(); else onReturnToPage(); });

  function disposeNet() { if (net) net.dispose(); net = null; }
  function enterRoom() {
    if (net) return;
    S = null;
    net = new MG.Net(G, {
      match: function (m) { onNetMatch(m); },
      cfg: function () { if (current === 'room') renderRoom(); },
      players: function () { if (current === 'room') renderRoom(); if (S && S.kind === 'online') renderHud(); },
      shot: function (msg) { if (S && S.kind === 'online' && S.H && !S.flight) launch(msg, false); },
      remoteResult: function () { /* durum host'tan gelir */ },
      host: function (isHost) { if (isHost && S && S.kind === 'online') toast(t('toast.hostLeft', { name: displayName() })); if (current === 'room') renderRoom(); },
      disconnect: function (p) { if (S && S.kind === 'online' && p && p.id !== G.rooms.me) toast(t('toast.playerDisconnected', { name: p.name || t('guest') })); },
      reconnect: function (p) { if (S && S.kind === 'online' && p && p.id !== G.rooms.me) toast(t('toast.playerReconnected', { name: p.name || t('guest') })); },
      timeout: function (p) { toast(t('toast.timeout', { name: p.name })); },
      result: function (info, msg) { if (S && S.kind === 'online' && info) { afterResult(info, (S.pendingFx && S.pendingFx.pid === info.pid ? S.pendingFx.res : null) || { result: msg.result, bounces: msg.bounces }, null); S.pendingFx = null; } },
      emote: function (from, e) { var p = S && S.match && S.match.byId(from); toast((p ? p.name : '') + ' ' + e); },
    });
    net.enter();
    net.setMy('ball', settings.ball);
    if (net.match && net.match.phase !== 'end') onNetMatch(net.match); else showRoom();
  }
  function showRoom() { overlay('hud', false); overlay('hole-end', false); renderRoom(); show('room'); }
  function leaveRoom() { var g = G.rooms.leave(); disposeNet(); S = null; overlay('hud', false); show('menu'); return g; }

  function onNetMatch(m) {
    if (!net) return;
    if (!m) { if (S && S.kind === 'online' && !S.ended) { S = null; } if (!S || S.kind !== 'online') showRoom(); return; }
    if (!S || S.kind !== 'online' || (S.ended && m.phase !== 'end')) {
      stopDemo();
      S = { kind: 'online', match: m, meta: {}, clock: 0, flight: null, replays: [], rnd: U.rng(7), newAch: [], holeLoaded: -1, paused: false };
      show(null); overlay('hud', true); overlay('results', false);
      $('practice-btns').hidden = true; renderEmotes();
    }
    var prev = S.match; S.match = m;
    // Arka planda donmuş eski bir uçuş, yetkili durum ilerlediyse sırayı kilitlemesin
    if (S.flight && (m.holeIdx !== S.flight.shot.h || m.shotNo !== S.flight.shot.n || m.phase !== 'play')) {
      S.flight = null;
    }
    if (S.hold && (m.holeIdx !== S.hold.h || m.shotNo !== S.hold.n || m.phase !== 'play')) {
      S.hold = null;
    }
    if (m.phase === 'end') { if (!S.ended) { overlay('hole-end', false); endRound(); } return; }
    if (S.holeLoaded !== m.holeIdx) { loadHole(); return; }
    // sonuç çağrıları: önceki duruma göre ne değişti
    if (prev && prev !== m && prev.holeIdx === m.holeIdx) {
      prev.players.forEach(function (pp) {
        var np = m.byId(pp.id); if (!np) return;
        if (np.strokes > pp.strokes || (np.done && !pp.done)) {
          var info = { pid: np.id, strokes: np.strokes, sunk: np.done && !pp.done && !np.left && np.pos === null, picked: np.picked > pp.picked, penalty: np.holeWater > pp.holeWater };
          if (!info.sunk && !info.picked && !info.penalty) return;
          var fx = S.pendingFx && S.pendingFx.pid === np.id ? S.pendingFx.res : { result: info.penalty ? 'water' : info.sunk ? 'sunk' : 'rest', bounces: 0 };
          afterResult(info, fx, null);
        }
        if (np.left && !pp.left) toast(t('toast.playerLeft', { name: np.name }));
      });
      S.pendingFx = null;
    }
    if (m.phase === 'hole-end') { holeEnd(); return; }
    overlay('hole-end', false);
    beginTurn();
  }

  function renderEmotes() {
    var box = $('emotes'); clear(box); box.hidden = false;
    ['👏', '🔥', '😮', '😂', '⛳'].forEach(function (e) { box.appendChild(el('button', { type: 'button', 'aria-label': t('emote.title'), text: e, onclick: function () { if (net) net.emote(e); } })); });
  }

  function renderRoom() {
    if (!net) return;
    $('room-code').textContent = G.rooms.code || '';
    var ul = $('room-players'); clear(ul);
    var players = G.rooms.players; var host = G.rooms.hostId;
    players.forEach(function (p) {
      var ps = net.playerState(p.id);
      var dc = p.connected === false;
      var pname = p.name || t('guest');
      var canReport = p.id !== G.rooms.me && typeof G.rooms.report === 'function';
      ul.appendChild(el('li', {}, [
        el('span', { class: 'me-ball', style: { background: ballColor(ps.ball || 'white') } }),
        el('img', { src: p.avatar || DEFAULT_AVATAR, alt: '', width: 28, height: 28 }),
        el('span', { class: 'nm', text: pname + (p.id === G.rooms.me ? ' (' + t('you') + ')' : '') }),
        p.id === host ? el('span', { class: 'tag', text: t('room.host') }) : null,
        dc ? el('span', { class: 'dc', text: t('room.disconnected') }) : el('span', { class: ps.ready || p.id === host ? 'ready' : 'tag', text: ps.ready || p.id === host ? t('room.ready') : t('room.notReady') }),
        canReport ? el('button', { type: 'button', class: 'btn small ghost report-btn', 'aria-label': t('room.reportPlayer', { name: pname }), text: t('room.report'), onclick: function () { reportPlayer(p.id); } }) : null,
      ]));
    });
    var isHost = net.isHost; var cfg = net.cfg || { kind: 'course', course: 'meadow' };
    $('room-host-box').hidden = !isHost;
    if (isHost) {
      seg($('room-course'), MG.COURSE_IDS.map(function (c) { return { id: c, label: t('courses.' + c) }; }).concat([{ id: 'daily', label: t('courses.daily') }]), cfg.kind === 'daily' ? 'daily' : cfg.course, function (v) {
        net.setCfg(v === 'daily' ? { kind: 'daily' } : { kind: cfg.kind === 'front18' ? 'front18' : 'course', course: v }); renderRoom();
      });
      seg($('room-len'), [{ id: 'course', label: t('setup.len9') }, { id: 'front18', label: t('setup.len18') }], cfg.kind === 'front18' ? 'front18' : 'course', function (v) { if (cfg.kind === 'daily') return; net.setCfg({ kind: v, course: cfg.course || 'meadow' }); renderRoom(); });
    }
    var cfgText = cfg.kind === 'daily' ? t('courses.daily') : t('courses.' + (cfg.course || 'meadow')) + ' · ' + t(cfg.kind === 'front18' ? 'setup.len18' : 'setup.len9');
    $('room-cfg-text').textContent = cfgText; $('room-cfg-text').hidden = isHost;
    var allReady = net.allReady();
    $('room-start').hidden = !isHost; $('room-start').disabled = players.length < 1 || !allReady;
    $('room-ready').hidden = isHost;
    var me = net.playerState(G.rooms.me);
    $('room-ready').classList.toggle('primary', !me.ready);
    $('room-ready').textContent = me.ready ? t('room.notReady') : t('room.ready');
    $('room-note').textContent = net.match && net.match.phase === 'play' ? t('room.inMatch') : isHost ? (!allReady ? t('room.allReady') : players.length < 2 ? t('room.needPlayers') : '') : t('room.waitHost');
  }
  $('room-copy').addEventListener('click', function () {
    var code = G.rooms.code || '';
    var link = 'https://game.cayadev.com/' + G.i18n.lang + '/play/' + ((G.game && G.game.slug) || 'mini-golf') + '?room=' + code;
    try { navigator.clipboard.writeText(link).then(function () { toast(t('room.copied')); }).catch(function () { toast(link); }); } catch (e) { toast(link); }
  });
  $('room-ready').addEventListener('click', function () { if (!net) return; sound.play('click'); var r = !net.playerState(G.rooms.me).ready; net.setMy('ready', r); syncSiteReady(r); setTimeout(renderRoom, 50); });
  // Hazır durumu sitenin sosyal menüsü / sunucu ile de eşitlensin
  function syncSiteReady(v) {
    var R = G.rooms; if (!R) return;
    try {
      var pr = typeof R.setReady === 'function' ? R.setReady(!!v) : typeof R.ready === 'function' ? R.ready(!!v) : null;
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) { /* */ }
  }
  $('room-start').addEventListener('click', function () { if (!net || !net.isHost) return; if (!net.allReady()) { renderRoom(); return; } sound.unlock(); sound.play('click'); net.setMy('ball', settings.ball); net.startMatch(Date.now() % 100000); });
  $('room-leave').addEventListener('click', function () { sound.play('click'); leaveRoom(); });

  // ------------------------------------------------------------------ başlat
  applySettings();
  resize();
  G.i18n.apply();
  show('menu');
  requestAnimationFrame(frame);
  if (G.rooms.inRoom) enterRoom();
  G.on('pause', function () { if (S && S.kind !== 'online' && S.kind !== 'replay' && !S.paused && !$('hud').hidden) pause(true); });
  G.ready();

  // testler için küçük bir kapı
  window.__mg = { get S() { return S; }, get net() { return net; }, get demo() { return demo; }, get input() { return input; }, profile: profile, settings: settings, unlocked: unlocked, startPractice: startPractice, startLocal: startLocal, endRound: endRound,
    shoot: function (a, p, t0) { if (S && t0 != null) S.clock = t0; onShoot(a, p); } };
})();
