#!/usr/bin/env node
'use strict';
/*
 * Simge, kapak ve varsayılan profil resmini oyunun kendi çizicisiyle üretir (tarayıcı gerekmez).
 *   node tools/make-art.js
 */
const path = require('node:path');
const { RasterCanvas } = require('./raster');
globalThis.document = { createElement: () => new RasterCanvas(1, 1) };
const MG = require('../js/util.js');
['physics', 'courses', 'data', 'render', 'solutions'].forEach((f) => require('../js/' + f + '.js'));
const OUT = path.join(__dirname, '..', 'assets', 'img');
const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) { MG.roundRect(ctx, x, y, w, h, r); }

function ball(ctx, x, y, r, color, rim) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.5, r * 1.05, r * 0.8, 0.5, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, color || '#f8fafc'); g.addColorStop(1, rim || '#94a3b8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * (0.25 + (i % 3) * 0.2); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.07, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.22, 0, TAU); ctx.fill();
}

function icon(size) {
  const c = new RasterCanvas(size, size); const ctx = c.getContext('2d'); const s = size / 512;
  ctx.scale(s, s);
  rr(ctx, 0, 0, 512, 512, 112); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 512, 512); g.addColorStop(0, '#4ade80'); g.addColorStop(1, '#15803d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = -512; x < 512; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 45, 0); ctx.lineTo(x + 45 + 512, 512); ctx.lineTo(x + 512, 512); ctx.closePath(); ctx.fill(); }
  // delik
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(300, 360, 120, 70, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.ellipse(300, 360, 66, 38, 0, 0, TAU); ctx.fill();
  const cg = ctx.createRadialGradient(306, 368, 4, 300, 360, 60); cg.addColorStop(0, '#020617'); cg.addColorStop(1, '#1e293b');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(300, 360, 60, 34, 0, 0, TAU); ctx.fill();
  // bayrak
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(300, 360); ctx.lineTo(420, 430); ctx.stroke();
  ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(300, 352); ctx.lineTo(300, 92); ctx.stroke();
  ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(306, 92); ctx.quadraticCurveTo(370, 70, 430, 112); ctx.quadraticCurveTo(375, 140, 306, 172); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.moveTo(306, 132); ctx.quadraticCurveTo(375, 140, 306, 172); ctx.closePath(); ctx.fill();
  // top
  ball(ctx, 160, 360, 62, '#ffffff', '#94a3b8');
  // hareket izi
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  [[60, 330, 20], [50, 370, 28], [64, 408, 16]].forEach(([x, y, l]) => { ctx.beginPath(); ctx.moveTo(x - l, y); ctx.lineTo(x + l * 0.3, y); ctx.stroke(); });
  return c;
}

function avatar(size) {
  const c = new RasterCanvas(size, size); const ctx = c.getContext('2d'); const s = size / 256;
  ctx.scale(s, s);
  const g = ctx.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#14532d'); g.addColorStop(1, '#22c55e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 128, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(108, 200); ctx.lineTo(148, 200); ctx.lineTo(134, 168); ctx.lineTo(122, 168); ctx.closePath(); ctx.fill();
  ball(ctx, 128, 118, 62, '#ffffff', '#94a3b8');
  return c;
}

function cover(w, h) {
  const c = new RasterCanvas(w, h); const ctx = c.getContext('2d');
  const ids = ['meadow-9', 'beach-9', 'castle-6', 'neon-2'];
  const band = w / ids.length; const skew = h * 0.25;
  ids.forEach((id, i) => {
    const sub = new RasterCanvas(w, h);
    const r = new MG.Renderer(sub); r.inset = { top: 10, bottom: 10, left: -w * 0.05 + 10, right: -w * 0.05 + 10 }; r.resize(w, h, 1);
    const H = MG.compileHole(MG.HOLES[id]); r.setHole(H);
    // çözümün ilk vuruşunu oynatıp topu yolda göster
    let pos = { x: H.tee.x, y: H.tee.y }; let trail = null; let tt = 1.1;
    const sol = MG.SOLUTIONS[id];
    if (sol) { const res = MG.simulateShot(H, pos, sol[0][0], sol[0][1], sol[0][2], { path: true }); const k = Math.floor(res.path.length * 0.55); trail = res.path.slice(Math.max(0, k - 14), k); pos = { x: res.path[k][0], y: res.path[k][1] }; tt = sol[0][2] + k / 30; }
    r.draw({ t: tt, now: 1.7, balls: [{ x: pos.x, y: pos.y, ball: ['white', 'sun', 'coral', 'plasma'][i], active: true }], trail, trailColor: '#ffffff' });
    ctx.save();
    ctx.beginPath();
    const x0 = i * band, x1 = (i + 1) * band;
    ctx.moveTo(i === 0 ? 0 : x0 + skew / 2, 0); ctx.lineTo(i === ids.length - 1 ? w : x1 + skew / 2, 0);
    ctx.lineTo(i === ids.length - 1 ? w : x1 - skew / 2, h); ctx.lineTo(i === 0 ? 0 : x0 - skew / 2, h); ctx.closePath(); ctx.clip();
    ctx.drawImage(sub, (i - (ids.length - 1) / 2) * band * 0.55, 0);
    ctx.restore();
    if (i > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x0 + skew / 2, 0); ctx.lineTo(x0 - skew / 2, h); ctx.stroke(); }
  });
  // alt köşede logo
  const ic = icon(220);
  ctx.drawImage(ic, w / 2 - 110, h / 2 - 110);
  return c;
}

[64, 128, 512].forEach((s) => { icon(s).toPNG(path.join(OUT, `icon-${s}.png`)); console.log('icon', s); });
avatar(256).toPNG(path.join(OUT, 'avatar.png')); console.log('avatar');
cover(1280, 720).toPNG(path.join(OUT, 'cover.png')); console.log('cover');
