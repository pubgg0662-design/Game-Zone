/* Brain Twister scoring (active rules version brain-v3.0).
   Correct answers earn basePoints, plus speedBonus within the configured time window.
   Wrong or unanswered questions earn 0 points. The raw score is normalised to 0–100.
   The current round has 10 questions worth up to 10 points each, with an 8-second speed window. */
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
