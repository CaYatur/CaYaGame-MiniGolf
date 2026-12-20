/*
 * Bilgisayar oyuncu: delikten geriye doğru bir uzaklık haritası çıkarır, olası vuruşları fizik motorunda dener,
 * en iyisini seçer ve zorluğa göre açıya ve güce el titremesi ekler. Aynı kodu par ayarlama aracı da kullanır.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var U = MG.U, P = MG.PHYS;
  var CELL = 10;

  /** Delikten uzaklık haritası (engeller ve su dolaşılarak). */
  function field(H) {
    if (H._field) return H._field;
    var b = H.bounds; var W = Math.ceil((b.x1 - b.x0) / CELL) + 1; var Hh = Math.ceil((b.y1 - b.y0) / CELL) + 1;
    var cost = new Float64Array(W * Hh).fill(-1);
    var tmp = { x: 0, y: 0, t: 0 };
    var i, j, k;
    for (j = 0; j < Hh; j++) for (i = 0; i < W; i++) {
      var x = b.x0 + i * CELL, y = b.y0 + j * CELL;
      if (!U.inPoly(H.shape, x, y)) continue;
      var s = MG.surfaceAt(H, x, y);
      if (s.water) continue;
      var blocked = false;
      for (k = 0; k < H.segs.length && !blocked; k++) { var sg = H.segs[k]; U.closest(x, y, sg.ax, sg.ay, sg.bx, sg.by, tmp); if (U.dist(x, y, tmp.x, tmp.y) < P.R * 0.9) blocked = true; }
      for (k = 0; k < H.posts.length && !blocked; k++) if (U.dist(x, y, H.posts[k].x, H.posts[k].y) < H.posts[k].r + P.R * 0.9) blocked = true;
      if (blocked) continue;
      cost[j * W + i] = s.type === 'sand' ? 3 : s.type === 'ice' ? 0.8 : 1;
    }
    var dist = new Float64Array(W * Hh).fill(Infinity);
    var idx = function (x, y) { var ii = Math.round((x - b.x0) / CELL), jj = Math.round((y - b.y0) / CELL); return ii >= 0 && jj >= 0 && ii < W && jj < Hh ? jj * W + ii : -1; };
    // ikili yığın
    var heap = [];
    var hpush = function (d, n) { heap.push([d, n]); var c = heap.length - 1; while (c > 0) { var p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } };
    var hpop = function () { var top = heap[0]; var last = heap.pop(); if (heap.length) { heap[0] = last; var c = 0; for (;;) { var l = c * 2 + 1, r = l + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m; } } return top; };
    var relax = function (n, d) { if (n >= 0 && d < dist[n]) { dist[n] = d; hpush(d, n); } };
    relax(idx(H.cup.x, H.cup.y), 0);
    var portals = H.portals.map(function (p) { return { a: idx(p.a.x, p.a.y), b: idx(p.b.x, p.b.y) }; });
    while (heap.length) {
      var top = hpop(); var d = top[0], n = top[1];
      if (d > dist[n]) continue;
      var ci = n % W, cj = (n / W) | 0;
      for (var dj = -1; dj <= 1; dj++) for (var di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        var ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
        var nk = nj * W + ni; if (cost[nk] < 0) continue;
        relax(nk, d + cost[nk] * (di && dj ? 1.414 : 1) * CELL);
      }
      for (var q = 0; q < portals.length; q++) if (portals[q].b === n) {
        for (var aj = -2; aj <= 2; aj++) for (var ai = -2; ai <= 2; ai++) { var ak = portals[q].a + aj * W + ai; if (ak >= 0 && ak < dist.length) relax(ak, d + 5); }
      }
    }
    var f = function (x, y) {
      var n0 = idx(x, y); if (n0 < 0) return 1e6;
      var best = dist[n0];
      for (var dj2 = -1; dj2 <= 1; dj2++) for (var di2 = -1; di2 <= 1; di2++) { var kk = n0 + dj2 * W + di2; if (kk >= 0 && kk < dist.length && dist[kk] + CELL < best) best = dist[kk] + CELL; }
      return best;
    };
    H._field = f;
    return f;
  }

  var LEVELS = {
    easy: { aim: 0.07, power: 0.12, angles: 48, think: 0.6 },
    normal: { aim: 0.035, power: 0.06, angles: 72, think: 0.8 },
    hard: { aim: 0.014, power: 0.025, angles: 120, think: 1 },
    perfect: { aim: 0, power: 0, angles: 120, think: 1 },
  };
  var POWERS = [0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.47, 0.54, 0.62, 0.7, 0.78, 0.86, 0.93, 1];

  /**
   * En iyi vuruşu seçer. Dönen: { a, p, wait } (wait: delik saatinde beklenecek süre, hareketli engeller için).
   * rnd: 0..1 üreten fonksiyon (belirlenimci olsun diye dışarıdan).
   */
  function chooseShot(H, pos, t, level, rnd) {
    var L = LEVELS[level] || LEVELS.normal;
    rnd = rnd || Math.random;
    var f = field(H);
    var waits = H.movers.length ? [0, 0.35, 0.7, 1.05, 1.4] : [0];
    var best = null;
    var consider = function (a, p, w) {
      var r = MG.simulateShot(H, pos, a, p, t + w);
      var score;
      if (r.result === 'sunk') score = -1000 + p * 10;
      else if (r.result !== 'rest') score = 1e6;
      else score = f(r.x, r.y) + r.time * 2;
      // sert vuruşlar yanılgıya açık: hafif ceza
      score += p * 6;
      if (!best || score < best.score) best = { a: a, p: p, wait: w, score: score, result: r.result };
    };
    for (var wi = 0; wi < waits.length; wi++) for (var ai = 0; ai < L.angles; ai++) {
      var a = (ai / L.angles) * Math.PI * 2 - Math.PI;
      for (var pi = 0; pi < POWERS.length; pi++) consider(a, POWERS[pi], waits[wi]);
    }
    // inceltme
    var step = (Math.PI * 2) / L.angles;
    var base = best;
    for (var k = -3; k <= 3; k++) for (var m = -2; m <= 2; m++) {
      if (!k && !m) continue;
      consider(U.wrapAngle(base.a + (k * step) / 4), U.clamp(base.p + m * 0.02, 0.05, 1), base.wait);
    }
    // insan eli: zorluğa göre sapma
    var na = best.a + (rnd() * 2 - 1) * L.aim;
    var np = U.clamp(best.p * (1 + (rnd() * 2 - 1) * L.power), 0.04, 1);
    return { a: U.round(na, 4), p: U.round(np, 3), wait: best.wait, ideal: best };
  }

  MG.AI = { field: field, chooseShot: chooseShot, LEVELS: LEVELS };

  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
