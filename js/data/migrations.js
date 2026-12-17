/* GAMEZONE data migrations.
   v1 (frontend phase 1): one device document {sound, bests, played, runs}.
   v2: players, sessions, completed runs, per-player best scores, settings. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var U = GZ.util;
  var config = GZ.config;

  function looksLikeV1(raw) {
    return U.isPlainObject(raw) && raw.schemaVersion === undefined &&
      (U.isPlainObject(raw.bests) || Array.isArray(raw.runs) || typeof raw.sound === 'boolean');
  }

  /* Converts the phase 1 device record into a single legacy guest player with
     an ended session, completed runs and best scores. Sound preference is kept. */
  function fromV1(old, nowIso) {
    var at = nowIso || GZ.timing.wallIso();
    var state = GZ.schema.blank(at);
    if (!U.isPlainObject(old)) return state;

    if (typeof old.sound === 'boolean') state.settings.soundEnabled = old.sound;

    var player = {
      id: U.uid('pl'),
      nickname: config.GUEST_NICKNAME,
      guest: true,
      legacy: true,
      createdAt: at,
      updatedAt: at,
      status: 'active'
    };
    var sessionId = U.uid('ses');
    var session = {
      id: sessionId,
      playerId: player.id,
      startedAt: at,
      lastActivityAt: at,
      completedAt: at,
      status: 'ended'
    };

    var bestRunByGame = {};
    (Array.isArray(old.runs) ? old.runs : []).forEach(function (run) {
      if (!U.isPlainObject(run) || config.GAME_IDS.indexOf(run.game) === -1) return;
      if (typeof run.score !== 'number' || !isFinite(run.score)) return;
      var score = U.clamp(Math.round(run.score), 0, 100);
      var when = U.isIso(run.at) ? run.at : at;
      var id = U.uid('run');
      state.runs.push({
        id: id,
        playerId: player.id,
        sessionId: sessionId,
        gameId: run.game,
        startedAt: when,
        completedAt: when,
        durationMs: null,
        finalScore: score,
        maximumScore: 100,
        metrics: {
          legacy: true,
          initials: typeof run.initials === 'string' ? run.initials.slice(0, 12) : null
        },
        rulesVersion: 'legacy-v1',
        status: 'completed'
      });
      var current = bestRunByGame[run.game];
      if (!current || score > current.score || (score === current.score && when > current.at)) {
        bestRunByGame[run.game] = { id: id, score: score, at: when };
      }
    });

    config.GAME_IDS.forEach(function (game) {
      var played = U.isPlainObject(old.played) && old.played[game] === true;
      var rawBest = U.isPlainObject(old.bests) && typeof old.bests[game] === 'number' && isFinite(old.bests[game])
        ? old.bests[game]
        : null;
      /* The old blank record stored 0 for every game. Only keep a game that was
         actually played, or that has a positive best score. */
      var hasBest = rawBest !== null && (played || rawBest > 0);
      if (!hasBest && !played) return;
      var score = rawBest !== null ? U.clamp(Math.round(rawBest), 0, 100) : 0;
      var match = bestRunByGame[game];
      var exact = match && match.score === score ? match : null;
      state.bestScores.push({
        playerId: player.id,
        gameId: game,
        bestScore: score,
        bestRunId: exact ? exact.id : null,
        achievedAt: exact ? exact.at : at,
        durationMs: null
      });
    });

    if (!state.bestScores.length && !state.runs.length) return state;

    state.players.push(player);
    state.sessions.push(session);
    return state;
  }

  /* Returns {state, from} for any supported raw document. Throws for unknown versions. */
  function run(raw, nowIso) {
    var at = nowIso || GZ.timing.wallIso();
    if (raw === null || raw === undefined) {
      return { state: GZ.schema.blank(at), from: null };
    }
    if (!U.isPlainObject(raw)) throw new Error('Saved data is not an object.');
    if (raw.schemaVersion === config.SCHEMA_VERSION) {
      return { state: GZ.schema.sanitizeState(raw, at), from: config.SCHEMA_VERSION };
    }
    if (looksLikeV1(raw)) {
      return { state: GZ.schema.sanitizeState(fromV1(raw, at), at), from: 1 };
    }
    throw new Error('Unsupported schema version: ' + String(raw.schemaVersion));
  }

  GZ.migrations = {
    CURRENT: config.SCHEMA_VERSION,
    looksLikeV1: looksLikeV1,
    fromV1: fromV1,
    run: run
  };
})(typeof window !== 'undefined' ? window : globalThis);
