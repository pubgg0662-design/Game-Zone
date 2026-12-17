'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./helpers.js');

const START = '2026-12-16T10:00:00.000Z';
const END = '2026-12-16T10:00:30.000Z';

function submit(GZ, visit, gameId, score, opts) {
  const o = opts || {};
  return GZ.scoringService.submitRun({
    runId: o.runId || GZ.util.uid('run'),
    playerId: o.playerId || visit.player.id,
    sessionId: o.sessionId || visit.session.id,
    gameId: gameId,
    finalScore: score,
    maximumScore: o.maximumScore === undefined ? 100 : o.maximumScore,
    durationMs: o.durationMs === undefined ? 30000 : o.durationMs,
    startedAt: o.startedAt || START,
    completedAt: o.completedAt || END,
    metrics: o.metrics === undefined ? { sample: true } : o.metrics,
    rulesVersion: o.rulesVersion === undefined ? 'test-v1' : o.rulesVersion,
    status: o.status === undefined ? 'completed' : o.status
  });
}

function start(GZ, nickname) {
  const r = GZ.playerService.startVisit({ nickname: nickname });
  assert.equal(r.ok, true, r.error);
  return r.value;
}

test('valid completed runs save, scores 0 and 100 are accepted', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'AKR');
  const zero = submit(GZ, visit, 'memory', 0);
  assert.equal(zero.ok, true);
  assert.equal(zero.value.isPersonalBest, true, 'first score is a personal best even at 0');
  assert.equal(zero.value.previousBest, null);
  assert.equal(zero.value.best.bestScore, 0);
  assert.equal(zero.value.run.finalScore, 0);
  const hundred = submit(GZ, visit, 'flag', 100);
  assert.equal(hundred.ok, true);
  assert.equal(hundred.value.best.bestScore, 100);
  const state = GZ.db.getState();
  assert.equal(state.runs.length, 2);
  assert.equal(state.runs.every((run) => run.status === 'completed' && run.maximumScore === 100), true);
  assert.equal(state.bestScores.length, 2);
});

test('invalid scores and malformed runs are rejected without saving', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'AKR');
  const bad = [
    [-1, 'negative'],
    [101, 'over 100'],
    [50.5, 'fraction'],
    ['50', 'string'],
    [NaN, 'NaN'],
    [Infinity, 'Infinity'],
    [null, 'null']
  ];
  bad.forEach(([score, label]) => {
    const res = submit(GZ, visit, 'memory', score);
    assert.equal(res.ok, false, label + ' should be rejected');
    assert.equal(typeof res.error, 'string');
  });
  assert.equal(submit(GZ, visit, 'unknown-game', 50).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { maximumScore: 200 }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { durationMs: -1 }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { durationMs: 1.5 }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { metrics: null }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { rulesVersion: '' }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { startedAt: 'nope' }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { startedAt: END, completedAt: START }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { playerId: 'pl_missing' }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { sessionId: 'ses_missing' }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { status: 'incomplete' }).ok, false);
  assert.equal(submit(GZ, visit, 'memory', 50, { status: 'abandoned' }).ok, false);
  const state = GZ.db.getState();
  assert.equal(state.runs.length, 0);
  assert.equal(state.bestScores.length, 0);
});

test('a run cannot be submitted twice', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'AKR');
  const first = submit(GZ, visit, 'memory', 60, { runId: 'run_fixed_1' });
  assert.equal(first.ok, true);
  const second = submit(GZ, visit, 'memory', 60, { runId: 'run_fixed_1' });
  assert.equal(second.ok, false);
  assert.match(second.error, /already/);
  assert.equal(GZ.db.getState().runs.length, 1);
});

test('runs from an ended session are rejected', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'AKR');
  GZ.playerService.endVisit();
  const res = submit(GZ, visit, 'memory', 70);
  assert.equal(res.ok, false);
  assert.equal(GZ.db.getState().runs.length, 0);
});

test('new personal best replaces the best; lower and equal scores do not', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'AKR');
  const first = submit(GZ, visit, 'brain', 50, { durationMs: 40000 });
  assert.equal(first.value.isPersonalBest, true);
  assert.equal(first.value.previousBest, null);

  const lower = submit(GZ, visit, 'brain', 40, { durationMs: 20000 });
  assert.equal(lower.ok, true);
  assert.equal(lower.value.isPersonalBest, false);
  assert.equal(lower.value.previousBest, 50);
  assert.equal(lower.value.best.bestScore, 50);
  assert.equal(lower.value.best.durationMs, 40000, 'best run keeps its original time');

  const equal = submit(GZ, visit, 'brain', 50, { durationMs: 10000 });
  assert.equal(equal.value.isPersonalBest, false, 'equal score is not a new personal best');
  assert.equal(equal.value.improvedTime, true, 'faster equal score updates the best time');
  assert.equal(equal.value.best.bestScore, 50, 'equal score keeps the same best score');
  assert.equal(equal.value.best.durationMs, 10000, 'best time is now the faster run');
  assert.equal(equal.value.best.bestRunId, equal.value.run.id);

  const equalSlower = submit(GZ, visit, 'brain', 50, { durationMs: 15000 });
  assert.equal(equalSlower.value.isPersonalBest, false);
  assert.equal(equalSlower.value.improvedTime, false);
  assert.equal(equalSlower.value.best.durationMs, 10000, 'slower equal score does not replace the time');

  const lowerFast = submit(GZ, visit, 'brain', 45, { durationMs: 5000 });
  assert.equal(lowerFast.value.improvedTime, false);
  assert.equal(lowerFast.value.best.bestScore, 50, 'lower score never touches the best even when faster');
  assert.equal(lowerFast.value.best.durationMs, 10000);

  const higher = submit(GZ, visit, 'brain', 75, { durationMs: 25000 });
  assert.equal(higher.value.isPersonalBest, true);
  assert.equal(higher.value.previousBest, 50);
  assert.equal(higher.value.best.bestScore, 75);
  assert.equal(higher.value.best.bestRunId, higher.value.run.id);
  assert.equal(higher.value.best.durationMs, 25000);

  const state = GZ.db.getState();
  assert.equal(state.runs.length, 6, 'every completed run is kept as history');
  assert.equal(state.bestScores.length, 1);
});

test('visitor records are isolated and new visitors never inherit bests', () => {
  const { GZ } = boot();
  const a = start(GZ, 'AKR');
  submit(GZ, a, 'memory', 90);
  const b = start(GZ, 'SAM');
  assert.notEqual(a.player.id, b.player.id);
  assert.notEqual(a.session.id, b.session.id);
  const bSummary = GZ.leaderboard.summaryForPlayer(GZ.db.getState(), b.player.id);
  assert.equal(bSummary.gamesPlayed, 0);
  assert.equal(bSummary.total, 0);
  submit(GZ, b, 'memory', 30);
  const state = GZ.db.getState();
  assert.equal(GZ.repos.bestScores.find(state, a.player.id, 'memory').bestScore, 90);
  assert.equal(GZ.repos.bestScores.find(state, b.player.id, 'memory').bestScore, 30);
  assert.equal(GZ.repos.sessions.get(state, a.session.id).status, 'ended');
  assert.equal(GZ.repos.sessions.get(state, a.session.id).completedAt !== null, true);
  assert.equal(GZ.playerService.current().player.id, b.player.id);
});

test('two visitors with the same nickname keep separate records', () => {
  const { GZ } = boot();
  const a = start(GZ, 'Alex');
  submit(GZ, a, 'flag', 80);
  const b = start(GZ, 'Alex');
  assert.notEqual(a.player.id, b.player.id);
  const state = GZ.db.getState();
  assert.equal(state.players.length, 2);
  assert.equal(GZ.leaderboard.summaryForPlayer(state, b.player.id).total, 0);
  assert.equal(GZ.leaderboard.summaryForPlayer(state, a.player.id).total, 80);
  assert.equal(GZ.leaderboard.game(state, 'flag').length, 1);
});

test('guest play works without a nickname and can be renamed later', () => {
  const { GZ } = boot();
  const guest = GZ.playerService.startGuest();
  assert.equal(guest.ok, true);
  assert.equal(guest.value.player.nickname, 'Guest');
  assert.equal(guest.value.player.guest, true);
  submit(GZ, guest.value, 'reflex', 65);
  const renamed = GZ.playerService.updateNickname(guest.value.player.id, '  Priya  ');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.value.nickname, 'Priya');
  assert.equal(renamed.value.guest, false);
  const board = GZ.leaderboard.game(GZ.db.getState(), 'reflex');
  assert.equal(board[0].nickname, 'Priya');
  assert.equal(board[0].isGuest, false);
});

test('nickname validation trims, limits to 12 and rejects markup and empty input', () => {
  const { GZ } = boot();
  assert.equal(GZ.playerService.startVisit({ nickname: '   ' }).ok, false);
  assert.equal(GZ.playerService.startVisit({ nickname: '' }).ok, false);
  assert.equal(GZ.playerService.startVisit({ nickname: 1234567890123 }).ok, false, '13 characters');
  assert.equal(GZ.playerService.startVisit({ nickname: '<img src=x onerror=alert(1)>' }).ok, false);
  assert.equal(GZ.playerService.startVisit({ nickname: 'A & B' }).ok, false);
  assert.equal(GZ.playerService.startVisit({ nickname: 'no\nline' }).ok, true, 'control characters are stripped before trimming');
  const tooLong = GZ.util.cleanNickname('1234567890123');
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.error, /12/);
  assert.equal(GZ.util.cleanNickname('  AKR  ').value, 'AKR');
  assert.equal(GZ.util.cleanNickname('  AKR  ').ok, true);
  assert.equal(GZ.util.cleanNickname('J. O\'Neil-2').ok, true);
  assert.equal(GZ.util.cleanNickname('Zoë').ok, true);
  assert.equal(GZ.db.getState().players.length, 1);
});

test('returning players can start a new visit; new visitor keeps records', () => {
  const { GZ } = boot();
  const first = start(GZ, 'Maya');
  submit(GZ, first, 'memory', 88);
  submit(GZ, first, 'reflex', 70);
  GZ.playerService.endVisit();
  assert.equal(GZ.playerService.current(), null);
  const returning = GZ.playerService.listReturning();
  assert.equal(returning.length, 1);
  assert.equal(returning[0].nickname, 'Maya');
  assert.equal(returning[0].gamesPlayed, 2);
  assert.equal(returning[0].total, 158);
  const again = GZ.playerService.selectPlayer(first.player.id);
  assert.equal(again.ok, true);
  assert.equal(again.value.player.id, first.player.id);
  assert.notEqual(again.value.session.id, first.session.id);
  const state = GZ.db.getState();
  assert.equal(state.runs.length, 2, 'history stays after a new visitor');
  assert.equal(GZ.leaderboard.summaryForPlayer(state, first.player.id).total, 158);
  assert.equal(GZ.playerService.selectPlayer('pl_missing').ok, false);
});

test('combined score uses the best of each game and recalculates with new bests', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'Rin');
  submit(GZ, visit, 'memory', 60);
  submit(GZ, visit, 'memory', 80);
  submit(GZ, visit, 'reflex', 50);
  submit(GZ, visit, 'brain', 90);
  let summary = GZ.leaderboard.summaryForPlayer(GZ.db.getState(), visit.player.id);
  assert.equal(summary.total, 80 + 50 + 90);
  assert.equal(summary.eligible, false);
  assert.equal(GZ.achievements.evaluate(summary.bests).achievement, null);
  submit(GZ, visit, 'flag', 70);
  summary = GZ.leaderboard.summaryForPlayer(GZ.db.getState(), visit.player.id);
  assert.equal(summary.total, 290);
  assert.equal(summary.eligible, true);
  const ach = GZ.achievements.evaluate(summary.bests);
  assert.equal(ach.achievement.name, 'Arcade Pro');
  assert.equal(ach.achievement.message, "You're a strong all-round player!");
  // improve one game: combined total moves up by the difference only
  submit(GZ, visit, 'reflex', 95);
  const updated = GZ.leaderboard.summaryForPlayer(GZ.db.getState(), visit.player.id);
  assert.equal(updated.total, 80 + 95 + 90 + 70);
  assert.equal(GZ.achievements.evaluate(updated.bests).achievement.name, 'Master Gamer');
});

test('settings persist across sound and motion changes', () => {
  const { GZ } = boot();
  assert.equal(GZ.repos.settings.get(GZ.db.getState()).soundEnabled, true);
  assert.equal(GZ.repos.settings.get(GZ.db.getState()).reducedMotion, 'system');
  GZ.db.mutate((doc) => GZ.repos.settings.setSound(doc, false));
  GZ.db.mutate((doc) => GZ.repos.settings.setReducedMotion(doc, 'reduce'));
  assert.equal(GZ.repos.settings.get(GZ.db.getState()).soundEnabled, false);
  assert.equal(GZ.repos.settings.get(GZ.db.getState()).reducedMotion, 'reduce');
});
