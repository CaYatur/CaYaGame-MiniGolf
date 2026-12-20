/*
 * Sesler: hepsi Web Audio ile anında üretilir (dosya yok). Ses ilk dokunuşta açılır.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};

  function Sound() { this.ctx = null; this.volume = 0.7; this.muted = false; this.last = {}; }

  Sound.prototype.unlock = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination); } catch (e) { this.ctx = null; }
  };
  Sound.prototype.setVolume = function (v) { this.volume = v; if (this.master) this.master.gain.value = v; };

  Sound.prototype.tone = function (o) {
    var c = this.ctx; var t = c.currentTime + (o.delay || 0);
    var osc = c.createOscillator(); var g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || 0.3, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    osc.connect(g); g.connect(o.out || this.master); osc.start(t); osc.stop(t + o.d + 0.05);
  };
  Sound.prototype.noise = function (o) {
    var c = this.ctx; var t = c.currentTime + (o.delay || 0); var len = Math.max(1, Math.floor(c.sampleRate * o.d));
    var buf = c.createBuffer(1, len, c.sampleRate); var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, o.decay || 2);
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 1200; if (o.q) f.Q.value = o.q;
    var g = c.createGain(); g.gain.value = o.v || 0.3;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  };

  /** name: putt, wall, post, bumper, cup, lip, splash, sand, tele, tunnel, gate, click, cheer, ace, tick, turn */
  Sound.prototype.play = function (name, power) {
    if (this.muted || !this.ctx || !this.master) return;
    var now = this.ctx.currentTime;
    if (this.last[name] && now - this.last[name] < 0.04) return;
    this.last[name] = now;
    var p = power == null ? 0.5 : Math.max(0.05, Math.min(1, power));
    try {
      switch (name) {
        case 'putt': this.noise({ d: 0.05, freq: 2600, filter: 'bandpass', q: 3, v: 0.25 + p * 0.5 }); this.tone({ f: 320 + p * 140, f2: 160, d: 0.08, v: 0.25 + p * 0.25, type: 'triangle' }); break;
        case 'wall': this.tone({ f: 190 + p * 80, f2: 120, d: 0.09, v: 0.12 + p * 0.35, type: 'square' }); this.noise({ d: 0.04, freq: 900, v: 0.15 + p * 0.3 }); break;
        case 'post': this.tone({ f: 420, f2: 260, d: 0.1, v: 0.15 + p * 0.3, type: 'triangle' }); break;
        case 'bumper': this.tone({ f: 520, f2: 1040, d: 0.12, v: 0.3, type: 'square' }); this.tone({ f: 780, d: 0.1, v: 0.15, delay: 0.03 }); break;
        case 'gate': this.tone({ f: 140, f2: 90, d: 0.14, v: 0.35, type: 'sawtooth' }); break;
        case 'cup': this.tone({ f: 880, d: 0.18, v: 0.3, type: 'triangle' }); this.tone({ f: 660, d: 0.16, v: 0.22, type: 'triangle', delay: 0.07 }); this.noise({ d: 0.12, freq: 600, v: 0.25, delay: 0.02 }); break;
        case 'lip': this.tone({ f: 700, f2: 500, d: 0.08, v: 0.2, type: 'triangle' }); break;
        case 'splash': this.noise({ d: 0.5, freq: 1800, decay: 1.4, v: 0.45 }); this.tone({ f: 300, f2: 80, d: 0.25, v: 0.15 }); break;
        case 'sand': this.noise({ d: 0.18, freq: 3500, filter: 'highpass', v: 0.12 }); break;
        case 'tele': this.tone({ f: 300, f2: 1600, d: 0.25, v: 0.22, type: 'sine' }); this.tone({ f: 450, f2: 2400, d: 0.25, v: 0.12, type: 'triangle', delay: 0.05 }); break;
        case 'tunnel': this.tone({ f: 160, f2: 70, d: 0.4, v: 0.2, type: 'triangle' }); this.noise({ d: 0.35, freq: 400, v: 0.15 }); break;
        case 'click': this.tone({ f: 900, d: 0.04, v: 0.12, type: 'triangle' }); break;
        case 'tick': this.tone({ f: 1200, d: 0.03, v: 0.08 }); break;
        case 'turn': this.tone({ f: 660, d: 0.1, v: 0.15 }); this.tone({ f: 990, d: 0.12, v: 0.12, delay: 0.08 }); break;
        case 'cheer': [523, 659, 784].forEach(function (f, i) { this.tone({ f: f, d: 0.35, v: 0.18, type: 'triangle', delay: i * 0.08 }); }, this); break;
        case 'ace': [523, 659, 784, 1047, 1319].forEach(function (f, i) { this.tone({ f: f, d: 0.5, v: 0.2, type: 'triangle', delay: i * 0.09 }); }, this); this.noise({ d: 0.8, freq: 5000, filter: 'highpass', v: 0.08, delay: 0.3 }); break;
        case 'sad': this.tone({ f: 330, f2: 220, d: 0.4, v: 0.15, type: 'triangle' }); break;
      }
    } catch (e) { /* ses hatası oyunu durdurmasın */ }
  };

  MG.Sound = Sound;
  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
