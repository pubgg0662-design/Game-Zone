/* GAMEZONE storage adapter. Wraps localStorage with a small key/value interface.
   If storage is blocked or full, the adapter keeps data in memory for the
   current page and reports the failure honestly. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  function createAdapter(backend) {
    var memory = {};
    var store = null;
    var available = false;
    var lastError = null;

    function probe(candidate) {
      if (!candidate) return false;
      try {
        var key = '__gamezone_probe__';
        candidate.setItem(key, '1');
        candidate.removeItem(key);
        return true;
      } catch (error) {
        lastError = error && error.message ? error.message : 'Storage is blocked.';
        return false;
      }
    }

    if (backend) {
      store = backend;
      available = probe(backend);
    } else {
      try {
        store = root.localStorage;
      } catch (error) {
        store = null;
        lastError = error && error.message ? error.message : 'Storage is blocked.';
      }
      available = probe(store);
    }

    function get(key) {
      if (store && available) {
        try {
          return store.getItem(key);
        } catch (error) {
          lastError = error && error.message ? error.message : 'Storage read failed.';
          available = false;
        }
      }
      return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
    }

    function set(key, value) {
      var text = String(value);
      if (store && available) {
        try {
          store.setItem(key, text);
          return { ok: true, error: null };
        } catch (error) {
          lastError = error && error.message ? error.message : 'Storage write failed.';
          available = false;
        }
      }
      memory[key] = text;
      return { ok: false, error: lastError };
    }

    function remove(key) {
      delete memory[key];
      if (store && available) {
        try {
          store.removeItem(key);
          return { ok: true, error: null };
        } catch (error) {
          lastError = error && error.message ? error.message : 'Storage remove failed.';
          available = false;
        }
      }
      return { ok: false, error: lastError };
    }

    return {
      get: get,
      set: set,
      remove: remove,
      get available() {
        return available;
      },
      get lastError() {
        return lastError;
      }
    };
  }

  GZ.storage = { createAdapter: createAdapter };
})(typeof window !== 'undefined' ? window : globalThis);
