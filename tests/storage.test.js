'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { freshGZ, memoryBackend, iso } = require('./helpers.js');

const KEY = 'gamezone.v2';
const LEGACY = 'gamezone.v1';

/* Boots a fresh GZ whose database uses the given backend object. */
function bootWithBackend(backend) {
  const GZ = freshGZ();
  const adapter = GZ.storage.createAdapter(backend);
  const db = GZ.dbModule.create(adapter);
  db.load();
  GZ.db = db;
  return { GZ, adapter, db };
}

/* Boots a fresh GZ against the same backend (simulates a page reload). */
function reload(GZ, backend) {
  return bootWithBackend(backend);
}

function submit(GZ, visit, gameId, score, opts) {
  const o = opts || {};
  return GZ.scoringService.submitRun({
    runId: o.runId || GZ.util.uid('run'),
    playerId: visit.player.id,
    sessionId: visit.session.id,
    gameId: gameId,
    finalScore: score,
    maximumScore: 100,
    durationMs: o.durationMs === undefined ? 30000 : o.durationMs,
    startedAt: o.startedAt || '2026-12-16T10:00:00.000Z',
    completedAt: o.completedAt || '2026-12-16T10:00:30.000Z',
    metrics: o.metrics || { ok: true },
    rulesVersion: 'test-v1',
    status: 'completed'
  });
}

/* ---- Adapter ---- */

test('storage adapter persists values in the backend and survives a new adapter', () => {
  const GZ = freshGZ();
  const backend = memoryBackend();
  const one = GZ.storage.createAdapter(backend);
  assert.equal(one.available, true);
  assert.deepEqual(one.set('k', 'v1'), { ok: true, error: null });
  assert.equal(one.get('k'), 'v1');
  const two = GZ.storage.createAdapter(backend);
  assert.equal(two.get('k'), 'v1');
  two.remove('k');
  assert.equal(one.get('k'), null);
});

test('blocked storage falls back to memory and reports the failure', () => {
  const GZ = freshGZ();
  const blocked = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); }
  };
  const adapter = GZ.storage.createAdapter(blocked);
  assert.equal(adapter.available, false);
  const res = adapter.set('k', 'v');
  assert.equal(res.ok, false);
  assert.equal(adapter.get('k'), 'v', 'value is kept for the current page');
  const db = GZ.dbModule.create(adapter);
  db.load();
  GZ.db = db;
  const started = GZ.playerService.startVisit({ nickname: 'Guestly' });
  assert.equal(started.ok, true, 'the app still works without persistent storage');
  const saved = submit(GZ, started.value, 'memory', 40);
  assert.equal(saved.ok, true);
  assert.equal(db.notices().some((line) => /last only until/.test(line)), true);
});

/* ---- Persistence ---- */

test('players, sessions, runs, bests and settings survive a reload', () => {
  const backend = memoryBackend();
  const first = bootWithBackend(backend);
  const visit = first.GZ.playerService.startVisit({ nickname: 'AKR' }).value;
  submit(first.GZ, visit, 'memory', 87, { durationMs: 33000 });
  first.db.mutate((doc) => first.GZ.repos.settings.setSound(doc, false));
  assert.equal(backend.getItem(KEY) !== null, true);

  const second = reload(first.GZ, backend);
  const state = second.db.getState();
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].nickname, 'AKR');
  assert.equal(state.sessions.length, 1);
  assert.equal(state.runs.length, 1);
  assert.equal(state.runs[0].finalScore, 87);
  assert.equal(state.runs[0].rulesVersion, 'test-v1');
  assert.equal(state.bestScores.length, 1);
  assert.equal(state.bestScores[0].bestScore, 87);
  assert.equal(second.GZ.repos.settings.get(state).soundEnabled, false);
  assert.equal(second.GZ.playerService.current().player.nickname, 'AKR');
  assert.equal(second.GZ.leaderboard.summaryForPlayer(state, visit.player.id).total, 87);
});

test('a refreshed page cannot save the same run twice', () => {
  const backend = memoryBackend();
  const first = bootWithBackend(backend);
  const visit = first.GZ.playerService.startVisit({ nickname: 'AKR' }).value;
  const firstSubmit = submit(first.GZ, visit, 'brain', 70, { runId: 'run_once' });
  assert.equal(firstSubmit.ok, true);
  const second = reload(first.GZ, backend);
  const current = second.GZ.playerService.current();
  const repeat = submit(second.GZ, { player: current.player, session: current.session }, 'brain', 70, { runId: 'run_once' });
  assert.equal(repeat.ok, false);
  assert.match(repeat.error, /already/);
  assert.equal(second.db.getState().runs.length, 1);
});

/* ---- Migration ---- */

function legacyDoc() {
  return {
    sound: false,
    bests: { memory: 85, reflex: 70, brain: 0, flag: 0 },
    played: { memory: true, reflex: true, brain: true, flag: false },
    runs: [
      { id: 'old1', initials: 'AKR', game: 'memory', score: 85, at: '2026-12-13T10:00:00.000Z', sample: false },
      { id: 'old2', initials: 'AKR', game: 'memory', score: 60, at: '2026-12-13T09:00:00.000Z', sample: false },
      { id: 'old3', initials: 'SAM', game: 'reflex', score: 70, at: '2026-12-13T11:00:00.000Z', sample: false }
    ]
  };
}

test('v1 data migrates into one legacy guest player without losing scores or sound', () => {
  const backend = memoryBackend({ [LEGACY]: JSON.stringify(legacyDoc()) });
  const { GZ, db } = bootWithBackend(backend);
  const state = db.getState();
  assert.equal(state.schemaVersion, 2);
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].nickname, 'Guest');
  assert.equal(state.players[0].guest, true);
  assert.equal(state.players[0].legacy, true);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].status, 'ended');
  assert.equal(state.runs.length, 3);
  assert.equal(state.runs.every((run) => run.status === 'completed' && run.maximumScore === 100), true);
  assert.equal(state.runs.some((run) => run.finalScore === 85 && run.metrics.initials === 'AKR'), true);
  assert.equal(state.runs.every((run) => run.durationMs === null), true);
  assert.equal(state.bestScores.length, 3);
  const memoryBest = state.bestScores.find((b) => b.gameId === 'memory');
  assert.equal(memoryBest.bestScore, 85);
  assert.equal(memoryBest.bestRunId !== null, true, 'best points to the matching legacy run');
  const reflexBest = state.bestScores.find((b) => b.gameId === 'reflex');
  assert.equal(reflexBest.bestScore, 70);
  assert.equal(reflexBest.bestRunId !== null, true);
  const brainBest = state.bestScores.find((b) => b.gameId === 'brain');
  assert.equal(brainBest.bestScore, 0);
  assert.equal(brainBest.bestRunId, null);
  assert.equal(state.bestScores.some((b) => b.gameId === 'flag'), false);
  assert.equal(state.settings.soundEnabled, false);
  assert.equal(state.activeSessionId, null, 'legacy visit is not resumed for the next visitor');
  assert.equal(db.notices().some((line) => /upgraded|kept/.test(line)), true);

  // legacy data is kept and v2 is written
  assert.equal(JSON.parse(backend.getItem(LEGACY)).bests.memory, 85);
  assert.equal(JSON.parse(backend.getItem(KEY)).schemaVersion, 2);

  // leaderboard: incomplete legacy player appears only in progress
  assert.equal(GZ.leaderboard.overall(state).length, 0);
  const progress = GZ.leaderboard.progress(state);
  assert.equal(progress.length, 1);
  assert.equal(progress[0].partialTotal, 155);
  assert.equal(progress[0].gamesPlayed, 3);

  // second load does not migrate again or duplicate records
  const second = reload(GZ, backend);
  assert.equal(second.db.getState().players.length, 1);
  assert.equal(second.db.getState().runs.length, 3);
  assert.equal(second.db.getState().bestScores.length, 3);
});

test('v1 sound-only data migrates to a clean board with the sound setting', () => {
  const backend = memoryBackend({ [LEGACY]: JSON.stringify({ sound: false, bests: { memory: 0, reflex: 0, brain: 0, flag: 0 }, played: {}, runs: [] }) });
  const { db } = bootWithBackend(backend);
  const state = db.getState();
  assert.equal(state.players.length, 0);
  assert.equal(state.runs.length, 0);
  assert.equal(state.settings.soundEnabled, false);
});

/* ---- Recovery ---- */

test('corrupt JSON is set aside, a fresh board starts and the app still works', () => {
  const raw = '{"schemaVersion":2,"players": [ broken';
  const backend = memoryBackend({ [KEY]: raw });
  const { GZ, db } = bootWithBackend(backend);
  assert.equal(db.getState().players.length, 0);
  assert.equal(db.notices().some((line) => /could not be read/.test(line)), true);
  const copies = Object.keys(backend._data).filter((key) => key.startsWith(KEY + '.corrupt.'));
  assert.equal(copies.length, 1);
  assert.equal(backend._data[copies[0]], raw);
  const started = GZ.playerService.startVisit({ nickname: 'Fresh' });
  assert.equal(started.ok, true);
  assert.equal(JSON.parse(backend.getItem(KEY)).players.length, 1, 'new data is saved normally');
});

test('unsupported schema versions are preserved, not silently overwritten', () => {
  const raw = JSON.stringify({ schemaVersion: 99, anything: true });
  const backend = memoryBackend({ [KEY]: raw });
  const { db } = bootWithBackend(backend);
  assert.equal(db.getState().players.length, 0);
  assert.equal(db.notices().some((line) => /could not be read/.test(line)), true);
  const copies = Object.keys(backend._data).filter((key) => key.startsWith(KEY + '.corrupt.'));
  assert.equal(copies.length, 1);
  assert.equal(backend._data[copies[0]], raw);
});

test('sanitising keeps valid records and drops invalid ones', () => {
  const now = '2026-12-16T12:00:00.000Z';
  const validPlayer = { id: 'p1', nickname: 'Valid', createdAt: now, updatedAt: now, status: 'active' };
  const session = { id: 's1', playerId: 'p1', startedAt: now, lastActivityAt: now, completedAt: null, status: 'active' };
  const run = {
    id: 'r1', playerId: 'p1', sessionId: 's1', gameId: 'memory', startedAt: now, completedAt: now,
    durationMs: 1000, finalScore: 50, maximumScore: 100, metrics: {}, rulesVersion: 'x', status: 'completed'
  };
  const doc = {
    schemaVersion: 2,
    createdAt: now,
    lastUpdatedAt: now,
    players: [validPlayer, validPlayer, { id: 'p2', nickname: '<script>', createdAt: now, updatedAt: now, status: 'active' }, { nickname: 'No id' }],
    sessions: [session, { id: 's2', playerId: 'ghost', startedAt: now, lastActivityAt: now, status: 'active' }],
    runs: [run, Object.assign({}, run, { id: 'r2', finalScore: 150 }), Object.assign({}, run, { id: 'r1', finalScore: 10 }), Object.assign({}, run, { id: 'r3', gameId: 'chess' })],
    bestScores: [
      { playerId: 'p1', gameId: 'memory', bestScore: 50, bestRunId: 'r1', achievedAt: now, durationMs: 1000 },
      { playerId: 'p1', gameId: 'memory', bestScore: 90, bestRunId: null, achievedAt: now, durationMs: null },
      { playerId: 'p1', gameId: 'flag', bestScore: 120, bestRunId: null, achievedAt: now, durationMs: null },
      { playerId: 'ghost', gameId: 'flag', bestScore: 50, bestRunId: null, achievedAt: now, durationMs: null }
    ],
    settings: { soundEnabled: 'yes', reducedMotion: 'reduce' },
    activeSessionId: 's1'
  };
  const backend = memoryBackend({ [KEY]: JSON.stringify(doc) });
  const { db } = bootWithBackend(backend);
  const state = db.getState();
  assert.equal(state.players.length, 2, 'duplicate id dropped; nameless entry dropped; bad nickname repaired');
  assert.equal(state.players[1].nickname, 'Guest');
  assert.equal(state.players[1].guest, true);
  assert.equal(state.sessions.length, 1, 'session for a missing player dropped');
  assert.equal(state.activeSessionId, 's1');
  assert.equal(state.sessions[0].status, 'active');
  assert.equal(state.runs.length, 1, 'invalid score, duplicate id and unknown game dropped');
  assert.equal(state.runs[0].id, 'r1');
  assert.equal(state.bestScores.length, 1, 'invalid, duplicate and orphan bests dropped');
  assert.equal(state.bestScores[0].bestScore, 90, 'duplicate best keeps the higher score');
  assert.equal(state.settings.soundEnabled, true, 'invalid sound value falls back to default');
  assert.equal(state.settings.reducedMotion, 'reduce');
});

test('orphan active sessions are closed on load', () => {
  const now = '2026-12-16T12:00:00.000Z';
  const doc = {
    schemaVersion: 2,
    players: [{ id: 'p1', nickname: 'Pat', createdAt: now, updatedAt: now, status: 'active' }],
    sessions: [{ id: 's1', playerId: 'p1', startedAt: now, lastActivityAt: now, completedAt: null, status: 'active' }],
    runs: [], bestScores: [], settings: { soundEnabled: true, reducedMotion: 'system' },
    activeSessionId: 's-other'
  };
  const backend = memoryBackend({ [KEY]: JSON.stringify(doc) });
  const { db } = bootWithBackend(backend);
  const state = db.getState();
  assert.equal(state.activeSessionId, null);
  assert.equal(state.sessions[0].status, 'ended');
});

/* ---- Quota and graceful failure ---- */

test('a storage write failure keeps the session usable in memory and warns the user', () => {
  const data = {};
  let failing = false;
  const backend = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) {
      if (failing) throw new Error('QuotaExceededError');
      data[key] = String(value);
    },
    removeItem(key) { delete data[key]; }
  };
  const { GZ, db } = bootWithBackend(backend);
  const visit = GZ.playerService.startVisit({ nickname: 'Quota' }).value;
  failing = true;
  const res = submit(GZ, visit, 'memory', 66);
  assert.equal(res.ok, true, 'the round is still accepted in memory');
  assert.equal(res.persisted, false);
  assert.equal(db.getState().runs.length, 1);
  assert.equal(db.notices().some((line) => /last only until/.test(line)), true);
  assert.equal(db.storageAvailable, false);
  failing = false;
});

/* ---- Backup and restore ---- */

function seedDevice(GZ, backend) {
  const alice = GZ.playerService.startVisit({ nickname: 'Alice' }).value;
  submit(GZ, alice, 'memory', 90, { durationMs: 30000 });
  submit(GZ, alice, 'reflex', 80, { durationMs: 20000 });
  submit(GZ, alice, 'brain', 70, { durationMs: 60000 });
  submit(GZ, alice, 'flag', 75, { durationMs: 40000 });
  const bob = GZ.playerService.startVisit({ nickname: 'Bob' }).value;
  submit(GZ, bob, 'memory', 55, { durationMs: 40000 });
  return { alice, bob };
}

test('export produces a versioned backup with no active session', () => {
  const backend = memoryBackend();
  const { GZ } = bootWithBackend(backend);
  seedDevice(GZ, backend);
  const backup = GZ.backupService.exportBackup();
  assert.equal(backup.format, 'gamezone-backup');
  assert.equal(backup.schemaVersion, 2);
  assert.equal(typeof backup.exportedAt, 'string');
  assert.equal('activeSessionId' in backup.data, false);
  assert.equal(backup.data.players.length, 2);
  assert.equal(backup.data.runs.length, 5);
  assert.equal(backup.data.bestScores.length, 5);
  assert.equal(backup.data.sessions.length, 2);
  assert.equal(GZ.backupService.validateBackup(backup).ok, true);
  assert.equal(GZ.backupService.validateBackup(backup).preview.completedPlayers, 1);
});

test('invalid backups are rejected with clear errors', () => {
  const { GZ } = bootWithBackend(memoryBackend());
  seedDevice(GZ, null);
  const good = GZ.backupService.exportBackup();
  const cases = [
    [null, /backup object/],
    [[], /backup object/],
    [{ format: 'something', schemaVersion: 2, data: {} }, /not a GAMEZONE backup/],
    [Object.assign({}, good, { schemaVersion: 1 }), /not supported/],
    [Object.assign({}, good, { format: 'x' }), /not a GAMEZONE backup/]
  ];
  cases.forEach(([input, pattern]) => {
    const res = GZ.backupService.validateBackup(input);
    assert.equal(res.ok, false);
    assert.match(res.errors[0], pattern);
  });

  const tampered = JSON.parse(JSON.stringify(good));
  tampered.data.runs[0].finalScore = 150;
  let res = GZ.backupService.validateBackup(tampered);
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /score/i);

  const missingPlayer = JSON.parse(JSON.stringify(good));
  missingPlayer.data.runs[0].playerId = 'pl_ghost';
  res = GZ.backupService.validateBackup(missingPlayer);
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /player is missing/i);

  const brokenBest = JSON.parse(JSON.stringify(good));
  brokenBest.data.bestScores[0].bestScore = 12;
  res = GZ.backupService.validateBackup(brokenBest);
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /does not match/i);

  const duplicate = JSON.parse(JSON.stringify(good));
  duplicate.data.players.push(duplicate.data.players[0]);
  res = GZ.backupService.validateBackup(duplicate);
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /duplicate id/i);

  const noData = Object.assign({}, good, { data: null });
  assert.equal(GZ.backupService.validateBackup(noData).ok, false);
});

test('a rejected import leaves existing data untouched', () => {
  const { GZ } = bootWithBackend(memoryBackend());
  seedDevice(GZ, memoryBackend());
  const before = JSON.stringify(GZ.db.getState());
  const bad = { format: 'gamezone-backup', schemaVersion: 2, data: { players: 'nope' } };
  const res = GZ.backupService.importBackup(bad, 'replace');
  assert.equal(res.ok, false);
  assert.equal(JSON.stringify(GZ.db.getState()), before);
  assert.equal(GZ.backupService.importBackup(GZ.backupService.exportBackup(), 'sideways').ok, false);
});

test('merge adds missing records and keeps the higher best score', () => {
  const source = bootWithBackend(memoryBackend());
  const seeded = seedDevice(source.GZ, null);
  const backup = source.GZ.backupService.exportBackup();

  // Device already has a different visitor with a better memory score than Alice.
  const target = bootWithBackend(memoryBackend());
  const cara = target.GZ.playerService.startVisit({ nickname: 'Cara' }).value;
  submit(target.GZ, cara, 'memory', 95, { durationMs: 20000 });
  const res = target.GZ.backupService.importBackup(backup, 'merge');
  assert.equal(res.ok, true);
  assert.equal(res.value.playersAdded, 2);
  assert.equal(res.value.runsAdded, 5);
  const state = target.db.getState();
  assert.equal(state.players.length, 3);
  assert.equal(state.runs.length, 6);
  assert.equal(target.GZ.leaderboard.game(state, 'memory')[0].nickname, 'Cara', 'existing higher best is kept');
  assert.equal(target.GZ.repos.bestScores.find(state, seeded.alice.player.id, 'memory').bestScore, 90);
  const overall = target.GZ.leaderboard.overall(state);
  assert.equal(overall.length, 1);
  assert.equal(overall[0].nickname, 'Alice');
  assert.equal(overall[0].score, 315);
  assert.equal(state.activeSessionId !== null, true, 'current visit is unchanged by a merge');
  assert.equal(target.GZ.playerService.current().player.nickname, 'Cara');

  // merging the same backup again changes nothing
  const again = target.GZ.backupService.importBackup(backup, 'merge');
  assert.equal(again.ok, true);
  assert.equal(again.value.playersAdded, 0);
  assert.equal(again.value.runsAdded, 0);
  assert.equal(again.value.bestsUpdated, 0);
  assert.equal(target.db.getState().players.length, 3);
});

test('replace swaps in the backup only and ends any active visit', () => {
  const source = bootWithBackend(memoryBackend());
  const seeded = seedDevice(source.GZ, null);
  const backup = source.GZ.backupService.exportBackup();
  backup.data.settings.soundEnabled = false;

  const target = bootWithBackend(memoryBackend());
  seedDevice(target.GZ, null);
  const res = target.GZ.backupService.importBackup(backup, 'replace');
  assert.equal(res.ok, true);
  const state = target.db.getState();
  assert.equal(target.GZ.playerService.current(), null, 'active visit cleared after replace');
  assert.equal(state.sessions.every((session) => session.status === 'ended'), true);
  assert.deepEqual(state.players.map((p) => p.nickname), ['Alice', 'Bob']);
  assert.equal(state.runs.length, 5);
  assert.equal(state.settings.soundEnabled, false);
  assert.equal(target.GZ.leaderboard.overall(state)[0].playerId, seeded.alice.player.id);
  assert.equal(target.GZ.leaderboard.overall(state)[0].score, 315);

  // the restored visitor can be selected as a returning player
  const returning = target.GZ.playerService.listReturning();
  assert.equal(returning.some((p) => p.nickname === 'Alice' && p.eligible), true);
  const visit = target.GZ.playerService.selectPlayer(seeded.alice.player.id);
  assert.equal(visit.ok, true);
  const nextRun = submit(target.GZ, visit.value, 'flag', 80);
  assert.equal(nextRun.ok, true);
  assert.equal(nextRun.value.isPersonalBest, true);
  assert.equal(nextRun.value.previousBest, 75);
});

test('backup round trip reproduces the overall leaderboard', () => {
  const first = bootWithBackend(memoryBackend());
  seedDevice(first.GZ, null);
  const backup = JSON.parse(JSON.stringify(first.GZ.backupService.exportBackup()));
  const second = bootWithBackend(memoryBackend());
  assert.equal(second.GZ.backupService.importBackup(backup, 'replace').ok, true);
  assert.deepEqual(
    second.GZ.leaderboard.overall(second.db.getState()),
    first.GZ.leaderboard.overall(first.GZ.db.getState())
  );
  assert.deepEqual(
    second.GZ.leaderboard.game(second.db.getState(), 'memory'),
    first.GZ.leaderboard.game(first.GZ.db.getState(), 'memory')
  );
});

test('resetAll clears every visitor record but keeps settings', () => {
  const { GZ, db } = bootWithBackend(memoryBackend());
  seedDevice(GZ, null);
  db.mutate((doc) => GZ.repos.settings.setSound(doc, false));
  db.mutate((doc) => GZ.repos.settings.setReducedMotion(doc, 'reduce'));
  const res = GZ.backupService.resetAll();
  assert.equal(res.ok, true);
  const state = db.getState();
  assert.equal(state.players.length, 0);
  assert.equal(state.sessions.length, 0);
  assert.equal(state.runs.length, 0);
  assert.equal(state.bestScores.length, 0);
  assert.equal(state.activeSessionId, null);
  assert.equal(GZ.playerService.current(), null);
  assert.equal(GZ.leaderboard.overall(state).length, 0);
  assert.equal(state.settings.soundEnabled, false);
  assert.equal(state.settings.reducedMotion, 'reduce');
});

/* ---- History bound ---- */

test('run history is pruned without losing best runs', () => {
  const GZ = freshGZ();
  const doc = GZ.schema.blank('2026-12-16T00:00:00.000Z');
  GZ.config.MAX_RUNS_STORED = 5;
  const player = GZ.repos.players.create(doc, { nickname: 'Bound', now: '2026-12-16T00:00:00.000Z' });
  const session = GZ.repos.sessions.create(doc, { playerId: player.id, now: '2026-12-16T00:00:00.000Z' });
  const nowIso = '2026-12-16T01:00:00.000Z';
  for (let i = 0; i < 8; i++) {
    const run = {
      id: 'run' + i, playerId: player.id, sessionId: session.id, gameId: 'memory',
      startedAt: nowIso, completedAt: nowIso, durationMs: 1000, finalScore: 10 + i * 5,
      maximumScore: 100, metrics: {}, rulesVersion: 't', status: 'completed'
    };
    GZ.repos.runs.add(doc, run);
    GZ.repos.bestScores.setIfBetter(doc, { playerId: player.id, gameId: 'memory', score: run.finalScore, runId: run.id, durationMs: 1000, at: nowIso });
  }
  assert.equal(doc.runs.length, 5);
  assert.equal(GZ.repos.runs.get(doc, 'run7') !== null, true, 'best run is protected');
  assert.equal(GZ.repos.runs.get(doc, 'run0'), null, 'oldest non-best runs are pruned');
  assert.equal(GZ.repos.bestScores.find(doc, player.id, 'memory').bestRunId, 'run7');
  GZ.config.MAX_RUNS_STORED = 500;
});
