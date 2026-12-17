/* Session repository: one active session at a time. Ending a session never
   touches players, runs or best scores. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.repos = GZ.repos || {};
  var U = GZ.util;

  GZ.repos.sessions = {
    get: function (doc, id) {
      for (var i = 0; i < doc.sessions.length; i++) {
        if (doc.sessions[i].id === id) return doc.sessions[i];
      }
      return null;
    },

    active: function (doc) {
      if (!doc.activeSessionId) return null;
      var session = GZ.repos.sessions.get(doc, doc.activeSessionId);
      return session && session.status === 'active' ? session : null;
    },

    create: function (doc, options) {
      var opts = options || {};
      var at = opts.now || U.wallIso();
      var player = GZ.repos.players.get(doc, opts.playerId);
      if (!player) throw new Error('Player does not exist.');
      var current = GZ.repos.sessions.active(doc);
      if (current) GZ.repos.sessions.end(doc, current.id, at);
      var session = {
        id: U.uid('ses'),
        playerId: player.id,
        startedAt: at,
        lastActivityAt: at,
        completedAt: null,
        status: 'active'
      };
      doc.sessions.push(session);
      doc.activeSessionId = session.id;
      return session;
    },

    end: function (doc, id, nowIso) {
      var session = GZ.repos.sessions.get(doc, id);
      if (!session) return null;
      if (session.status === 'active') {
        session.status = 'ended';
        session.completedAt = nowIso || U.wallIso();
        session.lastActivityAt = session.completedAt;
      }
      if (doc.activeSessionId === session.id) doc.activeSessionId = null;
      return session;
    },

    touch: function (doc, id, nowIso) {
      var session = GZ.repos.sessions.get(doc, id);
      if (!session) return null;
      session.lastActivityAt = nowIso || U.wallIso();
      return session;
    },

    /* Derived session results: completed runs recorded in this session. */
    summary: function (doc, id) {
      var runs = doc.runs.filter(function (run) { return run.sessionId === id; });
      var games = {};
      runs.forEach(function (run) {
        if (games[run.gameId] === undefined || run.finalScore > games[run.gameId].score) {
          games[run.gameId] = { gameId: run.gameId, score: run.finalScore, runId: run.id };
        }
      });
      return {
        id: id,
        completedGames: Object.keys(games),
        results: Object.keys(games).map(function (key) { return games[key]; }),
        runCount: runs.length
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
