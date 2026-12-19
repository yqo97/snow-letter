/* 雪夜来信 v4 · 配置（无依赖、无外链） */
(function () {
  'use strict';

  const PROBABILITY = 0.25;

  // 三档失败页是三种并行的氛围状态，与次数 / 强制命中无关。
  const TIERS = [
    {
      key: 'not-yet',
      word: 'NOT YET',
      copy: '雪还没落到这里，再等一场吧',
      hint: '轻触雪花，让雪重新落下',
      sr: '字母在风雪里聚成：NOT YET。雪还没落到这里，再等一场吧。',
      charge: 1.12,
      meltDur: 2.15,
      density: 0.86,
      ripples: 2
    },
    {
      key: 'closer',
      word: 'CLOSER',
      copy: '雪又近了一点，却还没停在这里',
      hint: '再让雪落一次',
      sr: '字母在风雪里聚成：CLOSER。雪又近了一点，却还没停在这里。',
      charge: 1.24,
      meltDur: 2.35,
      density: 1.0,
      ripples: 3
    },
    {
      key: 'almost',
      word: 'ALMOST',
      copy: '雪已经落得很近，只差一阵风',
      hint: '轻触雪花，重新等一场雪',
      sr: '字母在风雪里聚成：ALMOST。雪已经落得很近，只差一阵风。',
      charge: 1.36,
      meltDur: 2.55,
      density: 1.14,
      ripples: 4
    }
  ];

  // 六个字灵：三个属于句子，三个只是路过的冬夜意象。
  const CHARMS = [
    { id: 'wo', text: '我', correct: 0 },
    { id: 'deng', text: '等', correct: -1 },
    { id: 'xue', text: '雪', correct: -1 },
    { id: 'deng2', text: '灯', correct: -1 },
    { id: 'like', text: '喜欢', correct: 1 },
    { id: 'ni', text: '你', correct: 2 }
  ];
  const ORDER = ['wo', 'like', 'ni'];

  // 归一化坐标：中心点位置。按屏型选一套；槽位在下方雪地。
  const LAYOUTS = {
    portrait: {
      homes: {
        wo: [0.215, 0.158], deng: [0.512, 0.120], xue: [0.805, 0.162],
        deng2: [0.140, 0.318], like: [0.405, 0.288], ni: [0.722, 0.326]
      },
      slotsY: 0.696, slotsX: [0.215, 0.5, 0.785],
      hintY: 0.534, finalY: 0.468, sealY: 0.792,
      glyphSize: 48, slotSize: 76
    },
    desktop: {
      homes: {
        wo: [0.266, 0.162], deng: [0.505, 0.124], xue: [0.744, 0.166],
        deng2: [0.185, 0.330], like: [0.408, 0.300], ni: [0.700, 0.342]
      },
      slotsY: 0.716, slotsX: [0.205, 0.5, 0.795],
      hintY: 0.565, finalY: 0.477, sealY: 0.788,
      glyphSize: 72, slotSize: 94
    },
    compact: {
      homes: {
        wo: [0.230, 0.236], deng: [0.512, 0.188], xue: [0.790, 0.240],
        deng2: [0.135, 0.470], like: [0.405, 0.430], ni: [0.710, 0.478]
      },
      slotsY: 0.790, slotsX: [0.200, 0.5, 0.800],
      hintY: 0.640, finalY: 0.512, sealY: 0.724,
      glyphSize: 46, slotSize: 66
    }
  };

  const HINTS = {
    start: '把字轻轻拖进雪光里，拼出心里的话',
    after1: '雪光亮了一寸，再放下一枚心意',
    after2: '只差最后一个字了，轻轻放下它',
    wrong: '雪线轻轻散开了，慢慢来',
    wrongOrder: '雪光还在等「我」先落下',
    tapWrong: '先把「我」轻轻放进雪光里',
    ready: '雪光接上了，把最后的心意也放进来'
  };

  const SR = {
    start: '表白页面。把六个字里的三个，按顺序拖进下方雪光：我，喜欢，你。拼好后会浮现一句话。',
    placed: ['「我」落定了。', '「喜欢」落定了。', '「你」落定了。'],
    wrong: '雪线轻轻散开，字回到原处了，可以再试一次。',
    complete: '我喜欢你，仅你可见。',
    guide: '雪消散了。轻触雪花，让雪重新落下。',
    hit: '这一场雪停在了你的屏幕上。'
  };

  const FALLBACK = {
    timeline: {
      fallStart: 0.12, gatherStart: 1.72, gatherEnd: 3.30, holdEnd: 4.20, dissolveEnd: 5.78,
      moundStart: 4.55, moundGrowEnd: 8.05
    }
  };

  function makeTimeline(tierIndex) {
    const T = TIERS[tierIndex] || TIERS[0];
    // v4：雪堆先在 4.55s 起堆高，到 moundRiseEnd 后的一小段里「塌没」下去，
    // 到 collapseEnd 已经是一摊塌陷的雪盆；蓄力与消融随后才发生。
    // 总时长与 v3 保持一致（chargeStart 仍在 8.05s 之后），不影响后续节奏。
    const growEnd = 8.05 + tierIndex * 0.10;
    const collapseEnd = growEnd;
    const collapseStart = collapseEnd - 0.95;
    const moundRiseEnd = collapseStart;
    const chargeStart = collapseEnd;
    const meltStart = chargeStart + T.charge;
    const meltEnd = meltStart + T.meltDur;
    return {
      fallStart: 0.12,
      gatherStart: 1.72,
      gatherEnd: 3.30,
      holdEnd: 4.20,
      dissolveStart: 4.20,
      dissolveEnd: 5.78,
      moundStart: 4.55,
      moundRiseEnd,
      collapseStart,
      collapseEnd,
      moundGrowEnd: growEnd,
      chargeStart: chargeStart,
      meltStart: meltStart,
      meltEnd: meltEnd,
      guideStart: meltStart + T.meltDur * 0.54,
      guideReady: meltStart + T.meltDur * 0.86,
      residueEnd: meltEnd + 2.7
    };
  }

  // 验收台强制预览：只在 ?demo=1 下生效。正式访问永远只走独立概率。
  const PREVIEWS = {
    'not-yet': { mode: 'miss', tier: 0 },
    'closer': { mode: 'miss', tier: 1 },
    'almost': { mode: 'miss', tier: 2 },
    'love': { mode: 'love', finale: false },
    'final': { mode: 'love', finale: true }
  };

  const SNOW = {
    dprCap: { coarse: 1.5, fine: 1.75 },
    frontDprCap: 1.25,
    fxDprCap: 1.5,
    moundDprCap: 1.5,
    maxBackFlakes: 320
  };

  // 独立概率判定：每次进入 / 刷新只调用一次。不读取任何本地进度。
  function rollOutcome(random) {
    const r = (typeof random === 'function' ? random : Math.random)();
    return r < PROBABILITY ? 'love' : 'miss';
  }

  window.SNOW = {
    PROBABILITY, TIERS, CHARMS, ORDER, LAYOUTS, HINTS, SR, SNOW, PREVIEWS,
    FALLBACK, makeTimeline, rollOutcome
  };
})();
