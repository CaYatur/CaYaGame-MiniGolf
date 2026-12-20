/*
 * Mini Golf fizik motoru: sabit adımlı (1/120 sn), belirlenimci. Aynı başlangıç, açı, güç ve delik saati
 * her seferinde aynı yolu verir; tekrar izleme ve çözüm denetimi buna dayanır.
 *
 * Birimler: dünya birimi (delik yaklaşık 1000 x 640), saniye. İvmeler birim/sn².
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var U = MG.U;

  var P = MG.PHYS = {
    DT: 1 / 120,
    R: 7,               // top yarıçapı
    CUP_R: 12,          // delik yarıçapı
    VMAX: 920,          // tam güçte hız
    SINK_SPEED: 340,    // bu hızın altında delikten geçen top düşer
    MAX_TIME: 30,       // bir vuruşun en uzun süresi
    STOP_SPEED: 4,
    SURF: {
      grass: { a: 170, k: 0.5, e: 1 },
      sand: { a: 900, k: 2.6, e: 0.6 },
      ice: { a: 40, k: 0.08, e: 1 },
      mud: { a: 600, k: 1.6, e: 0.7 },
    },
    WALL_E: 0.78,       // duvar sekme katsayısı
    BUMPER_E: 1.35,
    POST_E: 0.85,
    GATE_E: 0.55,
  };

  var tmp = { x: 0, y: 0, t: 0 };

  // ------------------------------------------------------------------ geometri derleme
  function shapeOf(z) {
    if (z.poly) return { poly: z.poly };
    if (z.rect) return { poly: U.rect(z.rect[0], z.rect[1], z.rect[2], z.rect[3]) };
    if (z.circle) return { circle: z.circle };
    return null;
  }
  function inShape(s, x, y) {
    if (s.circle) return U.dist(x, y, s.circle[0], s.circle[1]) <= s.circle[2];
    if (s.bb && (x < s.bb.x0 || x > s.bb.x1 || y < s.bb.y0 || y > s.bb.y1)) return false;
    return U.inPoly(s.poly, x, y);
  }
  function segsOfPoly(poly, closed, out, props) {
    var n = poly.length;
    for (var i = 0; i < (closed ? n : n - 1); i++) {
      var a = poly[i], b = poly[(i + 1) % n];
      out.push(seg(a[0], a[1], b[0], b[1], props));
    }
  }
  function seg(ax, ay, bx, by, props) {
    var s = { ax: ax, ay: ay, bx: bx, by: by, e: P.WALL_E, kind: 'wall', vx: 0, vy: 0, wx: 0, wy: 0, w: 0 };
    if (props) for (var k in props) s[k] = props[k];
    s.x0 = Math.min(ax, bx) - P.R - 2; s.x1 = Math.max(ax, bx) + P.R + 2;
    s.y0 = Math.min(ay, by) - P.R - 2; s.y1 = Math.max(ay, by) + P.R + 2;
    return s;
  }
  function refreshBox(s) {
    s.x0 = Math.min(s.ax, s.bx) - P.R - 2; s.x1 = Math.max(s.ax, s.bx) + P.R + 2;
    s.y0 = Math.min(s.ay, s.by) - P.R - 2; s.y1 = Math.max(s.ay, s.by) + P.R + 2;
  }

  /** Yel değirmeni binasının dünya geometrisi: iki blok ve aradaki tünel. */
  function windmillGeom(m) {
    var w = m.w || 120, h = m.h || 90, tw = m.tunnel || 34;
    var vertical = m.face === 'S' || m.face === 'N';
    var blocks, gate, tunnel;
    if (vertical) {
      var side = (w - tw) / 2;
      blocks = [U.rect(m.x - w / 2, m.y - h / 2, side, h), U.rect(m.x + tw / 2, m.y - h / 2, side, h)];
      tunnel = U.rect(m.x - tw / 2, m.y - h / 2, tw, h);
      var gy = m.face === 'S' ? m.y + h / 2 + 4 : m.y - h / 2 - 4;
      gate = [m.x - tw / 2, gy, m.x + tw / 2, gy];
    } else {
      var sd = (h - tw) / 2;
      blocks = [U.rect(m.x - w / 2, m.y - h / 2, w, sd), U.rect(m.x - w / 2, m.y + tw / 2, w, sd)];
      tunnel = U.rect(m.x - w / 2, m.y - tw / 2, w, tw);
      var gx = m.face === 'E' ? m.x + w / 2 + 4 : m.x - w / 2 - 4;
      gate = [gx, m.y - tw / 2, gx, m.y + tw / 2];
    }
    return { blocks: blocks, gate: gate, tunnel: tunnel, w: w, h: h, tw: tw };
  }

  /** Değirmen kanadı girişi kapatıyor mu? Kanatlardan biri aşağıyı gösterdiğinde kapalı. */
  function windmillAngle(m, t) { return (m.phase || 0) + t * (m.speed || 1.6); }
  function windmillBlocked(m, t) {
    var n = m.blades || 4; var a = windmillAngle(m, t);
    var half = (m.block || 17) * Math.PI / 180;
    for (var i = 0; i < n; i++) {
      var b = U.wrapAngle(a + (i * Math.PI * 2) / n - Math.PI / 2);
      if (Math.abs(b) < half) return true;
    }
    return false;
  }

  function compileHole(def) {
    var H = {
      def: def, id: def.id, par: def.par || 3,
      tee: { x: def.tee[0], y: def.tee[1] }, cup: { x: def.cup[0], y: def.cup[1] },
      shape: def.shape, segs: [], posts: [], zones: [], bridges: [], movers: [], portals: [],
    };
    H.bounds = U.polyBounds(def.shape);
    segsOfPoly(def.shape, true, H.segs, { kind: 'rail' });
    (def.walls || []).forEach(function (w) {
      var poly = w.poly || (w.rect ? U.rect(w.rect[0], w.rect[1], w.rect[2], w.rect[3]) : w.circle ? U.circlePoly(w.circle[0], w.circle[1], w.circle[2], w.n || 14) : null);
      if (!poly) return;
      segsOfPoly(poly, w.open !== true, H.segs, { kind: w.kind || 'block', e: w.e || P.WALL_E });
    });
    (def.posts || []).forEach(function (p) {
      H.posts.push({ x: p[0], y: p[1], r: p[2] || 10, kind: p[3] || 'post', e: p[3] === 'bumper' ? P.BUMPER_E : P.POST_E, flash: 0 });
    });
    (def.zones || []).forEach(function (z) {
      var s = shapeOf(z); if (!s) return;
      if (s.poly) s.bb = U.polyBounds(s.poly);
      H.zones.push({ type: z.type, shape: s, ax: z.dir ? z.dir[0] : 0, ay: z.dir ? z.dir[1] : 0 });
    });
    (def.bridges || []).forEach(function (b) {
      var r = b.rect; var s = { poly: U.rect(r[0], r[1], r[2], r[3]) }; s.bb = U.polyBounds(s.poly);
      H.bridges.push({ shape: s, rect: r, axis: b.axis || 'x' });
      if ((b.axis || 'x') === 'x') {
        H.segs.push(seg(r[0], r[1], r[0] + r[2], r[1], { kind: 'bridge', e: 0.7 }));
        H.segs.push(seg(r[0], r[1] + r[3], r[0] + r[2], r[1] + r[3], { kind: 'bridge', e: 0.7 }));
      } else {
        H.segs.push(seg(r[0], r[1], r[0], r[1] + r[3], { kind: 'bridge', e: 0.7 }));
        H.segs.push(seg(r[0] + r[2], r[1], r[0] + r[2], r[1] + r[3], { kind: 'bridge', e: 0.7 }));
      }
    });
    (def.movers || []).forEach(function (m) {
      var mv = { def: m, type: m.type, segs: [] };
      if (m.type === 'windmill') {
        mv.geom = windmillGeom(m);
        mv.geom.blocks.forEach(function (b) { segsOfPoly(b, true, H.segs, { kind: 'mill', e: 0.72 }); });
        var g = mv.geom.gate;
        mv.gate = seg(g[0], g[1], g[2], g[3], { kind: 'gate', e: P.GATE_E, active: false });
      } else if (m.type === 'spinner') {
        var arms = m.arms || 1;
        for (var i = 0; i < arms; i++) mv.segs.push(seg(0, 0, 0, 0, { kind: 'spinner', e: 0.8, arm: i }));
      } else if (m.type === 'slider') {
        var r = m.rect; var poly = U.rect(r[0], r[1], r[2], r[3]);
        segsOfPoly(poly, true, mv.segs, { kind: 'slider', e: 0.75 });
        mv.base = poly.map(function (p) { return [p[0], p[1]]; });
      }
      H.movers.push(mv);
    });
    (def.portals || []).forEach(function (p) {
      H.portals.push({
        kind: p.kind || 'tele', a: { x: p.a[0], y: p.a[1] }, b: { x: p.b[0], y: p.b[1] }, r: p.r || 15,
        out: p.out == null ? null : (p.out * Math.PI) / 180, delay: p.kind === 'tunnel' ? (p.delay || 0.5) : 0, keep: p.keep !== undefined ? p.keep : (p.kind === 'tunnel' ? 0.92 : 1),
      });
    });
    updateMovers(H, 0);
    return H;
  }

  /** Hareketli engelleri t anına göre yerleştirir; temas hızı için her parçaya hız bilgisi yazar. */
  function updateMovers(H, t) {
    for (var i = 0; i < H.movers.length; i++) {
      var mv = H.movers[i]; var m = mv.def;
      if (mv.type === 'windmill') {
        mv.angle = windmillAngle(m, t);
        mv.gate.active = windmillBlocked(m, t);
      } else if (mv.type === 'spinner') {
        var w = m.speed || 1.4; var a0 = (m.phase || 0) + t * w; mv.angle = a0;
        var arms = m.arms || 1;
        for (var k = 0; k < arms; k++) {
          var a = a0 + (k * Math.PI) / arms; var c = Math.cos(a), s = Math.sin(a); var L = m.len || 70;
          var sg = mv.segs[k];
          sg.ax = m.x - c * L; sg.ay = m.y - s * L; sg.bx = m.x + c * L; sg.by = m.y + s * L;
          sg.w = w; sg.wx = m.x; sg.wy = m.y; refreshBox(sg);
        }
      } else if (mv.type === 'slider') {
        var per = m.period || 3; var ph = (m.phase || 0);
        var u = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / per + ph);
        var du = (Math.PI / per) * Math.sin((2 * Math.PI * t) / per + ph);
        var ox = m.to[0] * u, oy = m.to[1] * u;
        mv.off = { x: ox, y: oy };
        var n = mv.base.length;
        for (var j = 0; j < n; j++) {
          var p0 = mv.base[j], p1 = mv.base[(j + 1) % n]; var sgm = mv.segs[j];
          sgm.ax = p0[0] + ox; sgm.ay = p0[1] + oy; sgm.bx = p1[0] + ox; sgm.by = p1[1] + oy;
          sgm.vx = m.to[0] * du; sgm.vy = m.to[1] * du; refreshBox(sgm);
        }
      }
    }
  }

  // ------------------------------------------------------------------ yüzey
  function surfaceAt(H, x, y, out) {
    out.type = 'grass'; out.ax = 0; out.ay = 0; out.water = false; out.bridge = false;
    for (var b = 0; b < H.bridges.length; b++) if (inShape(H.bridges[b].shape, x, y)) { out.bridge = true; break; }
    for (var i = 0; i < H.zones.length; i++) {
      var z = H.zones[i];
      if (!inShape(z.shape, x, y)) continue;
      if (z.type === 'water') { if (!out.bridge) out.water = true; }
      else if (z.type === 'slope' || z.type === 'boost') { if (!out.bridge) { out.ax += z.ax; out.ay += z.ay; } }
      else if (!out.bridge) out.type = z.type;
    }
    return out;
  }

  /** Top hareketli bir engelin süpürdüğü alanda mı? Orada durmasına izin verilmez; engel onu iter. */
  function inMoverPath(H, x, y) {
    var R = P.R;
    for (var i = 0; i < H.movers.length; i++) {
      var mv = H.movers[i]; var m = mv.def;
      if (mv.type === 'spinner') { if (U.dist(x, y, m.x, m.y) < (m.len || 70) + R + 1) return true; }
      else if (mv.type === 'slider') {
        var r = m.rect; var x0 = Math.min(r[0], r[0] + m.to[0]) - R - 1, x1 = Math.max(r[0] + r[2], r[0] + r[2] + m.to[0]) + R + 1;
        var y0 = Math.min(r[1], r[1] + m.to[1]) - R - 1, y1 = Math.max(r[1] + r[3], r[1] + r[3] + m.to[1]) + R + 1;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
      } else if (mv.type === 'windmill') {
        var g = mv.gate; if (U.dist(x, y, (g.ax + g.bx) / 2, (g.ay + g.by) / 2) < mv.geom.tw / 2 + R + 2) return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ simülasyon
  function Sim(hole) {
    this.h = hole.segs ? hole : compileHole(hole);
    this.surf = { type: 'grass', ax: 0, ay: 0, water: false, bridge: false };
    this.events = [];
    this.reset(this.h.tee.x, this.h.tee.y, 0);
  }

  Sim.prototype.reset = function (x, y, t) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = t || 0; this.t0 = this.t;
    this.state = 'rest'; this.elapsed = 0; this.bounces = 0; this.lastSurf = 'grass';
    this.transit = null; this.portalLock = null; this.lipped = false; this.spin = 0;
    this.startX = x; this.startY = y; this.touched = {};
    updateMovers(this.h, this.t);
  };

  /** Vuruş: açı (radyan), güç 0..1. */
  Sim.prototype.shoot = function (angle, power) {
    var p = U.clamp(power, 0, 1);
    var v = Math.max(0.03, p) * P.VMAX;
    this.vx = Math.cos(angle) * v; this.vy = Math.sin(angle) * v;
    this.startX = this.x; this.startY = this.y; this.t0 = this.t;
    this.state = 'rolling'; this.elapsed = 0; this.bounces = 0; this.lipped = false; this.touched = {};
  };

  /** Topun durduğu ya da sonuçlandığı an dışında sürekli delik saatini ilerletir. */
  Sim.prototype.idle = function (dt) { this.t += dt; updateMovers(this.h, this.t); };

  Sim.prototype.step = function () {
    var ev = this.events; ev.length = 0;
    var dt = P.DT;
    this.t += dt;
    updateMovers(this.h, this.t);
    if (this.state !== 'rolling' && this.state !== 'transit') return ev;
    this.elapsed += dt;

    if (this.state === 'transit') {
      var tr = this.transit;
      tr.left -= dt;
      if (tr.left <= 0) {
        this.state = 'rolling'; this.transit = null;
        this.x = tr.p.b.x; this.y = tr.p.b.y; this.vx = tr.vx; this.vy = tr.vy;
        this.portalLock = tr.p;
        ev.push({ e: 'tunnel-out', x: this.x, y: this.y });
      }
      return ev;
    }

    var H = this.h; var R = P.R;
    var sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    var n = Math.min(14, Math.max(1, Math.ceil((sp * dt) / (R * 0.35))));
    var h = dt / n;
    for (var s = 0; s < n; s++) {
      var surf = surfaceAt(H, this.x, this.y, this.surf);
      var f = P.SURF[surf.type] || P.SURF.grass;
      if (surf.type !== this.lastSurf) { if (surf.type !== 'grass') ev.push({ e: 'surface', type: surf.type, x: this.x, y: this.y }); this.lastSurf = surf.type; this.touched[surf.type] = 1; }
      // eğim ve hızlandırıcı
      this.vx += surf.ax * h; this.vy += surf.ay * h;
      // delik çekimi
      var dcx = H.cup.x - this.x, dcy = H.cup.y - this.y; var dc = Math.sqrt(dcx * dcx + dcy * dcy);
      if (dc < P.CUP_R && dc > 0.001) {
        var pull = 760 * (1 - 0.5 * dc / P.CUP_R);
        this.vx += (dcx / dc) * pull * h; this.vy += (dcy / dc) * pull * h;
      }
      // sürtünme
      sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (sp > 0) {
        var ns = sp - (f.a + f.k * sp) * h;
        if (ns < 0) ns = 0;
        this.vx *= ns / sp; this.vy *= ns / sp; sp = ns;
      }
      this.x += this.vx * h; this.y += this.vy * h;
      this.spin += sp * h / R;
      this.collide(ev);

      // portallar
      if (this.portalLock) {
        if (U.dist(this.x, this.y, this.portalLock.b.x, this.portalLock.b.y) > this.portalLock.r + R + 2) this.portalLock = null;
      }
      for (var pi = 0; pi < H.portals.length; pi++) {
        var pt = H.portals[pi];
        if (this.portalLock === pt) continue;
        if (U.dist(this.x, this.y, pt.a.x, pt.a.y) < pt.r) {
          var spd = Math.max(sp, 60) * pt.keep;
          var ang = pt.out == null ? Math.atan2(this.vy, this.vx) : pt.out;
          var nvx = Math.cos(ang) * spd, nvy = Math.sin(ang) * spd;
          this.touched[pt.kind] = 1;
          if (pt.delay > 0) {
            this.state = 'transit'; this.transit = { p: pt, left: pt.delay, vx: nvx, vy: nvy };
            ev.push({ e: 'tunnel-in', x: this.x, y: this.y, kind: pt.kind });
            this.x = pt.a.x; this.y = pt.a.y; this.vx = 0; this.vy = 0;
            return ev;
          }
          ev.push({ e: 'tele', x: this.x, y: this.y, to: { x: pt.b.x, y: pt.b.y } });
          this.x = pt.b.x; this.y = pt.b.y; this.vx = nvx; this.vy = nvy; this.portalLock = pt;
          break;
        }
      }

      // su ve sınır dışı
      surf = surfaceAt(H, this.x, this.y, this.surf);
      if (surf.water || !U.inPoly(H.shape, this.x, this.y)) {
        this.state = 'water'; this.vx = 0; this.vy = 0;
        ev.push({ e: surf.water ? 'water' : 'out', x: this.x, y: this.y });
        return ev;
      }

      // delik
      dc = U.dist(this.x, this.y, H.cup.x, H.cup.y);
      if (dc < P.CUP_R - R * 0.45) {
        if (sp < P.SINK_SPEED) {
          this.state = 'sunk'; this.vx = 0; this.vy = 0; this.x = H.cup.x; this.y = H.cup.y;
          ev.push({ e: 'cup', x: H.cup.x, y: H.cup.y, speed: sp });
          return ev;
        }
        if (!this.lipped) {
          // kenardan seker: yön biraz sapar, hız düşer
          this.lipped = true;
          var side = (dcx * this.vy - dcy * this.vx) >= 0 ? 1 : -1;
          var rot = 0.35 * side; var c = Math.cos(rot), sn = Math.sin(rot);
          var vx2 = this.vx * c - this.vy * sn, vy2 = this.vx * sn + this.vy * c;
          this.vx = vx2 * 0.72; this.vy = vy2 * 0.72;
          ev.push({ e: 'lip', x: this.x, y: this.y });
        }
      } else if (dc > P.CUP_R + R) this.lipped = false;
    }

    // durma
    sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    var sf = surfaceAt(H, this.x, this.y, this.surf);
    var fr = P.SURF[sf.type] || P.SURF.grass;
    var pullAcc = Math.sqrt(sf.ax * sf.ax + sf.ay * sf.ay);
    var nearCup = U.dist(this.x, this.y, H.cup.x, H.cup.y) < P.CUP_R;
    if (sp < P.STOP_SPEED && pullAcc < fr.a * 0.6 && !nearCup && !inMoverPath(H, this.x, this.y)) {
      this.vx = 0; this.vy = 0; this.state = 'rest';
      ev.push({ e: 'rest', x: this.x, y: this.y });
    } else if (this.elapsed > P.MAX_TIME) {
      this.vx = 0; this.vy = 0; this.state = 'rest';
      ev.push({ e: 'rest', x: this.x, y: this.y, timeout: true });
    }
    return ev;
  };

  Sim.prototype.collide = function (ev) {
    var H = this.h; var R = P.R;
    var i;
    for (i = 0; i < H.segs.length; i++) this.hitSeg(H.segs[i], ev);
    for (i = 0; i < H.movers.length; i++) {
      var mv = H.movers[i];
      if (mv.gate) { if (mv.gate.active) this.hitSeg(mv.gate, ev); }
      for (var k = 0; k < mv.segs.length; k++) this.hitSeg(mv.segs[k], ev);
    }
    for (i = 0; i < H.posts.length; i++) {
      var p = H.posts[i];
      var dx = this.x - p.x, dy = this.y - p.y; var d = Math.sqrt(dx * dx + dy * dy); var min = R + p.r;
      if (d >= min) continue;
      var nx = d > 0.0001 ? dx / d : 1, ny = d > 0.0001 ? dy / d : 0;
      this.x = p.x + nx * min; this.y = p.y + ny * min;
      var vn = this.vx * nx + this.vy * ny;
      if (vn < 0) {
        this.vx -= (1 + p.e) * vn * nx; this.vy -= (1 + p.e) * vn * ny;
        if (p.kind === 'bumper') {
          var out = this.vx * nx + this.vy * ny;
          if (out < 260) { this.vx += nx * (260 - out); this.vy += ny * (260 - out); }
        }
        this.bounces++;
        if (-vn > 30) ev.push({ e: p.kind === 'bumper' ? 'bumper' : 'post', x: this.x, y: this.y, speed: -vn, ref: p });
      }
    }
  };

  Sim.prototype.hitSeg = function (sg, ev) {
    if (this.x < sg.x0 || this.x > sg.x1 || this.y < sg.y0 || this.y > sg.y1) return;
    var R = P.R;
    U.closest(this.x, this.y, sg.ax, sg.ay, sg.bx, sg.by, tmp);
    var dx = this.x - tmp.x, dy = this.y - tmp.y; var d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    var d = Math.sqrt(d2); var nx, ny;
    if (d > 0.0001) { nx = dx / d; ny = dy / d; }
    else {
      // tam üstünde: parçanın normali (hareket yönüne karşı)
      var sx = sg.bx - sg.ax, sy = sg.by - sg.ay; var sl = Math.sqrt(sx * sx + sy * sy) || 1;
      nx = -sy / sl; ny = sx / sl;
      if (nx * this.vx + ny * this.vy > 0) { nx = -nx; ny = -ny; }
      if (sg.kind === 'gate') { var gm = this.gateNormal(sg); nx = gm.x; ny = gm.y; }
    }
    this.x = tmp.x + nx * R; this.y = tmp.y + ny * R;
    // temas noktasındaki duvar hızı
    var wvx = sg.vx, wvy = sg.vy;
    if (sg.w) { wvx = -sg.w * (tmp.y - sg.wy); wvy = sg.w * (tmp.x - sg.wx); }
    var rvx = this.vx - wvx, rvy = this.vy - wvy;
    var vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    rvx -= (1 + sg.e) * vn * nx; rvy -= (1 + sg.e) * vn * ny;
    // teğet sürtünmesi
    var vt = rvx * -ny + rvy * nx;
    rvx -= -ny * vt * 0.06; rvy -= nx * vt * 0.06;
    this.vx = rvx + wvx; this.vy = rvy + wvy;
    this.bounces++;
    if (-vn > 30) ev.push({ e: sg.kind === 'gate' ? 'gate' : 'wall', kind: sg.kind, x: this.x, y: this.y, speed: -vn });
  };

  /** Değirmen kapısının dışa bakan normali. */
  Sim.prototype.gateNormal = function (sg) {
    for (var i = 0; i < this.h.movers.length; i++) {
      var mv = this.h.movers[i];
      if (mv.gate === sg) {
        var f = mv.def.face;
        return f === 'S' ? { x: 0, y: 1 } : f === 'N' ? { x: 0, y: -1 } : f === 'E' ? { x: 1, y: 0 } : { x: -1, y: 0 };
      }
    }
    return { x: 0, y: 1 };
  };

  /**
   * Bir vuruşu sonuna kadar oynatır. Dönen: { result: 'rest'|'sunk'|'water'|'out', x, y, time, bounces, path, events }.
   * path: her 1/30 saniyede bir konum (tekrar ve çizim için).
   */
  function simulateShot(hole, start, angle, power, t0, opts) {
    var sim = new Sim(hole);
    sim.reset(start.x, start.y, t0 || 0);
    sim.shoot(angle, power);
    var path = opts && opts.path ? [[U.round(sim.x, 1), U.round(sim.y, 1)]] : null;
    var evs = opts && opts.events ? [] : null;
    var steps = 0; var result = null;
    while (!result) {
      var ev = sim.step(); steps++;
      for (var i = 0; i < ev.length; i++) {
        var e = ev[i];
        if (evs) evs.push(Object.assign({ t: U.round(steps * P.DT, 3) }, e));
        if (e.e === 'cup') result = 'sunk'; else if (e.e === 'water') result = 'water'; else if (e.e === 'out') result = 'out'; else if (e.e === 'rest') result = 'rest';
      }
      if (path && steps % 4 === 0) path.push([U.round(sim.x, 1), U.round(sim.y, 1)]);
      if (steps > (P.MAX_TIME + 2) / P.DT) result = 'rest';
    }
    return { result: result, x: sim.x, y: sim.y, time: steps * P.DT, t1: sim.t, bounces: sim.bounces, touched: sim.touched, path: path, events: evs };
  }

  MG.compileHole = compileHole;
  MG.updateMovers = updateMovers;
  MG.surfaceAt = function (H, x, y) { return surfaceAt(H, x, y, {}); };
  MG.windmillBlocked = windmillBlocked;
  MG.windmillAngle = windmillAngle;
  MG.windmillGeom = windmillGeom;
  MG.inShape = inShape;
  MG.inMoverPath = inMoverPath;
  MG.Sim = Sim;
  MG.simulateShot = simulateShot;

  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
