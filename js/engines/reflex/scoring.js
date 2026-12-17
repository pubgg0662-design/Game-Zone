/* Reflex Rush scoring (active rules version reflex-v2.1).
   Each valid attempt earns:
     round(pointsPerAttempt × clamp((maxMeasureMs − ms) / (maxMeasureMs − targetMs), 0, 1))
   targetMs or faster gets the full pointsPerAttempt; maxMeasureMs or slower gets 0.
   Phase 3 default maxMeasureMs: 800 ms (rules version reflex-v2.1).
   A false start earns 0. Round score = sum of attempt points, clamped to 0…100.
   With 5 attempts × 20 points, one attempt can add at most 20% of the final score. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function scoreFor(ms, config) {
    var cfg = config || GZ.engines.reflexConfig;
    if (typeof ms !== 'number' || !isFinite(ms) || ms < 0) return 0;
    var ratio = (cfg.maxMeasureMs - ms) / (cfg.maxMeasureMs - cfg.targetMs);
    var clamped = Math.max(0, Math.min(1, ratio));
    return Math.round(cfg.pointsPerAttempt * clamped);
  }

  function compute(attempts, config) {
    var cfg = config || GZ.engines.reflexConfig;
    var total = 0;
    var bestMs = null;
    var sumMs = 0;
    var valid = 0;
    var falseStarts = 0;
    (attempts || []).forEach(function (attempt) {
      if (attempt.falseStart) {
        falseStarts += 1;
        return;
      }
      valid += 1;
      total += attempt.points || 0;
      if (typeof attempt.ms === 'number') {
        sumMs += attempt.ms;
        if (bestMs === null || attempt.ms < bestMs) bestMs = attempt.ms;
      }
    });
    return {
      total: Math.max(0, Math.min(100, total)),
      max: 100,
      validAttempts: valid,
      falseStarts: falseStarts,
      bestMs: bestMs,
      averageMs: valid > 0 ? Math.round(sumMs / valid) : null,
      rulesVersion: cfg.rulesVersion
    };
  }

  GZ.engines.reflexScoring = { scoreFor: scoreFor, compute: compute };
})(typeof window !== 'undefined' ? window : globalThis);
