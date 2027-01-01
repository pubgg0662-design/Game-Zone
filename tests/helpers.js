/* GAMEZONE test helpers: load the pure modules into a fresh GZ namespace and
   provide an in-memory storage backend and a fake monotonic clock. */
'use strict';
const path = require('path');

const ROOT = path.join(__dirname, '..');

const FILES = [
  'js/core/config.js',
  'js/core/util.js',
  'js/sync-config.js',
  'js/art.js',
  'js/data/questions.js',
  'js/data/countries.js',
  'js/data.js',
  'js/data/schema.js',
  'js/data/migrations.js',
  'js/data/storage/adapter.js',
  'js/data/db.js',
  'js/data/repos/players.js',
  'js/data/repos/sessions.js',
  'js/data/repos/runs.js',
  'js/data/repos/best-scores.js',
  'js/data/repos/settings.js',
  'js/engines/memory/config.js',
  'js/engines/memory/scoring.js',
  'js/engines/memory/engine.js',
  'js/engines/reflex/config.js',
  'js/engines/reflex/scoring.js',
  'js/engines/reflex/engine.js',
  'js/engines/brain/config.js',
  'js/engines/brain/scoring.js',
  'js/engines/brain/engine.js',
  'js/engines/flag/config.js',
  'js/engines/flag/scoring.js',
  'js/engines/flag/engine.js',
  'js/services/achievement-service.js',
  'js/services/leaderboard-service.js',
  'js/services/player-service.js',
  'js/services/scoring-service.js',
  'js/services/sync-service.js',
  'js/services/backup-service.js'
];

function freshGZ() {
  Object.keys(require.cache).forEach((key) => {
    if (key.startsWith(path.join(ROOT, 'js') + path.sep)) delete require.cache[key];
  });
  globalThis.GZ = {};
  FILES.forEach((file) => require(path.join(ROOT, file)));
  Object.assign(globalThis.GZ.syncConfig, {
    enabled: false,
    projectId: '',
    apiKey: '',
    authDomain: '',
    appId: ''
  });
  return globalThis.GZ;
}

function memoryBackend(initial) {
  const data = Object.assign({}, initial || {});
  return {
    _data: data,
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; }
  };
}

/* Boots a fresh GZ with a storage adapter over a memory backend. */
function boot(initial) {
  const GZ = freshGZ();
  const backend = memoryBackend(initial);
  const adapter = GZ.storage.createAdapter(backend);
  const db = GZ.dbModule.create(adapter);
  db.load();
  GZ.db = db;
  return { GZ, backend, adapter, db };
}

/* Fake monotonic clock for engines. */
function fakeClock(start) {
  let t = start || 0;
  const clock = function () { return t; };
  clock.set = function (value) { t = value; };
  clock.advance = function (ms) { t += ms; };
  return clock;
}

/* Deterministic small LCG. */
function seededRng(seed) {
  let s = (seed === undefined ? 123456789 : seed) >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function iso(ms) {
  return new Date(ms).toISOString();
}

module.exports = { ROOT, FILES, freshGZ, memoryBackend, boot, fakeClock, seededRng, iso };
