/* GAMEZONE shared helpers: ids, validation, shuffling, timing. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var counter = 0;

  function now() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
    return Date.now();
  }

  function wallIso(ms) {
    return new Date(typeof ms === 'number' ? ms : Date.now()).toISOString();
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function isInt(value) {
    return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
  }

  function isIntInRange(value, min, max) {
    return isInt(value) && value >= min && value <= max;
  }

  function isIso(value) {
    return typeof value === 'string' && value.length >= 10 && isFinite(Date.parse(value));
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function uid(prefix) {
    counter = (counter + 1) % 1679616;
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + counter.toString(36) +
      Math.floor(Math.random() * 46656).toString(36);
  }

  function shuffle(list, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /* Nickname rules: 1 to 12 characters after trimming. Letters, numbers, spaces,
     dots, hyphens, underscores and apostrophes. No markup characters. */
  function cleanNickname(value) {
    var max = (GZ.config && GZ.config.MAX_NICKNAME) || 12;
    if (value === undefined || value === null) {
      return { ok: false, value: '', error: 'Add a nickname, or play as guest.' };
    }
    var text = String(value).replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
    if (!text) return { ok: false, value: '', error: 'Add a nickname, or play as guest.' };
    if (Array.from(text).length > max) {
      return { ok: false, value: text, error: 'Use ' + max + ' characters or fewer.' };
    }
    if (!/^[\p{L}\p{N} _.'-]+$/u.test(text)) {
      return { ok: false, value: text, error: 'Use letters, numbers, spaces, dots, hyphens, underscores or apostrophes only.' };
    }
    return { ok: true, value: text, error: null };
  }

  GZ.util = {
    now: now,
    wallIso: wallIso,
    clamp: clamp,
    isInt: isInt,
    isIntInRange: isIntInRange,
    isIso: isIso,
    isPlainObject: isPlainObject,
    clone: clone,
    uid: uid,
    shuffle: shuffle,
    cleanNickname: cleanNickname
  };

  /* Small pausable timer queue for UI delays (flip-back, next question, finish).
     Game measurement never uses these timers; engines read the monotonic clock. */
  function createScheduler() {
    var items = [];
    var paused = false;
    var pausedAt = 0;

    function remove(item) {
      var index = items.indexOf(item);
      if (index !== -1) items.splice(index, 1);
    }

    function arm(item) {
      item.timer = setTimeout(function () {
        remove(item);
        if (!paused) item.fn();
      }, Math.max(0, item.remaining));
    }

    function after(delay, fn) {
      var item = { fn: fn, due: now() + Math.max(0, delay), remaining: Math.max(0, delay), timer: null };
      items.push(item);
      if (!paused) arm(item);
      return item;
    }

    function cancel(item) {
      if (!item) return;
      clearTimeout(item.timer);
      remove(item);
    }

    function pause() {
      if (paused) return;
      paused = true;
      pausedAt = now();
      items.forEach(function (item) {
        clearTimeout(item.timer);
        item.timer = null;
        item.remaining = Math.max(0, item.due - pausedAt);
      });
    }

    function resume() {
      if (!paused) return;
      paused = false;
      var t = now();
      items.forEach(function (item) {
        item.due = t + item.remaining;
        if (!item.timer) arm(item);
      });
    }

    function clear() {
      items.slice().forEach(function (item) { clearTimeout(item.timer); });
      items = [];
      paused = false;
    }

    return { after: after, cancel: cancel, pause: pause, resume: resume, clear: clear };
  }

  GZ.timing = {
    now: now,
    wallIso: wallIso,
    createScheduler: createScheduler
  };
})(typeof window !== 'undefined' ? window : globalThis);
