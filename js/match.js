/*
 * Maç kuralları: sıra, vuruş sayımı, su cezası, vuruş sınırı, skor kartı. Tek oyunculu, aynı cihazda sırayla,
 * bilgisayar rakipler ve çevrimiçi oda aynı sınıfı kullanır. Çevrimiçide host bu durumu odaya yazar.
 *
 * Sıra: her deliğin başında en düşük toplamdan başlanır; her vuruştan sonra sıra deliği bitirmemiş
 * bir sonraki oyuncuya geçer. Toplar birbirine çarpmaz (öteki toplar soluk görünür).
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};

  function Match(opts) {
    this.mode = opts.mode || 'course';
    this.holes = opts.holes.slice();
    this.practice = Boolean(opts.practice);
    this.seed = opts.seed || 1;
    this.players = opts.players.map(function (p, i) {
      return {
        id: String(p.id || 'p' + i), name: String(p.name || ''), ball: p.ball || 'white', kind: p.kind || 'human', level: p.level || null,
        scores: [], strokes: 0, pos: null, done: false, left: false, water: 0, holeWater: 0, picked: 0, aces: 0, bounces: 0,
      };
    });
    this.holeIdx = -1; this.turn = 0; this.order = []; this.phase = 'play'; this.shotNo = 0; this.rev = 0;
    this.startHole(0);
  }

  Match.prototype.hole = function () { return MG.HOLES[this.holes[this.holeIdx]]; };
  Match.prototype.current = function () { return this.players[this.turn] || null; };
  Match.prototype.byId = function (id) { for (var i = 0; i < this.players.length; i++) if (this.players[i].id === id) return this.players[i]; return null; };
  Match.prototype.active = function () { return this.players.filter(function (p) { return !p.left; }); };
  Match.prototype.maxStrokes = function () { return this.practice ? 99 : MG.maxStrokes(this.hole().par); };

  Match.prototype.total = function (p, upto) {
    var s = 0; var n = upto === undefined ? p.scores.length : upto;
    for (var i = 0; i < n; i++) if (typeof p.scores[i] === 'number') s += p.scores[i];
    return s;
  };
  /** Oynanmış deliklerin par toplamı (oyuncunun bitirdiği delikler). */
  Match.prototype.parOf = function (p) {
    var s = 0;
    for (var i = 0; i < p.scores.length; i++) if (typeof p.scores[i] === 'number') s += MG.HOLES[this.holes[i]].par;
    return s;
  };
  Match.prototype.parTotal = function () { var s = 0; for (var i = 0; i < this.holes.length; i++) s += MG.HOLES[this.holes[i]].par; return s; };

  Match.prototype.startHole = function (i) {
    this.holeIdx = i; this.phase = 'play'; this.shotNo = 0;
    var h = this.hole(); var self = this;
    this.players.forEach(function (p) {
      p.strokes = 0; p.holeWater = 0; p.pos = { x: h.tee[0], y: h.tee[1] }; p.done = p.left;
    });
    var idx = this.players.map(function (p, k) { return k; });
    if (i > 0) idx.sort(function (a, b) { return (self.total(self.players[a]) - self.total(self.players[b])) || a - b; });
    this.order = idx;
    this.turn = -1;
    this.advance(true);
    this.rev++;
  };

  /** Sırayı deliği bitirmemiş bir sonraki oyuncuya verir. */
  Match.prototype.advance = function (fresh) {
    var order = this.order; var n = order.length;
    if (!n) { this.phase = 'hole-end'; return; }
    var pos = fresh ? -1 : order.indexOf(this.turn);
    for (var k = 1; k <= n; k++) {
      var cand = order[(pos + k + n) % n];
      var p = this.players[cand];
      if (!p.done && !p.left) { this.turn = cand; return; }
    }
    this.phase = 'hole-end';
  };

  /**
   * Bir vuruşun sonucunu uygular. res: { result: 'rest'|'sunk'|'water'|'out'|'skip', x, y, bounces, touched }.
   * Dönen bilgi arayüz ve başarımlar içindir.
   */
  Match.prototype.apply = function (pid, res) {
    var p = this.byId(pid);
    if (!p || p.done || this.phase !== 'play' || this.current() !== p) return null;
    var info = { pid: pid, result: res.result, strokes: 0, sunk: false, picked: false, penalty: false, hole: this.holeIdx };
    p.strokes++; this.shotNo++;
    if (res.result === 'water' || res.result === 'out') { p.strokes++; p.water++; p.holeWater++; info.penalty = true; }
    else if (res.result === 'sunk') { p.done = true; p.pos = null; info.sunk = true; if (p.strokes === 1) p.aces++; }
    else if (res.result === 'rest') { p.pos = { x: MG.U.round(res.x, 2), y: MG.U.round(res.y, 2) }; }
    if (res.bounces) p.bounces += res.bounces;
    if (!p.done && p.strokes >= this.maxStrokes()) { p.done = true; p.picked++; info.picked = true; p.strokes = this.maxStrokes(); }
    if (p.done) p.scores[this.holeIdx] = p.strokes;
    info.strokes = p.strokes;
    this.advance(false);
    this.rev++;
    return info;
  };

  /** Süre doldu: bir vuruş sayılır, top yerinde kalır. */
  Match.prototype.skip = function (pid) {
    var p = this.byId(pid); if (!p || !p.pos) return null;
    return this.apply(pid, { result: 'rest', x: p.pos.x, y: p.pos.y });
  };

  Match.prototype.removePlayer = function (pid) {
    var p = this.byId(pid); if (!p || p.left) return;
    p.left = true; p.done = true;
    if (this.players[this.turn] === p) this.advance(false);
    if (this.active().every(function (q) { return q.done; })) this.phase = this.phase === 'end' ? 'end' : 'hole-end';
    this.rev++;
  };

  /** Ayrılan oyuncu aynı kimlikle geri gelirse sonraki delikten oyuna döner. */
  Match.prototype.rejoinPlayer = function (pid) {
    var p = this.byId(pid); if (!p || !p.left || this.phase === 'end') return false;
    p.left = false;
    this.rev++;
    return true;
  };

  Match.prototype.nextHole = function () {
    if (this.holeIdx + 1 < this.holes.length) { this.startHole(this.holeIdx + 1); return true; }
    this.phase = 'end'; this.rev++;
    return false;
  };

  /** Sıralama: toplam vuruş (az iyi); eşitlikte daha çok bitirilen delik, sonra daha az su. */
  Match.prototype.standings = function () {
    var self = this;
    return this.players.slice().sort(function (a, b) {
      if (a.left !== b.left) return a.left ? 1 : -1;
      var ha = a.scores.filter(function (x) { return typeof x === 'number'; }).length, hb = b.scores.filter(function (x) { return typeof x === 'number'; }).length;
      if (ha !== hb) return hb - ha;
      return (self.total(a) - self.total(b)) || (a.water - b.water) || (b.aces - a.aces);
    });
  };

  Match.prototype.winner = function () {
    var s = this.standings();
    if (!s.length || s[0].left) return null;
    if (s.length > 1 && !s[1].left && this.total(s[0]) === this.total(s[1]) && s[0].water === s[1].water && s[0].aces === s[1].aces) return null;
    return s[0];
  };

  Match.prototype.toJSON = function () {
    return {
      v: 1, mode: this.mode, holes: this.holes, practice: this.practice, seed: this.seed,
      hi: this.holeIdx, turn: this.turn, order: this.order, phase: this.phase, shotNo: this.shotNo, rev: this.rev,
      players: this.players.map(function (p) {
        return { id: p.id, name: p.name, ball: p.ball, kind: p.kind, level: p.level, scores: p.scores.slice(), strokes: p.strokes, pos: p.pos, done: p.done, left: p.left, water: p.water, holeWater: p.holeWater, picked: p.picked, aces: p.aces, bounces: p.bounces };
      }),
    };
  };

  Match.fromJSON = function (j) {
    var m = Object.create(Match.prototype);
    m.mode = j.mode; m.holes = j.holes.slice(); m.practice = Boolean(j.practice); m.seed = j.seed;
    m.holeIdx = j.hi; m.turn = j.turn; m.order = j.order.slice(); m.phase = j.phase; m.shotNo = j.shotNo; m.rev = j.rev || 0;
    m.players = j.players.map(function (p) {
      return {
        id: p.id, name: p.name, ball: p.ball, kind: p.kind, level: p.level,
        scores: (p.scores || []).map(function (x) { return x === undefined ? null : x; }), strokes: p.strokes, pos: p.pos, done: p.done, left: p.left,
        water: p.water || 0, holeWater: p.holeWater || 0, picked: p.picked || 0, aces: p.aces || 0, bounces: p.bounces || 0,
      };
    });
    return m;
  };

  /** Oyun kipine göre delik listesi. */
  MG.holesFor = function (kind, arg) {
    var all = []; MG.COURSES.forEach(function (c) { c.holes.forEach(function (h) { all.push(h.id); }); });
    if (kind === 'course') return MG.courseById(arg).holes.map(function (h) { return h.id; });
    if (kind === 'front18') { var i = MG.COURSE_IDS.indexOf(arg); var a = MG.COURSES[i], b = MG.COURSES[(i + 1) % MG.COURSES.length]; return a.holes.concat(b.holes).map(function (h) { return h.id; }); }
    if (kind === 'grand') return all;
    if (kind === 'daily') {
      var rnd = MG.U.rng(MG.U.hash('daily:' + (arg || MG.U.dayKey())));
      return MG.U.shuffle(all, rnd).slice(0, 9);
    }
    if (kind === 'single') return [arg];
    return all.slice(0, 9);
  };

  MG.Match = Match;
  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
