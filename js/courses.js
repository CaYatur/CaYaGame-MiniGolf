/*
 * Parkurlar ve delikler. Her delik: zemin çokgeni (kenarları duvardır), engeller, bölgeler (kum, su, buz, eğim,
 * hızlandırıcı), köprüler, hareketli engeller (değirmen, dönen kol, kayan blok) ve ışınlayıcı/tüneller.
 * Delik adları çeviri dosyasında: holes.<id>.
 */
(function (root) {
  'use strict';
  var MG = root.MG = root.MG || {};
  var R = MG.U.rect;

  function octagon(cx, cy, r) {
    var out = [];
    for (var i = 0; i < 8; i++) { var a = (Math.PI / 8) + (i * Math.PI) / 4; out.push([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]); }
    return out;
  }
  /** Açık yay (çember parçası) duvar: a0..a1 derece. */
  function arc(cx, cy, r, a0, a1, n) {
    var out = []; n = n || 14;
    for (var i = 0; i <= n; i++) { var a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]); }
    return out;
  }
  /** Bir merkezin çevresinde içe ya da dışa itiş yapan dört eğim bölgesi (tepe ya da çukur). */
  function mound(cx, cy, r, acc) {
    return [
      { type: 'slope', poly: [[cx, cy], [cx - r, cy - r], [cx - r, cy + r]], dir: [-acc, 0] },
      { type: 'slope', poly: [[cx, cy], [cx + r, cy - r], [cx + r, cy + r]], dir: [acc, 0] },
      { type: 'slope', poly: [[cx, cy], [cx - r, cy - r], [cx + r, cy - r]], dir: [0, -acc] },
      { type: 'slope', poly: [[cx, cy], [cx - r, cy + r], [cx + r, cy + r]], dir: [0, acc] },
    ];
  }

  var COURSES = [
    {
      id: 'meadow', theme: 'meadow',
      holes: [
        { id: 'meadow-1', par: 2, shape: R(80, 240, 840, 150), tee: [160, 315], cup: [840, 315], posts: [[500, 315, 14]] },
        { id: 'meadow-2', par: 3, shape: [[80, 390], [640, 390], [640, 90], [800, 90], [800, 540], [80, 540]], tee: [160, 465], cup: [720, 170] },
        {
          id: 'meadow-3', par: 2, shape: R(80, 230, 840, 170), tee: [160, 315], cup: [840, 315],
          zones: [{ type: 'slope', rect: [380, 230, 90, 170], dir: [-300, 0] }, { type: 'slope', rect: [470, 230, 90, 170], dir: [300, 0] }],
        },
        {
          id: 'meadow-4', par: 3, shape: [[80, 200], [300, 120], [880, 120], [930, 200], [930, 460], [880, 520], [300, 520], [80, 440]], tee: [150, 320], cup: [830, 320],
          zones: [{ type: 'sand', circle: [700, 320, 92] }], posts: [[480, 230, 14], [480, 410, 14], [400, 320, 16]],
        },
        {
          id: 'meadow-5', par: 5, shape: R(80, 80, 840, 480), tee: [150, 150], cup: [850, 490],
          walls: [{ rect: [80, 220, 600, 22] }, { rect: [320, 400, 600, 22] }],
        },
        {
          id: 'meadow-6', par: 3, shape: R(80, 140, 840, 360), tee: [140, 320], cup: [860, 320],
          posts: [[320, 200, 16], [320, 320, 16], [320, 440, 16], [440, 260, 16], [440, 380, 16], [560, 200, 16], [560, 320, 16], [560, 440, 16], [680, 260, 16], [680, 380, 16]],
        },
        {
          id: 'meadow-7', par: 3, shape: octagon(500, 320, 280), tee: [290, 320], cup: [530, 320],
          walls: [{ poly: arc(530, 320, 78, 38, 322), open: true }],
        },
        {
          id: 'meadow-8', par: 3, shape: R(80, 140, 840, 360), tee: [150, 320], cup: [840, 220],
          zones: [{ type: 'water', rect: [430, 140, 100, 360] }], bridges: [{ rect: [430, 290, 100, 60], axis: 'x' }], posts: [[620, 255, 12]],
        },
        {
          id: 'meadow-9', par: 3, shape: R(80, 210, 840, 200), tee: [150, 310], cup: [850, 250], posts: [[720, 300, 14]],
          movers: [{ type: 'windmill', x: 500, y: 310, w: 130, h: 200, face: 'W', tunnel: 38, speed: 1.5 }],
        },
      ],
    },
    {
      id: 'beach', theme: 'beach',
      holes: [
        {
          id: 'beach-1', par: 2, shape: R(80, 180, 840, 280), tee: [150, 290], cup: [850, 300],
          zones: [{ type: 'water', rect: [80, 400, 840, 60] }, { type: 'water', poly: [[420, 401], [600, 401], [560, 330], [470, 330]] }],
        },
        {
          id: 'beach-2', par: 3, shape: R(80, 120, 840, 400), tee: [140, 320], cup: [860, 320],
          zones: [{ type: 'sand', circle: [330, 240, 80] }, { type: 'sand', circle: [330, 420, 70] }, { type: 'sand', circle: [560, 320, 88] }, { type: 'sand', circle: [760, 200, 70] }, { type: 'sand', circle: [760, 450, 70] }],
        },
        {
          id: 'beach-3', par: 3, shape: R(80, 100, 840, 440), tee: [170, 320], cup: [850, 170],
          zones: [{ type: 'water', rect: [300, 100, 380, 440] }], bridges: [{ rect: [300, 295, 380, 50], axis: 'x' }], posts: [[760, 250, 14]],
        },
        {
          id: 'beach-4', par: 2, shape: R(80, 80, 840, 480), tee: [150, 160], cup: [150, 480],
          zones: [{ type: 'water', rect: [80, 250, 620, 140] }], bridges: [{ rect: [220, 250, 60, 140], axis: 'y' }],
        },
        {
          id: 'beach-5', par: 2, shape: R(80, 200, 840, 240), tee: [150, 320], cup: [865, 250],
          zones: [0, 1, 2, 3, 4, 5].map(function (i) { return { type: 'slope', rect: [220 + i * 105, 200, 52, 240], dir: [0, i % 2 ? 380 : -380] }; }),
          posts: [[560, 260, 12], [770, 380, 12]],
        },
        {
          id: 'beach-6', par: 3, shape: R(80, 160, 840, 320), tee: [150, 400], cup: [850, 220],
          walls: [{ rect: [470, 160, 40, 120] }, { rect: [470, 360, 40, 120] }],
          movers: [{ type: 'slider', rect: [474, 262, 32, 32], to: [0, 84], period: 2.6 }],
          zones: [{ type: 'sand', circle: [700, 420, 50] }],
        },
        {
          id: 'beach-7', par: 3, shape: [[80, 120], [420, 120], [500, 280], [580, 120], [920, 120], [920, 520], [580, 520], [500, 360], [420, 520], [80, 520]], tee: [160, 450], cup: [830, 200], posts: [[500, 320, 13]],
          zones: [{ type: 'sand', circle: [760, 360, 62] }, { type: 'slope', poly: [[80, 120], [420, 120], [500, 280], [500, 360], [420, 520], [80, 520]], dir: [70, 0] }],
        },
        {
          id: 'beach-8', par: 4, shape: [[80, 80], [920, 80], [920, 560], [620, 560], [620, 260], [80, 260]], tee: [150, 170], cup: [700, 500],
          walls: [{ circle: [770, 170, 44], kind: 'tower' }], zones: [{ type: 'water', rect: [860, 300, 60, 260] }, { type: 'sand', circle: [640, 120, 40] }],
        },
        {
          id: 'beach-9', par: 3, shape: R(80, 80, 840, 480), tee: [150, 320], cup: [860, 470],
          zones: [{ type: 'water', rect: [240, 80, 520, 480] }], bridges: [{ rect: [240, 140, 520, 46], axis: 'x' }],
          portals: [{ kind: 'tunnel', a: [205, 450], b: [800, 450], out: 0, delay: 0.7 }],
        },
      ],
    },
    {
      id: 'castle', theme: 'castle',
      holes: [
        {
          id: 'castle-1', par: 3, shape: R(80, 230, 840, 180), tee: [150, 320], cup: [840, 320],
          walls: [{ rect: [470, 230, 50, 55], kind: 'stone' }, { rect: [470, 355, 50, 55], kind: 'stone' }],
          movers: [{ type: 'slider', rect: [472, 285, 46, 18], to: [0, 52], period: 2.2 }],
        },
        {
          id: 'castle-2', par: 4, shape: R(80, 120, 840, 400), tee: [150, 200], cup: [830, 210],
          zones: [{ type: 'water', rect: [500, 120, 90, 400] }], bridges: [{ rect: [500, 380, 90, 56], axis: 'x' }],
          walls: [{ rect: [690, 290, 50, 230], kind: 'stone' }],
        },
        {
          id: 'castle-3', par: 2, shape: R(80, 200, 840, 240), tee: [150, 320], cup: [850, 320],
          movers: [{ type: 'spinner', x: 500, y: 320, len: 95, speed: 1.3 }],
        },
        {
          id: 'castle-4', par: 3, shape: R(80, 100, 840, 440), tee: [150, 320], cup: [840, 320],
          walls: [{ rect: [440, 100, 80, 440], kind: 'stone' }],
          portals: [{ kind: 'tunnel', a: [395, 180], b: [565, 460], out: 0, delay: 0.6 }],
        },
        {
          id: 'castle-5', par: 3, shape: octagon(500, 320, 280), tee: [260, 320], cup: [600, 320],
          walls: [{ circle: [440, 320, 46], kind: 'tower' }], zones: mound(600, 320, 90, 260),
        },
        {
          id: 'castle-6', par: 2, shape: R(80, 160, 840, 320), tee: [150, 320], cup: [860, 320],
          movers: [{ type: 'spinner', x: 380, y: 320, len: 110, speed: 1.2 }, { type: 'spinner', x: 650, y: 320, len: 105, speed: -1.5, arms: 2 }],
        },
        {
          id: 'castle-7', par: 4, shape: R(80, 80, 840, 480), tee: [180, 480], cup: [850, 480],
          walls: [{ rect: [300, 80, 26, 330], kind: 'stone' }, { rect: [520, 230, 26, 330], kind: 'stone' }, { rect: [740, 80, 26, 330], kind: 'stone' }],
        },
        {
          id: 'castle-8', par: 3, shape: R(80, 200, 840, 240), tee: [150, 320], cup: [860, 320],
          movers: [
            { type: 'slider', rect: [330, 200, 28, 70], to: [0, 170], period: 2.0 },
            { type: 'slider', rect: [530, 200, 28, 70], to: [0, 170], period: 2.6, phase: 2 },
            { type: 'slider', rect: [730, 200, 28, 70], to: [0, 170], period: 1.7, phase: 4 },
          ],
        },
        {
          id: 'castle-9', par: 5, shape: R(80, 80, 840, 480), tee: [150, 480], cup: [850, 190],
          zones: [{ type: 'water', rect: [80, 300, 840, 60] }], bridges: [{ rect: [450, 300, 100, 60], axis: 'y' }],
          movers: [{ type: 'windmill', x: 660, y: 190, w: 110, h: 220, face: 'W', tunnel: 44, speed: 1.3 }],
        },
      ],
    },
    {
      id: 'neon', theme: 'neon',
      holes: [
        {
          id: 'neon-1', par: 3, shape: R(80, 160, 840, 320), tee: [150, 320], cup: [840, 410],
          walls: [{ rect: [470, 160, 40, 320], kind: 'neon' }], portals: [{ kind: 'tele', a: [380, 320], b: [600, 210] }],
        },
        {
          id: 'neon-2', par: 3, shape: R(80, 100, 840, 440), tee: [150, 320], cup: [860, 320],
          posts: [[360, 220, 20, 'bumper'], [360, 420, 20, 'bumper'], [520, 320, 24, 'bumper'], [680, 200, 20, 'bumper'], [680, 440, 20, 'bumper']],
        },
        {
          id: 'neon-3', par: 3, shape: R(80, 140, 840, 360), tee: [150, 320], cup: [865, 200],
          zones: [{ type: 'ice', rect: [240, 140, 520, 360] }, { type: 'water', circle: [470, 320, 50] }, { type: 'water', circle: [600, 210, 42] }, { type: 'water', circle: [640, 420, 44] }, { type: 'water', circle: [760, 300, 30] }],
        },
        {
          id: 'neon-4', par: 2, shape: R(80, 200, 840, 240), tee: [150, 320], cup: [865, 250], walls: [{ rect: [700, 290, 20, 150], kind: 'neon' }],
          zones: [{ type: 'slope', rect: [320, 200, 300, 240], dir: [-640, 0] }, { type: 'boost', rect: [230, 285, 70, 70], dir: [2600, 0] }, { type: 'boost', rect: [230, 205, 70, 50], dir: [1400, 0] }, { type: 'boost', rect: [230, 385, 70, 50], dir: [1400, 0] }],
        },
        {
          id: 'neon-5', par: 3, shape: octagon(500, 320, 280), tee: [270, 320], cup: [520, 320],
          posts: [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { var a = (i * Math.PI) / 4 + Math.PI / 8; return [Math.round(520 + Math.cos(a) * 84), Math.round(320 + Math.sin(a) * 84), 20, 'bumper']; }),
        },
        {
          id: 'neon-6', par: 2, shape: R(80, 120, 840, 400), tee: [150, 400], cup: [850, 240],
          zones: [
            { type: 'water', circle: [500, 320, 62] },
            { type: 'slope', rect: [330, 200, 115, 240], dir: [340, 0] }, { type: 'slope', rect: [555, 200, 115, 240], dir: [-340, 0] },
            { type: 'slope', rect: [445, 150, 110, 115], dir: [0, 340] }, { type: 'slope', rect: [445, 375, 110, 115], dir: [0, -340] },
          ],
        },
        {
          id: 'neon-7', par: 3, shape: R(80, 120, 840, 400), tee: [150, 320], cup: [860, 200],
          walls: [{ rect: [330, 120, 30, 400], kind: 'neon' }, { rect: [560, 120, 24, 250], kind: 'neon' }],
          portals: [{ kind: 'tele', a: [255, 190], b: [650, 470] }, { kind: 'tele', a: [255, 320], b: [430, 460] }, { kind: 'tele', a: [255, 450], b: [430, 180] }],
        },
        {
          id: 'neon-8', par: 2, shape: R(80, 200, 840, 240), tee: [150, 320], cup: [860, 320],
          movers: [
            { type: 'slider', rect: [300, 200, 16, 120], to: [0, 120], period: 1.6 },
            { type: 'slider', rect: [500, 320, 16, 120], to: [0, -120], period: 2.0 },
            { type: 'slider', rect: [700, 200, 16, 120], to: [0, 120], period: 1.3, phase: 1 },
          ],
        },
        {
          id: 'neon-9', par: 4, shape: R(80, 80, 840, 480), tee: [150, 150], cup: [850, 180],
          walls: [{ rect: [480, 80, 30, 330], kind: 'neon' }], posts: [[300, 300, 18, 'bumper']],
          zones: [{ type: 'boost', rect: [380, 460, 90, 60], dir: [1500, 0] }, { type: 'ice', rect: [510, 410, 200, 150] }],
          movers: [{ type: 'spinner', x: 700, y: 320, len: 80, speed: 1.8, arms: 2 }],
        },
      ],
    },
  ];

  MG.COURSES = COURSES;
  MG.COURSE_IDS = COURSES.map(function (c) { return c.id; });
  MG.HOLES = {};
  COURSES.forEach(function (c) { c.holes.forEach(function (h, i) { h.course = c.id; h.theme = c.theme; h.index = i; MG.HOLES[h.id] = h; }); c.par = c.holes.reduce(function (s, h) { return s + h.par; }, 0); });
  MG.courseById = function (id) { for (var i = 0; i < COURSES.length; i++) if (COURSES[i].id === id) return COURSES[i]; return null; };

  if (typeof module === 'object' && module.exports) module.exports = MG;
})(typeof window !== 'undefined' ? window : globalThis);
