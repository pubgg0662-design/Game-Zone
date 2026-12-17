/* Flag Master configuration: round slots by difficulty and scoring parameters.
   Each slot defines how many countries of that difficulty appear, the time
   limit and the points available. Default round: 10 flags, max 100 points. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  GZ.engines.flagConfig = {
    optionCount: 4,
    slots: [
      { difficulty: 'familiar', count: 4, timeLimitMs: 12000, basePoints: 8, fastBonus: 1, difficultyBonus: 0 },
      { difficulty: 'moderate', count: 4, timeLimitMs: 14000, basePoints: 8, fastBonus: 2, difficultyBonus: 0 },
      { difficulty: 'challenging', count: 2, timeLimitMs: 16000, basePoints: 8, fastBonus: 2, difficultyBonus: 2 }
    ],
    rulesVersion: 'flag-v2.0'
  };
})(typeof window !== 'undefined' ? window : globalThis);
