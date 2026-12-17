/* GAMEZONE local document database.
   One validated JSON document in the storage adapter. Every change runs through
   mutate(): the callback edits a copy, the copy is sanitised, then saved once.
   A failed or invalid change never touches the stored document. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var config = GZ.config;
  var U = GZ.util;

  function create(adapter, options) {
    var key = config.STORAGE_KEY;
    var legacyKey = config.LEGACY_STORAGE_KEY;
    var now = (options && options.now) || function () { return U.wallIso(); };
    var state = null;
    var notices = [];
    var corruptCopies = [];

    function fresh() {
      return GZ.schema.blank(now());
    }

    function preserveCorrupt(kind, raw) {
      var copyKey = key + '.corrupt.' + kind + '.' + Date.now();
      var result = adapter.set(copyKey, raw);
      if (result.ok) corruptCopies.push(copyKey);
      return result.ok;
    }

    function save() {
      if (!state) return { ok: true, error: null };
      return adapter.set(key, JSON.stringify(state));
    }

    function load() {
      notices = [];
      corruptCopies = [];
      var raw = adapter.get(key);

      if (raw === null || raw === undefined) {
        var legacy = adapter.get(legacyKey);
        if (legacy !== null && legacy !== undefined) {
          try {
            var old = JSON.parse(legacy);
            var migrated = GZ.migrations.run(old, now());
            state = GZ.schema.sanitizeState(migrated.state, now());
            save();
            if (state.players.length || state.settings.soundEnabled === false) {
              notices.push('Saved scores from the earlier version were kept. Your sound setting was kept too.');
            }
          } catch (error) {
            preserveCorrupt('legacy', legacy);
            state = fresh();
            notices.push('Old saved data could not be read. A copy was kept as a backup and a fresh board was started.');
          }
        } else {
          state = fresh();
        }
        return state;
      }

      try {
        var parsed = JSON.parse(raw);
        var result = GZ.migrations.run(parsed, now());
        state = GZ.schema.sanitizeState(result.state, now());
        if (result.from === 1) {
          save();
          notices.push('Saved scores were upgraded to the new format.');
        }
      } catch (error) {
        var kept = preserveCorrupt('v2', raw);
        state = fresh();
        notices.push(kept
          ? 'Saved data could not be read and was set aside as a backup copy. A fresh board was started.'
          : 'Saved data could not be read. A fresh board was started, but the old copy could not be saved.');
      }
      return state;
    }

    /* Applies fn to a copy of the document and commits it in one save.
       Returns {ok, value, persisted} or {ok:false, error} without saving. */
    function mutate(fn) {
      if (!state) state = fresh();
      var draft = U.clone(state);
      var value;
      try {
        value = fn(draft);
      } catch (error) {
        return { ok: false, error: error && error.message ? error.message : String(error) };
      }
      draft.lastUpdatedAt = now();
      draft = GZ.schema.sanitizeState(draft, now());
      state = draft;
      var saved = save();
      if (!saved.ok && !notices.some(function (line) { return /last only until/.test(line); })) {
        notices.push('Storage is full or blocked. New scores last only until this page closes.');
      }
      return { ok: true, value: value, persisted: saved.ok };
    }

    function replaceState(next) {
      state = GZ.schema.sanitizeState(next, now());
      return save();
    }

    return {
      load: load,
      save: save,
      mutate: mutate,
      replaceState: replaceState,
      getState: function () { return state; },
      notices: function () { return notices.slice(); },
      corruptCopies: function () { return corruptCopies.slice(); },
      get storageAvailable() { return adapter.available; },
      get adapter() { return adapter; }
    };
  }

  GZ.dbModule = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
