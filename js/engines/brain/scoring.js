/* Brain Twister scoring (rules version brain-v2.0).
   Correct answer: basePoints, plus speedBonus when answered within speedThresholdMs.
   Wrong or unanswered: 0 points.
   score = round(rawPoints / (questionCount × (basePoints + speedBonus)) × 100), clamped 0…100.
   Default: 10 questions × (8 + 2) = 100 maximum.
   Phase 3 default speedThresholdMs: 8000 ms (rules version brain-v2.1). */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function questionPoints(elapsedMs, config) {
    var cfg = config || GZ.engines.brainConfig;
    return elapsedMs <= cfg.speedThresholdMs ? cfg.basePoints + cfg.speedBonus : cfg.basePoints;
  }

  function normalize(rawPoints, questionCount, config) {
    var cfg = config || GZ.engines.brainConfig;
    var maxPer = cfg.basePoints + cfg.speedBonus;
    var maxRaw = questionCount * maxPer;
    if (!maxRaw) return 0;
    return Math.max(0, Math.min(100, Math.round((rawPoints / maxRaw) * 100)));
  }

  GZ.engines.brainScoring = {
    questionPoints: questionPoints,
    normalize: normalize
  };
})(typeof window !== 'undefined' ? window : globalThis);
