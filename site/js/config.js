/* 雪夜来信 · 配置与文案。无框架、无外链。 */
(function () {
  'use strict';

  const KEYS = Object.freeze({
    miss: 'snow_confess_miss_count_v1',
    reached: 'snow_confess_reached_v1',
    done: 'snow_confess_done_v1'
  });

  const PROBABILITY = 0.25;

  const TIMELINE = Object.freeze({
    veilIn: 0.45,
    veilOut: 0.42,
    lettersStart: 0.35,
    assembleStart: 4.15,
    assembleEnd: 5.42,
    dissolveStart: 6.9,
    musicIn: 6.8,
    pileStart: 8.0,
    growLead: 2.2,       // mound finishes growing this many seconds before DROP
    chargeLead: 1.8,     // breathing / trembling begins this many seconds before DROP
    ctaDelay: { 1: 2.15, 2: 2.05, 3: 1.85 },
    guaranteeCtaDelay: 1.9
  });

  const TIERS = Object.freeze({
    1: {
      word: 'NOT YET',
      cta: '刷新，再等一场雪',
      en: 'LET IT SNOW AGAIN',
      mood: 'gentle',
      burst: {
        dust: 360, shards: 26, puffs: 7, rings: 3, sparkles: 26,
        shake: 2.1, meltDur: 1.45, dustPower: 0.62, ringMax: 118, streak: 0
      }
    },
    2: {
      word: 'CLOSER',
      cta: '再刷新一次，雪更近了',
      en: 'ONE MORE SNOWFALL',
      mood: 'brighter',
      burst: {
        dust: 680, shards: 64, puffs: 11, rings: 4, sparkles: 48,
        shake: 3.8, meltDur: 1.22, dustPower: 0.86, ringMax: 182, streak: 0
      }
    },
    3: {
      word: 'ALMOST',
      cta: '最后刷新一次，有些话藏不住了',
      en: 'ONE LAST TIME',
      mood: 'strongest',
      burst: {
        dust: 1180, shards: 150, puffs: 18, rings: 5, sparkles: 84,
        shake: 6.2, meltDur: 1.0, dustPower: 1.18, ringMax: 270, streak: 70
      }
    }
  });

  const HINTS = Object.freeze({
    start: '轻轻拖动字牌，让喜欢落在雪光里',
    after1: '雪光连起来了，再放下一枚心意',
    after2: '还差一枚，把最后的心事放进雪里',
    gentle: '没关系，雪会再等你一次',
    lockedAnchor: '把字牌放进发光的雪圈里'
  });

  const SR = Object.freeze({
    miss: {
      1: '雪夜来信。字母在风雪里聚成：NOT YET。',
      2: '雪夜来信。字母在风雪里聚成：CLOSER。',
      3: '雪夜来信。字母在风雪里聚成：ALMOST。'
    },
    snowFalls: '雪落下来了，轻触下方指引，再等一场雪。',
    success: '表白页面。把字牌拖到雪地的星芒处，拼出你的心意。',
    wrong: '细线轻轻断开，雪光还在，再试一次。',
    placed: ['我，已落定。', '喜欢，已落定。', '你，已落定。'],
    complete: '我喜欢你，仅你可见。',
    replay: '雪地已恢复，再拼一次。'
  });

  // DOM order = visual left→right / top→bottom initial layout.
  const CHARMS = Object.freeze([
    { id: 'wo',   char: '我',   shape: 'square', correct: 0, home: 0 },
    { id: 'deng', char: '等',   shape: 'leaf',   correct: -1, home: 1 },
    { id: 'xue',  char: '雪',   shape: 'hex',    correct: -1, home: 2 },
    { id: 'deng2',char: '灯',   shape: 'round',  correct: -1, home: 3 },
    { id: 'like', char: '喜欢', shape: 'wide',   correct: 1, home: 4 },
    { id: 'ni',   char: '你',   shape: 'heart',  correct: 2, home: 5 }
  ]);

  const ORDER = Object.freeze(['wo', 'like', 'ni']);
  const ANCHORS = Object.freeze([0.19, 0.50, 0.81]);

  // Home positions are normalized viewport coords of the charm CENTER.
  // Three layouts are chosen in JS so portrait phones, desktop and short
  // landscape phones all keep all six charms comfortably tappable.
  const LAYOUTS = Object.freeze({
    portrait: [
      [0.220, 0.148], [0.520, 0.118], [0.812, 0.152],
      [0.140, 0.322], [0.425, 0.292], [0.728, 0.332]
    ],
    desktop: [
      [0.280, 0.158], [0.505, 0.134], [0.725, 0.164],
      [0.205, 0.332], [0.438, 0.298], [0.696, 0.336]
    ],
    compact: [
      [0.230, 0.225], [0.510, 0.190], [0.785, 0.230],
      [0.130, 0.455], [0.385, 0.405], [0.685, 0.455]
    ]
  });

  // Fallbacks are only used if manifest.json cannot be fetched. Values match
  // the shipped manifest in normal operation.
  const FALLBACK_MANIFEST = Object.freeze({
    version: 1,
    tracks: {
      tier1: { file: 'tier1.mp3', duration: 26.16, drop: 11.74 },
      tier2: { file: 'tier2.mp3', duration: 28.58, drop: 11.80 },
      tier3: { file: 'tier3.mp3', duration: 29.54, drop: 12.08, accent: 13.01 },
      arrival: { file: 'arrival.mp3', duration: 48.22, bloom: 3.80, hush: 3.44, hushStart: 3.22, loopStart: 3.80 },
      finale: { file: 'finale.mp3', duration: 20.80, hit: 0.06, revealBeats: [0.505, 1.623, 2.581, 3.997] }
    }
  });

  window.SNOW = {
    KEYS, PROBABILITY, TIMELINE, TIERS, HINTS, SR, CHARMS, ORDER, ANCHORS,
    LAYOUTS, FALLBACK_MANIFEST
  };
})();
