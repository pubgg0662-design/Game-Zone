'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers.js');

const START = '2026-12-01T00:00:00.000Z';

function enableSync(GZ) {
  Object.assign(GZ.syncConfig, {
    enabled: true,
    projectId: 'gamezone-test',
    apiKey: 'test-api-key',
    authDomain: 'gamezone-test.firebaseapp.com',
    appId: '1:123:web:test',
    collection: 'runs'
  });
}

function withNetwork(online, callback) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { onLine: online }
  });
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      if (previous) Object.defineProperty(globalThis, 'navigator', previous);
      else delete globalThis.navigator;
    });
}

function withFirebase(fake, callback) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'firebase');
  Object.defineProperty(globalThis, 'firebase', { configurable: true, value: fake });
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      if (previous) Object.defineProperty(globalThis, 'firebase', previous);
      else delete globalThis.firebase;
    });
}

function firestoreAdapter(database) {
  const apps = [];
  return {
    apps,
    initializeApp(config) {
      const app = { name: '[DEFAULT]', config };
      apps.push(app);
      return app;
    },
    firestore() {
      return database;
    },
    auth() {
      return { currentUser: { uid: 'anonymous-owner-test' } };
    }
  };
}

function addRun(GZ, visit, gameId, score, options) {
  const opts = options || {};
  return GZ.scoringService.submitRun({
    runId: opts.runId || GZ.util.uid('run'),
    playerId: visit.player.id,
    sessionId: visit.session.id,
    gameId,
    finalScore: score,
    maximumScore: 100,
    durationMs: opts.durationMs === undefined ? 30000 : opts.durationMs,
    startedAt: opts.startedAt || START,
    completedAt: opts.completedAt || '2026-12-01T00:00:30.000Z',
    metrics: { sample: true },
    rulesVersion: 'test-v1',
    status: 'completed'
  });
}

function remoteRun(overrides) {
  return Object.assign({
    runId: 'run_1',
    playerId: 'player_1',
    ownerUid: 'remote-owner',
    nickname: 'Player One',
    isGuest: false,
    gameId: 'memory',
    finalScore: 70,
    durationMs: 20000,
    completedAt: '2026-12-01T00:00:30.000Z',
    playerCreatedAt: '2026-11-30T00:00:00.000Z',
    rulesVersion: '2.0.0',
    source: 'pc'
  }, overrides || {});
}

test('sync disabled by default leaves local scoring and leaderboard behavior unchanged', () => {
  const { GZ } = boot();
  const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;

  assert.equal(GZ.syncConfig.enabled, false);
  assert.doesNotThrow(() => GZ.syncService.start());
  const result = addRun(GZ, visit, 'memory', 81);

  assert.equal(result.ok, true);
  assert.equal(result.persisted, true);
  assert.equal(GZ.db.getState().runs.length, 1);
  assert.equal(GZ.leaderboard.game(GZ.db.getState(), 'memory')[0].score, 81);
  assert.deepEqual(GZ.syncService.getQueue(), []);
});

test('enabled sync with incomplete Firebase config remains inactive', () => {
  const { GZ } = boot();
  GZ.syncConfig.enabled = true;
  assert.equal(GZ.syncService.isConfigured(), false);
  assert.deepEqual(GZ.syncService.enqueueRun(remoteRun()), { ok: false, inactive: true });
  assert.deepEqual(GZ.syncService.getQueue(), []);
});

test('offline runs enter the localStorage queue and survive service reload', async () => {
  await withNetwork(false, () => {
    const { GZ, backend } = boot();
    enableSync(GZ);
    const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;
    const result = addRun(GZ, visit, 'memory', 81, { runId: 'run_persistent_1' });

    assert.equal(result.ok, true);
    assert.equal(result.persisted, true);
    assert.equal(GZ.syncService.getQueue().length, 1);
    assert.equal(GZ.syncService.getQueue()[0].runId, 'run_persistent_1');
    assert.ok(backend._data[GZ.syncService.QUEUE_KEY]);

    const reloaded = boot(backend._data);
    enableSync(reloaded.GZ);
    assert.equal(reloaded.GZ.syncService.getQueue().length, 1);
    assert.equal(reloaded.GZ.syncService.getQueue()[0].finalScore, 81);
  });
});

test('flush writes by runId and removes only acknowledged or matching idempotent retries', async () => {
  await withNetwork(false, async () => {
    const { GZ } = boot();
    enableSync(GZ);
    const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;
    addRun(GZ, visit, 'memory', 65, { runId: 'run_ack_1' });
    addRun(GZ, visit, 'reflex', 66, { runId: 'run_ack_2' });
    assert.equal(GZ.syncService.getQueue().length, 2);

    const writes = [];
    const saved = new Map();
    let retryWrite = true;
    const database = {
      collection(name) {
        assert.equal(name, 'runs');
        return {
          doc(id) {
            return {
              async set(payload) {
                writes.push({ id, payload });
                if (id === 'run_ack_2' && retryWrite) {
                  retryWrite = false;
                  saved.set(id, payload);
                  throw new Error('acknowledgement dropped');
                }
                saved.set(id, payload);
              },
              async get() {
                const payload = saved.get(id);
                return { exists: !!payload, data: () => payload };
              }
            };
          }
        };
      }
    };

    await withNetwork(true, () => withFirebase(firestoreAdapter(database), async () => {
      const flushed = await GZ.syncService.flush();
      assert.equal(flushed.ok, true);
      assert.equal(flushed.acknowledged, 2);
      assert.deepEqual(writes.map((entry) => entry.id), ['run_ack_1', 'run_ack_2']);
      assert.equal(writes[1].payload.runId, 'run_ack_2');
      assert.equal(writes[1].payload.ownerUid, 'anonymous-owner-test');
      assert.deepEqual(GZ.syncService.getQueue(), []);
    }));
  });
});

test('failed and offline flushes retain queued runs without changing local scores', async () => {
  await withNetwork(false, async () => {
    const { GZ } = boot();
    enableSync(GZ);
    const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;
    addRun(GZ, visit, 'brain', 74, { runId: 'run_retry_1' });
    assert.equal(GZ.db.getState().bestScores[0].bestScore, 74);

    const offlineResult = await GZ.syncService.flush();
    assert.equal(offlineResult.skipped, true);
    assert.equal(GZ.syncService.getQueue().length, 1);

    const database = {
      collection() {
        return {
          doc() {
            return {
              async set() { throw new Error('network unavailable'); },
              async get() { return { exists: false, data: () => null }; }
            };
          }
        };
      }
    };
    await withNetwork(true, () => withFirebase(firestoreAdapter(database), async () => {
      const failed = await GZ.syncService.flush();
      assert.equal(failed.ok, false);
      assert.equal(GZ.syncService.getQueue().length, 1);
      assert.equal(GZ.db.getState().bestScores[0].bestScore, 74);
    }));
  });
});

test('flush uses a silent anonymous Firebase identity and retains runs when sign-in fails', async () => {
  await withNetwork(false, async () => {
    const { GZ } = boot();
    enableSync(GZ);
    const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;
    addRun(GZ, visit, 'memory', 72, { runId: 'run_auth_1' });
    let writes = 0;
    const database = {
      collection() {
        return {
          doc() {
            return {
              async set(payload) {
                assert.equal(payload.ownerUid, 'anonymous-owner');
                writes++;
              }
            };
          }
        };
      }
    };
    const fakeFirebase = firestoreAdapter(database);
    let shouldFail = true;
    fakeFirebase.auth = () => ({
      currentUser: null,
      async signInAnonymously() {
        if (shouldFail) throw new Error('auth unavailable');
        return { user: { uid: 'anonymous-owner' } };
      }
    });

    await withNetwork(true, () => withFirebase(fakeFirebase, async () => {
      const failed = await GZ.syncService.flush();
      assert.equal(failed.ok, false);
      assert.equal(GZ.syncService.getQueue().length, 1);
      assert.equal(writes, 0);

      shouldFail = false;
      const succeeded = await GZ.syncService.flush();
      assert.equal(succeeded.ok, true);
      assert.equal(writes, 1);
      assert.deepEqual(GZ.syncService.getQueue(), []);
    }));
  });
});

test('malformed Firestore documents, including HTML nicknames, are rejected', () => {
  const { GZ } = boot();
  const documents = [
    { id: 'bad-score', data: remoteRun({ runId: 'bad-score', finalScore: 101 }) },
    { id: 'bad-game', data: remoteRun({ runId: 'bad-game', gameId: 'unknown' }) },
    { id: 'long-name', data: remoteRun({ runId: 'long-name', nickname: 'NameIsTooLong' }) },
    { id: 'markup', data: remoteRun({ runId: 'markup', nickname: '<script>x</script>' }) },
    { id: 'mismatch', data: remoteRun({ runId: 'other-id' }) }
  ];

  const state = GZ.syncService.aggregateSharedRuns(documents);
  assert.deepEqual(state.players, []);
  assert.deepEqual(state.bestScores, []);
});

test('shared listener publishes validated snapshots and unsubscribes when the board closes', async () => {
  const { GZ } = boot();
  enableSync(GZ);
  let onSnapshot;
  let stopped = 0;
  const database = {
    collection(name) {
      assert.equal(name, 'runs');
      return {
        onSnapshot(next) {
          onSnapshot = next;
          return () => { stopped++; };
        }
      };
    }
  };
  await withNetwork(true, () => withFirebase(firestoreAdapter(database), () => {
    const updates = [];
    const stop = GZ.syncService.watchLeaderboard((value) => updates.push(value));
    assert.equal(GZ.syncService.status, 'syncing');
    onSnapshot({
      docs: [{
        id: 'run_live_1',
        data: () => remoteRun({ runId: 'run_live_1' })
      }]
    });
    assert.equal(GZ.syncService.status, 'live');
    assert.equal(updates.at(-1).state.bestScores.length, 1);
    stop();
    assert.equal(stopped, 1);
  }));
});

test('shared aggregation uses local best-per-game, complete-overall eligibility, and ranking rules', () => {
  const { GZ } = boot();
  const docs = [];
  function push(run) {
    docs.push({ id: run.runId, data: run });
  }
  ['memory', 'reflex', 'brain', 'flag'].forEach((gameId, index) => {
    push(remoteRun({
      runId: 'a_' + gameId,
      playerId: 'a',
      nickname: 'Alpha',
      gameId,
      finalScore: 60,
      durationMs: 30000,
      completedAt: `2026-12-0${index + 1}T00:00:30.000Z`
    }));
    push(remoteRun({
      runId: 'b_' + gameId,
      playerId: 'b',
      nickname: 'Bravo',
      gameId,
      finalScore: 60,
      durationMs: 10000,
      completedAt: `2026-12-0${index + 2}T00:00:30.000Z`
    }));
  });
  push(remoteRun({
    runId: 'a_memory_best',
    playerId: 'a',
    nickname: 'Alpha',
    gameId: 'memory',
    finalScore: 80,
    durationMs: 20000
  }));
  push(remoteRun({
    runId: 'partial_memory',
    playerId: 'partial',
    nickname: 'Partial',
    gameId: 'memory',
    finalScore: 100
  }));

  const sharedState = GZ.syncService.aggregateSharedRuns(docs);
  assert.deepEqual(
    GZ.leaderboard.overall(sharedState).map((row) => row.playerId),
    ['a', 'b'],
    'incomplete remote players are not included in overall rankings'
  );
  assert.deepEqual(
    GZ.leaderboard.game(sharedState, 'reflex').map((row) => row.playerId),
    ['b', 'a'],
    'game boards rank score ties by fastest run'
  );
  assert.equal(GZ.leaderboard.overall(sharedState)[0].score, 260);
  assert.equal(
    GZ.leaderboard.game(sharedState, 'memory').find((row) => row.playerId === 'a').score,
    80
  );
});

test('reset clears the local pending queue without issuing remote deletes', async () => {
  await withNetwork(false, () => {
    const { GZ } = boot();
    enableSync(GZ);
    const visit = GZ.playerService.startVisit({ nickname: 'Pat' }).value;
    addRun(GZ, visit, 'memory', 90, { runId: 'run_reset_1' });
    assert.equal(GZ.syncService.getQueue().length, 1);

    const result = GZ.backupService.resetAll();
    assert.equal(result.ok, true);
    assert.equal(GZ.db.getState().players.length, 0);
    assert.deepEqual(GZ.syncService.getQueue(), []);
  });
});
