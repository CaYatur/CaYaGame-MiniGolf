'use strict';
/*
 * Geliştirme aracı: tarayıcı olmadan oyunun çizimini PNG'ye dökmek için küçük bir yazılım Canvas 2D'si.
 * Oyunun kullandığı alt kümeyi destekler (yol, yay, elips, eğri, doldur, çiz, kırp, degrade, desen,
 * drawImage, dönüşümler). Kenar yumuşatma için 2 kat örnekleme yapar. Yazı çizmez.
 */
const zlib = require('node:zlib');
const fs = require('node:fs');

const S = 2; // örnekleme katı

function parseColor(str) {
  if (typeof str !== 'string') return [0, 0, 0, 0];
  const s = str.trim().toLowerCase();
  const named = { white: '#ffffff', black: '#000000', transparent: 'rgba(0,0,0,0)', red: '#ff0000' };
  if (named[s]) return parseColor(named[s]);
  let m;
  if ((m = /^#([0-9a-f]{3})$/.exec(s))) return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16), parseInt(m[1][2] + m[1][2], 16), 1];
  if ((m = /^#([0-9a-f]{6})$/.exec(s))) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; }
  if ((m = /^rgba?\(([^)]+)\)$/.exec(s))) { const p = m[1].split(',').map((x) => parseFloat(x)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  if ((m = /^hsla?\(([^)]+)\)$/.exec(s))) {
    const p = m[1].split(',').map((x) => parseFloat(x)); const h = (((p[0] % 360) + 360) % 360) / 360, sat = p[1] / 100, l = p[2] / 100;
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, pp = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; if (t < 1 / 6) return pp + (q - pp) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return pp + (q - pp) * (2 / 3 - t) * 6; return pp; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255, p.length > 3 ? p[3] : 1];
  }
  return [255, 0, 255, 1];
}

class Gradient {
  constructor(kind, args) { this.kind = kind; this.args = args; this.stops = []; }
  addColorStop(o, c) { this.stops.push([o, parseColor(c)]); this.stops.sort((a, b) => a[0] - b[0]); }
  at(t) {
    const st = this.stops; if (!st.length) return [0, 0, 0, 0];
    if (t <= st[0][0]) return st[0][1]; if (t >= st[st.length - 1][0]) return st[st.length - 1][1];
    for (let i = 1; i < st.length; i++) if (t <= st[i][0]) { const a = st[i - 1], b = st[i]; const f = (t - a[0]) / (b[0] - a[0] || 1); return a[1].map((v, k) => v + (b[1][k] - v) * f); }
    return st[st.length - 1][1];
  }
  sample(x, y) {
    const a = this.args;
    if (this.kind === 'linear') { const dx = a[2] - a[0], dy = a[3] - a[1]; const l2 = dx * dx + dy * dy || 1; return this.at(((x - a[0]) * dx + (y - a[1]) * dy) / l2); }
    // radyal: (x0,y0,r0) -> (x1,y1,r1); yaklaşık: merkezleri t ile kaydır
    const [x0, y0, r0, x1, y1, r1] = a;
    let lo = 0, hi = 1;
    const inside = (t) => { const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, r = r0 + (r1 - r0) * t; return Math.hypot(x - cx, y - cy) <= r; };
    if (!inside(1)) return this.at(1);
    if (inside(0)) return this.at(0);
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; }
    return this.at(hi);
  }
}

class Pattern {
  constructor(img) { this.img = img; }
  sample(x, y) { const c = this.img; const w = c.width, h = c.height; const px = ((Math.floor(x) % w) + w) % w, py = ((Math.floor(y) % h) + h) % h; return c._px(px, py); }
}

class RasterCanvas {
  constructor(w, h) { this._w = 0; this._h = 0; this.width = w || 300; this.height = h || 150; this._ctx = null; }
  get width() { return this._w; }
  set width(v) { this._w = Math.max(1, Math.round(v)); this._alloc(); }
  get height() { return this._h; }
  set height(v) { this._h = Math.max(1, Math.round(v)); this._alloc(); }
  _alloc() { this.buf = new Float32Array(this._w * S * this._h * S * 4); if (this._ctx) this._ctx._reset(); }
  getContext() { if (!this._ctx) this._ctx = new Ctx(this); return this._ctx; }
  /** Bir pikselin (örnek ortalaması) rengi [r,g,b,a(0..1)]. */
  _px(x, y) {
    const W = this._w * S; let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) { const i = ((y * S + sy) * W + x * S + sx) * 4; r += this.buf[i]; g += this.buf[i + 1]; b += this.buf[i + 2]; a += this.buf[i + 3]; }
    const n = S * S; a /= n; if (a <= 0) return [0, 0, 0, 0];
    return [r / n / a, g / n / a, b / n / a, a];
  }
  /** Örnek düzeyinde (premultiplied) okuma: drawImage için. */
  _sample(sx, sy) { const W = this._w * S, H = this._h * S; if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null; const i = (sy * W + sx) * 4; return [this.buf[i], this.buf[i + 1], this.buf[i + 2], this.buf[i + 3]]; }
  toPNG(file) {
    const w = this._w, h = this._h; const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) {
      raw[y * (w * 4 + 1)] = 0;
      for (let x = 0; x < w; x++) {
        const c = this._px(x, y); const o = y * (w * 4 + 1) + 1 + x * 4;
        raw[o] = Math.round(c[0]); raw[o + 1] = Math.round(c[1]); raw[o + 2] = Math.round(c[2]); raw[o + 3] = Math.round(c[3] * 255);
      }
    }
    const png = encodePNG(w, h, raw);
    if (file) fs.writeFileSync(file, png);
    return png;
  }
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, raw) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2] || 1e-12; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };

class Ctx {
  constructor(canvas) { this.canvas = canvas; this._reset(); }
  _reset() {
    this.st = { m: [1, 0, 0, 1, 0, 0], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', dash: [], clip: null, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic' };
    this.stack = []; this.paths = []; this.cur = null;
  }
  // durum
  get fillStyle() { return this.st.fillStyle; } set fillStyle(v) { this.st.fillStyle = v; }
  get strokeStyle() { return this.st.strokeStyle; } set strokeStyle(v) { this.st.strokeStyle = v; }
  get lineWidth() { return this.st.lineWidth; } set lineWidth(v) { if (v > 0) this.st.lineWidth = v; }
  get globalAlpha() { return this.st.globalAlpha; } set globalAlpha(v) { this.st.globalAlpha = Math.max(0, Math.min(1, v)); }
  get lineCap() { return this.st.lineCap; } set lineCap(v) { this.st.lineCap = v; }
  get lineJoin() { return this.st.lineJoin; } set lineJoin(v) { this.st.lineJoin = v; }
  get font() { return this.st.font; } set font(v) { this.st.font = v; }
  get textAlign() { return this.st.textAlign; } set textAlign(v) { this.st.textAlign = v; }
  get textBaseline() { return this.st.textBaseline; } set textBaseline(v) { this.st.textBaseline = v; }
  set globalCompositeOperation(v) { /* yalnız source-over */ } get globalCompositeOperation() { return 'source-over'; }
  set shadowBlur(v) {} set shadowColor(v) {} set shadowOffsetX(v) {} set shadowOffsetY(v) {} set imageSmoothingEnabled(v) {}
  save() { this.stack.push(Object.assign({}, this.st, { m: this.st.m.slice(), dash: this.st.dash.slice() })); }
  restore() { if (this.stack.length) this.st = this.stack.pop(); }
  setTransform(a, b, c, d, e, f) { this.st.m = [a, b, c, d, e, f]; }
  resetTransform() { this.st.m = [1, 0, 0, 1, 0, 0]; }
  transform(a, b, c, d, e, f) { this.st.m = mul(this.st.m, [a, b, c, d, e, f]); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
  setLineDash(d) { this.st.dash = (d || []).slice(); }
  getLineDash() { return this.st.dash.slice(); }
  measureText(t) { const m = /(\d+)px/.exec(this.st.font); return { width: String(t).length * (m ? +m[1] : 10) * 0.55 }; }
  fillText() {} strokeText() {}
  createLinearGradient(x0, y0, x1, y1) { return new Gradient('linear', [x0, y0, x1, y1]); }
  createRadialGradient(x0, y0, r0, x1, y1, r1) { return new Gradient('radial', [x0, y0, r0, x1, y1, r1]); }
  createPattern(img) { return img && img.buf ? new Pattern(img) : null; }
  // yol
  _tp(x, y) { const m = this.st.m; return [(m[0] * x + m[2] * y + m[4]) * S, (m[1] * x + m[3] * y + m[5]) * S]; }
  beginPath() { this.paths = []; this.cur = null; }
  moveTo(x, y) { this.cur = { pts: [this._tp(x, y)], closed: false, user: [[x, y]] }; this.paths.push(this.cur); }
  lineTo(x, y) { if (!this.cur) return this.moveTo(x, y); this.cur.pts.push(this._tp(x, y)); this.cur.user.push([x, y]); }
  closePath() { if (this.cur) { this.cur.closed = true; const p0 = this.cur.user[0]; this.cur = { pts: [this._tp(p0[0], p0[1])], closed: false, user: [p0] }; this.paths.push(this.cur); } }
  _last() { return this.cur && this.cur.user.length ? this.cur.user[this.cur.user.length - 1] : null; }
  quadraticCurveTo(cx, cy, x, y) { const p = this._last() || [cx, cy]; const n = 10; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.lineTo(u * u * p[0] + 2 * u * t * cx + t * t * x, u * u * p[1] + 2 * u * t * cy + t * t * y); } }
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { const p = this._last() || [c1x, c1y]; const n = 14; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.lineTo(u * u * u * p[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x, u * u * u * p[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y); } }
  arc(x, y, r, a0, a1, ccw) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
    let sweep = a1 - a0;
    if (!ccw && sweep < 0) sweep = (sweep % (Math.PI * 2)) + Math.PI * 2; if (ccw && sweep > 0) sweep = (sweep % (Math.PI * 2)) - Math.PI * 2;
    if (Math.abs(a1 - a0) >= Math.PI * 2 - 1e-9) sweep = ccw ? -Math.PI * 2 : Math.PI * 2;
    const m = this.st.m; const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) * S * Math.max(rx, ry);
    const n = Math.max(8, Math.min(160, Math.ceil(Math.abs(sweep) * Math.sqrt(sc) * 1.2)));
    const cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n; const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      const px = x + ex * cr - ey * sr, py = y + ex * sr + ey * cr;
      if (i === 0 && (!this.cur || !this.cur.user.length)) this.moveTo(px, py); else this.lineTo(px, py);
    }
  }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  // tarama
  _polys() { return this.paths.filter((p) => p.pts.length > 2).map((p) => p.pts); }
  _cover(polys, rule) {
    // çokgen(ler)i örnek ızgarasında tara; kaplama haritası döndür
    const W = this.canvas.width * S, H = this.canvas.height * S;
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    polys.forEach((p) => p.forEach((q) => { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; }));
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1)); x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W - 1, Math.ceil(x1));
    if (y1 < y0 || x1 < x0) return null;
    const bw = x1 - x0 + 1; const mask = new Uint8Array(bw * (y1 - y0 + 1));
    const edges = [];
    polys.forEach((p) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (a[1] !== b[1]) edges.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1], 1] : [b[0], b[1], a[0], a[1], -1]); } });
    const xs = [];
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5; xs.length = 0;
      for (const e of edges) if (sy >= e[1] && sy < e[3]) xs.push([e[0] + ((sy - e[1]) * (e[2] - e[0])) / (e[3] - e[1]), e[4]]);
      if (!xs.length) continue;
      xs.sort((a, b) => a[0] - b[0]);
      let wind = 0;
      for (let i = 0; i < xs.length - 1; i++) {
        wind += xs[i][1];
        const inside = rule === 'evenodd' ? (i % 2 === 0) : wind !== 0;
        if (!inside) continue;
        const xa = Math.max(x0, Math.ceil(xs[i][0] - 0.5)), xb = Math.min(x1, Math.floor(xs[i + 1][0] - 0.5));
        for (let x = xa; x <= xb; x++) mask[(y - y0) * bw + (x - x0)] = 1;
      }
    }
    return { x0, y0, x1, y1, bw, mask };
  }
  _paint(cov, style) {
    if (!cov) return;
    const ga = this.st.globalAlpha; const buf = this.canvas.buf; const W = this.canvas.width * S;
    let solid = null; let inv0 = null;
    if (typeof style === 'string') solid = parseColor(style); else inv0 = inv(this.st.m);
    const clip = this.st.clip;
    for (let y = cov.y0; y <= cov.y1; y++) for (let x = cov.x0; x <= cov.x1; x++) {
      if (!cov.mask[(y - cov.y0) * cov.bw + (x - cov.x0)]) continue;
      if (clip && !clip[y * W + x]) continue;
      let c = solid;
      if (!c) { const ux = (x + 0.5) / S, uy = (y + 0.5) / S; const px = inv0[0] * ux + inv0[2] * uy + inv0[4], py = inv0[1] * ux + inv0[3] * uy + inv0[5]; c = style.sample(px, py); }
      const a = c[3] * ga; if (a <= 0) continue;
      const i = (y * W + x) * 4;
      buf[i] = c[0] * a + buf[i] * (1 - a); buf[i + 1] = c[1] * a + buf[i + 1] * (1 - a); buf[i + 2] = c[2] * a + buf[i + 2] * (1 - a); buf[i + 3] = a + buf[i + 3] * (1 - a);
    }
  }
  fill(rule) { this._paint(this._cover(this._polys(), rule === 'evenodd' ? 'evenodd' : 'nonzero'), this.st.fillStyle); }
  _strokePolys() {
    const m = this.st.m; const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) * S; const hw = Math.max(0.6, (this.st.lineWidth * sc) / 2);
    const out = []; const round = this.st.lineJoin === 'round' || this.st.lineCap === 'round';
    const circ = (c) => { const n = Math.max(8, Math.min(32, Math.ceil(hw))); const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push([c[0] + Math.cos(a) * hw, c[1] + Math.sin(a) * hw]); } return p; };
    let segs = [];
    this.paths.forEach((p) => {
      const pts = p.pts.slice(); if (p.closed && pts.length > 1) pts.push(pts[0]);
      for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i], pts[i + 1]]);
    });
    if (this.st.dash.length) {
      const d = this.st.dash.map((v) => Math.max(0.5, v * sc)); const ds = []; let k = 0, left = d[0];
      segs.forEach(([a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = 0; while (L - t > 1e-6) { const run = Math.min(left, L - t); if (k % 2 === 0) { const f0 = t / L, f1 = (t + run) / L; ds.push([[a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1]]); } t += run; left -= run; if (left <= 1e-6) { k = (k + 1) % d.length; left = d[k]; } } });
      segs = ds;
    }
    segs.forEach(([a, b]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy); if (L < 1e-6) return;
      const nx = (-dy / L) * hw, ny = (dx / L) * hw;
      const ex = this.st.lineCap === 'square' ? (dx / L) * hw : 0, ey = this.st.lineCap === 'square' ? (dy / L) * hw : 0;
      out.push([[a[0] + nx - ex, a[1] + ny - ey], [b[0] + nx + ex, b[1] + ny + ey], [b[0] - nx + ex, b[1] - ny + ey], [a[0] - nx - ex, a[1] - ny - ey]]);
      if (round || this.st.lineJoin !== 'round') { out.push(circ(a)); out.push(circ(b)); }
    });
    return out;
  }
  stroke() {
    const polys = this._strokePolys(); if (!polys.length) return;
    // parçaların birleşimi: her parçayı ayrı tara, kaplamaları birleştir
    const covs = polys.map((p) => this._cover([p], 'nonzero')).filter(Boolean);
    if (!covs.length) return;
    const x0 = Math.min(...covs.map((c) => c.x0)), y0 = Math.min(...covs.map((c) => c.y0)), x1 = Math.max(...covs.map((c) => c.x1)), y1 = Math.max(...covs.map((c) => c.y1));
    const bw = x1 - x0 + 1; const mask = new Uint8Array(bw * (y1 - y0 + 1));
    covs.forEach((c) => { for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (c.mask[(y - c.y0) * c.bw + (x - c.x0)]) mask[(y - y0) * bw + (x - x0)] = 1; });
    this._paint({ x0, y0, x1, y1, bw, mask }, this.st.strokeStyle);
  }
  clip(rule) {
    const W = this.canvas.width * S, H = this.canvas.height * S;
    const cov = this._cover(this._polys(), rule === 'evenodd' ? 'evenodd' : 'nonzero');
    const next = new Uint8Array(W * H);
    if (cov) for (let y = cov.y0; y <= cov.y1; y++) for (let x = cov.x0; x <= cov.x1; x++) if (cov.mask[(y - cov.y0) * cov.bw + (x - cov.x0)] && (!this.st.clip || this.st.clip[y * W + x])) next[y * W + x] = 1;
    this.st.clip = next;
  }
  fillRect(x, y, w, h) { const keep = this.paths; this.beginPath(); this.rect(x, y, w, h); this.fill(); this.paths = keep; }
  strokeRect(x, y, w, h) { const keep = this.paths; this.beginPath(); this.rect(x, y, w, h); this.stroke(); this.paths = keep; }
  clearRect(x, y, w, h) {
    const m = this.st.m; if (m[1] || m[2]) return;
    const W = this.canvas.width * S, H = this.canvas.height * S;
    const xa = Math.max(0, Math.floor((m[0] * x + m[4]) * S)), ya = Math.max(0, Math.floor((m[3] * y + m[5]) * S));
    const xb = Math.min(W, Math.ceil((m[0] * (x + w) + m[4]) * S)), yb = Math.min(H, Math.ceil((m[3] * (y + h) + m[5]) * S));
    for (let yy = ya; yy < yb; yy++) this.canvas.buf.fill(0, (yy * W + xa) * 4, (yy * W + xb) * 4);
  }
  drawImage(img, dx, dy, dw, dh) {
    if (!img || !img.buf) return;
    dw = dw === undefined ? img.width : dw; dh = dh === undefined ? img.height : dh;
    const m = mul(this.st.m, [dw / img.width, 0, 0, dh / img.height, dx, dy]); const iv = inv(m);
    const W = this.canvas.width * S, H = this.canvas.height * S; const buf = this.canvas.buf; const ga = this.st.globalAlpha; const clip = this.st.clip;
    const corners = [[0, 0], [img.width, 0], [0, img.height], [img.width, img.height]].map(([x, y]) => [(m[0] * x + m[2] * y + m[4]) * S, (m[1] * x + m[3] * y + m[5]) * S]);
    const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0])))), x1 = Math.min(W - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1])))), y1 = Math.min(H - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (clip && !clip[y * W + x]) continue;
      const ux = (x + 0.5) / S, uy = (y + 0.5) / S; const ix = iv[0] * ux + iv[2] * uy + iv[4], iy = iv[1] * ux + iv[3] * uy + iv[5];
      const s = img._sample(Math.floor(ix * S), Math.floor(iy * S)); if (!s || s[3] <= 0) continue;
      const a = s[3] * ga; const i = (y * W + x) * 4;
      buf[i] = s[0] * ga + buf[i] * (1 - a); buf[i + 1] = s[1] * ga + buf[i + 1] * (1 - a); buf[i + 2] = s[2] * ga + buf[i + 2] * (1 - a); buf[i + 3] = a + buf[i + 3] * (1 - a);
    }
  }
}

module.exports = { RasterCanvas, parseColor };
