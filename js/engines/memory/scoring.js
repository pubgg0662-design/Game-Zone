/* Memory Match scoring (rules version memory-v2.0).
   score = pairsFound × pointsPerPair
         + round(timeBonusMax × clamp((timeCapMs − elapsedMs) / (timeCapMs − timeParMs), 0, 1))  [completed rounds only]
         + (cleanBonus when the round is fully cleared with 0 mistakes)
         − mistakes × mistakePenalty
   clamped to 0…100. Default maximum: 18 × 4 + 18 + 10 = 100.
   A round that ends on the level clock keeps only pairs × points − penalties. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function compute(metrics, config) {
    var cfg = config || GZ.engines.memoryConfig;
    var s = cfg.scoring;
    var pairs = Math.max(0, metrics && metrics.pairsFound ? metrics.pairsFound : 0);
    var mistakes = Math.max(0, metrics && metrics.mistakes ? metrics.mistakes : 0);
    var elapsed = Math.max(0, metrics && metrics.elapsedMs ? metrics.elapsedMs : 0);
    var completed = !!(metrics && metrics.completed === true);

    var base = pairs * s.pointsPerPair;
    var ratio = (s.timeCapMs - elapsed) / (s.timeCapMs - s.timeParMs);
    /* Speed and clean bonuses are awarded only when all levels are cleared. */
    var timeBonus = completed ? Math.round(s.timeBonusMax * Math.max(0, Math.min(1, ratio))) : 0;
    var cleanBonus = completed && mistakes === 0 ? s.cleanBonus : 0;
    var penalty = mistakes * s.mistakePenalty;
    var total = Math.max(0, Math.min(s.maxScore || 100, Math.round(base + timeBonus + cleanBonus - penalty)));

    return {
      total: total,
      max: s.maxScore || 100,
      base: base,
      timeBonus: timeBonus,
      cleanBonus: cleanBonus,
      penalty: penalty,
      rulesVersion: cfg.rulesVersion
    };
  }

  GZ.engines.memoryScoring = { compute: compute };
})(typeof window !== 'undefined' ? window : globalThis);
