/* Optional Firestore transport for the shared leaderboard. Local scoring is
   committed before this service is called; queued writes are retryable. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  var QUEUE_KEY = 'gamezone.syncQueue.v1';
  var MAX_DURATION_MS = 86400000;
  var status = 'inactive';
  var sharedState = { players: [], bestScores: [] };
  var listener = null;
  var listenerCallback = null;
  var flushPromise = null;
  var started = false;
  var queueCache = [];
  var lastError = null;

  function configured() {
    var config = GZ.syncConfig;
    return !!(config && config.enabled === true &&
      typeof config.projectId === 'string' && config.projectId.trim() &&
      typeof config.apiKey === 'string' && config.apiKey.trim() &&
      typeof config.authDomain === 'string' && config.authDomain.trim() &&
      typeof config.appId === 'string' && config.appId.trim() &&
      typeof config.collection === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(config.collection));
  }

  function online() {
    return !root.navigator || root.navigator.onLine !== false;
  }

  function storage() {
    if (GZ.db && GZ.db.adapter) return GZ.db.adapter;
    try {
      return root.localStorage || null;
    } catch (error) {
      lastError = error && error.message ? error.message : 'Local storage is unavailable.';
      return null;
    }
  }

  function readStoredQueue() {
    var adapter = storage();
    if (!adapter) return queueCache.slice();
    try {
      var value = typeof adapter.get === 'function'
        ? adapter.get(QUEUE_KEY)
        : adapter.getItem(QUEUE_KEY);
      if (value === null || value === undefined) {
        queueCache = [];
        return [];
      }
      var parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error('Pending sync queue is not a list.');
      queueCache = parsed.filter(function (item) { return validRun(item, item && item.runId); });
      return queueCache.slice();
    } catch (error) {
      lastError = error && error.message ? error.message : 'Pending sync queue could not be read.';
      return queueCache.slice();
    }
  }

  function writeQueue(queue) {
    queueCache = queue.slice();
    var adapter = storage();
    if (!adapter) {
      lastError = 'Local storage is unavailable.';
      return false;
    }
    try {
      if (!queue.length) {
        var removed = typeof adapter.remove === 'function'
          ? adapter.remove(QUEUE_KEY)
          : (adapter.removeItem(QUEUE_KEY), { ok: true });
        if (removed && removed.ok === false) {
          lastError = removed.error || 'Pending sync queue could not be cleared.';
          return false;
        }
      } else {
        var saved = typeof adapter.set === 'function'
          ? adapter.set(QUEUE_KEY, JSON.stringify(queue))
          : (adapter.setItem(QUEUE_KEY, JSON.stringify(queue)), { ok: true });
        if (saved && saved.ok === false) {
          lastError = saved.error || 'Pending sync queue could not be saved.';
          return false;
        }
      }
      return true;
    } catch (error) {
      lastError = error && error.message ? error.message : 'Pending sync queue could not be saved.';
      return false;
    }
  }

  function validRun(raw, documentId) {
    if (!GZ.util.isPlainObject(raw)) return false;
    if (typeof raw.runId !== 'string' || raw.runId.length < 1 || raw.runId.length > 128 ||
        raw.runId.indexOf('/') !== -1 || (documentId && documentId !== raw.runId)) return false;
    if (typeof raw.playerId !== 'string' || !raw.playerId || raw.playerId.length > 80) return false;
    var nickname = GZ.util.cleanNickname(raw.nickname);
    if (!nickname.ok || nickname.value !== raw.nickname) return false;
    if (typeof raw.isGuest !== 'boolean') return false;
    if (GZ.config.GAME_IDS.indexOf(raw.gameId) === -1) return false;
    if (!GZ.util.isIntInRange(raw.finalScore, 0, 100)) return false;
    if (!GZ.util.isInt(raw.durationMs) || raw.durationMs < 0 || raw.durationMs > MAX_DURATION_MS) return false;
    if (!GZ.util.isIso(raw.completedAt) || !GZ.util.isIso(raw.playerCreatedAt)) return false;
    if (typeof raw.rulesVersion !== 'string' || !raw.rulesVersion || raw.rulesVersion.length > 64) return false;
    return raw.source === 'android' || raw.source === 'pc';
  }

  function payloadFor(raw) {
    return {
      runId: raw.runId,
      playerId: raw.playerId,
      nickname: raw.nickname,
      isGuest: raw.isGuest,
      gameId: raw.gameId,
      finalScore: raw.finalScore,
      durationMs: raw.durationMs,
      completedAt: raw.completedAt,
      playerCreatedAt: raw.playerCreatedAt,
      rulesVersion: raw.rulesVersion,
      source: raw.source
    };
  }

  function samePayload(left, right) {
    var keys = Object.keys(right);
    return keys.every(function (key) { return left && left[key] === right[key]; });
  }

  function firestore() {
    if (!configured() || !root.firebase || typeof root.firebase.initializeApp !== 'function') return null;
    try {
      var apps = root.firebase.apps || [];
      var app = apps.filter(function (candidate) { return candidate.name === '[DEFAULT]'; })[0];
      if (!app) app = root.firebase.initializeApp({
        apiKey: GZ.syncConfig.apiKey,
        authDomain: GZ.syncConfig.authDomain,
        projectId: GZ.syncConfig.projectId,
        appId: GZ.syncConfig.appId
      });
      return root.firebase.firestore(app);
    } catch (error) {
      lastError = error && error.message ? error.message : 'Firestore could not start.';
      return null;
    }
  }

  function authenticatedUser() {
    if (!root.firebase || typeof root.firebase.auth !== 'function') {
      return Promise.reject(new Error('Firebase Authentication is unavailable.'));
    }
    var auth = root.firebase.auth();
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    if (typeof auth.signInAnonymously !== 'function') {
      return Promise.reject(new Error('Anonymous Firebase sign-in is unavailable.'));
    }
    return auth.signInAnonymously().then(function (credential) {
      var user = credential && credential.user ? credential.user : auth.currentUser;
      if (!user || typeof user.uid !== 'string' || !user.uid) {
        throw new Error('Anonymous Firebase sign-in did not return a user.');
      }
      return user;
    });
  }

  function notify() {
    if (listenerCallback) {
      try {
        listenerCallback({
          status: status,
          state: sharedState,
          pending: readStoredQueue().length,
          error: lastError
        });
      } catch (error) {
        lastError = error && error.message ? error.message : 'Shared leaderboard could not be rendered.';
        if (root.console && typeof root.console.error === 'function') {
          root.console.error('GAMEZONE: shared leaderboard update failed.', error);
        }
      }
    }
  }

  function setStatus(next, error) {
    status = next;
    if (error) lastError = error && error.message ? error.message : String(error);
    notify();
  }

  function validateAndAggregate(documents) {
    var playersById = Object.create(null);
    var bestByKey = Object.create(null);
    (Array.isArray(documents) ? documents : []).forEach(function (document) {
      if (!document || !validRun(document.data, document.id) ||
          typeof document.data.ownerUid !== 'string' ||
          !document.data.ownerUid || document.data.ownerUid.length > 128) return;
      var run = payloadFor(document.data);
      var player = playersById[run.playerId];
      if (!player) {
        player = playersById[run.playerId] = {
          id: run.playerId,
          nickname: run.nickname,
          guest: run.isGuest,
          createdAt: run.playerCreatedAt,
          updatedAt: run.completedAt,
          status: 'active'
        };
      } else if (run.completedAt > player.updatedAt) {
        player.nickname = run.nickname;
        player.guest = run.isGuest;
        player.updatedAt = run.completedAt;
      }
      if (run.playerCreatedAt < player.createdAt) player.createdAt = run.playerCreatedAt;

      var key = run.playerId + '|' + run.gameId;
      var current = bestByKey[key];
      var better = !current || run.finalScore > current.bestScore ||
        (run.finalScore === current.bestScore &&
          (run.durationMs < current.durationMs ||
            (run.durationMs === current.durationMs && run.completedAt < current.achievedAt)));
      if (!better) return;
      bestByKey[key] = {
        playerId: run.playerId,
        gameId: run.gameId,
        bestScore: run.finalScore,
        bestRunId: run.runId,
        achievedAt: run.completedAt,
        durationMs: run.durationMs
      };
    });

    return {
      players: Object.keys(playersById).map(function (id) { return playersById[id]; }),
      bestScores: Object.keys(bestByKey).map(function (key) { return bestByKey[key]; })
    };
  }

  function unsubscribe() {
    if (listener) {
      listener();
      listener = null;
    }
  }

  function beginListener() {
    unsubscribe();
    if (!configured()) {
      setStatus('inactive');
      return;
    }
    if (!online()) {
      setStatus('offline');
      return;
    }
    var db = firestore();
    if (!db) {
      setStatus('error', lastError || 'Firestore is unavailable.');
      return;
    }
    setStatus('syncing');
    try {
      listener = db.collection(GZ.syncConfig.collection).onSnapshot(function (snapshot) {
        try {
          var docs = snapshot && Array.isArray(snapshot.docs) ? snapshot.docs : [];
          sharedState = validateAndAggregate(docs.map(function (item) {
            return { id: item.id, data: item.data() };
          }));
          lastError = null;
          setStatus(online() ? 'live' : 'offline');
        } catch (error) {
          setStatus(online() ? 'error' : 'offline', error);
        }
      }, function (error) {
        setStatus(online() ? 'error' : 'offline', error);
      });
    } catch (error) {
      setStatus(online() ? 'error' : 'offline', error);
    }
  }

  function enqueueRun(run) {
    if (!configured() || !validRun(run, run && run.runId)) {
      return { ok: false, inactive: !configured() };
    }
    var queue = readStoredQueue();
    if (queue.some(function (item) { return item.runId === run.runId; })) {
      return { ok: true, duplicate: true, persisted: true };
    }
    queue.push(payloadFor(run));
    var persisted = writeQueue(queue);
    notify();
    if (online()) flush();
    return { ok: true, persisted: persisted };
  }

  function flush() {
    if (!configured() || !online()) return Promise.resolve({ ok: false, skipped: true });
    if (flushPromise) return flushPromise;
    var db = firestore();
    if (!db) {
      setStatus('error', lastError || 'Firestore is unavailable.');
      return Promise.resolve({ ok: false, error: lastError });
    }
    flushPromise = (async function () {
      var queue = readStoredQueue();
      if (!queue.length) return { ok: true, acknowledged: 0, pending: 0 };
      var user;
      try {
        user = await authenticatedUser();
      } catch (authError) {
        setStatus(online() ? 'error' : 'offline', authError);
        return { ok: false, error: lastError, pending: queue.length };
      }
      if (!user || typeof user.uid !== 'string' || !user.uid) {
        setStatus('error', 'Anonymous Firebase sign-in did not return a user.');
        return { ok: false, error: lastError, pending: queue.length };
      }
      var acknowledged = [];
      for (var i = 0; i < queue.length; i++) {
        var item = queue[i];
        var writePayload = Object.assign({}, item, { ownerUid: user.uid });
        try {
          var reference = db.collection(GZ.syncConfig.collection).doc(item.runId);
          await reference.set(writePayload);
          acknowledged.push(item.runId);
        } catch (writeError) {
          try {
            var existing = await reference.get({ source: 'server' });
            if (existing && existing.exists && samePayload(existing.data(), writePayload)) {
              acknowledged.push(item.runId);
              continue;
            }
          } catch (readError) {
            lastError = readError && readError.message ? readError.message : 'Firestore acknowledgement could not be checked.';
          }
          lastError = writeError && writeError.message ? writeError.message : 'A queued score could not be synced.';
          break;
        }
      }
      var queueSaved = true;
      if (acknowledged.length) {
        var remaining = readStoredQueue().filter(function (item) {
          return acknowledged.indexOf(item.runId) === -1;
        });
        queueSaved = writeQueue(remaining);
      }
      var succeeded = acknowledged.length === queue.length && queueSaved;
      if (succeeded) lastError = null;
      notify();
      return { ok: succeeded, acknowledged: acknowledged.length, pending: readStoredQueue().length };
    })().finally(function () {
      flushPromise = null;
    });
    return flushPromise;
  }

  function watchLeaderboard(callback) {
    listenerCallback = typeof callback === 'function' ? callback : null;
    beginListener();
    return function () {
      if (listenerCallback === callback) listenerCallback = null;
      unsubscribe();
    };
  }

  function onOnline() {
    if (!configured()) return;
    flush();
    if (listenerCallback) beginListener();
  }

  function onOffline() {
    if (!configured()) return;
    setStatus('offline');
  }

  function start() {
    if (started) return;
    started = true;
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('online', onOnline);
      root.addEventListener('offline', onOffline);
    }
    if (configured()) flush();
  }

  function getSource() {
    try {
      var capacitor = root.Capacitor;
      return capacitor && typeof capacitor.getPlatform === 'function' &&
        typeof capacitor.isNativePlatform === 'function' &&
        capacitor.isNativePlatform() && capacitor.getPlatform() === 'android'
        ? 'android'
        : 'pc';
    } catch (error) {
      return 'pc';
    }
  }

  function clearQueue() {
    return writeQueue([]);
  }

  GZ.syncService = {
    QUEUE_KEY: QUEUE_KEY,
    isConfigured: configured,
    getSource: getSource,
    start: start,
    aggregateSharedRuns: validateAndAggregate,
    enqueueRun: enqueueRun,
    flush: flush,
    watchLeaderboard: watchLeaderboard,
    unsubscribe: unsubscribe,
    getSharedState: function () { return sharedState; },
    getQueue: readStoredQueue,
    clearQueue: clearQueue,
    get status() { return status; },
    get error() { return lastError; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
