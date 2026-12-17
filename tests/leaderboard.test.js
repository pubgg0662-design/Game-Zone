'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, freshGZ, seededRng, iso } = require('./helpers.js');

function fixture(GZ) {
  return GZ.schema.blank('2026-12-01T00:00:00.000Z');
}

function addPlayer(doc, id, nickname, createdAt, guest) {
  doc.players.push({
    id: id,
    nickname: nickname,
    guest: !!guest,
    createdAt: createdAt || '2026-12-01T00:00:00.000Z',
    updatedAt: createdAt || '2026-12-01T00:00:00.000Z',
    status: 'active'
  });
}

function addBest(doc, playerId, gameId, score, opts) {
  const o = opts || {};
  doc.bestScores.push({
    playerId: playerId,
    gameId: gameId,
    bestScore: score,
    bestRunId: null,
    achievedAt: o.achievedAt || '2026-12-10T10:00:00.000Z',
    durationMs: o.durationMs === undefined ? 30000 : o.durationMs
  });
}

function addComplete(doc, id, nickname, scores, opts) {
  const o = opts || {};
  addPlayer(doc, id, nickname, o.createdAt);
  ['memory', 'reflex', 'brain', 'flag'].forEach((game, index) => {
    addBest(doc, id, game, scores[index], {
      durationMs: o.durationMs === undefined ? 30000 : o.durationMs,
      achievedAt: o.achievedAt || iso(Date.UTC(2026, 11, 10 + index))
    });
  });
}

test('overall board includes only complete players', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addComplete(doc, 'p1', 'Complete', [80, 80, 80, 80]);
  addPlayer(doc, 'p2', 'Partial');
  addBest(doc, 'p2', 'memory', 100);
  addBest(doc, 'p2', 'reflex', 100);
  addBest(doc, 'p2', 'brain', 100);
  const rows = GZ.leaderboard.overall(doc);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].playerId, 'p1');
  assert.equal(rows[0].score, 320);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].games.memory, 80);
  const progress = GZ.leaderboard.progress(doc);
  assert.equal(progress.length, 1);
  assert.equal(progress[0].playerId, 'p2');
  assert.equal(progress[0].partialTotal, 300);
  assert.equal(progress[0].gamesPlayed, 3);
  assert.deepEqual(progress[0].missingGames, ['flag']);
});

test('overall ranking: higher score first, then faster time, then earlier date, then id', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addComplete(doc, 'low', 'Low', [40, 40, 40, 40]);
  addComplete(doc, 'high', 'High', [90, 90, 90, 90]);
  // same score 200 for the next three; faster total time wins
  addComplete(doc, 'slow', 'Slow', [50, 50, 50, 50], { durationMs: 50000, createdAt: '2026-11-01T00:00:00.000Z' });
  addComplete(doc, 'fast', 'Fast', [50, 50, 50, 50], { durationMs: 10000, createdAt: '2026-11-02T00:00:00.000Z' });
  // tie on score and time: earlier completion date wins
  addComplete(doc, 'early', 'Early', [50, 50, 50, 50], {
    durationMs: 20000,
    achievedAt: '2026-12-05T00:00:00.000Z',
    createdAt: '2026-11-05T00:00:00.000Z'
  });
  addComplete(doc, 'late', 'Late', [50, 50, 50, 50], {
    durationMs: 20000,
    achievedAt: '2026-12-08T00:00:00.000Z',
    createdAt: '2026-11-05T00:00:00.000Z'
  });
  const rows = GZ.leaderboard.overall(doc, { limit: 50 });
  const ids = rows.map((row) => row.playerId);
  assert.equal(ids[0], 'high');
  assert.equal(ids[1], 'fast');
  assert.equal(ids[2], 'early');
  assert.equal(ids[3], 'late');
  assert.equal(ids.indexOf('slow') < ids.indexOf('low'), true, 'tie score with slower time beats lower score');
  assert.equal(ids.indexOf('low'), ids.length - 1);
  assert.deepEqual(rows.map((row) => row.rank), rows.map((_, i) => i + 1));
  // deterministic regardless of record order
  const reversed = fixture(GZ);
  doc.players.slice().reverse().forEach((player) => reversed.players.push(player));
  doc.bestScores.slice().reverse().forEach((best) => reversed.bestScores.push(best));
  assert.deepEqual(GZ.leaderboard.overall(reversed, { limit: 50 }).map((r) => r.playerId), ids);
});

test('identical scores, times and dates fall back to player id', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addComplete(doc, 'pb', 'Zed', [25, 25, 25, 25], { achievedAt: '2026-12-01T00:00:00.000Z' });
  addComplete(doc, 'pa', 'Amy', [25, 25, 25, 25], { achievedAt: '2026-12-01T00:00:00.000Z' });
  const rows = GZ.leaderboard.overall(doc);
  assert.deepEqual(rows.map((row) => row.playerId), ['pa', 'pb']);
  assert.equal(rows[0].nickname, 'Amy');
});

test('null duration sorts after a known duration on tie', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addComplete(doc, 'legacy', 'Legacy', [40, 40, 40, 40], { durationMs: null });
  addComplete(doc, 'timed', 'Timed', [40, 40, 40, 40], { durationMs: 99000 });
  const rows = GZ.leaderboard.overall(doc);
  assert.equal(rows[0].playerId, 'timed');
  assert.equal(rows[1].durationMs, null);
});

test('game boards show the best score per player for that game', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addPlayer(doc, 'a', 'A');
  addPlayer(doc, 'b', 'B');
  addBest(doc, 'a', 'memory', 80, { durationMs: 40000 });
  addBest(doc, 'a', 'flag', 99);
  addBest(doc, 'b', 'memory', 80, { durationMs: 20000 });
  const rows = GZ.leaderboard.game(doc, 'memory');
  assert.equal(rows.length, 2, 'one row per player');
  assert.equal(rows[0].playerId, 'b', 'same score, faster time wins');
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[1].rank, 2);
  assert.equal(rows.every((row) => row.gameId === 'memory'), true);
  assert.equal(GZ.leaderboard.game(doc, 'flag').length, 1);
});

test('leaderboard size is configurable with a default of 10', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  for (let i = 0; i < 14; i++) {
    const scores = [60 + i, 60, 60, 60];
    addComplete(doc, 'p' + String(i).padStart(2, '0'), 'Player ' + i, scores, { durationMs: 10000 + i });
  }
  const defaults = GZ.leaderboard.overall(doc);
  assert.equal(defaults.length, 10);
  assert.equal(GZ.leaderboard.overall(doc, { limit: 3 }).length, 3);
  assert.equal(GZ.leaderboard.overall(doc, { limit: 0 }).length, 10, 'invalid limit falls back to the default');
  assert.equal(GZ.leaderboard.game(doc, 'reflex').length, 10);
  GZ.config.LEADERBOARD_LIMIT = 4;
  assert.equal(GZ.leaderboard.overall(doc).length, 4);
  assert.equal(GZ.leaderboard.progress(doc).length, 0);
  GZ.config.LEADERBOARD_LIMIT = 10;
});

test('progress list ranks partial totals separately and never mixes in complete players', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addPlayer(doc, 'a', 'OneGame');
  addBest(doc, 'a', 'memory', 95);
  addPlayer(doc, 'b', 'TwoGames');
  addBest(doc, 'b', 'memory', 70);
  addBest(doc, 'b', 'flag', 60);
  addPlayer(doc, 'c', 'NoGames');
  addComplete(doc, 'd', 'Done', [10, 10, 10, 10]);
  const rows = GZ.leaderboard.progress(doc);
  assert.deepEqual(rows.map((row) => row.playerId), ['b', 'a'], 'partial total 130 > 95; players with no games are left out');
  assert.deepEqual(rows[0].missingGames, ['reflex', 'brain']);
  assert.equal(rows[0].gamesPlayed, 2);
  assert.equal(GZ.leaderboard.overall(doc).length, 1);
  assert.equal(GZ.leaderboard.overall(doc)[0].playerId, 'd');
});

test('player summary mirrors stored best scores and eligibility', () => {
  const GZ = freshGZ();
  const doc = fixture(GZ);
  addPlayer(doc, 'p', 'Pat');
  addBest(doc, 'p', 'memory', 55);
  addBest(doc, 'p', 'reflex', 65);
  const partial = GZ.leaderboard.summaryForPlayer(doc, 'p');
  assert.equal(partial.total, 120);
  assert.equal(partial.gamesPlayed, 2);
  assert.equal(partial.eligible, false);
  assert.deepEqual(partial.missingGames, ['brain', 'flag']);
  const none = GZ.leaderboard.summaryForPlayer(doc, 'missing');
  assert.equal(none.total, 0);
  assert.equal(none.eligible, false);
});

/* Integration: leaderboard follows real scoring-service updates. */
function submit(GZ, visit, gameId, score, durationMs) {
  return GZ.scoringService.submitRun({
    runId: GZ.util.uid('run'),
    playerId: visit.player.id,
    sessionId: visit.session.id,
    gameId: gameId,
    finalScore: score,
    maximumScore: 100,
    durationMs: durationMs === undefined ? 25000 : durationMs,
    startedAt: '2026-12-16T09:00:00.000Z',
    completedAt: '2026-12-16T09:00:25.000Z',
    metrics: {},
    rulesVersion: 'test-v1',
    status: 'completed'
  });
}

test('new personal best updates the board; non-record runs do not', () => {
  const { GZ } = boot();
  const alice = GZ.playerService.startVisit({ nickname: 'Alice' }).value;
  submit(GZ, alice, 'memory', 70, 40000);
  let board = GZ.leaderboard.game(GZ.db.getState(), 'memory');
  assert.equal(board.length, 1);
  assert.equal(board[0].score, 70);
  assert.equal(board[0].durationMs, 40000);

  const lower = submit(GZ, alice, 'memory', 55, 15000);
  assert.equal(lower.value.isPersonalBest, false);
  board = GZ.leaderboard.game(GZ.db.getState(), 'memory');
  assert.equal(board.length, 1, 'attempts are not separate leaderboard entries');
  assert.equal(board[0].score, 70);
  assert.equal(board[0].durationMs, 40000);

  const bob = GZ.playerService.startVisit({ nickname: 'Bob' }).value;
  submit(GZ, bob, 'memory', 85, 30000);
  board = GZ.leaderboard.game(GZ.db.getState(), 'memory');
  assert.deepEqual(board.map((row) => row.nickname), ['Bob', 'Alice']);
  assert.deepEqual(board.map((row) => row.rank), [1, 2]);

  // Bob's visit ended Alice's session; Alice returns for a new visit and improves her best.
  const aliceAgain = GZ.playerService.selectPlayer(alice.player.id).value;
  assert.notEqual(aliceAgain.session.id, alice.session.id);
  const improved = submit(GZ, aliceAgain, 'memory', 90, 20000);
  assert.equal(improved.ok, true);
  assert.equal(improved.value.isPersonalBest, true);
  board = GZ.leaderboard.game(GZ.db.getState(), 'memory');
  assert.deepEqual(board.map((row) => row.nickname), ['Alice', 'Bob']);
  assert.equal(board[0].score, 90);
});

test('overall board recalculates when a qualifying best changes', () => {
  const { GZ } = boot();
  const alice = GZ.playerService.startVisit({ nickname: 'Alice' }).value;
  ['memory', 'reflex', 'brain'].forEach((game) => submit(GZ, alice, game, 70));
  assert.equal(GZ.leaderboard.overall(GZ.db.getState()).length, 0, 'incomplete player is not ranked overall');
  submit(GZ, alice, 'flag', 60);
  let board = GZ.leaderboard.overall(GZ.db.getState());
  assert.equal(board.length, 1);
  assert.equal(board[0].score, 270);
  submit(GZ, alice, 'reflex', 80);
  board = GZ.leaderboard.overall(GZ.db.getState());
  assert.equal(board.length, 1, 'improving a game does not add a second overall entry');
  assert.equal(board[0].score, 280);
  assert.equal(GZ.leaderboard.progress(GZ.db.getState()).length, 0);
});

test('overall board tie-break uses the sum of the four best run times', () => {
  const { GZ } = boot();
  const alice = GZ.playerService.startVisit({ nickname: 'Alice' }).value;
  ['memory', 'reflex', 'brain', 'flag'].forEach((game) => submit(GZ, alice, game, 50, 40000));
  const bob = GZ.playerService.startVisit({ nickname: 'Bob' }).value;
  ['memory', 'reflex', 'brain', 'flag'].forEach((game) => submit(GZ, bob, game, 50, 30000));
  const board = GZ.leaderboard.overall(GZ.db.getState());
  assert.deepEqual(board.map((row) => row.nickname), ['Bob', 'Alice']);
  assert.equal(board[0].durationMs, 120000);
  assert.equal(board[1].durationMs, 160000);
});
