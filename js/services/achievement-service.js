/* GAMEZONE achievement service.
   Ranges, names and messages come from the project plan and are not edited.
   A final title is issued only when all four games have a valid best score. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;
  var U = GZ.util;

  var TIERS = [
    { id: 'rookie-player', min: 0, max: 79, name: 'Rookie Player', message: 'Your arcade journey begins!' },
    { id: 'quick-learner', min: 80, max: 159, name: 'Quick Learner', message: 'You\'re getting the hang of it.' },
    { id: 'brain-challenger', min: 160, max: 239, name: 'Brain Challenger', message: 'Great effort across the games!' },
    { id: 'arcade-pro', min: 240, max: 319, name: 'Arcade Pro', message: 'You\'re a strong all-round player!' },
    { id: 'master-gamer', min: 320, max: 379, name: 'Master Gamer', message: 'Excellent performance!' },
    { id: 'gamezone-champion', min: 380, max: 400, name: 'GAMEZONE Champion', message: 'An outstanding arcade score!' }
  ];

  function publicTier(tier, index) {
    if (!tier) return null;
    return {
      id: tier.id,
      name: tier.name,
      min: tier.min,
      max: tier.max,
      range: { min: tier.min, max: tier.max },
      message: tier.message,
      index: index
    };
  }

  function tierIndexFor(score) {
    var value = U.clamp(Number(score) || 0, 0, 400);
    for (var i = 0; i < TIERS.length; i++) {
      if (value >= TIERS[i].min && value <= TIERS[i].max) return i;
    }
    return TIERS.length - 1;
  }

  /* Achievement for a combined score of 0 to 400, with progress to the next tier. */
  function tierFor(score) {
    var value = U.clamp(Math.round(Number(score) || 0), 0, 400);
    var index = tierIndexFor(value);
    var tier = TIERS[index];
    var next = TIERS[index + 1] || null;
    return {
      id: tier.id,
      name: tier.name,
      min: tier.min,
      max: tier.max,
      range: { min: tier.min, max: tier.max },
      message: tier.message,
      index: index,
      total: value,
      next: publicTier(next, index + 1),
      pointsToNext: next ? next.min - value : 0,
      progress: {
        nextId: next ? next.id : null,
        nextName: next ? next.name : null,
        pointsNeeded: next ? next.min - value : 0,
        percent: Math.round(((value - tier.min) / (tier.max - tier.min + 1)) * 100)
      }
    };
  }

  /* bests: {memory: n, reflex: n, brain: n, flag: n}; missing games are undefined or null.
     Returns the combined total of played games, the final achievement only when
     all four games have valid bests, and a clearly separated preview otherwise. */
  function evaluate(bests) {
    var source = bests || {};
    var playedGames = [];
    var missingGames = [];
    var total = 0;
    var scores = {};
    config.GAME_IDS.forEach(function (gameId) {
      var value = source[gameId];
      if (U.isIntInRange(value, 0, 100)) {
        playedGames.push(gameId);
        scores[gameId] = value;
        total += value;
      } else {
        missingGames.push(gameId);
      }
    });
    var tier = tierFor(total);
    var eligible = playedGames.length === config.GAME_IDS.length;
    return {
      eligible: eligible,
      total: total,
      maxTotal: 400,
      playedGames: playedGames,
      missingGames: missingGames,
      gamesPlayed: playedGames.length,
      gamesNeeded: config.GAME_IDS.length - playedGames.length,
      scores: scores,
      achievement: eligible ? {
        id: tier.id,
        name: tier.name,
        min: tier.min,
        max: tier.max,
        range: { min: tier.min, max: tier.max },
        message: tier.message
      } : null,
      preview: {
        id: tier.id,
        name: tier.name,
        min: tier.min,
        max: tier.max,
        message: tier.message
      },
      next: tier.next,
      pointsToNext: tier.pointsToNext,
      progress: {
        nextId: tier.next ? tier.next.id : null,
        nextName: tier.next ? tier.next.name : null,
        pointsNeeded: tier.pointsToNext,
        gamesPlayed: playedGames.length,
        gamesNeeded: config.GAME_IDS.length - playedGames.length
      }
    };
  }

  GZ.achievements = {
    tiers: TIERS.map(function (tier, index) { return publicTier(tier, index); }),
    tierFor: tierFor,
    evaluate: evaluate
  };
})(typeof window !== 'undefined' ? window : globalThis);
