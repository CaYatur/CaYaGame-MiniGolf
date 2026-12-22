/*
 * Çizim: Canvas 2D. Deliğin durağan kısmı (zemin, süslemeler, duvarlar, kum, eğim) bir kez ayrı bir tuvale çizilir;
 * su, hareketli engeller, bayrak, toplar, nişan ve parçacıklar her karede üstüne çizilir.
 * Dikey ekranda delik 90 derece çevrilir ki telefonda da tam ekran olsun.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var U = MG.U, P = MG.PHYS;
  var TAU = Math.PI * 2;

  var THEMES = {
    meadow: {
      ground: '#2f6a2b', ground2: '#3a7a33', fair: '#5cbf47', stripe: 'rgba(255,255,255,0.055)', edge: 'rgba(0,30,0,0.22)',
      railTop: '#c48d55', railSide: '#7a4a24', railLine: '#4a2c14', blockTop: '#b98552', blockSide: '#6e4020',
      postTop: '#a9743f', postSide: '#5d3a1c', sand: '#ecd49a', sandDot: '#c9ad6a', water: '#2b8fd6', water2: '#1d6fb0', ice: '#cdeffd',
      slope: 'rgba(255,255,255,0.16)', slopeDark: 'rgba(0,40,0,0.20)', tee: '#3f9a35', flag: '#ef4444', light: 'rgba(255,250,220,0.10)', shadow: 'rgba(10,30,5,0.35)', glow: null,
    },
    beach: {
      ground: '#e2c78c', ground2: '#ead39e', fair: '#3dbf8f', stripe: 'rgba(255,255,255,0.06)', edge: 'rgba(0,40,30,0.22)',
      railTop: '#f1ede4', railSide: '#9c8f7a', railLine: '#6b604f', blockTop: '#e9dfcd', blockSide: '#8f806a',
      postTop: '#f4efe6', postSide: '#a89b84', sand: '#f6e2ab', sandDot: '#d8bd7a', water: '#1fb5cf', water2: '#0b7e9c', ice: '#d6f5ff',
      slope: 'rgba(255,255,255,0.18)', slopeDark: 'rgba(0,50,40,0.20)', tee: '#2ea57a', flag: '#f97316', light: 'rgba(255,248,220,0.12)', shadow: 'rgba(80,60,20,0.32)', glow: null,
    },
    castle: {
      ground: '#4f4a45', ground2: '#5c5650', fair: '#4f8a3c', stripe: 'rgba(255,255,255,0.045)', edge: 'rgba(0,0,0,0.28)',
      railTop: '#aaa49c', railSide: '#5b5650', railLine: '#3a3632', blockTop: '#9c958b', blockSide: '#4d4842',
      postTop: '#8d867c', postSide: '#45403b', sand: '#bba98a', sandDot: '#8f7f62', water: '#25507a', water2: '#173656', ice: '#d4e7f3',
      slope: 'rgba(255,255,255,0.14)', slopeDark: 'rgba(0,0,0,0.22)', tee: '#3e7330', flag: '#dc2626', light: 'rgba(255,220,170,0.08)', shadow: 'rgba(0,0,0,0.42)', glow: null,
    },
    neon: {
      ground: '#0a0718', ground2: '#120c2a', fair: '#1c1442', stripe: 'rgba(168,85,247,0.07)', edge: 'rgba(0,0,0,0.4)',
      railTop: '#22d3ee', railSide: '#0e5a6e', railLine: '#67e8f9', blockTop: '#e879f9', blockSide: '#6b1f78',
      postTop: '#f472b6', postSide: '#6b1d45', sand: '#3b2f63', sandDot: '#6d5bb0', water: '#02010a', water2: '#1b0f3d', ice: '#7dd3fc',
      slope: 'rgba(56,189,248,0.16)', slopeDark: 'rgba(0,0,0,0.3)', tee: '#2e1f66', flag: '#22d3ee', light: 'rgba(120,80,255,0.08)', shadow: 'rgba(0,0,0,0.55)', glow: true,
    },
  };
  MG.THEMES = THEMES;

  // ------------------------------------------------------------------ tuval yardımcıları
  function makeCanvas(w, h) {
    var c = (typeof document !== 'undefined' && document.createElement) ? document.createElement('canvas') : { width: w, height: h, getContext: function () { return null; } };
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function pathPoly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
  function pathLine(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); }
  function pathShape(ctx, s) { if (s.circle) { ctx.beginPath(); ctx.arc(s.circle[0], s.circle[1], s.circle[2], 0, TAU); } else pathPoly(ctx, s.poly); }
  function shift(pts, dx, dy) { return pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
  function shade(hex, amt) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
    var n = parseInt(m[1], 16); var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt))); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  MG.shade = shade;

  /** Küçük gürültü dokusu (tekrarlanan desen için). */
  var texCache = {};
  function noiseTex(key, size, base, dots, seed) {
    if (texCache[key]) return texCache[key];
    var c = makeCanvas(size, size); var x = c.getContext('2d'); if (!x) return null;
    var rnd = U.rng(seed);
    if (base) { x.fillStyle = base; x.fillRect(0, 0, size, size); }
    dots.forEach(function (d) {
      x.fillStyle = d.color;
      for (var i = 0; i < d.n; i++) { var s = d.size * (0.5 + rnd()); x.globalAlpha = d.alpha * (0.4 + rnd() * 0.6); x.fillRect(rnd() * size, rnd() * size, s, s * (d.stretch || 1)); }
    });
    x.globalAlpha = 1;
    texCache[key] = c;
    return c;
  }

  // ------------------------------------------------------------------ çizici
  function Renderer(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.w = 1; this.h = 1; this.dpr = 1; this.H = null; this.theme = THEMES.meadow; this.static = null; this.dirty = true;
    this.view = { s: 1, e: 0, f: 0, rot: false };
    this.inset = { top: 64, bottom: 24, left: 12, right: 12 };
    this.reduced = false;
    this.ripples = [];
  }

  Renderer.prototype.resize = function (cssW, cssH, dpr) {
    dpr = Math.min(dpr || 1, 2.5);
    this.dpr = dpr; this.w = Math.max(1, cssW); this.h = Math.max(1, cssH);
    this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
    this.dirty = true; this.fit();
  };

  Renderer.prototype.setHole = function (H) {
    this.H = H; this.theme = THEMES[H.def.theme] || THEMES.meadow; this.dirty = true; this.decor = null; this.fit();
  };

  /** Deliği ekrana sığdırır; ekran dikeyse 90 derece çevirir. */
  Renderer.prototype.fit = function () {
    if (!this.H) return;
    var b = this.H.bounds; var m = 34;
    var ww = b.x1 - b.x0 + m * 2, wh = b.y1 - b.y0 + m * 2;
    var aw = this.w - this.inset.left - this.inset.right, ah = this.h - this.inset.top - this.inset.bottom;
    var sN = Math.min(aw / ww, ah / wh), sR = Math.min(aw / wh, ah / ww);
    var rot = sR > sN * 1.15;
    var s = rot ? sR : sN;
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var scx = this.inset.left + aw / 2, scy = this.inset.top + ah / 2;
    if (!rot) this.view = { s: s, rot: false, e: scx - cx * s, f: scy - cy * s };
    else this.view = { s: s, rot: true, e: scx + cy * s, f: scy - cx * s };
    this.dirty = true;
  };

  Renderer.prototype.applyView = function (ctx) {
    var v = this.view; var d = this.dpr;
    if (!v.rot) ctx.setTransform(v.s * d, 0, 0, v.s * d, v.e * d, v.f * d);
    else ctx.setTransform(0, v.s * d, -v.s * d, 0, v.e * d, v.f * d);
  };
  Renderer.prototype.toScreen = function (x, y) {
    var v = this.view;
    return v.rot ? { x: v.e - y * v.s, y: v.f + x * v.s } : { x: v.e + x * v.s, y: v.f + y * v.s };
  };
  Renderer.prototype.toWorld = function (sx, sy) {
    var v = this.view;
    return v.rot ? { x: (sy - v.f) / v.s, y: (v.e - sx) / v.s } : { x: (sx - v.e) / v.s, y: (sy - v.f) / v.s };
  };
  /** Ekrandaki bir yön vektörünü dünyaya çevirir (sürükleme için). */
  Renderer.prototype.dirToWorld = function (dx, dy) { return this.view.rot ? { x: dy, y: -dx } : { x: dx, y: dy }; };

  // ------------------------------------------------------------------ durağan katman
  Renderer.prototype.buildStatic = function () {
    var H = this.H; var T = this.theme;
    var c = this.static && this.static.width === this.canvas.width && this.static.height === this.canvas.height ? this.static : makeCanvas(this.canvas.width, this.canvas.height);
    this.static = c;
    var ctx = c.getContext('2d'); if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    this.applyView(ctx);
    var tl = this.toWorld(0, 0), br = this.toWorld(this.w, this.h);
    var area = { x0: Math.min(tl.x, br.x) - 40, y0: Math.min(tl.y, br.y) - 40, x1: Math.max(tl.x, br.x) + 40, y1: Math.max(tl.y, br.y) + 40 };
    this.area = area;
    drawGround(ctx, T, H, area);
    if (!this.decor) this.decor = makeDecor(H, area);
    drawDecor(ctx, T, H, this.decor, false);
    drawRails(ctx, T, H);
    drawFairway(ctx, T, H);
    drawZones(ctx, T, H);
    drawTee(ctx, T, H);
    drawCupBase(ctx, T, H);
    drawPortalsStatic(ctx, T, H);
    drawWalls(ctx, T, H);
    drawPosts(ctx, T, H);
    drawDecor(ctx, T, H, this.decor, true);
    this.dirty = false;
  };

  function drawGround(ctx, T, H, a) {
    ctx.fillStyle = T.ground; ctx.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
    var theme = H.def.theme;
    var tex = theme === 'meadow' ? noiseTex('g-meadow', 96, null, [{ color: '#4c8f3f', n: 260, size: 2.2, alpha: 0.5, stretch: 2.2 }, { color: '#1f4d1c', n: 200, size: 2, alpha: 0.45, stretch: 2 }], 3)
      : theme === 'beach' ? noiseTex('g-beach', 96, null, [{ color: '#f3dea9', n: 260, size: 1.6, alpha: 0.6 }, { color: '#c4a76c', n: 220, size: 1.4, alpha: 0.5 }], 5)
      : theme === 'castle' ? null
      : noiseTex('g-neon', 128, null, [{ color: '#a78bfa', n: 40, size: 1.4, alpha: 0.6 }, { color: '#f0abfc', n: 18, size: 1.8, alpha: 0.5 }], 9);
    if (tex) { var pat = ctx.createPattern(tex, 'repeat'); if (pat) { ctx.fillStyle = pat; ctx.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0); } }
    if (theme === 'castle') {
      // arnavut kaldırımı
      var rnd = U.rng(77); var sz = 34;
      for (var y = Math.floor(a.y0 / sz) * sz; y < a.y1; y += sz) for (var x = Math.floor(a.x0 / sz) * sz + ((y / sz) % 2 ? sz / 2 : 0); x < a.x1; x += sz) {
        ctx.fillStyle = shade('#5c5650', (rnd() - 0.5) * 0.25);
        roundRect(ctx, x + 2, y + 2, sz - 4, sz - 4, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(ctx, x + 4, y + 3, sz - 10, 6, 3); ctx.fill();
      }
    }
    if (theme === 'neon') {
      ctx.strokeStyle = 'rgba(139,92,246,0.18)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = Math.floor(a.x0 / 60) * 60; gx < a.x1; gx += 60) { ctx.moveTo(gx, a.y0); ctx.lineTo(gx, a.y1); }
      for (var gy = Math.floor(a.y0 / 60) * 60; gy < a.y1; gy += 60) { ctx.moveTo(a.x0, gy); ctx.lineTo(a.x1, gy); }
      ctx.stroke();
    }
    if (theme === 'beach') {
      // deniz: alanın alt kenarı boyunca dalgalı kıyı
      var b = H.bounds; var sy = b.y1 + 70;
      if (sy < a.y1) {
        ctx.fillStyle = '#1ea7c4';
        ctx.beginPath(); ctx.moveTo(a.x0, sy);
        for (var sx = a.x0; sx <= a.x1 + 40; sx += 40) ctx.quadraticCurveTo(sx + 20, sy + 10 * Math.sin(sx * 0.03), sx + 40, sy);
        ctx.lineTo(a.x1, a.y1); ctx.lineTo(a.x0, a.y1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 4; ctx.stroke();
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  MG.roundRect = roundRect;

  /** Süslemeler: zemin çokgeninden uzak rastgele yerlere ağaç, palmiye, meşale, yıldız... */
  function makeDecor(H, a) {
    var rnd = U.rng(U.hash(H.id)); var out = []; var theme = H.def.theme;
    var near = function (x, y, pad) {
      if (U.inPoly(H.shape, x, y)) return true;
      var tmp = { x: 0, y: 0, t: 0 };
      for (var i = 0; i < H.shape.length; i++) { var p = H.shape[i], q = H.shape[(i + 1) % H.shape.length]; U.closest(x, y, p[0], p[1], q[0], q[1], tmp); if (U.dist(x, y, tmp.x, tmp.y) < pad) return true; }
      return false;
    };
    var kinds = theme === 'meadow' ? ['tree', 'tree', 'tree', 'bush', 'bush', 'flowers', 'flowers', 'rock']
      : theme === 'beach' ? ['palm', 'palm', 'shell', 'star', 'umbrella', 'rock', 'shell']
      : theme === 'castle' ? ['tower', 'torch', 'torch', 'barrel', 'rock', 'banner', 'bush']
      : ['orb', 'orb', 'pillar', 'star', 'star', 'star', 'ring'];
    var n = Math.round(((a.x1 - a.x0) * (a.y1 - a.y0)) / 9000);
    for (var i = 0; i < n * 3 && out.length < n; i++) {
      var x = a.x0 + rnd() * (a.x1 - a.x0), y = a.y0 + rnd() * (a.y1 - a.y0);
      var k = kinds[Math.floor(rnd() * kinds.length)];
      var size = k === 'tree' || k === 'palm' || k === 'tower' ? 30 + rnd() * 22 : 10 + rnd() * 12;
      if (near(x, y, size + 22)) continue;
      if (out.some(function (o) { return U.dist(o.x, o.y, x, y) < (o.size + size) * 0.8; })) continue;
      out.push({ k: k, x: x, y: y, size: size, r: rnd(), hue: rnd() });
    }
    out.sort(function (p, q) { return p.y - q.y; });
    return out;
  }

  function drawDecor(ctx, T, H, list, tall) {
    var tallKinds = { tree: 1, palm: 1, tower: 1, pillar: 1, umbrella: 1, banner: 1 };
    list.forEach(function (d) {
      if (Boolean(tallKinds[d.k]) !== tall) return;
      var x = d.x, y = d.y, s = d.size;
      ctx.save();
      switch (d.k) {
        case 'tree':
          ctx.fillStyle = 'rgba(0,25,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + s * 0.35, y + s * 0.45, s * 0.95, s * 0.7, 0.3, 0, TAU); ctx.fill();
          [[0, 0, 1, '#1f5f22'], [-0.35, -0.2, 0.62, '#2a7a2b'], [0.3, -0.28, 0.58, '#2f8a31'], [-0.05, -0.38, 0.5, '#3da13a'], [-0.2, -0.48, 0.25, '#62c25a']].forEach(function (c) {
            ctx.fillStyle = c[3]; ctx.beginPath(); ctx.arc(x + c[0] * s, y + c[1] * s, s * c[2] * 0.8, 0, TAU); ctx.fill();
          });
          break;
        case 'bush':
          ctx.fillStyle = 'rgba(0,25,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 5, s, s * 0.6, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#2d7d2f'; ctx.beginPath(); ctx.arc(x - s * 0.4, y, s * 0.6, 0, TAU); ctx.arc(x + s * 0.4, y, s * 0.6, 0, TAU); ctx.arc(x, y - s * 0.3, s * 0.65, 0, TAU); ctx.fill();
          ctx.fillStyle = '#48a447'; ctx.beginPath(); ctx.arc(x - s * 0.1, y - s * 0.45, s * 0.3, 0, TAU); ctx.fill();
          if (d.r > 0.5) { ctx.fillStyle = '#ef4444'; for (var b = 0; b < 4; b++) { ctx.beginPath(); ctx.arc(x + Math.cos(b * 1.7) * s * 0.5, y + Math.sin(b * 2.3) * s * 0.35 - s * 0.1, 1.8, 0, TAU); ctx.fill(); } }
          break;
        case 'flowers':
          var cols = ['#fde047', '#f472b6', '#ffffff', '#a78bfa', '#fb923c'];
          for (var f = 0; f < 7; f++) {
            var fx = x + Math.cos(f * 2.4 + d.r * 6) * s * (0.3 + (f % 3) * 0.3), fy = y + Math.sin(f * 2.4 + d.r * 6) * s * 0.6;
            ctx.fillStyle = cols[(f + Math.floor(d.hue * 5)) % cols.length]; ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, TAU); ctx.fill();
            ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(fx, fy, 0.9, 0, TAU); ctx.fill();
          }
          break;
        case 'rock':
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, s * 0.8, s * 0.5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = H.def.theme === 'beach' ? '#a8a29e' : '#78716c'; ctx.beginPath(); ctx.ellipse(x, y, s * 0.75, s * 0.5, d.r, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(x - s * 0.2, y - s * 0.15, s * 0.3, s * 0.18, d.r, 0, TAU); ctx.fill();
          break;
        case 'palm':
          ctx.fillStyle = 'rgba(90,60,10,0.3)'; ctx.beginPath(); ctx.ellipse(x + s * 0.5, y + s * 0.3, s * 1.1, s * 0.45, 0.4, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.5, x + s * 0.05, y - s * 0.9); ctx.stroke();
          var tx = x + s * 0.05, ty = y - s * 0.9;
          for (var l = 0; l < 7; l++) {
            var ang = (l / 7) * TAU + d.r;
            ctx.fillStyle = l % 2 ? '#15803d' : '#22a04b';
            ctx.beginPath(); ctx.moveTo(tx, ty);
            ctx.quadraticCurveTo(tx + Math.cos(ang - 0.3) * s * 0.7, ty + Math.sin(ang - 0.3) * s * 0.5, tx + Math.cos(ang) * s, ty + Math.sin(ang) * s * 0.7);
            ctx.quadraticCurveTo(tx + Math.cos(ang + 0.3) * s * 0.5, ty + Math.sin(ang + 0.3) * s * 0.4, tx, ty); ctx.fill();
          }
          ctx.fillStyle = '#7c4a1d'; ctx.beginPath(); ctx.arc(tx, ty + 2, 3.5, 0, TAU); ctx.arc(tx + 4, ty + 3, 3.2, 0, TAU); ctx.fill();
          break;
        case 'shell':
          ctx.fillStyle = d.hue > 0.5 ? '#fbcfe8' : '#fde68a'; ctx.beginPath(); ctx.moveTo(x, y + s * 0.4);
          for (var k = 0; k <= 6; k++) { var aa = Math.PI + (k / 6) * Math.PI; ctx.lineTo(x + Math.cos(aa) * s * 0.6, y + Math.sin(aa) * s * 0.6); }
          ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(120,80,40,0.4)'; ctx.lineWidth = 0.8;
          for (var r2 = 0; r2 < 5; r2++) { var ab = Math.PI + ((r2 + 0.5) / 5) * Math.PI; ctx.beginPath(); ctx.moveTo(x, y + s * 0.4); ctx.lineTo(x + Math.cos(ab) * s * 0.55, y + Math.sin(ab) * s * 0.55); ctx.stroke(); }
          break;
        case 'star':
          if (H.def.theme === 'neon') {
            ctx.fillStyle = d.hue > 0.5 ? '#f0abfc' : '#a5f3fc'; ctx.globalAlpha = 0.5 + d.r * 0.5;
            ctx.beginPath(); ctx.arc(x, y, 1 + d.r * 1.6, 0, TAU); ctx.fill();
            ctx.globalAlpha = 0.15; ctx.beginPath(); ctx.arc(x, y, 5 + d.r * 4, 0, TAU); ctx.fill();
          } else {
            ctx.fillStyle = '#fb923c'; ctx.beginPath();
            for (var st = 0; st < 10; st++) { var rr = st % 2 ? s * 0.25 : s * 0.6; var as = d.r * 3 + (st / 10) * TAU; ctx.lineTo(x + Math.cos(as) * rr, y + Math.sin(as) * rr); }
            ctx.closePath(); ctx.fill();
          }
          break;
        case 'umbrella':
          ctx.fillStyle = 'rgba(90,60,10,0.25)'; ctx.beginPath(); ctx.ellipse(x + s * 0.4, y + s * 0.35, s * 0.9, s * 0.55, 0, 0, TAU); ctx.fill();
          for (var u = 0; u < 8; u++) {
            ctx.fillStyle = u % 2 ? '#ffffff' : (d.hue > 0.5 ? '#ef4444' : '#3b82f6');
            ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, s * 0.8, (u / 8) * TAU, ((u + 1) / 8) * TAU); ctx.closePath(); ctx.fill();
          }
          ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, TAU); ctx.fill();
          break;
        case 'tower':
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(x + s * 0.35, y + s * 0.3, s * 0.9, s * 0.75, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#6b655e'; ctx.beginPath(); ctx.arc(x, y, s * 0.75, 0, TAU); ctx.fill();
          ctx.fillStyle = '#8c857b'; ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, TAU); ctx.fill();
          for (var m = 0; m < 10; m++) { var am = (m / 10) * TAU; ctx.fillStyle = m % 2 ? '#a19a8f' : '#6b655e'; ctx.fillRect(x + Math.cos(am) * s * 0.66 - 3.5, y + Math.sin(am) * s * 0.66 - 3.5, 7, 7); }
          ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.moveTo(x, y - s * 0.5); ctx.lineTo(x + s * 0.35, y + s * 0.2); ctx.lineTo(x - s * 0.35, y + s * 0.2); ctx.closePath(); ctx.fill();
          break;
        case 'torch':
          ctx.fillStyle = 'rgba(255,160,40,0.18)'; ctx.beginPath(); ctx.arc(x, y - 4, s * 1.6, 0, TAU); ctx.fill();
          ctx.fillStyle = '#3f2a14'; ctx.fillRect(x - 2, y - 4, 4, 12);
          ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.ellipse(x, y - 7, 4, 6, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.ellipse(x, y - 6, 2, 3.5, 0, 0, TAU); ctx.fill();
          break;
        case 'barrel':
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, s * 0.6, s * 0.45, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#7c4a1d'; ctx.beginPath(); ctx.arc(x, y, s * 0.55, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#3f2a14'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, s * 0.4, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, s * 0.18, 0, TAU); ctx.stroke();
          break;
        case 'banner':
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 4, y - s * 0.2, s * 0.5, s * 1.1);
          ctx.fillStyle = d.hue > 0.5 ? '#991b1b' : '#1e3a8a'; ctx.beginPath(); ctx.moveTo(x - s * 0.25, y - s * 0.6); ctx.lineTo(x + s * 0.25, y - s * 0.6); ctx.lineTo(x + s * 0.25, y + s * 0.4); ctx.lineTo(x, y + s * 0.25); ctx.lineTo(x - s * 0.25, y + s * 0.4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(x, y - s * 0.15, s * 0.11, 0, TAU); ctx.fill();
          break;
        case 'orb':
          ctx.fillStyle = d.hue > 0.5 ? 'rgba(232,121,249,0.12)' : 'rgba(34,211,238,0.12)'; ctx.beginPath(); ctx.arc(x, y, s * 1.4, 0, TAU); ctx.fill();
          ctx.fillStyle = d.hue > 0.5 ? '#e879f9' : '#22d3ee'; ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); ctx.fill();
          break;
        case 'pillar':
          ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(x + 6, y + 6, s * 0.55, s * 0.4, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#1e1b4b'; ctx.beginPath(); ctx.arc(x, y, s * 0.45, 0, TAU); ctx.fill();
          ctx.strokeStyle = d.hue > 0.5 ? '#f0abfc' : '#67e8f9'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, s * 0.45, 0, TAU); ctx.stroke();
          ctx.globalAlpha = 0.3; ctx.lineWidth = 7; ctx.stroke();
          break;
        case 'ring':
          ctx.strokeStyle = 'rgba(167,139,250,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.stroke();
          break;
      }
      ctx.restore();
    });
  }

  function drawRails(ctx, T, H) {
    var sh = H.shape;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // gölge
    ctx.strokeStyle = T.shadow; ctx.lineWidth = 26; pathPoly(ctx, shift(sh, 7, 9)); ctx.stroke();
    // yan yüz
    ctx.strokeStyle = T.railSide; ctx.lineWidth = 24; pathPoly(ctx, shift(sh, 0, 4)); ctx.stroke();
    // üst yüz
    ctx.strokeStyle = T.railTop; ctx.lineWidth = 20; pathPoly(ctx, sh); ctx.stroke();
    if (T.glow) { ctx.globalAlpha = 0.25; ctx.lineWidth = 30; ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.strokeStyle = T.railLine; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6;
    pathPoly(ctx, shift(sh, 0, -1)); ctx.stroke();
    ctx.restore();
  }

  function drawFairway(ctx, T, H) {
    var sh = H.shape; var b = H.bounds; var theme = H.def.theme;
    ctx.save();
    pathPoly(ctx, sh); ctx.fillStyle = T.fair; ctx.fill();
    ctx.clip();
    // biçilmiş çim şeritleri
    ctx.fillStyle = T.stripe;
    for (var x = b.x0 - 600; x < b.x1 + 200; x += 70) {
      ctx.beginPath(); ctx.moveTo(x, b.y0 - 20); ctx.lineTo(x + 35, b.y0 - 20); ctx.lineTo(x + 35 + 300, b.y1 + 20); ctx.lineTo(x + 300, b.y1 + 20); ctx.closePath(); ctx.fill();
    }
    var tex = theme === 'neon' ? null : noiseTex('f-' + theme, 64, null, [{ color: '#ffffff', n: 120, size: 1.2, alpha: 0.12, stretch: 1.8 }, { color: '#000000', n: 120, size: 1.2, alpha: 0.10, stretch: 1.8 }], 11);
    if (tex) { var pat = ctx.createPattern(tex, 'repeat'); if (pat) { ctx.fillStyle = pat; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); } }
    if (theme === 'neon') {
      ctx.strokeStyle = 'rgba(168,85,247,0.16)'; ctx.lineWidth = 1; ctx.beginPath();
      for (var gx = Math.floor(b.x0 / 40) * 40; gx < b.x1; gx += 40) { ctx.moveTo(gx, b.y0); ctx.lineTo(gx, b.y1); }
      for (var gy = Math.floor(b.y0 / 40) * 40; gy < b.y1; gy += 40) { ctx.moveTo(b.x0, gy); ctx.lineTo(b.x1, gy); }
      ctx.stroke();
    }
    // ışık: sol üstten
    var g = ctx.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
    g.addColorStop(0, T.light); g.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = g; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    // kenarlarda iç gölge
    ctx.strokeStyle = T.edge; ctx.lineWidth = 14; pathPoly(ctx, shift(sh, -3, -4)); ctx.stroke();
    ctx.restore();
  }

  function drawZones(ctx, T, H) {
    H.zones.forEach(function (z) {
      ctx.save();
      if (z.type === 'sand') {
        pathShape(ctx, z.shape); ctx.fillStyle = shade(T.sand, -0.2); ctx.fill();
        ctx.save(); ctx.translate(-1.5, -2); pathShape(ctx, z.shape); ctx.fillStyle = T.sand; ctx.fill(); ctx.restore();
        pathShape(ctx, z.shape); ctx.clip();
        var tex = noiseTex('sand-' + H.def.theme, 48, null, [{ color: T.sandDot, n: 160, size: 1.3, alpha: 0.7 }, { color: '#ffffff', n: 60, size: 1.1, alpha: 0.5 }], 21);
        if (tex) { var pat = ctx.createPattern(tex, 'repeat'); if (pat) { ctx.fillStyle = pat; ctx.fillRect(-2000, -2000, 5000, 5000); } }
        // tırmık izleri
        ctx.strokeStyle = 'rgba(120,90,40,0.16)'; ctx.lineWidth = 1.2;
        var bb = z.shape.circle ? { x0: z.shape.circle[0] - z.shape.circle[2], y0: z.shape.circle[1] - z.shape.circle[2], x1: z.shape.circle[0] + z.shape.circle[2], y1: z.shape.circle[1] + z.shape.circle[2] } : z.shape.bb;
        for (var yy = bb.y0 + 6; yy < bb.y1; yy += 9) { ctx.beginPath(); for (var xx = bb.x0; xx <= bb.x1; xx += 12) ctx.lineTo(xx, yy + Math.sin(xx * 0.08 + yy) * 2); ctx.stroke(); }
      } else if (z.type === 'ice') {
        pathShape(ctx, z.shape); ctx.fillStyle = T.ice; ctx.globalAlpha = H.def.theme === 'neon' ? 0.28 : 0.85; ctx.fill(); ctx.globalAlpha = 1;
        pathShape(ctx, z.shape); ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
        var b2 = z.shape.bb || { x0: 0, y0: 0, x1: 1000, y1: 700 };
        for (var s = 0; s < 14; s++) { var sx = b2.x0 + ((s * 97) % (b2.x1 - b2.x0 + 1)); ctx.beginPath(); ctx.moveTo(sx, b2.y0); ctx.lineTo(sx + 120, b2.y1); ctx.globalAlpha = 0.15 + (s % 3) * 0.1; ctx.stroke(); }
        ctx.globalAlpha = 0.5; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8;
        var rnd = U.rng(31);
        for (var c = 0; c < 9; c++) { var cx = b2.x0 + rnd() * (b2.x1 - b2.x0), cy = b2.y0 + rnd() * (b2.y1 - b2.y0); ctx.beginPath(); ctx.moveTo(cx, cy); for (var k = 0; k < 4; k++) { cx += (rnd() - 0.5) * 40; cy += (rnd() - 0.5) * 40; ctx.lineTo(cx, cy); } ctx.stroke(); }
      } else if (z.type === 'slope') {
        var len = Math.sqrt(z.ax * z.ax + z.ay * z.ay) || 1; var dx = z.ax / len, dy = z.ay / len;
        var bb2 = z.shape.bb;
        pathShape(ctx, z.shape); ctx.clip();
        var cx2 = (bb2.x0 + bb2.x1) / 2, cy2 = (bb2.y0 + bb2.y1) / 2; var ext = Math.max(bb2.x1 - bb2.x0, bb2.y1 - bb2.y0) / 2;
        var g = ctx.createLinearGradient(cx2 - dx * ext, cy2 - dy * ext, cx2 + dx * ext, cy2 + dy * ext);
        g.addColorStop(0, T.slope); g.addColorStop(1, T.slopeDark);
        ctx.fillStyle = g; ctx.fillRect(bb2.x0 - 2, bb2.y0 - 2, bb2.x1 - bb2.x0 + 4, bb2.y1 - bb2.y0 + 4);
        // eş yükselti çizgileri
        ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.2;
        for (var o = -ext; o <= ext; o += 16) { ctx.beginPath(); ctx.moveTo(cx2 + dx * o - dy * 600, cy2 + dy * o + dx * 600); ctx.lineTo(cx2 + dx * o + dy * 600, cy2 + dy * o - dx * 600); ctx.stroke(); }
      } else if (z.type === 'boost') {
        pathShape(ctx, z.shape); ctx.fillStyle = 'rgba(250,204,21,0.16)'; ctx.fill();
        ctx.strokeStyle = 'rgba(250,204,21,0.65)'; ctx.lineWidth = 2; ctx.setLineDash && ctx.setLineDash([6, 4]); pathShape(ctx, z.shape); ctx.stroke();
      } else if (z.type === 'water') {
        // kıyı: suyun etrafında hafif koyu bant (asıl su her karede çizilir)
        ctx.lineJoin = 'round';
        ctx.strokeStyle = H.def.theme === 'neon' ? 'rgba(168,85,247,0.6)' : 'rgba(0,0,0,0.18)'; ctx.lineWidth = 6; pathShape(ctx, z.shape); ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawTee(ctx, T, H) {
    var x = H.tee.x, y = H.tee.y;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; roundRect(ctx, x - 17, y - 13, 36, 30, 6); ctx.fill();
    ctx.fillStyle = T.tee; roundRect(ctx, x - 18, y - 15, 36, 30, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(x - 12, y, 1.8, 0, TAU); ctx.arc(x + 12, y, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawCupBase(ctx, T, H) {
    var x = H.cup.x, y = H.cup.y, r = P.CUP_R;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(x, y, r + 26, 0, TAU); ctx.fill();
    ctx.fillStyle = H.def.theme === 'neon' ? '#e2e8f0' : '#f8fafc'; ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, TAU); ctx.fill();
    var g = ctx.createRadialGradient(x + 2, y + 3, 1, x, y, r);
    g.addColorStop(0, '#020617'); g.addColorStop(0.7, '#0b1220'); g.addColorStop(1, '#334155');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawPortalsStatic(ctx, T, H) {
    H.portals.forEach(function (p) {
      if (p.kind !== 'tunnel') return;
      ctx.save();
      // yer altı yolu
      ctx.setLineDash && ctx.setLineDash([3, 7]);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(p.a.x, p.a.y); ctx.lineTo(p.b.x, p.b.y); ctx.stroke();
      ctx.setLineDash && ctx.setLineDash([]);
      [p.a, p.b].forEach(function (q, i) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(q.x + 4, q.y + 5, p.r + 8, p.r + 6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = H.def.theme === 'castle' ? '#6b655e' : '#7c5a3a'; ctx.beginPath(); ctx.arc(q.x, q.y, p.r + 7, 0, TAU); ctx.fill();
        ctx.fillStyle = shade(H.def.theme === 'castle' ? '#8c857b' : '#a07650', 0.1); ctx.beginPath(); ctx.arc(q.x - 1, q.y - 1.5, p.r + 5, 0, TAU); ctx.fill();
        var g = ctx.createRadialGradient(q.x, q.y, 1, q.x, q.y, p.r);
        g.addColorStop(0, '#000000'); g.addColorStop(1, '#1c1917');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, p.r, 0, TAU); ctx.fill();
        if (i === 1 && p.out != null) {
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          var ax = q.x + Math.cos(p.out) * (p.r + 16), ay = q.y + Math.sin(p.out) * (p.r + 16);
          ctx.beginPath(); ctx.moveTo(ax + Math.cos(p.out) * 7, ay + Math.sin(p.out) * 7); ctx.lineTo(ax + Math.cos(p.out + 2.4) * 6, ay + Math.sin(p.out + 2.4) * 6); ctx.lineTo(ax + Math.cos(p.out - 2.4) * 6, ay + Math.sin(p.out - 2.4) * 6); ctx.closePath(); ctx.fill();
        }
      });
      ctx.restore();
    });
  }

  function wallColors(T, kind) {
    if (kind === 'tower') return { top: T.postTop, side: T.postSide };
    return { top: T.blockTop, side: T.blockSide };
  }

  function drawWalls(ctx, T, H) {
    var walls = H.def.walls || [];
    var polys = walls.map(function (w) { return { poly: w.poly || (w.rect ? U.rect(w.rect[0], w.rect[1], w.rect[2], w.rect[3]) : U.circlePoly(w.circle[0], w.circle[1], w.circle[2], 28)), open: w.open, kind: w.kind || 'block' }; });
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    polys.forEach(function (w) {
      ctx.fillStyle = T.shadow; ctx.strokeStyle = T.shadow;
      if (w.open) { ctx.lineWidth = 12; pathLine(ctx, shift(w.poly, 7, 9)); ctx.stroke(); } else { pathPoly(ctx, shift(w.poly, 7, 9)); ctx.fill(); }
    });
    polys.forEach(function (w) {
      var c = wallColors(T, w.kind);
      if (w.open) {
        ctx.strokeStyle = c.side; ctx.lineWidth = 11; pathLine(ctx, shift(w.poly, 0, 4)); ctx.stroke();
        ctx.strokeStyle = c.top; ctx.lineWidth = 9; pathLine(ctx, w.poly); ctx.stroke();
        if (T.glow) { ctx.globalAlpha = 0.3; ctx.lineWidth = 18; ctx.stroke(); ctx.globalAlpha = 1; }
        return;
      }
      ctx.fillStyle = c.side; pathPoly(ctx, shift(w.poly, 0, 5)); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = c.side; pathPoly(ctx, shift(w.poly, 0, 5)); ctx.stroke();
      ctx.fillStyle = c.top; pathPoly(ctx, w.poly); ctx.fill();
      if (T.glow) { ctx.globalAlpha = 0.5; ctx.strokeStyle = c.top; ctx.lineWidth = 6; ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = shade('#1c1442', 0.05); var bb = U.polyBounds(w.poly); if (bb.x1 - bb.x0 > 14 && bb.y1 - bb.y0 > 14) { pathPoly(ctx, w.poly.map(function (p) { return [p[0] + (p[0] < (bb.x0 + bb.x1) / 2 ? 4 : -4), p[1] + (p[1] < (bb.y0 + bb.y1) / 2 ? 4 : -4)]; })); ctx.fill(); } }
      else {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; pathPoly(ctx, shift(w.poly, 0.5, 0.5)); ctx.stroke();
        if (H.def.theme === 'castle' && w.kind !== 'tower') {
          // taş örgü
          var b = U.polyBounds(w.poly); ctx.save(); pathPoly(ctx, w.poly); ctx.clip();
          ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
          for (var y = b.y0; y < b.y1; y += 12) { ctx.beginPath(); ctx.moveTo(b.x0, y); ctx.lineTo(b.x1, y); ctx.stroke(); for (var x = b.x0 + ((y - b.y0) / 12 % 2 ? 9 : 0); x < b.x1; x += 18) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke(); } }
          ctx.restore();
        } else if (H.def.theme === 'meadow' || H.def.theme === 'beach') {
          var b2 = U.polyBounds(w.poly); ctx.save(); pathPoly(ctx, w.poly); ctx.clip();
          ctx.strokeStyle = 'rgba(80,40,10,0.18)'; ctx.lineWidth = 1;
          var horiz = (b2.x1 - b2.x0) >= (b2.y1 - b2.y0);
          for (var k = 0; k < 40; k++) { ctx.beginPath(); if (horiz) { var yy = b2.y0 + ((k * 5.3) % (b2.y1 - b2.y0 + 1)); ctx.moveTo(b2.x0, yy); ctx.lineTo(b2.x1, yy + 1); } else { var xx = b2.x0 + ((k * 5.3) % (b2.x1 - b2.x0 + 1)); ctx.moveTo(xx, b2.y0); ctx.lineTo(xx + 1, b2.y1); } ctx.stroke(); }
          ctx.restore();
        }
      }
    });
    ctx.restore();
  }

  function drawPosts(ctx, T, H) {
    H.posts.forEach(function (p) {
      ctx.save();
      ctx.fillStyle = T.shadow; ctx.beginPath(); ctx.ellipse(p.x + 6, p.y + 8, p.r + 1, p.r * 0.9, 0, 0, TAU); ctx.fill();
      if (p.kind === 'bumper') {
        ctx.fillStyle = '#7f1d55'; ctx.beginPath(); ctx.arc(p.x, p.y + 4, p.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fbcfe8'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.55, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x - p.r * 0.2, p.y - p.r * 0.25, p.r * 0.18, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = T.postSide; ctx.beginPath(); ctx.arc(p.x, p.y + 4, p.r, 0, TAU); ctx.fill();
        ctx.fillStyle = T.postTop; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
        for (var r = p.r * 0.3; r < p.r; r += 3.5) { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.3, 0, TAU); ctx.fill();
      }
      ctx.restore();
    });
  }

  // ------------------------------------------------------------------ her kare
  /**
   * frame: { t: delik saati, now: gerçek zaman (sn), balls: [{x,y,ball,alpha,label,active,hidden,spin,sunk}],
   *          aim: {x,y,angle,power,path}|null, flag: 0..1 (yükselme), parts: Particles, trail: [[x,y],..] }
   */
  Renderer.prototype.draw = function (fr) {
    var ctx = this.ctx; if (!ctx || !this.H) return;
    if (this.dirty || !this.static) this.buildStatic();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.static) ctx.drawImage(this.static, 0, 0);
    this.applyView(ctx);
    var T = this.theme, H = this.H; var now = fr.now || 0;
    drawWater(ctx, T, H, now, this.reduced);
    drawBridges(ctx, T, H);
    drawBoost(ctx, T, H, now);
    drawPortals(ctx, T, H, now);
    drawMovers(ctx, T, H, fr.t || 0, false);
    if (fr.trail && fr.trail.length > 1) drawTrail(ctx, fr.trail, fr.trailColor);
    if (fr.aim) drawAim(ctx, fr.aim, this.view.s);
    var balls = fr.balls || [];
    balls.forEach(function (b) { if (!b.hidden) drawBallShadow(ctx, b); });
    drawFlag(ctx, T, H, now, fr.flag || 0, this.view);
    balls.forEach(function (b) { if (!b.hidden && !b.active) drawBall(ctx, b, now); });
    balls.forEach(function (b) { if (!b.hidden && b.active) drawBall(ctx, b, now); });
    drawMovers(ctx, T, H, fr.t || 0, true);
    if (fr.parts) fr.parts.draw(ctx);
    // isim etiketleri ekran düzleminde
    var self = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    var act = balls.filter(function (b) { return b.active && !b.hidden; })[0];
    balls.forEach(function (b) {
      if (b.hidden || !b.label) return;
      var s = self.toScreen(b.x, b.y);
      // Sırası gelenin etiketinin üstüne başka ad binmesin
      if (act && b !== act) { var sa = self.toScreen(act.x, act.y); if (Math.abs(sa.x - s.x) < 90 && Math.abs(sa.y - s.y) < 22) return; }
      // Düz ad etiketi: sırası gelen beyaz, diğerleri koyu
      ctx.font = '600 13px Geist, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var w = ctx.measureText(b.label).width + 14;
      ctx.globalAlpha = b.alpha == null ? 1 : Math.max(0.75, b.alpha);
      ctx.fillStyle = b.active ? '#ffffff' : 'rgba(11,11,13,0.78)'; roundRect(ctx, s.x - w / 2, s.y - 36, w, 20, 3); ctx.fill();
      ctx.fillStyle = b.active ? '#0b0b0d' : '#ffffff'; ctx.fillText(b.label, s.x, s.y - 25.5);
      ctx.globalAlpha = 1;
    });
  };

  function drawWater(ctx, T, H, now, reduced) {
    var neon = H.def.theme === 'neon';
    H.zones.forEach(function (z, zi) {
      if (z.type !== 'water') return;
      ctx.save();
      pathShape(ctx, z.shape); ctx.clip();
      var bb = z.shape.bb || { x0: z.shape.circle[0] - z.shape.circle[2], y0: z.shape.circle[1] - z.shape.circle[2], x1: z.shape.circle[0] + z.shape.circle[2], y1: z.shape.circle[1] + z.shape.circle[2] };
      var g = neon ? ctx.createRadialGradient((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, 2, (bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 2)
        : ctx.createLinearGradient(bb.x0, bb.y0, bb.x1, bb.y1);
      g.addColorStop(0, T.water); g.addColorStop(1, T.water2);
      ctx.fillStyle = g; ctx.fillRect(bb.x0 - 2, bb.y0 - 2, bb.x1 - bb.x0 + 4, bb.y1 - bb.y0 + 4);
      var tt = reduced ? 0 : now;
      if (neon) {
        // girdap
        var cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2; var R = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 2;
        ctx.strokeStyle = 'rgba(192,132,252,0.35)'; ctx.lineWidth = 1.4;
        for (var s = 0; s < 4; s++) { ctx.beginPath(); for (var k = 0; k <= 40; k++) { var a = tt * 0.8 + s * (TAU / 4) + k * 0.16; var r = (k / 40) * R; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (var st = 0; st < 12; st++) { var sa = st * 2.4 + tt * 0.3, sr = ((st * 37) % 100) / 100 * R; ctx.fillRect(cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr, 1.2, 1.2); }
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.6;
        for (var y = bb.y0 + 8; y < bb.y1; y += 16) {
          ctx.beginPath();
          for (var x = bb.x0 - 10; x <= bb.x1 + 10; x += 10) ctx.lineTo(x, y + Math.sin(x * 0.05 + tt * 1.8 + y * 0.3 + zi) * 2.2);
          ctx.stroke();
        }
        // ışık parıltıları
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (var p = 0; p < 10; p++) {
          var px = bb.x0 + (((p * 71 + zi * 13) % 100) / 100) * (bb.x1 - bb.x0), py = bb.y0 + (((p * 37 + zi * 29) % 100) / 100) * (bb.y1 - bb.y0);
          var al = 0.5 + 0.5 * Math.sin(tt * 2 + p * 1.3); ctx.globalAlpha = al * 0.6;
          ctx.beginPath(); ctx.ellipse(px, py, 4, 1.4, 0, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // kıyı köpüğü
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3 + Math.sin(tt * 1.5) * 0.8; pathShape(ctx, z.shape); ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawBridges(ctx, T, H) {
    H.bridges.forEach(function (b) {
      var r = b.rect; var horiz = b.axis === 'x';
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(r[0] + 6, r[1] + 8, r[2], r[3]);
      var wood = H.def.theme === 'castle' ? '#7c5a3a' : H.def.theme === 'neon' ? '#312e81' : '#b07a45';
      ctx.fillStyle = shade(wood, -0.3); ctx.fillRect(r[0], r[1] + 3, r[2], r[3]);
      ctx.fillStyle = wood; ctx.fillRect(r[0], r[1], r[2], r[3]);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
      if (horiz) for (var x = r[0] + 9; x < r[0] + r[2]; x += 9) { ctx.beginPath(); ctx.moveTo(x, r[1]); ctx.lineTo(x, r[1] + r[3]); ctx.stroke(); }
      else for (var y = r[1] + 9; y < r[1] + r[3]; y += 9) { ctx.beginPath(); ctx.moveTo(r[0], y); ctx.lineTo(r[0] + r[2], y); ctx.stroke(); }
      // korkuluklar
      ctx.strokeStyle = H.def.theme === 'neon' ? '#22d3ee' : shade(wood, -0.45); ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath();
      if (horiz) { ctx.moveTo(r[0], r[1]); ctx.lineTo(r[0] + r[2], r[1]); ctx.moveTo(r[0], r[1] + r[3]); ctx.lineTo(r[0] + r[2], r[1] + r[3]); }
      else { ctx.moveTo(r[0], r[1]); ctx.lineTo(r[0], r[1] + r[3]); ctx.moveTo(r[0] + r[2], r[1]); ctx.lineTo(r[0] + r[2], r[1] + r[3]); }
      ctx.stroke();
      ctx.fillStyle = shade(wood, -0.5);
      var n = Math.max(2, Math.round((horiz ? r[2] : r[3]) / 45));
      for (var i = 0; i <= n; i++) {
        var f = i / n;
        if (horiz) { ctx.beginPath(); ctx.arc(r[0] + r[2] * f, r[1], 3.6, 0, TAU); ctx.arc(r[0] + r[2] * f, r[1] + r[3], 3.6, 0, TAU); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(r[0], r[1] + r[3] * f, 3.6, 0, TAU); ctx.arc(r[0] + r[2], r[1] + r[3] * f, 3.6, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    });
  }

  function drawBoost(ctx, T, H, now) {
    H.zones.forEach(function (z) {
      if (z.type !== 'boost') return;
      var len = Math.sqrt(z.ax * z.ax + z.ay * z.ay) || 1; var dx = z.ax / len, dy = z.ay / len;
      var bb = z.shape.bb;
      ctx.save(); pathShape(ctx, z.shape); ctx.clip();
      var cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2; var span = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
      for (var i = 0; i < 4; i++) {
        var o = (((now * 60 + i * (span / 4)) % span) - span / 2);
        var px = cx + dx * o, py = cy + dy * o;
        ctx.globalAlpha = 0.35 + 0.55 * (1 - Math.abs(o) / (span / 2));
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(px - dx * 8 - dy * 14, py - dy * 8 + dx * 14); ctx.lineTo(px + dx * 6, py + dy * 6); ctx.lineTo(px - dx * 8 + dy * 14, py - dy * 8 - dx * 14); ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawPortals(ctx, T, H, now) {
    H.portals.forEach(function (p) {
      if (p.kind === 'tunnel') return;
      [p.a, p.b].forEach(function (q, i) {
        ctx.save();
        var col = i === 0 ? '#22d3ee' : '#f472b6';
        ctx.globalAlpha = 0.18; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, p.r + 10 + Math.sin(now * 3) * 2, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        var g = ctx.createRadialGradient(q.x, q.y, 1, q.x, q.y, p.r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, 'rgba(15,10,40,0.9)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, p.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2.2;
        for (var k = 0; k < 3; k++) { var a0 = now * (i ? -2.2 : 2.2) + (k * TAU) / 3; ctx.beginPath(); ctx.arc(q.x, q.y, p.r + 3, a0, a0 + 1.3); ctx.stroke(); }
        ctx.restore();
      });
    });
  }

  function drawMovers(ctx, T, H, t, top) {
    MG.updateMovers(H, t);
    H.movers.forEach(function (mv) {
      var m = mv.def;
      ctx.save();
      if (mv.type === 'spinner' && !top) {
        var theme = H.def.theme;
        mv.segs.forEach(function (sg) {
          ctx.lineCap = 'round';
          ctx.strokeStyle = T.shadow; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(sg.ax + 7, sg.ay + 9); ctx.lineTo(sg.bx + 7, sg.by + 9); ctx.stroke();
          ctx.strokeStyle = theme === 'castle' ? '#475569' : theme === 'neon' ? '#9d174d' : '#6b3e1e'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sg.ax, sg.ay + 3); ctx.lineTo(sg.bx, sg.by + 3); ctx.stroke();
          ctx.strokeStyle = theme === 'castle' ? '#cbd5e1' : theme === 'neon' ? '#f472b6' : '#a86a35'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(sg.ax, sg.ay); ctx.lineTo(sg.bx, sg.by); ctx.stroke();
          if (theme === 'castle') { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sg.ax, sg.ay - 1.5); ctx.lineTo(sg.bx, sg.by - 1.5); ctx.stroke(); }
          if (T.glow) { ctx.globalAlpha = 0.3; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(sg.ax, sg.ay); ctx.lineTo(sg.bx, sg.by); ctx.stroke(); ctx.globalAlpha = 1; }
        });
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(m.x, m.y, 9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(m.x - 1, m.y - 1, 5, 0, TAU); ctx.fill();
      } else if (mv.type === 'slider' && !top) {
        var off = mv.off || { x: 0, y: 0 }; var r = m.rect; var x = r[0] + off.x, y = r[1] + off.y;
        ctx.fillStyle = T.shadow; ctx.fillRect(x + 6, y + 8, r[2], r[3]);
        drawSlider(ctx, H.def.theme, x, y, r[2], r[3], t);
      } else if (mv.type === 'windmill' && top) {
        drawWindmill(ctx, T, H, mv, t);
      }
      ctx.restore();
    });
  }

  function drawSlider(ctx, theme, x, y, w, h, t) {
    if (theme === 'beach') {
      // yengeç
      var cx = x + w / 2, cy = y + h / 2; var r = Math.min(w, h) / 2;
      ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, r + 2, r, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.ellipse(cx, cy, r + 2, r, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#b91c1c'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (var l = -1; l <= 1; l += 2) for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(cx + l * r * 0.6, cy - r * 0.4 + k * r * 0.45); ctx.lineTo(cx + l * (r + 6), cy - r * 0.5 + k * r * 0.5 + Math.sin(t * 9 + k) * 1.5); ctx.stroke(); }
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(cx - r * 0.7, cy - r - 2, 4, 0, TAU); ctx.arc(cx + r * 0.7, cy - r - 2, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx - 4, cy - r * 0.5, 2.6, 0, TAU); ctx.arc(cx + 4, cy - r * 0.5, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cx - 4, cy - r * 0.5, 1.2, 0, TAU); ctx.arc(cx + 4, cy - r * 0.5, 1.2, 0, TAU); ctx.fill();
    } else if (theme === 'castle') {
      // kale parmaklığı
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x, y + 3, w, h);
      ctx.fillStyle = '#4b5563'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 2;
      var horiz = w > h;
      for (var i = 4; i < (horiz ? w : h); i += 8) { ctx.beginPath(); if (horiz) { ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + h); } else { ctx.moveTo(x, y + i); ctx.lineTo(x + w, y + i); } ctx.stroke(); }
      ctx.fillStyle = '#d1d5db'; for (var j = 4; j < (horiz ? w : h); j += 8) { if (horiz) ctx.fillRect(x + j - 1.5, y + h - 3, 3, 3); else ctx.fillRect(x + w - 3, y + j - 1.5, 3, 3); }
    } else if (theme === 'neon') {
      ctx.fillStyle = 'rgba(248,113,113,0.25)'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
      ctx.fillStyle = '#f87171'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#fee2e2'; ctx.fillRect(x + w * 0.35, y + 2, w * 0.3, h - 4);
    } else {
      ctx.fillStyle = '#6e4020'; ctx.fillRect(x, y + 4, w, h);
      ctx.fillStyle = '#b98552'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  function drawWindmill(ctx, T, H, mv, t) {
    var m = mv.def; var g = mv.geom; var theme = H.def.theme;
    var x0 = m.x - g.w / 2, y0 = m.y - g.h / 2;
    var wall = theme === 'castle' ? '#8c857b' : '#f5efe3', wallSide = theme === 'castle' ? '#4d4842' : '#b9ab90', roof = theme === 'castle' ? '#334155' : '#b4432e';
    // gölge
    ctx.fillStyle = T.shadow; ctx.fillRect(x0 + 10, y0 + 12, g.w, g.h);
    // gövde
    ctx.fillStyle = wallSide; ctx.fillRect(x0, y0 + 6, g.w, g.h);
    ctx.fillStyle = wall; ctx.fillRect(x0, y0, g.w, g.h);
    // çatı: dört eğimli yüz
    var ix = g.w * 0.18, iy = g.h * 0.18;
    var faces = [
      [[x0, y0], [x0 + g.w, y0], [x0 + g.w - ix, y0 + iy], [x0 + ix, y0 + iy], shade(roof, 0.15)],
      [[x0 + g.w, y0], [x0 + g.w, y0 + g.h], [x0 + g.w - ix, y0 + g.h - iy], [x0 + g.w - ix, y0 + iy], shade(roof, -0.15)],
      [[x0, y0 + g.h], [x0 + g.w, y0 + g.h], [x0 + g.w - ix, y0 + g.h - iy], [x0 + ix, y0 + g.h - iy], shade(roof, -0.3)],
      [[x0, y0], [x0, y0 + g.h], [x0 + ix, y0 + g.h - iy], [x0 + ix, y0 + iy], shade(roof, 0)],
    ];
    faces.forEach(function (f) { ctx.fillStyle = f[4]; pathPoly(ctx, f.slice(0, 4)); ctx.fill(); });
    ctx.fillStyle = shade(roof, -0.05); ctx.fillRect(x0 + ix, y0 + iy, g.w - ix * 2, g.h - iy * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
    for (var k = 0; k < 6; k++) { var yy = y0 + iy + ((g.h - iy * 2) * k) / 6; ctx.beginPath(); ctx.moveTo(x0 + ix, yy); ctx.lineTo(x0 + g.w - ix, yy); ctx.stroke(); }
    // tünel ağzı (giriş yüzü)
    var f = m.face; var tw = g.tw;
    ctx.fillStyle = '#1c1917';
    if (f === 'W') ctx.fillRect(x0 - 3, m.y - tw / 2, 8, tw); else if (f === 'E') ctx.fillRect(x0 + g.w - 5, m.y - tw / 2, 8, tw);
    else if (f === 'S') ctx.fillRect(m.x - tw / 2, y0 + g.h - 5, tw, 8); else ctx.fillRect(m.x - tw / 2, y0 - 3, tw, 8);
    // kanatlar: giriş yüzünün önünde döner
    var hx = f === 'W' ? x0 - 4 : f === 'E' ? x0 + g.w + 4 : m.x, hy = f === 'S' ? y0 + g.h + 4 : f === 'N' ? y0 - 4 : m.y;
    var ang = MG.windmillAngle(m, t); var n = m.blades || 4; var L = Math.min(Math.max(g.w, g.h) * 0.46, 95);
    // kanat ekseni: giriş yüzüne dik düzlem; yukarıdan bakışta yüzey boyunca uzanır
    var ax = f === 'W' || f === 'E' ? 0 : 1, ay = f === 'W' || f === 'E' ? 1 : 0;
    var px = f === 'W' ? -1 : f === 'E' ? 1 : 0, py = f === 'S' ? 1 : f === 'N' ? -1 : 0;
    for (var b = 0; b < n; b++) {
      var a = ang + (b * TAU) / n;
      var along = Math.cos(a) * L, out = Math.max(0, Math.sin(a)) * L * 0.55 + 4;
      var tipx = hx + ax * along + px * out, tipy = hy + ay * along + py * out;
      ctx.fillStyle = T.shadow; ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(hx + 10, hy + 12); ctx.lineTo(tipx + 10 + ax * 5, tipy + 12 + ay * 5); ctx.lineTo(tipx + 10 - ax * 5, tipy + 12 - ay * 5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#5b3a1c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipx, tipy); ctx.stroke();
      // yelken ızgarası
      var sx = (tipx - hx), sy = (tipy - hy); var sl = Math.sqrt(sx * sx + sy * sy) || 1; var nx = -sy / sl * 11, ny = sx / sl * 11;
      ctx.fillStyle = theme === 'castle' ? 'rgba(203,213,225,0.85)' : 'rgba(255,250,240,0.92)';
      ctx.beginPath(); ctx.moveTo(hx + sx * 0.25, hy + sy * 0.25); ctx.lineTo(tipx, tipy); ctx.lineTo(tipx + nx, tipy + ny); ctx.lineTo(hx + sx * 0.25 + nx, hy + sy * 0.25 + ny); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(91,58,28,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
      for (var q = 1; q < 4; q++) { var fq = 0.25 + q * 0.1875; ctx.beginPath(); ctx.moveTo(hx + sx * fq, hy + sy * fq); ctx.lineTo(hx + sx * fq + nx, hy + sy * fq + ny); ctx.stroke(); }
    }
    ctx.fillStyle = '#3f2a14'; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, TAU); ctx.fill();
    // kapalıyken girişte kırmızı, açıkken yeşil küçük ışık
    ctx.fillStyle = mv.gate.active ? '#ef4444' : '#22c55e';
    ctx.beginPath(); ctx.arc(hx - ax * (tw / 2 + 8), hy - ay * (tw / 2 + 8), 3, 0, TAU); ctx.fill();
  }

  function drawFlag(ctx, T, H, now, lift, view) {
    var x = H.cup.x, y = H.cup.y; var h = 46; var up = lift * 18;
    ctx.save();
    ctx.globalAlpha = 1 - lift * 0.55;
    // direk gölgesi (ışık sol üstten)
    ctx.strokeStyle = T.shadow; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + h * 0.5, y + h * 0.35); ctx.stroke();
    ctx.fillStyle = T.shadow; ctx.beginPath(); ctx.moveTo(x + h * 0.5, y + h * 0.35); ctx.lineTo(x + h * 0.5 + 16, y + h * 0.35 + 3); ctx.lineTo(x + h * 0.38, y + h * 0.28 + 8); ctx.closePath(); ctx.fill();
    // direk: yukarı doğru (ekranda yukarı)
    var ux = view.rot ? -1 : 0, uy = view.rot ? 0 : -1; // dünyada "ekranın yukarısı"
    var topx = x + ux * (h + up), topy = y + uy * (h + up);
    var bx = x + ux * up, by = y + uy * up;
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(topx, topy); ctx.stroke();
    // dalgalanan bayrak
    var rx = view.rot ? 0 : 1, ry = view.rot ? -1 : 0; // ekranın sağı
    ctx.fillStyle = T.flag;
    var dx = -ux, dy = -uy; // ekranın aşağısı
    ctx.beginPath(); ctx.moveTo(topx, topy);
    for (var i = 0; i <= 6; i++) {
      var f = i / 6; var wv = Math.sin(now * 5 - f * 4) * 2.5 * f;
      ctx.lineTo(topx + rx * f * 22 + dx * wv, topy + ry * f * 22 + dy * wv);
    }
    for (var j = 6; j >= 0; j--) {
      var g2 = j / 6; var wv2 = Math.sin(now * 5 - g2 * 4) * 2.5 * g2;
      ctx.lineTo(topx + rx * g2 * 22 + dx * (14 + wv2 - g2 * 2), topy + ry * g2 * 22 + dy * (14 + wv2 - g2 * 2));
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(topx, topy, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawTrail(ctx, trail, color) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 1; i < trail.length; i++) {
      ctx.globalAlpha = (i / trail.length) * 0.35;
      ctx.strokeStyle = color || '#ffffff'; ctx.lineWidth = 2 + (i / trail.length) * 4;
      ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
    }
    ctx.restore();
  }

  function ballDef(id) { var B = MG.D.BALLS; for (var i = 0; i < B.length; i++) if (B[i].id === id) return B[i]; return B[0]; }
  MG.ballDef = ballDef;

  function drawBallShadow(ctx, b) {
    var r = P.R * (b.scale || 1);
    ctx.save(); ctx.globalAlpha = (b.alpha == null ? 1 : b.alpha) * 0.4;
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(b.x + 3.5, b.y + 4.5, r * 1.05, r * 0.8, 0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawBall(ctx, b, now) {
    var d = ballDef(b.ball); var r = P.R * (b.scale || 1);
    ctx.save(); ctx.globalAlpha = b.alpha == null ? 1 : b.alpha;
    if (d.glow || b.active) {
      ctx.fillStyle = d.glow ? 'rgba(240,171,252,0.35)' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(b.x, b.y, r + (b.active ? 5 + Math.sin(now * 4) * 1.5 : 6), 0, TAU); ctx.fill();
    }
    var g = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    var c = d.color;
    if (d.rainbow) { var hue = Math.round((now * 60) % 360); c = 'hsl(' + hue + ',90%,75%)'; }
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c); g.addColorStop(1, d.rim);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
    // dönen gamzeler
    var sp = b.spin || 0;
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (var i = 0; i < 3; i++) { var a = sp + i * 2.1; var o = Math.cos(sp * 0.7 + i) * r * 0.5; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * o, b.y + Math.sin(a) * o, 1, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(b.x - r * 0.35, b.y - r * 0.4, r * 0.25, 0, TAU); ctx.fill();
    if (d.shine) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 + 0.4 * Math.sin(now * 6)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x, b.y, r + 1.5, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }

  function drawAim(ctx, aim, scale) {
    var p = aim.power; var a = aim.angle;
    var col = p < 0.5 ? 'rgb(' + Math.round(80 + p * 2 * 170) + ',220,90)' : 'rgb(250,' + Math.round(220 - (p - 0.5) * 2 * 170) + ',60)';
    ctx.save();
    // güç halkası
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(aim.x, aim.y, 22, 0, TAU); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(aim.x, aim.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke();
    // yön oku
    var L = 26 + p * 70;
    var ex = aim.x + Math.cos(a) * L, ey = aim.y + Math.sin(a) * L;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(aim.x + Math.cos(a) * 10 + 2, aim.y + Math.sin(a) * 10 + 3); ctx.lineTo(ex + 2, ey + 3); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(aim.x + Math.cos(a) * 10, aim.y + Math.sin(a) * 10); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10); ctx.lineTo(ex + Math.cos(a + 2.5) * 9, ey + Math.sin(a + 2.5) * 9); ctx.lineTo(ex + Math.cos(a - 2.5) * 9, ey + Math.sin(a - 2.5) * 9); ctx.closePath(); ctx.fill();
    // çekme çizgisi (sapan)
    if (aim.pull) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash && ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(aim.x, aim.y); ctx.lineTo(aim.x - Math.cos(a) * aim.pull, aim.y - Math.sin(a) * aim.pull); ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]); }
    // yol önizlemesi
    if (aim.path && aim.path.length > 1) {
      ctx.fillStyle = '#ffffff';
      for (var i = 1; i < aim.path.length; i++) {
        var q = aim.path[i]; ctx.globalAlpha = 0.85 * (1 - i / aim.path.length);
        ctx.beginPath(); ctx.arc(q[0], q[1], 2.2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ parçacıklar
  function Particles() { this.list = []; this.reduced = false; }
  Particles.prototype.emit = function (kind, x, y, opts) {
    opts = opts || {};
    var n = this.reduced ? Math.ceil((opts.n || 12) / 3) : (opts.n || 12);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU; var sp = (opts.speed || 80) * (0.3 + Math.random() * 0.9);
      var p = { kind: kind, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: opts.life || 0.8, age: 0, size: (opts.size || 3) * (0.6 + Math.random() * 0.8), color: opts.colors ? opts.colors[i % opts.colors.length] : (opts.color || '#ffffff'), rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, drag: opts.drag || 2.5, grav: opts.grav || 0 };
      if (kind === 'ring') { p.vx = 0; p.vy = 0; p.size = opts.size || 6; }
      this.list.push(p);
      if (kind === 'ring') break;
    }
  };
  Particles.prototype.update = function (dt) {
    for (var i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i]; p.age += dt;
      if (p.age >= p.life) { this.list.splice(i, 1); continue; }
      var dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
  };
  Particles.prototype.draw = function (ctx) {
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i]; var k = 1 - p.age / p.life;
      ctx.save(); ctx.globalAlpha = Math.max(0, k);
      if (p.kind === 'confetti') { ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9); }
      else if (p.kind === 'ring') { ctx.strokeStyle = p.color; ctx.lineWidth = 2 * k + 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - k) * 26, 0, TAU); ctx.stroke(); }
      else if (p.kind === 'spark') { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k + 0.4, 0, TAU); ctx.fill(); }
      else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  };

  /** Bir deliğin küçük önizlemesi (parkur kartları için). */
  function thumbnail(canvas, holeDef, opts) {
    var r = new Renderer(canvas);
    r.inset = { top: 4, bottom: 4, left: 4, right: 4 };
    var w = (opts && opts.w) || canvas.width, h = (opts && opts.h) || canvas.height;
    r.resize(w, h, (opts && opts.dpr) || 1);
    var H = MG.compileHole(holeDef);
    r.setHole(H);
    r.draw({ t: 0, now: 0, balls: [{ x: H.tee.x, y: H.tee.y, ball: 'white' }] });
    return r;
  }

  MG.Renderer = Renderer;
  MG.Particles = Particles;
  MG.thumbnail = thumbnail;
  MG.makeCanvas = makeCanvas;
  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
