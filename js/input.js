/*
 * Nişan alma: sapan gibi geri çekme (fare, dokunmatik) ve klavye (← → yön, ↑ ↓ güç, Boşluk vur).
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var U = MG.U;

  function Input(canvas, renderer, hooks) {
    this.canvas = canvas; this.r = renderer; this.hooks = hooks || {};
    this.enabled = false; this.angle = 0; this.power = 0.45; this.drag = null; this.keys = {}; this.kbAim = false;
    var self = this; var doc = canvas.ownerDocument || document;
    var pt = function (e) { var t = e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e; var b = canvas.getBoundingClientRect(); return { x: t.clientX - b.left, y: t.clientY - b.top }; };
    var down = function (e) {
      if (self.hooks.anyDown) self.hooks.anyDown();
      if (!self.enabled) return;
      if (e.button !== undefined && e.button !== 0 && !e.changedTouches) { if (self.drag) self.cancel(); return; }
      var p = pt(e); self.drag = { x: p.x, y: p.y, cx: p.x, cy: p.y }; self.kbAim = false;
      if (e.preventDefault) e.preventDefault();
    };
    var move = function (e) {
      if (!self.drag) return;
      var p = pt(e); self.drag.cx = p.x; self.drag.cy = p.y; self.fromDrag();
      if (e.preventDefault && e.changedTouches) e.preventDefault();
    };
    var up = function (e) {
      if (!self.drag) return;
      var p = pt(e); self.drag.cx = p.x; self.drag.cy = p.y; self.fromDrag();
      var d = self.drag; self.drag = null;
      var len = U.len(d.cx - d.x, d.cy - d.y);
      if (len < 12 || self.power < 0.02) { if (self.hooks.aim) self.hooks.aim(null); return; }
      self.fire();
    };
    canvas.addEventListener('mousedown', down);
    canvas.addEventListener('touchstart', down, { passive: false });
    doc.addEventListener('mousemove', move);
    canvas.addEventListener('mousemove', function (e) { if (doc === canvas.ownerDocument) return; move(e); });
    doc.addEventListener('mouseup', up);
    if (root.addEventListener) root.addEventListener('mouseup', function (e) { if (self.drag) up(e); });
    doc.addEventListener('touchmove', move, { passive: false });
    doc.addEventListener('touchend', up);
    doc.addEventListener('touchcancel', function () { self.cancel(); });
    canvas.addEventListener('contextmenu', function (e) { if (e.preventDefault) e.preventDefault(); self.cancel(); });
    doc.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName; if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      self.keys[e.code] = true;
      if (self.hooks.key && self.hooks.key(e.code, e)) { if (e.preventDefault) e.preventDefault(); return; }
      if (!self.enabled) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { if (e.preventDefault) e.preventDefault(); if (!e.repeat) self.fire(); }
      if (/^Arrow/.test(e.code)) { self.kbAim = true; if (e.preventDefault) e.preventDefault(); if (self.hooks.aim) self.hooks.aim(self.aimInfo()); }
    });
    doc.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    canvas.addEventListener('pointercancel', function () { self.cancel(); });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) { self.keys = {}; self.cancel(); } });
    if (root.addEventListener) root.addEventListener('blur', function () { self.keys = {}; self.cancel(); });
  }

  Input.prototype.aimInfo = function () { return { angle: this.angle, power: this.power, pull: this.drag ? U.len(this.drag.cx - this.drag.x, this.drag.cy - this.drag.y) / (this.r.view.s || 1) : 0, keyboard: this.kbAim }; };

  Input.prototype.fromDrag = function () {
    var d = this.drag; var dx = d.cx - d.x, dy = d.cy - d.y; var len = U.len(dx, dy);
    var maxPx = U.clamp(Math.min(this.r.w, this.r.h) * 0.36, 110, 280);
    if (len > 4) { var w = this.r.dirToWorld(-dx, -dy); this.angle = Math.atan2(w.y, w.x); }
    this.power = U.clamp((len - 6) / maxPx, 0, 1);
    if (this.hooks.aim) this.hooks.aim(len > 8 ? this.aimInfo() : null);
  };

  /** Sıra bu cihazdaki oyuncuya geldi. */
  Input.prototype.enable = function (angle) {
    this.enabled = true; this.drag = null;
    if (angle !== undefined) this.angle = angle;
    if (this.hooks.aim && this.kbAim) this.hooks.aim(this.aimInfo());
  };
  Input.prototype.disable = function () { this.enabled = false; this.drag = null; if (this.hooks.aim) this.hooks.aim(null); };
  Input.prototype.cancel = function () { this.drag = null; if (this.hooks.aim) this.hooks.aim(this.kbAim ? this.aimInfo() : null); };
  Input.prototype.fire = function () {
    if (!this.enabled) return;
    var a = this.angle, p = Math.max(0.03, this.power);
    this.enabled = false; this.drag = null; this.kbAim = false;
    if (this.hooks.aim) this.hooks.aim(null);
    if (this.hooks.shoot) this.hooks.shoot(a, p);
  };

  /** Basılı tutulan oklar. */
  Input.prototype.update = function (dt) {
    if (!this.enabled || this.drag) return;
    var k = this.keys; var fine = k.ShiftLeft || k.ShiftRight; var changed = false;
    var rs = (fine ? 0.25 : 1.6) * dt;
    var dirL = this.r.view.rot ? 'ArrowUp' : 'ArrowLeft', dirR = this.r.view.rot ? 'ArrowDown' : 'ArrowRight';
    var pUp = this.r.view.rot ? 'ArrowRight' : 'ArrowUp', pDn = this.r.view.rot ? 'ArrowLeft' : 'ArrowDown';
    if (k[dirL]) { this.angle -= rs; changed = true; }
    if (k[dirR]) { this.angle += rs; changed = true; }
    if (k[pUp]) { this.power = U.clamp(this.power + (fine ? 0.1 : 0.6) * dt, 0.03, 1); changed = true; }
    if (k[pDn]) { this.power = U.clamp(this.power - (fine ? 0.1 : 0.6) * dt, 0.03, 1); changed = true; }
    if (changed) { this.kbAim = true; this.angle = U.wrapAngle(this.angle); if (this.hooks.aim) this.hooks.aim(this.aimInfo()); }
  };

  MG.Input = Input;
  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
