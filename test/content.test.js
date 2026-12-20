'use strict';
// Çeviriler, cayagame.json ve dosyalar birbiriyle tutarlı mı?
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadMG } = require('./helpers');

const MG = loadMG();
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) { const key = p ? p + '.' + k : k; if (typeof v === 'string') out[key] = v; else flat(v, key, out); } return out; };
const tr = flat(JSON.parse(read('locales/tr.json')));
const en = flat(JSON.parse(read('locales/en.json')));
const manifest = JSON.parse(read('cayagame.json'));

test('Türkçe ve İngilizce aynı anahtarlara sahip, boş metin yok', () => {
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort());
  for (const [k, v] of Object.entries(tr)) assert.ok(v.trim(), 'tr boş: ' + k);
  for (const [k, v] of Object.entries(en)) assert.ok(v.trim(), 'en boş: ' + k);
});

test('koddaki ve sayfadaki her çeviri anahtarı dosyada var', () => {
  const keys = new Set();
  const js = read('js/main.js');
  for (const m of js.matchAll(/\bt\('([a-zA-Z0-9.-]+)'/g)) if (!m[1].endsWith('.')) keys.add(m[1]);
  for (const m of js.matchAll(/t\(\w+ \? '([a-zA-Z0-9.-]+)' : '([a-zA-Z0-9.-]+)'/g)) { keys.add(m[1]); keys.add(m[2]); }
  const html = read('index.html');
  for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1]);
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach((p) => keys.add(p.split(':')[1]));
  MG.COURSE_IDS.forEach((c) => keys.add('courses.' + c).add('courses.' + c + 'Desc'));
  Object.keys(MG.HOLES).forEach((h) => keys.add('holes.' + h));
  MG.D.CPU_LEVELS.forEach((l) => keys.add('level.' + l));
  MG.D.ACHIEVEMENTS.forEach((a) => keys.add('ach.' + a + '.name').add('ach.' + a + '.desc'));
  MG.D.BALLS.forEach((b) => keys.add('balls.' + b.id));
  MG.D.BOARDS.forEach((b) => keys.add('lb.' + b));
  ['ace', 'albatross', 'eagle', 'birdie', 'par', 'bogey', 'double', 'over'].forEach((s) => keys.add('score.' + s));
  const missing = [...keys].filter((k) => !(k in tr));
  assert.deepEqual(missing, []);
  // çoğul ve değişkenli metinler biçimlenebiliyor
  const sdkPath = process.env.CAYAGAME_SDK || path.join(ROOT, 'sdk/v1/cayagame.js');
  const SDK = fs.existsSync(sdkPath) ? require(sdkPath) : null;
  if (SDK && SDK._internal) {
    assert.equal(SDK._internal.formatMessage(en['menu.stats'], { rounds: 1, aces: 0 }, 'en'), '1 round · no aces');
    assert.equal(SDK._internal.formatMessage(tr['menu.stats'], { rounds: 3, aces: 2 }, 'tr'), '3 tur · 2 tek vuruş');
  }
});

test('cayagame.json: kimlik, diller, dosyalar, başarımlar ve skor tabloları kodla uyumlu', () => {
  assert.equal(manifest.id, 'mini-golf');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.license, 'MIT');
  assert.deepEqual(manifest.languages.supported, ['tr', 'en']);
  for (const f of [manifest.entry, manifest.media.icon, manifest.media.cover, manifest.identity.defaultAvatar, 'locales/tr.json', 'locales/en.json', manifest.descriptionFiles.tr, manifest.descriptionFiles.en, 'LICENSE']) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), 'dosya yok: ' + f);
  }
  assert.match(read('LICENSE'), /Copyright \(c\) 2026 Çağan Turgut \(CaYaDev\)/);
  assert.deepEqual(manifest.achievements.map((a) => a.id), MG.D.ACHIEVEMENTS);
  const js = read('js/main.js');
  for (const id of MG.D.ACHIEVEMENTS) assert.ok(js.includes("award('" + id + "')"), 'başarım kodda açılmıyor: ' + id);
  assert.deepEqual(manifest.leaderboards.map((b) => b.id), MG.D.BOARDS);
  assert.ok(js.includes("G.scores.submit('aces'") && js.includes('G.scores.submit('), 'skor tablolarına yazılmalı');
  manifest.leaderboards.filter((b) => b.id !== 'aces').forEach((b) => assert.equal(b.order, 'asc', 'az vuruş iyi: ' + b.id));
  assert.equal(manifest.multiplayer.mode, 'optional');
  assert.ok(manifest.multiplayer.maxPlayers === MG.D.MAX_PLAYERS);
  assert.ok(manifest.summary.tr.length <= 200 && manifest.summary.en.length <= 200);
  assert.ok(manifest.tags.length <= 8);
});

test('sitenin denetleyicisiyle (varsa) hatasız ve uyarısız', { skip: !process.env.GAMECAYADEV_PATH && 'GAMECAYADEV_PATH verilmedi' }, () => {
  const { validate } = require(path.join(process.env.GAMECAYADEV_PATH, 'src/games/manifest.js'));
  const files = new Set();
  (function walk(d) { for (const f of fs.readdirSync(d)) { if (f === '.git' || f === 'node_modules' || f === 'sdk') continue; const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.add(path.relative(ROOT, p).split(path.sep).join('/')); } })(ROOT);
  const r = validate(manifest, { hasFile: (p) => files.has(p) });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('dış kaynak yok: kod dışarıdan dosya ya da betik çekmiyor', () => {
  for (const f of ['index.html', 'css/style.css', ...fs.readdirSync(path.join(ROOT, 'js')).map((x) => 'js/' + x)]) {
    const s = read(f);
    assert.ok(!/https?:\/\/(?!game\.cayadev\.com\/)[a-z0-9.-]+\.[a-z]{2,}\/[^\s'"]*\.(js|css|png|woff2?|mp3|ogg)/i.test(s), 'dış kaynak: ' + f);
  }
});

test('README dosyaları ve lisans', () => {
  for (const f of ['README.md', 'README.tr.md', 'README.en.md']) { const s = read(f); assert.match(s, /MIT/); assert.ok(!/Claude/i.test(s), f + ' içinde yapay zekâ atfı olmamalı'); }
});
