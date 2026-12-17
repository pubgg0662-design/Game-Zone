/* Player repository: pure functions over the in-memory document. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.repos = GZ.repos || {};
  var U = GZ.util;

  GZ.repos.players = {
    list: function (doc) {
      return doc.players.slice();
    },

    get: function (doc, id) {
      var list = doc.players;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    },

    findByNickname: function (doc, nickname) {
      var wanted = String(nickname || '').toLowerCase();
      return doc.players.filter(function (player) {
        return player.nickname.toLowerCase() === wanted;
      });
    },

    create: function (doc, options) {
      var opts = options || {};
      var cleaned = U.cleanNickname(opts.nickname);
      if (!cleaned.ok) throw new Error(cleaned.error);
      var at = opts.now || U.wallIso();
      var player = {
        id: opts.id || U.uid('pl'),
        nickname: cleaned.value,
        guest: opts.guest === true,
        createdAt: at,
        updatedAt: at,
        status: 'active'
      };
      doc.players.push(player);
      return player;
    },

    setNickname: function (doc, id, nickname, nowIso) {
      var player = GZ.repos.players.get(doc, id);
      if (!player) throw new Error('Player does not exist.');
      var cleaned = U.cleanNickname(nickname);
      if (!cleaned.ok) throw new Error(cleaned.error);
      player.nickname = cleaned.value;
      player.guest = false;
      player.updatedAt = nowIso || U.wallIso();
      return player;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
