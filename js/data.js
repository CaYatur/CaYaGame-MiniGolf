/*
 * Sabitler: başarımlar, top renkleri, skor tabloları, parkur görünümleri.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};

  MG.D = {
    ACHIEVEMENTS: [
      'first-hole', 'ace', 'eagle', 'under-par', 'dry-feet', 'bank-ace', 'miller', 'teleport',
      'all-courses', 'grand-tour', 'daily', 'beat-cpu', 'party', 'online-win', 'perfect', 'aces-10',
    ],
    /** Skor tabloları: her parkur için en iyi tur (az iyi), büyük tur ve toplam tam vuruş. */
    BOARDS: ['meadow', 'beach', 'castle', 'neon', 'grand', 'aces'],
    BALLS: [
      { id: 'white', color: '#f8fafc', rim: '#cbd5e1' },
      { id: 'sun', color: '#facc15', rim: '#ca8a04' },
      { id: 'coral', color: '#fb7185', rim: '#e11d48' },
      { id: 'sky', color: '#38bdf8', rim: '#0284c7' },
      { id: 'mint', color: '#4ade80', rim: '#16a34a' },
      { id: 'tangerine', color: '#fb923c', rim: '#ea580c' },
      { id: 'grape', color: '#c084fc', rim: '#9333ea' },
      { id: 'gold', color: '#fde68a', rim: '#b45309', unlock: 'ace', shine: true },
      { id: 'aurora', color: '#a5f3fc', rim: '#7c3aed', unlock: 'all-courses', rainbow: true },
      { id: 'plasma', color: '#f0abfc', rim: '#db2777', unlock: 'online-win', glow: true },
    ],
    COURSE_ART: {
      meadow: { accent: '#22c55e', sky: '#14532d' },
      beach: { accent: '#06b6d4', sky: '#0e7490' },
      castle: { accent: '#a8a29e', sky: '#292524' },
      neon: { accent: '#e879f9', sky: '#1e1b4b' },
    },
    MAX_OVER_PAR: 4,         // bir delikte en çok par + 4 vuruş (sonra top alınır)
    MAX_STROKES_FLOOR: 7,    // ... ama en az 7
    TURN_SECONDS: 60,        // çevrimiçi vuruş süresi
    CPU_LEVELS: ['easy', 'normal', 'hard'],
    MAX_PLAYERS: 6,
  };

  /** Bir deliğin vuruş sınırı. */
  MG.maxStrokes = function (par) { return Math.max(MG.D.MAX_STROKES_FLOOR, par + MG.D.MAX_OVER_PAR); };

  /** Par'a göre skor adı (çeviri anahtarı). */
  MG.scoreName = function (strokes, par) {
    if (strokes === 1) return 'score.ace';
    var d = strokes - par;
    if (d <= -3) return 'score.albatross';
    if (d === -2) return 'score.eagle';
    if (d === -1) return 'score.birdie';
    if (d === 0) return 'score.par';
    if (d === 1) return 'score.bogey';
    if (d === 2) return 'score.double';
    return 'score.over';
  };

  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
