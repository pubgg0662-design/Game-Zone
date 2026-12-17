/* GAMEZONE player and visitor session service.
   Each visit gets a new session. A new player always gets a new internal id,
   even when two visitors choose the same nickname. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;
  var U = GZ.util;

  function db() { return GZ.db; }

  function current() {
    var state = db().getState();
    if (!state) return null;
    var session = GZ.repos.sessions.active(state);
    if (!session) return null;
    var player = GZ.repos.players.get(state, session.playerId);
    if (!player) return null;
    return { player: U.clone(player), session: U.clone(session) };
  }

  /* Starts a new named player, a guest, or a new visit for an existing player.
     Any previous active session is ended first. Leaderboard records stay. */
  function startVisit(options) {
    var opts = options || {};
    var result = db().mutate(function (doc) {
      var at = U.wallIso();
      var player;
      if (opts.playerId) {
        player = GZ.repos.players.get(doc, opts.playerId);
        if (!player) throw new Error('That player record no longer exists.');
        player.updatedAt = at;
      } else {
        player = GZ.repos.players.create(doc, {
          nickname: opts.guest ? config.GUEST_NICKNAME : opts.nickname,
          guest: opts.guest === true,
          now: at
        });
      }
      var session = GZ.repos.sessions.create(doc, { playerId: player.id, now: at });
      return { player: U.clone(player), session: U.clone(session) };
    });
    return result;
  }

  function startGuest() {
    return startVisit({ guest: true });
  }

  function selectPlayer(playerId) {
    return startVisit({ playerId: playerId });
  }

  /* Ends the active visit only. Players, runs and best scores are kept. */
  function endVisit() {
    return db().mutate(function (doc) {
      var active = GZ.repos.sessions.active(doc);
      if (!active) return { endedSessionId: null };
      GZ.repos.sessions.end(doc, active.id, U.wallIso());
      return { endedSessionId: active.id };
    });
  }

  function updateNickname(playerId, nickname) {
    return db().mutate(function (doc) {
      var at = U.wallIso();
      var player = GZ.repos.players.setNickname(doc, playerId, nickname, at);
      var active = GZ.repos.sessions.active(doc);
      if (active && active.playerId === playerId) active.lastActivityAt = at;
      return U.clone(player);
    });
  }

  function touch() {
    return db().mutate(function (doc) {
      var active = GZ.repos.sessions.active(doc);
      if (!active) return null;
      GZ.repos.sessions.touch(doc, active.id, U.wallIso());
      return active.id;
    });
  }

  /* Returning local players, most recently active first, with a short summary. */
  function listReturning() {
    var state = db().getState();
    if (!state) return [];
    var active = GZ.repos.sessions.active(state);
    return state.players
      .map(function (player) {
        var summary = GZ.leaderboard.summaryForPlayer(state, player.id);
        return {
          id: player.id,
          nickname: player.nickname,
          guest: player.guest === true,
          updatedAt: player.updatedAt,
          gamesPlayed: summary.gamesPlayed,
          total: summary.total,
          eligible: summary.eligible,
          current: !!active && active.playerId === player.id
        };
      })
      .sort(function (a, b) {
        if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
        return a.id < b.id ? -1 : 1;
      });
  }

  GZ.playerService = {
    current: current,
    startVisit: startVisit,
    startGuest: startGuest,
    selectPlayer: selectPlayer,
    endVisit: endVisit,
    updateNickname: updateNickname,
    touch: touch,
    listReturning: listReturning
  };
})(typeof window !== 'undefined' ? window : globalThis);
