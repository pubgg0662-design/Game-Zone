/* GAMEZONE store facade.
   Creates the local database instance once and exposes settings and
   current-visitor summary helpers to the screens. Call GZ.storeBoot() at start. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  function boot(adapter) {
    var db = GZ.dbModule.create(adapter || GZ.storage.createAdapter());
    db.load();
    GZ.db = db;
    var store = {
      get db() { return db; },
      get storageAvailable() { return db.storageAvailable; },
      get notices() { return db.notices(); },
      get sound() { return GZ.repos.settings.get(db.getState()).soundEnabled; },
      get reducedMotion() { return GZ.repos.settings.get(db.getState()).reducedMotion; },

      setSound: function (on) {
        return db.mutate(function (doc) {
          GZ.repos.settings.setSound(doc, on);
        });
      },

      setReducedMotion: function (value) {
        var result = db.mutate(function (doc) {
          GZ.repos.settings.setReducedMotion(doc, value);
        });
        store.applyReducedMotion();
        return result;
      },

      applyReducedMotion: function () {
        if (typeof document === 'undefined') return;
        if (store.reducedMotion === 'reduce') document.documentElement.setAttribute('data-reduced-motion', 'reduce');
        else document.documentElement.removeAttribute('data-reduced-motion');
      },

      /* Current visitor with best-score summary and eligibility. Null if no active visit. */
      summary: function () {
        var current = GZ.playerService.current();
        if (!current) return null;
        var summary = GZ.leaderboard.summaryForPlayer(db.getState(), current.player.id);
        summary.player = current.player;
        summary.session = current.session;
        return summary;
      }
    };
    GZ.store = store;
    store.applyReducedMotion();
    return store;
  }

  GZ.storeBoot = boot;
})(typeof window !== 'undefined' ? window : globalThis);
