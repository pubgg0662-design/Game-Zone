/* GAMEZONE core configuration. All tunable application-level values live here. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  GZ.config = {
    APP_VERSION: '2.0.0',
    SCHEMA_VERSION: 2,
    RULES_VERSION: '2.0.0',
    STORAGE_KEY: 'gamezone.v2',
    LEGACY_STORAGE_KEY: 'gamezone.v1',
    GAME_IDS: ['memory', 'reflex', 'brain', 'flag'],
    MAX_NICKNAME: 12,
    LEADERBOARD_LIMIT: 10,
    MAX_RUNS_STORED: 500,
    GUEST_NICKNAME: 'Guest'
  };
})(typeof window !== 'undefined' ? window : globalThis);
