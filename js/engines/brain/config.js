/* Brain Twister configuration. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  /* Blueprint: every round uses the same category and difficulty mix, in
     order from easier to harder. Tune balance here without editing the bank. */
  GZ.engines.brainConfig = {
    questionCount: 10,
    timePerQuestionMs: 20000,
    basePoints: 8,
    speedBonus: 2,
    /* brain-v3.0: 8000 ms bonus window, 4-difficulty bank (600 questions).
       Blueprint covers all 12 cells with 10 slots; expert gets riddles+logic.
       The 600-question bank is bundled locally in js/data/questions.js. */
    speedThresholdMs: 8000,
    rulesVersion: 'brain-v3.0',
    blueprint: [
      { category: 'numbers', difficulty: 1 },
      { category: 'logic', difficulty: 1 },
      { category: 'riddles', difficulty: 1 },
      { category: 'numbers', difficulty: 2 },
      { category: 'logic', difficulty: 2 },
      { category: 'riddles', difficulty: 2 },
      { category: 'numbers', difficulty: 3 },
      { category: 'logic', difficulty: 3 },
      { category: 'riddles', difficulty: 4 },
      { category: 'logic', difficulty: 4 }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
