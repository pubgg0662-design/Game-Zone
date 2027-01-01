/* GAMEZONE central scoring service. Every finished game run passes through
   submitRun(). It validates the result, rejects duplicates and incomplete runs,
   stores the run and updates the player's best score in one atomic save. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;
  var U = GZ.util;

  function fail(message) {
    throw new Error(message);
  }

  function submitRun(input) {
    if (!GZ.db) return { ok: false, error: 'Storage is not ready.' };
    var result = GZ.db.mutate(function (doc) {
      if (!U.isPlainObject(input)) fail('Missing score data.');
      if (config.GAME_IDS.indexOf(input.gameId) === -1) fail('Game is not on the approved list.');
      if (typeof input.runId !== 'string' || !input.runId) fail('Run id is missing.');
      if (input.status !== 'completed') fail('Incomplete runs cannot be saved.');
      if (!U.isIntInRange(input.finalScore, 0, 100)) fail('Score must be a whole number from 0 to 100.');
      if (input.maximumScore !== 100) fail('Maximum score must be 100.');
      if (!U.isInt(input.durationMs) || input.durationMs < 0) fail('Duration is invalid.');
      if (!U.isIso(input.startedAt) || !U.isIso(input.completedAt)) fail('Run timestamps are invalid.');
      if (Date.parse(input.completedAt) < Date.parse(input.startedAt)) fail('Run timestamps are out of order.');
      if (!U.isPlainObject(input.metrics)) fail('Run metrics are missing.');
      if (typeof input.rulesVersion !== 'string' || !input.rulesVersion) fail('Rules version is missing.');

      var player = GZ.repos.players.get(doc, input.playerId);
      if (!player) fail('Player does not exist.');
      var session = GZ.repos.sessions.get(doc, input.sessionId);
      if (!session || session.playerId !== player.id) fail('Session does not belong to this player.');
      if (session.status !== 'active') fail('Session has ended. Start a new visit to save a score.');
      if (GZ.repos.runs.exists(doc, input.runId)) fail('This run was already saved.');

      var run = {
        id: input.runId,
        playerId: player.id,
        sessionId: session.id,
        gameId: input.gameId,
        startedAt: input.startedAt,
        completedAt: input.completedAt,
        durationMs: input.durationMs,
        finalScore: input.finalScore,
        maximumScore: 100,
        metrics: U.clone(input.metrics),
        rulesVersion: input.rulesVersion,
        status: 'completed'
      };
      GZ.repos.runs.add(doc, run);

      var outcome = GZ.repos.bestScores.setIfBetter(doc, {
        playerId: player.id,
        gameId: run.gameId,
        score: run.finalScore,
        runId: run.id,
        durationMs: run.durationMs,
        at: run.completedAt
      });

      /* Prune only after the best-score row points to the new run. Otherwise,
         a full history can delete the run that is about to become the record. */
      GZ.repos.runs.prune(doc);

      /* A replayed/imported timestamp must not move a visitor's activity
         clock backwards; the session starts no earlier than the visit itself. */
      if (Date.parse(run.completedAt) > Date.parse(session.lastActivityAt)) {
        session.lastActivityAt = run.completedAt;
      }
      if (Date.parse(run.completedAt) > Date.parse(player.updatedAt)) {
        player.updatedAt = run.completedAt;
      }

      return {
        run: U.clone(run),
        isPersonalBest: outcome.isPersonalBest,
        improvedTime: outcome.improvedTime === true,
        previousBest: outcome.previousBest,
        best: U.clone(outcome.best),
        playerId: player.id,
        gameId: run.gameId,
        score: run.finalScore
      };
    });
    if (result.ok && result.persisted && GZ.syncService && typeof GZ.syncService.enqueueRun === 'function') {
      var savedPlayer = GZ.repos.players.get(GZ.db.getState(), result.value.playerId);
      if (savedPlayer) {
        GZ.syncService.enqueueRun({
          runId: result.value.run.id,
          playerId: savedPlayer.id,
          nickname: savedPlayer.nickname,
          isGuest: savedPlayer.guest === true,
          gameId: result.value.run.gameId,
          finalScore: result.value.run.finalScore,
          durationMs: result.value.run.durationMs,
          completedAt: result.value.run.completedAt,
          playerCreatedAt: savedPlayer.createdAt,
          rulesVersion: result.value.run.rulesVersion,
          source: typeof GZ.syncService.getSource === 'function'
            ? GZ.syncService.getSource()
            : 'pc'
        });
      }
    }
    return result;
  }

  GZ.scoringService = { submitRun: submitRun };
})(typeof window !== 'undefined' ? window : globalThis);
