/* Memory Match configuration: levels and scoring parameters.
   Level progression is data, not code: change levels here to add or remove a level. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  GZ.engines.memoryConfig = {
    symbols: ['star', 'bolt', 'ring', 'triangle', 'plus', 'crescent', 'diamond', 'zigzag'],
    levels: [
      { pairs: 4, timeLimitMs: 45000, difficulty: 1 },
      { pairs: 6, timeLimitMs: 60000, difficulty: 2 },
      { pairs: 8, timeLimitMs: 80000, difficulty: 3 }
    ],
    matchDelayMs: 180,
    mismatchDelayMs: 760,
    rulesVersion: 'memory-v2.0',
    scoring: {
      pointsPerPair: 4,
      timeParMs: 90000,
      timeCapMs: 170000,
      timeBonusMax: 18,
      cleanBonus: 10,
      mistakePenalty: 2,
      maxScore: 100
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
