'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers.js');

const GAMES = ['memory', 'reflex', 'brain', 'flag'];

function completedBackup() {
  const { GZ } = boot();
  const visit = GZ.playerService.startVisit({ nickname: 'AUDIT' }).value;
  GAMES.forEach((gameId, index) => {
    const startedAt = new Date(Date.UTC(2026, 11, 17, 10, index, 0)).toISOString();
    const completedAt = new Date(Date.UTC(2026, 11, 17, 10, index, 30)).toISOString();
    const result = GZ.scoringService.submitRun({
      runId: 'audit-run-' + gameId,
      playerId: visit.player.id,
      sessionId: visit.session.id,
      gameId,
      finalScore: 70 + index,
      maximumScore: 100,
      durationMs: 30000,
      startedAt,
      completedAt,
      metrics: { auditFixture: true },
      rulesVersion: 'test',
      status: 'completed'
    });
    assert.equal(result.ok, true, result.error);
  });
  return { GZ, backup: GZ.backupService.exportBackup() };
}

test('a normal exported four-game backup passes strict validation', () => {
  const { GZ, backup } = completedBackup();
  const checked = GZ.backupService.validateBackup(backup);
  assert.equal(checked.ok, true, checked.errors && checked.errors.join(' '));
  assert.equal(checked.preview.completedPlayers, 1);
});

test('backup validation rejects unbacked, mismatched or altered best scores', () => {
  const mutations = [
    (backup) => {
      backup.data.players[0].legacy = true;
      backup.data.bestScores[0].bestRunId = null;
    },
    (backup) => { backup.data.bestScores[0].bestScore -= 1; },
    (backup) => { backup.data.bestScores[0].achievedAt = '2026-12-17T11:00:00.000Z'; },
    (backup) => { backup.data.bestScores[0].durationMs += 1; }
  ];

  mutations.forEach((mutate) => {
    const { GZ, backup } = completedBackup();
    mutate(backup);
    const checked = GZ.backupService.validateBackup(backup);
    assert.equal(checked.ok, false);
    assert.match(checked.errors.join(' '), /run|completed/i);
  });
});

test('backup validation rejects a run attached to another player session', () => {
  const { GZ, backup } = completedBackup();
  const second = GZ.playerService.startVisit({ nickname: 'SECOND' }).value;
  backup.data.players.push(second.player);
  backup.data.sessions.push(second.session);
  backup.data.runs[0].sessionId = second.session.id;
  const checked = GZ.backupService.validateBackup(backup);
  assert.equal(checked.ok, false);
  assert.match(checked.errors.join(' '), /different player/i);
});

test('backup validation rejects reversed run timestamps', () => {
  const { GZ, backup } = completedBackup();
  backup.data.runs[0].completedAt = '2026-12-17T09:00:00.000Z';
  const checked = GZ.backupService.validateBackup(backup);
  assert.equal(checked.ok, false);
  assert.match(checked.errors.join(' '), /out of order/i);
});

test('legacy scores without original runs are exported with matching synthetic runs', () => {
  const { GZ } = completedBackup();
  const playerId = GZ.playerService.current().player.id;
  const changed = GZ.db.mutate((doc) => {
    const player = doc.players.find((item) => item.id === playerId);
    player.legacy = true;
    const best = doc.bestScores.find((item) => item.playerId === playerId);
    best.bestRunId = null;
  });
  assert.equal(changed.ok, true);
  const backup = GZ.backupService.exportBackup();
  const best = backup.data.bestScores.find((item) => item.playerId === playerId);
  assert.ok(best.bestRunId);
  const synthetic = backup.data.runs.find((run) => run.id === best.bestRunId);
  assert.ok(synthetic);
  assert.equal(synthetic.finalScore, best.bestScore);
  assert.equal(synthetic.gameId, best.gameId);
  assert.equal(GZ.backupService.validateBackup(backup).ok, true);
});

test('special object-property names remain valid record identifiers', () => {
  const { GZ, backup } = completedBackup();
  const playerId = 'toString';
  const sessionId = '__proto__';
  const runId = 'constructor';
  backup.data.players[0].id = playerId;
  backup.data.sessions[0].id = sessionId;
  backup.data.sessions[0].playerId = playerId;
  backup.data.runs.forEach((run, index) => {
    run.id = index === 0 ? runId : run.id;
    run.playerId = playerId;
    run.sessionId = sessionId;
  });
  backup.data.bestScores.forEach((best, index) => {
    best.playerId = playerId;
    if (index === 0) best.bestRunId = runId;
  });
  const checked = GZ.backupService.validateBackup(backup);
  assert.equal(checked.ok, true, checked.errors && checked.errors.join(' '));
  const merged = GZ.backupService.importBackup(backup, 'merge');
  assert.equal(merged.ok, true, merged.error);
  assert.ok(GZ.db.getState().players.some((player) => player.id === playerId));
});

test('backup import size limit is explicit and fixed at 10 MiB', () => {
  const { GZ } = completedBackup();
  assert.equal(GZ.backupService.MAX_IMPORT_BYTES, 10 * 1024 * 1024);
});
