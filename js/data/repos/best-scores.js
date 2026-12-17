/* Best-score repository: one best score per player per game.
   A higher score replaces the best. A lower or equal score never creates a
   new best row. When the score is equal and the new run is faster, the stored
   best run time and reference are updated (so leaderboard time tie-breaks use
   the fastest run that reached the best score); it is not a new personal best. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.repos = GZ.repos || {};

  GZ.repos.bestScores = {
    find: function (doc, playerId, gameId) {
      for (var i = 0; i < doc.bestScores.length; i++) {
        var item = doc.bestScores[i];
        if (item.playerId === playerId && item.gameId === gameId) return item;
      }
      return null;
    },

    forPlayer: function (doc, playerId) {
      return doc.bestScores.filter(function (item) { return item.playerId === playerId; });
    },

    forGame: function (doc, gameId) {
      return doc.bestScores.filter(function (item) { return item.gameId === gameId; });
    },

    setIfBetter: function (doc, entry) {
      var existing = GZ.repos.bestScores.find(doc, entry.playerId, entry.gameId);
      var previousBest = existing ? existing.bestScore : null;
      var newDuration = entry.durationMs === undefined ? null : entry.durationMs;
      var isPersonalBest = !existing || entry.score > existing.bestScore;
      var improvedTime = false;
      if (!existing) {
        doc.bestScores.push({
          playerId: entry.playerId,
          gameId: entry.gameId,
          bestScore: entry.score,
          bestRunId: entry.runId,
          achievedAt: entry.at,
          durationMs: newDuration
        });
      } else if (isPersonalBest) {
        existing.bestScore = entry.score;
        existing.bestRunId = entry.runId;
        existing.achievedAt = entry.at;
        existing.durationMs = newDuration;
      } else if (entry.score === existing.bestScore &&
        newDuration !== null && existing.durationMs !== null && newDuration < existing.durationMs) {
        existing.bestRunId = entry.runId;
        existing.durationMs = newDuration;
        existing.achievedAt = entry.at;
        improvedTime = true;
      }
      return {
        isPersonalBest: isPersonalBest,
        improvedTime: improvedTime,
        previousBest: previousBest,
        best: GZ.repos.bestScores.find(doc, entry.playerId, entry.gameId)
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
