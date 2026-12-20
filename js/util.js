/*
 * Mini Golf: ortak yardımcılar. Tarayıcıda window.MG, Node'da module.exports.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};

  var U = MG.U = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    dist: function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); },
    len: function (x, y) { return Math.sqrt(x * x + y * y); },
    angle: function (x, y) { return Math.atan2(y, x); },
    wrapAngle: function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; },
    /** Belirlenimci rastgele sayı üreteci (mulberry32). */
    rng: function (seed) {
      var s = (seed >>> 0) || 1;
      return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    hash: function (str) {
      var h = 2166136261 >>> 0;
      str = String(str);
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      return h >>> 0;
    },
    /** Noktanın çokgenin içinde olup olmadığı (çift-tek kuralı). */
    inPoly: function (pts, x, y) {
      var inside = false;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    },
    /** Noktanın parçaya en yakın noktası. */
    closest: function (px, py, ax, ay, bx, by, out) {
      var dx = bx - ax, dy = by - ay;
      var l2 = dx * dx + dy * dy;
      var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      out.x = ax + dx * t; out.y = ay + dy * t; out.t = t;
      return out;
    },
    polyBounds: function (pts) {
      var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      pts.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
      return b;
    },
    polyArea: function (pts) {
      var a = 0;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
      return a / 2;
    },
    /** Dikdörtgen -> çokgen. */
    rect: function (x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; },
    /** Daire -> çokgen (n köşe). */
    circlePoly: function (x, y, r, n) {
      n = n || 16; var out = [];
      for (var i = 0; i < n; i++) { var a = (i / n) * Math.PI * 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
      return out;
    },
    /** Belirli sayıda ondalık basamağa yuvarlar (ağ iletisi ve kayıt için). */
    round: function (v, d) { var m = Math.pow(10, d == null ? 2 : d); return Math.round(v * m) / m; },
    /** "2026-12-20" biçiminde yerel tarih. */
    dayKey: function (d) {
      d = d || new Date();
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    shuffle: function (arr, rnd) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    },
  };

  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
