/* GAMEZONE leaderboard service. Rankings are derived from the stored best
   scores every time they are requested, so no duplicate board data exists.
   Ordering is deterministic: score, then time, then date achieved, then id. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;

  function cmpText(a, b) {
    var left = String(a || '');
    var right = String(b || '');
    return left < right ? -1 : left > right ? 1 : 0;
  }

  function limitOf(options) {
    var requested = options && options.limit;
    if (typeof requested === 'number' && isFinite(requested) && requested > 0) return Math.floor(requested);
    return config.LEADERBOARD_LIMIT || 10;
  }

  function playerOf(doc, id) {
    for (var i = 0; i < doc.players.length; i++) {
      if (doc.players[i].id === id) return doc.players[i];
    }
    return null;
  }

  /* Null durations sort after real durations; smaller is better. */
  function cmpDuration(a, b) {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    return a - b;
  }

  function bestsByPlayer(doc, playerId) {
    var map = {};
    doc.bestScores.forEach(function (best) {
      if (best.playerId === playerId) map[best.gameId] = best;
    });
    return map;
  }

  /* Overall board: only players with a valid best score in all four games. */
  function overall(doc, options) {
    var rows = [];
    doc.players.forEach(function (player) {
      var map = bestsByPlayer(doc, player.id);
      var total = 0;
      var complete = true;
      var durationMs = 0;
      var durationKnown = true;
      var achievedAt = '';
      var games = {};
      config.GAME_IDS.forEach(function (gameId) {
        var best = map[gameId];
        if (!best) {
          complete = false;
          return;
        }
        total += best.bestScore;
        games[gameId] = best.bestScore;
        if (best.durationMs === null || best.durationMs === undefined) durationKnown = false;
        else durationMs += best.durationMs;
        if (!achievedAt || best.achievedAt > achievedAt) achievedAt = best.achievedAt;
      });
      if (!complete) return;
      rows.push({
        playerId: player.id,
        nickname: player.nickname,
        isGuest: player.guest === true,
        score: total,
        games: games,
        durationMs: durationKnown ? durationMs : null,
        achievedAt: achievedAt,
        createdAt: player.createdAt
      });
    });

    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var byTime = cmpDuration(a.durationMs, b.durationMs);
      if (byTime !== 0) return byTime;
      var byDate = cmpText(a.achievedAt, b.achievedAt);
      if (byDate !== 0) return byDate;
      var byCreated = cmpText(a.createdAt, b.createdAt);
      if (byCreated !== 0) return byCreated;
      return cmpText(a.playerId, b.playerId);
    });

    var limit = limitOf(options);
    return rows.slice(0, limit).map(function (row, index) {
      var copy = {};
      Object.keys(row).forEach(function (key) { copy[key] = row[key]; });
      copy.rank = index + 1;
      return copy;
    });
  }

  /* One board per game: each player's best score for that game. */
  function game(doc, gameId, options) {
    var rows = [];
    doc.bestScores.forEach(function (best) {
      if (best.gameId !== gameId) return;
      var player = playerOf(doc, best.playerId);
      if (!player) return;
      rows.push({
        playerId: player.id,
        nickname: player.nickname,
        isGuest: player.guest === true,
        gameId: gameId,
        score: best.bestScore,
        durationMs: best.durationMs === undefined ? null : best.durationMs,
        achievedAt: best.achievedAt,
        createdAt: player.createdAt
      });
    });

    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var byTime = cmpDuration(a.durationMs, b.durationMs);
      if (byTime !== 0) return byTime;
      var byDate = cmpText(a.achievedAt, b.achievedAt);
      if (byDate !== 0) return byDate;
      var byCreated = cmpText(a.createdAt, b.createdAt);
      if (byCreated !== 0) return byCreated;
      return cmpText(a.playerId, b.playerId);
    });

    var limit = limitOf(options);
    return rows.slice(0, limit).map(function (row, index) {
      var copy = {};
      Object.keys(row).forEach(function (key) { copy[key] = row[key]; });
      copy.rank = index + 1;
      return copy;
    });
  }

  /* Progress view: visitors who have not finished all four games yet.
     They are never ranked on the overall board. */
  function progress(doc, options) {
    var rows = [];
    doc.players.forEach(function (player) {
      var map = bestsByPlayer(doc, player.id);
      var scores = {};
      var played = [];
      var total = 0;
      config.GAME_IDS.forEach(function (gameId) {
        if (map[gameId]) {
          played.push(gameId);
          scores[gameId] = map[gameId].bestScore;
          total += map[gameId].bestScore;
        }
      });
      if (!played.length || played.length === config.GAME_IDS.length) return;
      rows.push({
        playerId: player.id,
        nickname: player.nickname,
        isGuest: player.guest === true,
        gamesPlayed: played.length,
        playedGames: played,
        missingGames: config.GAME_IDS.filter(function (id) { return played.indexOf(id) === -1; }),
        scores: scores,
        partialTotal: total,
        createdAt: player.createdAt
      });
    });

    rows.sort(function (a, b) {
      if (b.partialTotal !== a.partialTotal) return b.partialTotal - a.partialTotal;
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      var byCreated = cmpText(a.createdAt, b.createdAt);
      if (byCreated !== 0) return byCreated;
      return cmpText(a.playerId, b.playerId);
    });

    var limit = limitOf(options);
    return rows.slice(0, limit);
  }

  /* Bests, partial total and eligibility for one visitor. */
  function summaryForPlayer(doc, playerId) {
    var map = playerId ? bestsByPlayer(doc, playerId) : {};
    var bests = {};
    var played = [];
    var missing = [];
    var total = 0;
    config.GAME_IDS.forEach(function (gameId) {
      if (map[gameId]) {
        bests[gameId] = map[gameId].bestScore;
        played.push(gameId);
        total += map[gameId].bestScore;
      } else {
        missing.push(gameId);
      }
    });
    return {
      playerId: playerId || null,
      bests: bests,
      total: total,
      playedGames: played,
      missingGames: missing,
      gamesPlayed: played.length,
      eligible: !!playerId && played.length === config.GAME_IDS.length,
      entries: map
    };
  }

  GZ.leaderboard = {
    overall: overall,
    game: game,
    progress: progress,
    summaryForPlayer: summaryForPlayer
  };
})(typeof window !== 'undefined' ? window : globalThis);
