/* Flag Master scoring (rules version flag-v2.0).
   Correct answer: slot.basePoints + slot.difficultyBonus
     + slot.fastBonus when answered within half of the slot time limit.
   Wrong or unanswered: 0 points.
   score = clamp(sum of points, 0, 100).
   Default slots: familiar 4 × (8+1) = 36, moderate 4 × (8+2) = 40,
   challenging 2 × (8+2+2) = 24. Total maximum = 100. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function isFast(elapsedMs, slot) {
    return elapsedMs <= slot.timeLimitMs / 2;
  }

  function questionPoints(correct, elapsedMs, slot) {
    if (!correct) return 0;
    return slot.basePoints + (slot.difficultyBonus || 0) + (isFast(elapsedMs, slot) ? slot.fastBonus : 0);
  }

  function compute(answers, config) {
    var cfg = config || GZ.engines.flagConfig;
    var total = 0;
    var correct = 0;
    var incorrect = 0;
    var timedOut = 0;
    (answers || []).forEach(function (entry) {
      total += entry.points || 0;
      if (entry.correct) correct += 1;
      else if (entry.timedOut) timedOut += 1;
      else incorrect += 1;
    });
    return {
      total: Math.max(0, Math.min(100, total)),
      max: 100,
      correct: correct,
      incorrect: incorrect,
      timedOut: timedOut,
      rulesVersion: cfg.rulesVersion
    };
  }

  GZ.engines.flagScoring = {
    isFast: isFast,
    questionPoints: questionPoints,
    compute: compute
  };
})(typeof window !== 'undefined' ? window : globalThis);
