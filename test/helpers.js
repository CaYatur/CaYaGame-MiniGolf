'use strict';
// Oyun dosyalarını Node'da yükler (tarayıcıdaki sırayla). Her test dosyası taze bir MG alır.
const path = require('node:path');

const FILES = ['util', 'physics', 'courses', 'solutions', 'data', 'match', 'ai', 'net'];
function loadMG() {
  for (const f of FILES) delete require.cache[require.resolve(path.join(__dirname, '..', 'js', f + '.js'))];
  delete globalThis.MG;
  let MG;
  for (const f of FILES) MG = require(path.join(__dirname, '..', 'js', f + '.js'));
  return MG;
}

/** Bir delik tanımı: dikdörtgen saha, istenen ek alanlarla. */
function lane(MG, extra = {}) {
  return MG.compileHole(Object.assign({ id: 'test', par: 3, theme: 'meadow', shape: MG.U.rect(0, 0, 2000, 200), tee: [100, 100], cup: [1900, 100] }, extra));
}

/** Delik çözümlerini sırayla oynatır; dönen: { strokes, result, pos }. */
function playSolution(MG, id) {
  const H = MG.compileHole(MG.HOLES[id]);
  let pos = { x: H.tee.x, y: H.tee.y }; let strokes = 0; let last = null;
  for (const [a, p, t0] of MG.SOLUTIONS[id]) {
    last = MG.simulateShot(H, pos, a, p, t0); strokes++;
    if (last.result === 'water' || last.result === 'out') { strokes++; continue; }
    pos = { x: last.x, y: last.y };
  }
  return { strokes, result: last && last.result, pos };
}

module.exports = { loadMG, lane, playSolution };
