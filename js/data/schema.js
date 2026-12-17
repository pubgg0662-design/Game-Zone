/* GAMEZONE data schema (schemaVersion 2): shape, validators and recovery sanitising.
   Pure module: no storage access. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var U = GZ.util;
  var config = GZ.config;
  var GAME_IDS = config.GAME_IDS;

  function blank(nowIso) {
    var at = nowIso || GZ.timing.wallIso();
    return {
      schemaVersion: config.SCHEMA_VERSION,
      appVersion: config.APP_VERSION,
      createdAt: at,
      lastUpdatedAt: at,
      players: [],
      sessions: [],
      runs: [],
      bestScores: [],
      settings: { soundEnabled: true, reducedMotion: 'system' },
      activeSessionId: null
    };
  }

  function ok(value) {
    return { ok: true, value: value, error: null };
  }

  function bad(error) {
    return { ok: false, value: null, error: error };
  }

  /* Strict validators used for backups and imports. They do not repair data. */
  function strictPlayer(raw) {
    if (!U.isPlainObject(raw)) return bad('Player is not an object.');
    if (typeof raw.id !== 'string' || raw.id.length < 1 || raw.id.length > 80) return bad('Player id is invalid.');
    var nick = U.cleanNickname(raw.nickname);
    if (!nick.ok) return bad('Player nickname is invalid.');
    if (!U.isIso(raw.createdAt) || !U.isIso(raw.updatedAt)) return bad('Player timestamps are invalid.');
    if (raw.status !== 'active') return bad('Player status is invalid.');
    return ok({
      id: raw.id,
      nickname: nick.value,
      guest: raw.guest === true,
      legacy: raw.legacy === true,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      status: 'active'
    });
  }

  function strictSession(raw) {
    if (!U.isPlainObject(raw)) return bad('Session is not an object.');
    if (typeof raw.id !== 'string' || raw.id.length < 1 || raw.id.length > 80) return bad('Session id is invalid.');
    if (typeof raw.playerId !== 'string' || !raw.playerId) return bad('Session player is missing.');
    if (!U.isIso(raw.startedAt) || !U.isIso(raw.lastActivityAt)) return bad('Session timestamps are invalid.');
    if (raw.completedAt !== null && raw.completedAt !== undefined && !U.isIso(raw.completedAt)) return bad('Session end time is invalid.');
    if (raw.status !== 'active' && raw.status !== 'ended') return bad('Session status is invalid.');
    if (Date.parse(raw.lastActivityAt) < Date.parse(raw.startedAt) ||
        (raw.completedAt && Date.parse(raw.completedAt) < Date.parse(raw.startedAt))) {
      return bad('Session timestamps are out of order.');
    }
    return ok({
      id: raw.id,
      playerId: raw.playerId,
      startedAt: raw.startedAt,
      lastActivityAt: raw.lastActivityAt,
      completedAt: raw.completedAt || null,
      status: raw.status === 'active' && raw.completedAt ? 'ended' : raw.status
    });
  }

  function strictRun(raw) {
    if (!U.isPlainObject(raw)) return bad('Run is not an object.');
    if (typeof raw.id !== 'string' || raw.id.length < 1 || raw.id.length > 80) return bad('Run id is invalid.');
    if (typeof raw.playerId !== 'string' || !raw.playerId) return bad('Run player is missing.');
    if (raw.sessionId !== null && (typeof raw.sessionId !== 'string' || !raw.sessionId)) return bad('Run session is invalid.');
    if (GAME_IDS.indexOf(raw.gameId) === -1) return bad('Run game is not approved.');
    if (!U.isIso(raw.startedAt) || !U.isIso(raw.completedAt)) return bad('Run timestamps are invalid.');
    if (Date.parse(raw.completedAt) < Date.parse(raw.startedAt)) return bad('Run timestamps are out of order.');
    if (raw.status !== 'completed') return bad('Only completed runs can be stored.');
    if (!U.isIntInRange(raw.finalScore, 0, 100)) return bad('Run score must be a whole number from 0 to 100.');
    if (raw.maximumScore !== 100) return bad('Run maximum score must be 100.');
    if (raw.durationMs !== null && (!U.isInt(raw.durationMs) || raw.durationMs < 0)) return bad('Run duration is invalid.');
    if (!U.isPlainObject(raw.metrics)) return bad('Run metrics are missing.');
    if (typeof raw.rulesVersion !== 'string' || !raw.rulesVersion) return bad('Run rules version is missing.');
    var metrics;
    try {
      metrics = U.clone(raw.metrics);
    } catch (error) {
      return bad('Run metrics cannot be stored.');
    }
    return ok({
      id: raw.id,
      playerId: raw.playerId,
      sessionId: raw.sessionId === undefined ? null : raw.sessionId,
      gameId: raw.gameId,
      startedAt: raw.startedAt,
      completedAt: raw.completedAt,
      durationMs: raw.durationMs === undefined ? null : raw.durationMs,
      finalScore: raw.finalScore,
      maximumScore: 100,
      metrics: metrics,
      rulesVersion: raw.rulesVersion,
      status: 'completed'
    });
  }

  function strictBest(raw) {
    if (!U.isPlainObject(raw)) return bad('Best score is not an object.');
    if (typeof raw.playerId !== 'string' || !raw.playerId) return bad('Best score player is missing.');
    if (GAME_IDS.indexOf(raw.gameId) === -1) return bad('Best score game is not approved.');
    if (!U.isIntInRange(raw.bestScore, 0, 100)) return bad('Best score must be a whole number from 0 to 100.');
    if (raw.bestRunId !== null && (typeof raw.bestRunId !== 'string' || !raw.bestRunId)) return bad('Best run reference is invalid.');
    if (!U.isIso(raw.achievedAt)) return bad('Best score time is invalid.');
    if (raw.durationMs !== null && (!U.isInt(raw.durationMs) || raw.durationMs < 0)) return bad('Best score duration is invalid.');
    return ok({
      playerId: raw.playerId,
      gameId: raw.gameId,
      bestScore: raw.bestScore,
      bestRunId: raw.bestRunId === undefined ? null : raw.bestRunId,
      achievedAt: raw.achievedAt,
      durationMs: raw.durationMs === undefined ? null : raw.durationMs
    });
  }

  function cleanSettings(raw, base) {
    var settings = base || { soundEnabled: true, reducedMotion: 'system' };
    if (U.isPlainObject(raw)) {
      if (typeof raw.soundEnabled === 'boolean') settings.soundEnabled = raw.soundEnabled;
      if (raw.reducedMotion === 'reduce' || raw.reducedMotion === 'system') settings.reducedMotion = raw.reducedMotion;
    }
    return settings;
  }

  /* Lenient sanitizer used on every load and save. It repairs what it can and
     drops records that cannot be trusted, so corrupt data never crashes the app. */
  function sanitizeState(raw, nowIso) {
    var at = nowIso || GZ.timing.wallIso();
    var state = blank(at);
    if (!U.isPlainObject(raw)) return state;

    if (U.isIso(raw.createdAt)) state.createdAt = raw.createdAt;
    if (U.isIso(raw.lastUpdatedAt)) state.lastUpdatedAt = raw.lastUpdatedAt;
    if (typeof raw.appVersion === 'string') state.appVersion = raw.appVersion;
    state.settings = cleanSettings(raw.settings, state.settings);

    var playerIndex = Object.create(null);
    (Array.isArray(raw.players) ? raw.players : []).forEach(function (item) {
      if (!U.isPlainObject(item) || typeof item.id !== 'string' || !item.id || playerIndex[item.id]) return;
      var valid = strictPlayer(item);
      var player;
      if (valid.ok) player = valid.value;
      else if (typeof item.id === 'string' && item.id.length <= 80) {
        var nick = U.cleanNickname(item.nickname);
        player = {
          id: item.id,
          nickname: nick.ok ? nick.value : config.GUEST_NICKNAME,
          guest: item.guest === true || !nick.ok,
          legacy: item.legacy === true,
          createdAt: U.isIso(item.createdAt) ? item.createdAt : at,
          updatedAt: U.isIso(item.updatedAt) ? item.updatedAt : at,
          status: 'active'
        };
      }
      if (player) {
        playerIndex[player.id] = player;
        state.players.push(player);
      }
    });

    var sessionIndex = Object.create(null);
    (Array.isArray(raw.sessions) ? raw.sessions : []).forEach(function (item) {
      var valid = strictSession(item);
      if (!valid.ok) return;
      var session = valid.value;
      if (!playerIndex[session.playerId] || sessionIndex[session.id]) return;
      sessionIndex[session.id] = session;
      state.sessions.push(session);
    });

    var runIndex = Object.create(null);
    (Array.isArray(raw.runs) ? raw.runs : []).forEach(function (item) {
      var valid = strictRun(item);
      if (!valid.ok) return;
      var run = valid.value;
      if (!playerIndex[run.playerId] || runIndex[run.id]) return;
      if (run.sessionId && sessionIndex[run.sessionId] && sessionIndex[run.sessionId].playerId !== run.playerId) return;
      if (run.sessionId && !sessionIndex[run.sessionId]) run.sessionId = null;
      runIndex[run.id] = run;
      state.runs.push(run);
    });

    var bestIndex = Object.create(null);
    (Array.isArray(raw.bestScores) ? raw.bestScores : []).forEach(function (item) {
      var valid = strictBest(item);
      if (!valid.ok) return;
      var best = valid.value;
      var owner = playerIndex[best.playerId];
      if (!owner) return;
      if (best.bestRunId) {
        var bestRun = runIndex[best.bestRunId];
        if (!bestRun || bestRun.playerId !== best.playerId || bestRun.gameId !== best.gameId ||
            bestRun.finalScore !== best.bestScore || bestRun.completedAt !== best.achievedAt ||
            bestRun.durationMs !== best.durationMs) {
          /* Preserve older local bests whose run history was already lost.
             Export converts these legacy rows to explicit synthetic runs.
             Imported backups remain strict in validateData() below. */
          best.bestRunId = null;
          owner.legacy = true;
        }
      } else {
        owner.legacy = true;
      }
      var key = best.playerId + '|' + best.gameId;
      var existing = bestIndex[key];
      if (existing) {
        var better = best.bestScore > existing.bestScore ||
          (best.bestScore === existing.bestScore && (best.durationMs !== null || existing.durationMs === null) &&
            (existing.durationMs === null || (best.durationMs !== null && best.durationMs < existing.durationMs)));
        if (!better) return;
      }
      bestIndex[key] = best;
    });
    Object.keys(bestIndex).forEach(function (key) { state.bestScores.push(bestIndex[key]); });

    /* Exactly one active session may exist, and only if it is referenced. */
    var activeId = typeof raw.activeSessionId === 'string' ? raw.activeSessionId : null;
    if (activeId && sessionIndex[activeId] && sessionIndex[activeId].status === 'active') {
      state.activeSessionId = activeId;
    }
    state.sessions.forEach(function (session) {
      if (session.status === 'active' && session.id !== state.activeSessionId) {
        session.status = 'ended';
        session.completedAt = session.completedAt || session.lastActivityAt || at;
      }
    });

    return state;
  }

  /* Strict validation for backup data. Returns a normalised copy or a list of errors. */
  function validateData(data) {
    var errors = [];
    if (!U.isPlainObject(data)) return { ok: false, errors: ['Backup data is missing.'], value: null };

    var players = [];
    var sessions = [];
    var runs = [];
    var bests = [];
    var playerIds = Object.create(null);
    var playerById = Object.create(null);
    var sessionById = Object.create(null);
    var runIds = Object.create(null);
    var bestKeys = Object.create(null);

    function list(name, limit) {
      if (!Array.isArray(data[name])) {
        errors.push('Backup ' + name + ' list is missing.');
        return [];
      }
      if (data[name].length > limit) {
        errors.push('Backup ' + name + ' list is too large.');
        return [];
      }
      return data[name];
    }

    list('players', 1000).forEach(function (item, index) {
      var valid = strictPlayer(item);
      if (!valid.ok) { errors.push('Player ' + (index + 1) + ': ' + valid.error); return; }
      if (playerIds[valid.value.id]) { errors.push('Player ' + (index + 1) + ': duplicate id.'); return; }
      playerIds[valid.value.id] = true;
      playerById[valid.value.id] = valid.value;
      players.push(valid.value);
    });

    list('sessions', 5000).forEach(function (item, index) {
      var valid = strictSession(item);
      if (!valid.ok) { errors.push('Session ' + (index + 1) + ': ' + valid.error); return; }
      if (sessionById[valid.value.id]) { errors.push('Session ' + (index + 1) + ': duplicate id.'); return; }
      if (!playerIds[valid.value.playerId]) { errors.push('Session ' + (index + 1) + ': player is missing.'); return; }
      sessionById[valid.value.id] = valid.value;
      sessions.push(valid.value);
    });

    list('runs', 5000).forEach(function (item, index) {
      var valid = strictRun(item);
      if (!valid.ok) { errors.push('Run ' + (index + 1) + ': ' + valid.error); return; }
      if (runIds[valid.value.id]) { errors.push('Run ' + (index + 1) + ': duplicate id.'); return; }
      if (!playerIds[valid.value.playerId]) { errors.push('Run ' + (index + 1) + ': player is missing.'); return; }
      if (valid.value.sessionId && !sessionById[valid.value.sessionId]) {
        errors.push('Run ' + (index + 1) + ': session is missing.');
        return;
      }
      if (valid.value.sessionId && sessionById[valid.value.sessionId].playerId !== valid.value.playerId) {
        errors.push('Run ' + (index + 1) + ': session belongs to a different player.');
        return;
      }
      runIds[valid.value.id] = valid.value;
      runs.push(valid.value);
    });

    list('bestScores', 4000).forEach(function (item, index) {
      var valid = strictBest(item);
      if (!valid.ok) { errors.push('Best score ' + (index + 1) + ': ' + valid.error); return; }
      var owner = playerById[valid.value.playerId];
      if (!owner) { errors.push('Best score ' + (index + 1) + ': player is missing.'); return; }
      var key = valid.value.playerId + '|' + valid.value.gameId;
      if (bestKeys[key]) { errors.push('Best score ' + (index + 1) + ': duplicate player and game.'); return; }
      if (valid.value.bestRunId) {
        var run = runIds[valid.value.bestRunId];
        if (!run || run.playerId !== valid.value.playerId || run.gameId !== valid.value.gameId ||
            run.finalScore !== valid.value.bestScore || run.completedAt !== valid.value.achievedAt ||
            run.durationMs !== valid.value.durationMs) {
          errors.push('Best score ' + (index + 1) + ': the run it points to is missing or does not match.');
          return;
        }
      } else {
        errors.push('Best score ' + (index + 1) + ': a matching completed run is required.');
        return;
      }
      bestKeys[key] = true;
      bests.push(valid.value);
    });

    var settings = cleanSettings(data.settings, { soundEnabled: true, reducedMotion: 'system' });
    if (errors.length) return { ok: false, errors: errors, value: null };
    return {
      ok: true,
      errors: [],
      value: { players: players, sessions: sessions, runs: runs, bestScores: bests, settings: settings }
    };
  }

  GZ.schema = {
    blank: blank,
    sanitizeState: sanitizeState,
    validateData: validateData,
    validators: {
      player: strictPlayer,
      session: strictSession,
      run: strictRun,
      best: strictBest
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
