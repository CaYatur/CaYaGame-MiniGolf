/*
 * Çevrimiçi oda: CaYaGame odaları üstünde, host yetkili.
 *  - Oda ayarı ('cfg') ve maç durumu ('m') ortak durumdadır; yalnız host yazar.
 *  - Sırası gelen oyuncu vuruşunu herkese yollar ({t:'shot'}); herkes aynı fizikle canlandırır.
 *  - Vuran, top durunca sonucu yollar ({t:'res'}); host maçı günceller ve durumu yazar.
 *  - Host ayrılırsa sıradaki oyuncu host olur ve 'm' durumundan sürdürür.
 *  - Vuruş süresi dolarsa (60 sn; bağlantısı kopan oyuncuda 15 sn) host bir vuruş sayar ve sırayı geçirir.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var DISCONNECT_TURN_SECONDS = 15;
  var INFLIGHT_SECONDS = 40;
  var DISCONNECT_INFLIGHT_SECONDS = 8;

  function Net(G, hooks) {
    this.G = G; this.hooks = hooks || {};
    this.match = null; this.cfg = null; this.inFlight = null; this.lastRes = null;
    this.turnClock = 0; this.lastRev = -1; this.holeEndClock = 0;
    this.offs = []; this.closed = false;
    var self = this;
    var on = function (ev, fn) { var off = G.on(ev, fn); if (typeof off === 'function') self.offs.push(off); };
    on('state', function (d) { self.onState(d.key, d.value); });
    on('message', function (d) { self.onMessage(d.from, d.data); });
    on('player-leave', function (p) { self.onLeave(p && p.id); });
    on('player-join', function (p) { self.onJoin(p); });
    on('player-update', function (p) { self.onPlayerUpdate(p); });
    on('host', function () { self.onHost(); });
  }

  Object.defineProperty(Net.prototype, 'isHost', { get: function () { return this.G.rooms.isHost; } });
  Object.defineProperty(Net.prototype, 'me', { get: function () { return this.G.rooms.me; } });

  Net.prototype.dispose = function () { this.closed = true; this.offs.forEach(function (f) { try { f(); } catch (e) { /* */ } }); this.offs = []; };

  Net.prototype.isConnected = function (id) {
    var list = this.G.rooms.players || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].connected !== false;
    return false;
  };

  Net.prototype.clearStaleFlight = function (j) {
    if (!this.inFlight) return;
    if (!j || j.phase !== 'play' || j.hi !== this.inFlight.h || j.shotNo !== this.inFlight.n) this.inFlight = null;
  };

  /** Odaya girince var olan durumu okur; host ise varsayılan ayarı yazar. */
  Net.prototype.enter = function () {
    var st = this.G.rooms.state || {};
    if (st.cfg) this.cfg = st.cfg;
    if (st.m) { this.clearStaleFlight(st.m); this.loadMatch(st.m); }
    if (this.isHost && !this.cfg) this.setCfg({ kind: 'course', course: 'meadow' });
    // durum bize ulaşmamış olabilir: host'tan iste
    if (!this.isHost) this.G.rooms.send({ t: 'hello' }, { to: 'host' }).catch(function () {});
  };

  /** Sekme dönüşü veya yeniden bağlantıda oda durumunu tazeler. */
  Net.prototype.resync = function () {
    if (this.closed) return;
    var st = this.G.rooms.state || {};
    if (st.cfg) { this.cfg = st.cfg; if (this.hooks.cfg) this.hooks.cfg(this.cfg); }
    if (st.m) { this.clearStaleFlight(st.m); this.loadMatch(st.m); }
    else if (this.match) { this.inFlight = null; this.loadMatch(null); }
    if (this.isHost) {
      var pruned = this.prune();
      if (!pruned && this.match && this.hooks.match) this.hooks.match(this.match);
    } else {
      this.G.rooms.send({ t: 'hello' }, { to: 'host' }).catch(function () {});
    }
    if (this.hooks.players) this.hooks.players();
  };

  Net.prototype.setCfg = function (cfg) {
    if (!this.isHost) return Promise.resolve(false);
    this.cfg = Object.assign({}, cfg);
    if (this.hooks.cfg) this.hooks.cfg(this.cfg);
    return this.G.rooms.setState('cfg', this.cfg).catch(function () {});
  };
  Net.prototype.setMy = function (key, value) { return this.G.rooms.setMyState(key, value).catch(function () {}); };
  Net.prototype.playerState = function (id) {
    var st = this.G.rooms.state || {}; var pre = 'players.' + id + '.'; var out = {};
    Object.keys(st).forEach(function (k) { if (k.indexOf(pre) === 0) out[k.slice(pre.length)] = st[k]; });
    return out;
  };

  Net.prototype.loadMatch = function (j) {
    if (!j) { this.match = null; this.inFlight = null; if (this.hooks.match) this.hooks.match(null); return; }
    try { this.match = MG.Match.fromJSON(j); } catch (e) { return; }
    if (this.match.rev !== this.lastRev) { this.lastRev = this.match.rev; this.turnClock = 0; }
    if (this.hooks.match) this.hooks.match(this.match);
  };

  Net.prototype.publish = function () {
    if (!this.isHost) return;
    this.lastRev = this.match ? this.match.rev : -1; this.turnClock = 0;
    var j = this.match ? this.match.toJSON() : null;
    this.G.rooms.setState('m', j).catch(function () {});
    if (this.hooks.match) this.hooks.match(this.match);
  };

  /** Oda özelliği: site "Açık odalar" listesi buna göre Bekliyor / Oyunda ayırır. */
  Net.prototype.setStarted = function (v) {
    if (!this.isHost || !this.G.rooms || typeof this.G.rooms.setProps !== 'function') return;
    try { var pr = this.G.rooms.setProps({ started: !!v }); if (pr && pr.catch) pr.catch(function () {}); } catch (e) { /* */ }
  };

  /** Oda sahibi dışındaki bağlı (izleyici olmayan) oyuncuların hepsi hazır mı? Kimse yoksa (tek başına) true. */
  Net.prototype.allReady = function () {
    var host = this.G.rooms.hostId; var self = this;
    return (this.G.rooms.players || []).filter(function (p) {
      return !p.spectator && p.id !== host && p.connected !== false;
    }).every(function (p) { return !!self.playerState(p.id).ready; });
  };

  /** Host: odadaki oyuncularla maç başlatır. Herkes hazır değilse başlatmaz. */
  Net.prototype.startMatch = function (seed) {
    if (!this.isHost) return false;
    if (!this.allReady()) return false;
    var self = this; var cfg = this.cfg || { kind: 'course', course: 'meadow' };
    var players = this.G.rooms.players.filter(function (p) { return p.connected !== false; }).slice(0, MG.D.MAX_PLAYERS).map(function (p) {
      var ps = self.playerState(p.id);
      return { id: p.id, name: p.name || '', ball: ps.ball || 'white', kind: 'remote' };
    });
    if (!players.length) return false;
    var holes = MG.holesFor(cfg.kind, cfg.kind === 'daily' ? MG.U.dayKey() : cfg.course);
    this.match = new MG.Match({ mode: 'online', holes: holes, players: players, seed: seed || 1 });
    this.inFlight = null; this.lastRes = null; this.holeEndClock = 0;
    this.publish();
    this.G.rooms.send({ t: 'start' }, { to: 'all' }).catch(function () {});
    this.setStarted(true);
    return true;
  };

  /** Host: maçı bitirip odaya döner. */
  Net.prototype.toLobby = function () { if (!this.isHost) return; this.match = null; this.inFlight = null; this.lastRes = null; this.publish(); this.setStarted(false); };

  Net.prototype.myTurn = function () { var m = this.match; return Boolean(m && m.phase === 'play' && m.current() && m.current().id === this.me && !this.inFlight); };

  /** Vuruş: herkese yollanır; vuran da kendi ekranında canlandırır. */
  Net.prototype.shoot = function (a, p, t0) {
    var m = this.match; if (!this.myTurn()) return null;
    var me = m.current();
    var msg = { t: 'shot', pid: this.me, h: m.holeIdx, n: m.shotNo, a: MG.U.round(a, 4), p: MG.U.round(p, 4), t0: MG.U.round(t0, 3), from: { x: me.pos.x, y: me.pos.y } };
    this.inFlight = { pid: this.me, h: m.holeIdx, n: m.shotNo, age: 0 };
    this.lastRes = null;
    this.G.rooms.send(msg, { to: 'others' }).catch(function () {});
    return msg;
  };

  /** Vuran oyuncu topu durunca sonucu bildirir. */
  Net.prototype.report = function (shot, res) {
    var msg = { t: 'res', pid: shot.pid, h: shot.h, n: shot.n, result: res.result, x: MG.U.round(res.x, 2), y: MG.U.round(res.y, 2), bounces: res.bounces || 0 };
    this.lastRes = msg;
    if (this.isHost) this.applyRes(msg);
    this.G.rooms.send(msg, { to: 'others' }).catch(function () {});
  };

  Net.prototype.applyRes = function (msg) {
    var m = this.match; if (!m || m.phase !== 'play') return;
    if (msg.h !== m.holeIdx || msg.n !== m.shotNo) return;
    var cur = m.current(); if (!cur || cur.id !== msg.pid) return;
    var info = m.apply(msg.pid, { result: msg.result, x: msg.x, y: msg.y, bounces: msg.bounces });
    this.inFlight = null;
    if (m.phase === 'hole-end') this.holeEndClock = 0;
    this.publish();
    if (this.hooks.result) this.hooks.result(info, msg);
  };

  Net.prototype.onState = function (key, value) {
    if (key === 'cfg') { this.cfg = value; if (this.hooks.cfg) this.hooks.cfg(value); }
    else if (key === 'm') {
      // Önce eski vuruş kilidini temizle; loadMatch -> beginTurn sırasında myTurn() doğru dönsün.
      this.clearStaleFlight(value);
      this.loadMatch(value);
    } else if (key.indexOf('players.') === 0 && this.hooks.players) this.hooks.players();
  };

  Net.prototype.onMessage = function (from, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'shot') {
      var m = this.match; if (!m || d.h !== m.holeIdx || d.n !== m.shotNo || !m.current() || m.current().id !== from) return;
      this.inFlight = { pid: from, h: d.h, n: d.n, age: 0 };
      if (this.hooks.shot) this.hooks.shot(d);
    } else if (d.t === 'res') {
      if (d.pid !== from) return;
      if (this.hooks.remoteResult) this.hooks.remoteResult(d);
      if (this.isHost) this.applyRes(d);
    } else if (d.t === 'hello') {
      if (this.isHost) {
        if (this.cfg) this.G.rooms.setState('cfg', this.cfg).catch(function () {});
        if (this.match) this.G.rooms.setState('m', this.match.toJSON()).catch(function () {});
      }
    } else if (d.t === 'emote') {
      if (this.hooks.emote) this.hooks.emote(from, d.e);
    }
  };

  Net.prototype.emote = function (e) { this.G.rooms.send({ t: 'emote', e: String(e).slice(0, 8) }, { to: 'all' }).catch(function () {}); };

  Net.prototype.onJoin = function (p) {
    if (this.isHost) {
      if (this.match && p && p.id) {
        var mp = this.match.byId(p.id);
        if (mp && mp.left && this.match.phase !== 'end') {
          this.match.rejoinPlayer(p.id);
          this.publish();
          if (this.hooks.reconnect) this.hooks.reconnect(p);
        } else {
          if (this.cfg) this.G.rooms.setState('cfg', this.cfg).catch(function () {});
          this.G.rooms.setState('m', this.match.toJSON()).catch(function () {});
        }
      } else if (this.cfg) {
        this.G.rooms.setState('cfg', this.cfg).catch(function () {});
      }
    }
    if (this.hooks.players) this.hooks.players();
  };

  Net.prototype.onPlayerUpdate = function (p) {
    if (p && p.connected === false) {
      if (this.hooks.disconnect) this.hooks.disconnect(p);
    } else if (p && p.connected === true) {
      if (this.isHost && this.match) this.G.rooms.setState('m', this.match.toJSON()).catch(function () {});
      if (this.hooks.reconnect) this.hooks.reconnect(p);
    }
    if (this.hooks.players) this.hooks.players();
  };

  Net.prototype.onLeave = function (id) {
    if (this.hooks.players) this.hooks.players();
    if (!id || !this.isHost || !this.match) return;
    var p = this.match.byId(id);
    if (p && !p.left) {
      if (this.inFlight && this.inFlight.pid === id) this.inFlight = null;
      this.match.removePlayer(id);
      if (this.match.phase === 'hole-end') this.holeEndClock = 0;
      this.publish();
    }
  };

  Net.prototype.onHost = function () {
    this.turnClock = 0; this.holeEndClock = 0;
    if (this.isHost) {
      var pruned = this.prune();
      if (this.match && this.match.phase === 'play' && this.inFlight) {
        if (this.inFlight.pid === this.me && this.lastRes && this.lastRes.h === this.match.holeIdx && this.lastRes.n === this.match.shotNo) {
          this.applyRes(this.lastRes);
          pruned = true;
        } else {
          this.inFlight.age = 0;
        }
      }
      if (!pruned && this.match && this.hooks.match) this.hooks.match(this.match);
    }
    if (this.hooks.host) this.hooks.host(this.isHost);
    if (this.hooks.players) this.hooks.players();
  };

  /** Yeni host: odada olmayan oyuncuları maçtan düşürür (eski host ayrılırken kaçırılmış olabilir). */
  Net.prototype.prune = function () {
    var m = this.match; if (!m || !this.isHost) return false;
    var here = {}; this.G.rooms.players.forEach(function (p) { here[p.id] = true; });
    var changed = false; var self = this;
    m.players.forEach(function (p) { if (!p.left && !here[p.id]) { if (self.inFlight && self.inFlight.pid === p.id) self.inFlight = null; m.removePlayer(p.id); changed = true; } });
    if (changed) {
      if (m.phase === 'hole-end') this.holeEndClock = 0;
      this.publish();
    }
    return changed;
  };

  /** Host'un saati: süre aşımı, delik sonu geçişi, takılı kalan vuruş. */
  Net.prototype.tick = function (dt) {
    if (this.closed) return;
    var m = this.match; if (!m) return;
    if (!this.isHost) { if (m.phase === 'play' && !this.inFlight) this.turnClock += dt; return; }
    if (m.phase === 'play') {
      if (this.inFlight) {
        this.inFlight.age += dt;
        var inflightLimit = this.isConnected(this.inFlight.pid) ? INFLIGHT_SECONDS : DISCONNECT_INFLIGHT_SECONDS;
        // sonucu hiç gelmeyen vuruş (bağlantı koptu): süre dolunca yerinde say
        if (this.inFlight.age > inflightLimit) { var pid = this.inFlight.pid; this.inFlight = null; m.skip(pid); this.publish(); }
        return;
      }
      this.turnClock += dt;
      var cur = m.current();
      var turnLimit = (cur && !this.isConnected(cur.id)) ? DISCONNECT_TURN_SECONDS : MG.D.TURN_SECONDS;
      if (this.turnClock > turnLimit) { if (cur) { m.skip(cur.id); this.publish(); if (this.hooks.timeout) this.hooks.timeout(cur); } }
    } else if (m.phase === 'hole-end') {
      this.holeEndClock += dt;
      if (this.holeEndClock > 5) { this.holeEndClock = 0; m.nextHole(); this.publish(); }
    }
  };

  /** Bu oyuncunun kalan vuruş süresi (saniye). */
  Net.prototype.timeLeft = function () {
    var m = this.match;
    var cur = m && m.phase === 'play' ? m.current() : null;
    var limit = (cur && !this.isConnected(cur.id)) ? DISCONNECT_TURN_SECONDS : MG.D.TURN_SECONDS;
    return Math.max(0, limit - this.turnClock);
  };

  MG.Net = Net;
  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
