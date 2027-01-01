/* GAMEZONE backup, restore and full reset service.
   Exports a versioned JSON backup. Imports are validated in full before any
   existing record is touched, then merged or replaced after confirmation. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;
  var U = GZ.util;

  var FORMAT = 'gamezone-backup';

  function exportBackup() {
    var state = GZ.db.getState();
    var players = U.clone(state.players);
    var runs = U.clone(state.runs);
    var bestScores = U.clone(state.bestScores);
    var playerById = Object.create(null);
    players.forEach(function (player) { playerById[player.id] = player; });

    /* Older v1 imports could contain a best score without its original run.
       Give that historical score a matching synthetic run in the export so
       every imported best is now backed by a verifiable completed run. */
    bestScores.forEach(function (best) {
      if (best.bestRunId) {
        var linked = runs.filter(function (run) { return run.id === best.bestRunId; })[0];
        if (!linked || linked.playerId !== best.playerId || linked.gameId !== best.gameId ||
            linked.finalScore !== best.bestScore || linked.completedAt !== best.achievedAt ||
            linked.durationMs !== best.durationMs) {
          throw new Error('A saved best score has an invalid run reference. Export was stopped.');
        }
        return;
      }
      var owner = playerById[best.playerId];
      if (!owner || owner.legacy !== true) {
        throw new Error('A saved best score is missing its completed run. Export was stopped.');
      }
      var id = U.uid('legacy-run');
      runs.push({
        id: id,
        playerId: best.playerId,
        sessionId: null,
        gameId: best.gameId,
        startedAt: best.achievedAt,
        completedAt: best.achievedAt,
        durationMs: best.durationMs,
        finalScore: best.bestScore,
        maximumScore: 100,
        metrics: { legacy: true, importedBest: true },
        rulesVersion: 'legacy-backup-v1',
        status: 'completed'
      });
      best.bestRunId = id;
    });

    return {
      format: FORMAT,
      schemaVersion: config.SCHEMA_VERSION,
      appVersion: config.APP_VERSION,
      exportedAt: U.wallIso(),
      data: {
        players: players,
        sessions: U.clone(state.sessions),
        runs: runs,
        bestScores: bestScores,
        settings: U.clone(state.settings)
      }
    };
  }

  function validateBackup(raw) {
    if (!U.isPlainObject(raw)) return { ok: false, errors: ['The file does not contain a backup object.'], preview: null, data: null };
    if (raw.format !== FORMAT) return { ok: false, errors: ['This file is not a GAMEZONE backup.'], preview: null, data: null };
    if (raw.schemaVersion !== config.SCHEMA_VERSION) {
      return { ok: false, errors: ['Backup version ' + String(raw.schemaVersion) + ' is not supported. This build reads version ' + config.SCHEMA_VERSION + '.'], preview: null, data: null };
    }
    var checked = GZ.schema.validateData(raw.data);
    if (!checked.ok) return { ok: false, errors: checked.errors, preview: null, data: null };
    var normalized = checked.value;
    var complete = 0;
    normalized.players.forEach(function (player) {
      var count = normalized.bestScores.filter(function (best) { return best.playerId === player.id; }).length;
      if (count === config.GAME_IDS.length) complete++;
    });
    return {
      ok: true,
      errors: [],
      data: normalized,
      preview: {
        players: normalized.players.length,
        sessions: normalized.sessions.length,
        runs: normalized.runs.length,
        bestScores: normalized.bestScores.length,
        completedPlayers: complete
      }
    };
  }

  function importBackup(raw, mode) {
    var checked = validateBackup(raw);
    if (!checked.ok) return { ok: false, errors: checked.errors };
    if (mode !== 'replace' && mode !== 'merge') return { ok: false, errors: ['Choose merge or replace.'] };

    var incoming = checked.data;
    return GZ.db.mutate(function (doc) {
      var at = U.wallIso();
      var summary = { mode: mode, playersAdded: 0, sessionsAdded: 0, runsAdded: 0, bestsUpdated: 0 };

      function ended(session) {
        var copy = U.clone(session);
        if (copy.status === 'active') {
          copy.status = 'ended';
          copy.completedAt = copy.completedAt || copy.lastActivityAt || at;
        }
        return copy;
      }

      if (mode === 'replace') {
        doc.players = U.clone(incoming.players);
        doc.sessions = incoming.sessions.map(ended);
        doc.runs = U.clone(incoming.runs);
        doc.bestScores = U.clone(incoming.bestScores);
        doc.settings = U.clone(incoming.settings);
        doc.activeSessionId = null;
        GZ.repos.runs.prune(doc);
        summary.playersAdded = doc.players.length;
        summary.sessionsAdded = doc.sessions.length;
        summary.runsAdded = doc.runs.length;
        summary.bestsUpdated = doc.bestScores.length;
        return summary;
      }

      var playerIds = Object.create(null);
      doc.players.forEach(function (player) { playerIds[player.id] = true; });
      incoming.players.forEach(function (player) {
        if (playerIds[player.id]) return;
        doc.players.push(U.clone(player));
        playerIds[player.id] = true;
        summary.playersAdded++;
      });

      var sessionIds = Object.create(null);
      doc.sessions.forEach(function (session) { sessionIds[session.id] = true; });
      incoming.sessions.forEach(function (session) {
        if (sessionIds[session.id]) return;
        doc.sessions.push(ended(session));
        sessionIds[session.id] = true;
        summary.sessionsAdded++;
      });

      var runIds = Object.create(null);
      doc.runs.forEach(function (run) { runIds[run.id] = true; });
      incoming.runs.forEach(function (run) {
        if (runIds[run.id]) return;
        doc.runs.push(U.clone(run));
        runIds[run.id] = true;
        summary.runsAdded++;
      });
      incoming.bestScores.forEach(function (best) {
        var existing = GZ.repos.bestScores.find(doc, best.playerId, best.gameId);
        var scoreImproved = !existing || best.bestScore > existing.bestScore;
        var timeImproved = !!existing && best.bestScore === existing.bestScore &&
          best.durationMs !== null &&
          (existing.durationMs === null || best.durationMs < existing.durationMs);
        if (existing && !scoreImproved && !timeImproved) return;
        var run = best.bestRunId ? GZ.repos.runs.get(doc, best.bestRunId) : null;
        var entry = {
          playerId: best.playerId,
          gameId: best.gameId,
          bestScore: best.bestScore,
          bestRunId: run ? best.bestRunId : null,
          achievedAt: best.achievedAt,
          durationMs: best.durationMs
        };
        if (existing) {
          existing.bestScore = entry.bestScore;
          existing.bestRunId = entry.bestRunId;
          existing.achievedAt = entry.achievedAt;
          existing.durationMs = entry.durationMs;
        } else {
          doc.bestScores.push(entry);
        }
        summary.bestsUpdated++;
      });

      /* Prune only after imported best-score links have been applied. */
      GZ.repos.runs.prune(doc);
      return summary;
    });
  }

  /* Clears every visitor record and score. Settings are kept. */
  function resetAll() {
    var result = GZ.db.mutate(function (doc) {
      var active = GZ.repos.sessions.active(doc);
      if (active) GZ.repos.sessions.end(doc, active.id, U.wallIso());
      doc.players = [];
      doc.sessions = [];
      doc.runs = [];
      doc.bestScores = [];
      doc.activeSessionId = null;
      return { reset: true };
    });
    if (result.ok && GZ.syncService && typeof GZ.syncService.clearQueue === 'function' &&
        !GZ.syncService.clearQueue()) {
      return {
        ok: false,
        error: 'Local records were cleared, but the pending shared-sync queue could not be cleared.'
      };
    }
    return result;
  }

  GZ.backupService = {
    FORMAT: FORMAT,
    MAX_IMPORT_BYTES: 10 * 1024 * 1024,
    exportBackup: exportBackup,
    validateBackup: validateBackup,
    importBackup: importBackup,
    resetAll: resetAll
  };
})(typeof window !== 'undefined' ? window : globalThis);
