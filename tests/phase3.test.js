'use strict';
/* Phase 3 integration, isolation, balancing and data-quality tests. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { freshGZ, boot, seededRng, fakeClock } = require('./helpers.js');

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
    maximumScore: 100,
    durationMs: o.durationMs === undefined ? 30000 : o.durationMs,
    startedAt: START,
    completedAt: END,
    metrics: o.metrics || { scenario: true },
    rulesVersion: o.rulesVersion || 'test-v1',
    status: 'completed'
  });
}

function start(GZ, nickname) {
  const res = GZ.playerService.startVisit({ nickname: nickname });
  assert.equal(res.ok, true, res.error);
  return res.value;
}

function reload(backend) {
  const GZ = freshGZ();
  const adapter = GZ.storage.createAdapter(backend);
  const db = GZ.dbModule.create(adapter);
  db.load();
  GZ.db = db;
  return { GZ, db };
}

/* ---------- Player and session isolation ---------- */

test('three visitors ARJUN, PLAYER1 and PLAYER1 stay separate through a full four-game journey', () => {
  const { GZ, backend } = boot();
  const arjun = start(GZ, 'ARJUN');
  const arjunScores = { memory: 86, reflex: 80, brain: 90, flag: 88 };
  Object.keys(arjunScores).forEach((gameId) => {
    const res = submit(GZ, arjun, gameId, arjunScores[gameId]);
    assert.equal(res.ok, true, res.error);
    assert.equal(res.value.isPersonalBest, true);
  });
  assert.equal(GZ.db.getState().runs.length, 4);
  assert.equal(GZ.db.getState().sessions.length, 1);

  /* First PLAYER1 ends ARJUN's session. */
  const p1 = start(GZ, 'PLAYER1');
  assert.notEqual(p1.player.id, arjun.player.id, 'same or different nickname never shares a player id');
  assert.notEqual(p1.session.id, arjun.session.id);
  assert.equal(submit(GZ, arjun, 'memory', 99).ok, false, 'ended session cannot save');
  assert.equal(submit(GZ, p1, 'memory', 70).ok, true);

  /* Second PLAYER1 gets a different player id and ends the first PLAYER1's session. */
  const p2 = start(GZ, 'PLAYER1');
  assert.equal(p2.player.nickname, 'PLAYER1');
  assert.equal(p1.player.nickname, 'PLAYER1');
  assert.notEqual(p2.player.id, p1.player.id, 'two visitors with the same nickname stay separate');
  assert.notEqual(p2.player.id, arjun.player.id);
  assert.notEqual(p2.session.id, p1.session.id);
  assert.equal(submit(GZ, p1, 'memory', 99).ok, false, 'first PLAYER1 session has ended');
  assert.equal(submit(GZ, p2, 'memory', 95).ok, true);
  assert.equal(submit(GZ, p2, 'brain', 60).ok, true);

  const state = GZ.db.getState();
  assert.equal(state.players.length, 3);
  assert.equal(new Set(state.players.map((p) => p.id)).size, 3);
  assert.equal(state.players.filter((p) => p.nickname === 'PLAYER1').length, 2);
  assert.equal(state.sessions.length, 3);
  assert.equal(new Set(state.sessions.map((s) => s.id)).size, 3);
  assert.equal(state.sessions.filter((s) => s.status === 'ended').length, 2);
  assert.equal(state.sessions.filter((s) => s.status === 'active').length, 1);
  assert.equal(state.activeSessionId, p2.session.id);
  assert.equal(GZ.playerService.current().player.id, p2.player.id);

  /* Runs belong to the right player and session. */
  assert.equal(state.runs.filter((r) => r.playerId === arjun.player.id).length, 4);
  assert.equal(state.runs.filter((r) => r.playerId === p1.player.id).length, 1);
  assert.equal(state.runs.filter((r) => r.playerId === p2.player.id).length, 2);
  assert.equal(state.runs.some((r) => r.playerId === p1.player.id && r.finalScore > 70), false);

  /* Best scores are per player. */
  assert.equal(GZ.repos.bestScores.find(state, arjun.player.id, 'memory').bestScore, 86);
  assert.equal(GZ.repos.bestScores.find(state, p1.player.id, 'memory').bestScore, 70);
  assert.equal(GZ.repos.bestScores.find(state, p2.player.id, 'memory').bestScore, 95);
  assert.equal(GZ.repos.bestScores.find(state, p1.player.id, 'brain'), null);

  /* Overall board: only ARJUN has all four games. */
  const overall = GZ.leaderboard.overall(state);
  assert.equal(overall.length, 1);
  assert.equal(overall[0].playerId, arjun.player.id);
  assert.equal(overall[0].nickname, 'ARJUN');
  assert.equal(overall[0].score, 344);
  assert.equal(overall[0].rank, 1);

  /* Memory board: one row per player, both PLAYER1 rows kept apart. */
  const memoryBoard = GZ.leaderboard.game(state, 'memory');
  assert.deepEqual(memoryBoard.map((row) => row.score), [95, 86, 70]);
  assert.equal(memoryBoard[0].playerId, p2.player.id);
  assert.equal(memoryBoard[2].playerId, p1.player.id);
  assert.equal(memoryBoard[0].nickname, 'PLAYER1');
  assert.equal(memoryBoard[2].nickname, 'PLAYER1');

  /* In-progress list: partial totals are separate and ordered. */
  assert.deepEqual(GZ.leaderboard.progress(state).map((row) => [row.playerId, row.partialTotal, row.gamesPlayed]), [
    [p2.player.id, 155, 2],
    [p1.player.id, 70, 1]
  ]);

  /* Achievements. */
  const arjunSummary = GZ.leaderboard.summaryForPlayer(state, arjun.player.id);
  const arjunAch = GZ.achievements.evaluate(arjunSummary.bests);
  assert.equal(arjunAch.eligible, true);
  assert.equal(arjunAch.total, 344);
  assert.equal(arjunAch.achievement.name, 'Master Gamer');
  assert.equal(arjunAch.achievement.message, 'Excellent performance!');
  const p2Ach = GZ.achievements.evaluate(GZ.leaderboard.summaryForPlayer(state, p2.player.id).bests);
  assert.equal(p2Ach.eligible, false);
  assert.equal(p2Ach.achievement, null);
  assert.equal(p2Ach.total, 155);
  assert.equal(p2Ach.gamesPlayed, 2);

  /* Reload: everything persists and the active visitor is the second PLAYER1. */
  const second = reload(backend);
  const reloaded = second.db.getState();
  assert.equal(second.GZ.playerService.current().player.id, p2.player.id);
  assert.equal(reloaded.players.length, 3);
  assert.equal(reloaded.runs.length, 7);
  assert.equal(reloaded.sessions.length, 3);
  assert.deepEqual(second.GZ.leaderboard.overall(reloaded), overall);
  assert.deepEqual(second.GZ.leaderboard.game(reloaded, 'memory'), memoryBoard);

  /* New visitor ends the visit but keeps every record. */
  second.GZ.playerService.endVisit();
  const afterEnd = second.db.getState();
  assert.equal(second.GZ.playerService.current(), null);
  assert.equal(afterEnd.players.length, 3);
  assert.equal(afterEnd.runs.length, 7);
  assert.equal(afterEnd.bestScores.length, 7);
  assert.equal(second.GZ.leaderboard.overall(afterEnd).length, 1);
  assert.equal(second.GZ.leaderboard.overall(afterEnd)[0].score, 344);
  assert.equal(afterEnd.sessions.every((session) => session.status === 'ended'), true);
});

test('a session cannot be borrowed for another player and ended sessions reject saves', () => {
  const { GZ, backend } = boot();
  const a = start(GZ, 'ALPHA');
  const b = start(GZ, 'BETA');
  const state = GZ.db.getState();
  assert.equal(state.sessions.find((s) => s.id === a.session.id).status, 'ended');
  assert.equal(state.sessions.find((s) => s.id === a.session.id).completedAt !== null, true);
  assert.equal(state.sessions.find((s) => s.id === b.session.id).status, 'active');
  assert.equal(state.sessions.find((s) => s.id === b.session.id).completedAt, null);
  /* Alpha's player id with Beta's active session must fail. */
  const borrowed = submit(GZ, a, 'memory', 50, { sessionId: b.session.id });
  assert.equal(borrowed.ok, false);
  assert.match(borrowed.error, /belong/);
  /* Alpha's own ended session must fail too. */
  const ended = submit(GZ, a, 'memory', 50);
  assert.equal(ended.ok, false);
  assert.match(ended.error, /ended/);
  assert.equal(GZ.db.getState().runs.length, 0);
  /* Reload keeps the same active visitor and does not reopen old sessions. */
  const second = reload(backend);
  assert.equal(second.GZ.playerService.current().player.id, b.player.id);
  assert.equal(second.db.getState().sessions.filter((s) => s.status === 'active').length, 1);
});

/* ---------- Best scores, combined score, achievements ---------- */

test('best-score update matrix: higher wins, lower ignored, equal faster time updates without a duplicate', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'MATRIX');
  const cases = [
    ['memory', 75, 85, 85, true],
    ['reflex', 90, 78, 90, false],
    ['brain', 62, 81, 81, true],
    ['flag', 95, 95, 95, false]
  ];
  cases.forEach(([gameId, first, second, expected, isPb], index) => {
    const a = submit(GZ, visit, gameId, first, { durationMs: 40000 });
    assert.equal(a.ok, true);
    assert.equal(a.value.best.bestScore, first);
    const b = submit(GZ, visit, gameId, second, { durationMs: 30000 + index * 1000 });
    assert.equal(b.ok, true);
    assert.equal(b.value.isPersonalBest, isPb, gameId + ' personal-best flag');
    assert.equal(b.value.best.bestScore, expected, gameId + ' stored best');
  });
  /* Flag: equal score in a faster time updates the stored run, not the score. */
  const flagBest = GZ.repos.bestScores.find(GZ.db.getState(), visit.player.id, 'flag');
  assert.equal(flagBest.bestScore, 95);
  assert.equal(flagBest.durationMs, 33000, 'faster equal run replaced the stored time');
  let state = GZ.db.getState();
  assert.equal(state.bestScores.length, 4, 'one best row per player per game');
  assert.equal(state.bestScores.filter((b) => b.playerId === visit.player.id && b.gameId === 'flag').length, 1);
  assert.equal(state.runs.length, 8, 'all runs stay in history');

  /* A slower equal score must not overwrite the faster stored time. */
  const slower = submit(GZ, visit, 'flag', 95, { durationMs: 50000 });
  assert.equal(slower.value.isPersonalBest, false);
  assert.equal(slower.value.improvedTime, false);
  assert.equal(slower.value.best.durationMs, 33000);

  state = GZ.db.getState();
  const summary = GZ.leaderboard.summaryForPlayer(state, visit.player.id);
  assert.equal(summary.total, 85 + 90 + 81 + 95);
  assert.deepEqual(summary.bests, { memory: 85, reflex: 90, brain: 81, flag: 95 });
  const ach = GZ.achievements.evaluate(summary.bests);
  assert.equal(ach.eligible, true);
  assert.equal(ach.total, 351);
  assert.equal(ach.achievement.id, 'master-gamer');
  assert.equal(ach.pointsToNext, 29, '380 - 351');
  const overall = GZ.leaderboard.overall(state);
  assert.equal(overall.length, 1);
  assert.equal(overall[0].score, 351);
  assert.equal(overall[0].durationMs, 30000 + 40000 + 32000 + 33000, 'sum of the stored best run durations; the lower reflex score did not replace its 40 s best');
});

test('combined score never treats a missing game as a completed zero', () => {
  const { GZ } = boot();
  const visit = start(GZ, 'PARTIAL');
  submit(GZ, visit, 'memory', 80);
  submit(GZ, visit, 'reflex', 80);
  submit(GZ, visit, 'brain', 80);
  let state = GZ.db.getState();
  let summary = GZ.leaderboard.summaryForPlayer(state, visit.player.id);
  assert.equal(summary.total, 240);
  assert.equal(summary.gamesPlayed, 3);
  assert.equal(summary.eligible, false);
  assert.deepEqual(summary.missingGames, ['flag']);
  assert.equal(Object.prototype.hasOwnProperty.call(summary.bests, 'flag'), false);
  let ach = GZ.achievements.evaluate(summary.bests);
  assert.equal(ach.eligible, false);
  assert.equal(ach.achievement, null);
  assert.equal(ach.gamesPlayed, 3);
  assert.equal(ach.gamesNeeded, 1);
  assert.equal(ach.total, 240);
  assert.equal(GZ.leaderboard.overall(state).length, 0, 'incomplete player is not ranked overall');

  /* Finishing the fourth game with a real 0 score makes the player eligible. */
  submit(GZ, visit, 'flag', 0);
  state = GZ.db.getState();
  summary = GZ.leaderboard.summaryForPlayer(state, visit.player.id);
  assert.equal(summary.eligible, true);
  assert.equal(summary.total, 240);
  assert.equal(summary.bests.flag, 0);
  ach = GZ.achievements.evaluate(summary.bests);
  assert.equal(ach.eligible, true);
  assert.equal(ach.achievement.name, 'Arcade Pro');
  assert.equal(GZ.leaderboard.overall(state)[0].score, 240);

  /* A single 0 score is a played game with a partial total of 0, not a title. */
  const zero = start(GZ, 'ZERO');
  submit(GZ, zero, 'memory', 0);
  const zeroAch = GZ.achievements.evaluate(GZ.leaderboard.summaryForPlayer(GZ.db.getState(), zero.player.id).bests);
  assert.equal(zeroAch.gamesPlayed, 1);
  assert.equal(zeroAch.total, 0);
  assert.equal(zeroAch.eligible, false);
  assert.equal(zeroAch.achievement, null);
});

test('achievement boundaries: exact id, name, message, score and progress to the next title', () => {
  const GZ = freshGZ();
  const A = GZ.achievements;
  const expected = [
    [0, 'rookie-player', 'Rookie Player', 'Your arcade journey begins!', 'quick-learner', 80],
    [79, 'rookie-player', 'Rookie Player', 'Your arcade journey begins!', 'quick-learner', 1],
    [80, 'quick-learner', 'Quick Learner', "You're getting the hang of it.", 'brain-challenger', 80],
    [159, 'quick-learner', 'Quick Learner', "You're getting the hang of it.", 'brain-challenger', 1],
    [160, 'brain-challenger', 'Brain Challenger', 'Great effort across the games!', 'arcade-pro', 80],
    [239, 'brain-challenger', 'Brain Challenger', 'Great effort across the games!', 'arcade-pro', 1],
    [240, 'arcade-pro', 'Arcade Pro', "You're a strong all-round player!", 'master-gamer', 80],
    [319, 'arcade-pro', 'Arcade Pro', "You're a strong all-round player!", 'master-gamer', 1],
    [320, 'master-gamer', 'Master Gamer', 'Excellent performance!', 'gamezone-champion', 60],
    [379, 'master-gamer', 'Master Gamer', 'Excellent performance!', 'gamezone-champion', 1],
    [380, 'gamezone-champion', 'GAMEZONE Champion', 'An outstanding arcade score!', null, 0],
    [400, 'gamezone-champion', 'GAMEZONE Champion', 'An outstanding arcade score!', null, 0]
  ];
  expected.forEach(([score, id, name, message, nextId, toNext]) => {
    const tier = A.tierFor(score);
    assert.equal(tier.total, score, 'displayed combined score for ' + score);
    assert.equal(tier.id, id, 'id at ' + score);
    assert.equal(tier.name, name, 'name at ' + score);
    assert.equal(tier.message, message, 'message at ' + score);
    assert.equal(tier.min <= score && score <= tier.max, true);
    assert.equal(tier.pointsToNext, toNext, 'points to next at ' + score);
    assert.equal(tier.next ? tier.next.id : null, nextId, 'next tier at ' + score);
    if (nextId) assert.equal(tier.next.min, score + toNext);
  });

  /* Out-of-range and non-finite inputs stay clamped and never throw. */
  assert.equal(A.tierFor(-50).total, 0);
  assert.equal(A.tierFor(-50).id, 'rookie-player');
  assert.equal(A.tierFor(401).total, 400);
  assert.equal(A.tierFor(99999).id, 'gamezone-champion');
  assert.equal(A.tierFor(NaN).total, 0);
  assert.equal(A.tierFor(undefined).total, 0);
  assert.equal(A.tierFor(null).total, 0);
  assert.equal(A.tierFor(Infinity).total, 400);
  assert.equal(A.tierFor(-Infinity).total, 0);
  assert.equal(A.tierFor('80').total, 80, 'numeric strings are coerced, not treated as NaN');

  /* Invalid stored values count as unplayed and never as completed games. */
  const invalid = A.evaluate({ memory: -5, reflex: 101, brain: NaN, flag: '90' });
  assert.equal(invalid.gamesPlayed, 0);
  assert.equal(invalid.total, 0);
  assert.equal(invalid.eligible, false);
  assert.equal(invalid.achievement, null);
  const three = A.evaluate({ memory: 100, reflex: 100, brain: 100, flag: null });
  assert.equal(three.gamesPlayed, 3);
  assert.equal(three.total, 300);
  assert.equal(three.eligible, false);
  assert.equal(three.achievement, null);
});

/* ---------- Rules, content quality and balancing ---------- */

test('rule configurations are centralised, versioned and total exactly 100 per game', () => {
  const GZ = freshGZ();
  const e = GZ.engines;
  assert.equal(e.memoryConfig.rulesVersion, 'memory-v2.0');
  assert.equal(e.reflexConfig.rulesVersion, 'reflex-v2.1');
  assert.equal(e.brainConfig.rulesVersion, 'brain-v3.0');
  assert.equal(e.flagConfig.rulesVersion, 'flag-v2.0');

  const m = e.memoryConfig.scoring;
  assert.equal(e.memoryConfig.levels.reduce((sum, l) => sum + l.pairs, 0) * m.pointsPerPair + m.timeBonusMax + m.cleanBonus, 100);
  assert.equal(e.reflexConfig.attempts * e.reflexConfig.pointsPerAttempt, 100);
  assert.equal(e.brainConfig.questionCount * (e.brainConfig.basePoints + e.brainConfig.speedBonus), 100);
  const flagMax = e.flagConfig.slots.reduce((sum, slot) => sum + slot.count * (slot.basePoints + (slot.difficultyBonus || 0) + slot.fastBonus), 0);
  assert.equal(flagMax, 100);
  assert.equal(e.flagConfig.slots.reduce((sum, slot) => sum + slot.count, 0), 10);

  /* Cap checks through the real scoring functions. */
  assert.equal(e.memoryScoring.compute({ pairsFound: 18, mistakes: 0, elapsedMs: 0, completed: true }, e.memoryConfig).total, 100);
  assert.equal(e.brainScoring.normalize(5000, 10, e.brainConfig), 100);
  assert.equal(e.flagScoring.compute([{ points: 500 }], e.flagConfig).total, 100);
  assert.equal(e.reflexScoring.compute(Array.from({ length: 10 }, () => ({ falseStart: false, ms: 100, points: 20 })), e.reflexConfig).total, 100);

  /* Config knobs hold the documented Phase 3 balancing values. */
  assert.equal(e.reflexConfig.maxMeasureMs, 800);
  assert.equal(e.reflexConfig.targetMs, 250);
  assert.equal(e.brainConfig.speedThresholdMs, 8000);
  assert.equal(e.brainConfig.blueprint.length, 10);
});

test('representative performance profiles: exact scores and comparable spread across the four games', () => {
  const GZ = freshGZ();
  const M = GZ.engines.memoryScoring;
  const R = GZ.engines.reflexScoring;
  const B = GZ.engines.brainScoring;
  const F = GZ.engines.flagScoring;
  const mCfg = GZ.engines.memoryConfig;
  const rCfg = GZ.engines.reflexConfig;
  const bCfg = GZ.engines.brainConfig;
  const fSlots = GZ.engines.flagConfig.slots;

  const memory = (m) => M.compute(m, mCfg).total;
  const reflex = (attempts) => Math.max(0, Math.min(100, attempts.reduce((s, ms) => (ms === null ? s : s + R.scoreFor(ms, rCfg)), 0)));
  const brain = (times) => B.normalize(times.reduce((s, ms) => s + B.questionPoints(ms, bCfg), 0), bCfg.questionCount, bCfg);
  const flag = (spec) => {
    let total = 0;
    spec.forEach((slotAnswers, i) => slotAnswers.forEach((entry) => {
      total += F.questionPoints(entry[0], entry[1], fSlots[i]);
    }));
    return Math.max(0, Math.min(100, total));
  };

  const scores = {
    memory: {
      perfect: memory({ pairsFound: 18, mistakes: 0, elapsedMs: 36000, completed: true }),
      strong: memory({ pairsFound: 18, mistakes: 2, elapsedMs: 56000, completed: true }),
      average: memory({ pairsFound: 18, mistakes: 5, elapsedMs: 95000, completed: true }),
      weak: memory({ pairsFound: 7, mistakes: 3, elapsedMs: 105000, completed: false }),
      interrupted: memory({ pairsFound: 3, mistakes: 0, elapsedMs: 45000, completed: false }),
      poor: memory({ pairsFound: 2, mistakes: 1, elapsedMs: 45000, completed: false })
    },
    reflex: {
      perfect: reflex([240, 240, 240, 240, 240]),
      strong: reflex([270, 290, 280, 300, 260]),
      average: reflex([350, 350, 350, 350, 350]),
      weak: reflex([600, 600, 600, 600, 600]),
      interrupted: reflex([230, null, null, null, null]),
      poor: reflex([null, null, 600, 700, 800])
    },
    brain: {
      perfect: brain(Array(10).fill(4000)),
      strong: brain([4500, 4500, 4500, 4500, 4500, 7500, 7500, 7500, 7500]),
      average: brain([5000, 5000, 5000, 7000, 7000, 7000, 7000]),
      weak: brain([5000, 7500, 7500, 7500]),
      interrupted: brain([4500, 4500, 7500]),
      poor: brain([12000])
    },
    flag: {
      perfect: flag([
        [[true, 3000], [true, 3000], [true, 3000], [true, 3000]],
        [[true, 3500], [true, 3500], [true, 3500], [true, 3500]],
        [[true, 4000], [true, 4000]]
      ]),
      strong: flag([
        [[true, 3000], [true, 2500], [true, 4000], [true, 5000]],
        [[true, 3500], [true, 4000], [true, 9000], [false, 5000]],
        [[true, 4000], [true, 6000]]
      ]),
      average: flag([
        [[true, 3000], [true, 3500], [true, 5000], [false, 4000]],
        [[true, 3500], [true, 4000], [true, 9000], [false, 6000]],
        [[true, 4500], [false, null]]
      ]),
      weak: flag([
        [[true, 9000], [true, 10000], [true, 3000], [false, 4000]],
        [[true, 11000], [false, 4000], [false, 5000], [false, 6000]],
        [[false, 5000], [false, null]]
      ]),
      interrupted: flag([
        [[true, 9000], [true, 10000], [false, null], [false, null]],
        [[false, null], [false, null], [false, null], [false, null]],
        [[false, null], [false, null]]
      ]),
      poor: flag([
        [[true, 3000], [false, null], [false, null], [false, null]],
        [[false, null], [false, null], [false, null], [false, null]],
        [[false, null], [false, null]]
      ])
    }
  };

  assert.deepEqual(scores.memory, { perfect: 100, strong: 86, average: 79, weak: 22, interrupted: 12, poor: 6 });
  assert.deepEqual(scores.reflex, { perfect: 100, strong: 95, average: 80, weak: 35, interrupted: 20, poor: 11 });
  assert.deepEqual(scores.brain, { perfect: 100, strong: 90, average: 70, weak: 40, interrupted: 30, poor: 8 });
  assert.deepEqual(scores.flag, { perfect: 100, strong: 88, average: 67, weak: 33, interrupted: 16, poor: 9 });

  /* Every profile stays in range; perfect is reachable in every game; one lucky
     reaction can add at most 20 points. */
  Object.values(scores).forEach((gameScores) => {
    assert.equal(gameScores.perfect, 100);
    Object.values(gameScores).forEach((value) => assert.ok(Number.isInteger(value) && value >= 0 && value <= 100));
  });
  assert.equal(scores.reflex.interrupted, 20, 'one lucky reaction is capped at one attempt (20 points)');
  assert.ok(Math.max(...Object.values(scores.reflex)) <= 100);

  /* Comparable calibration: average profiles span at most 14 points, strong at most 10. */
  const average = Object.values(scores).map((s) => s.average);
  assert.ok(Math.max(...average) - Math.min(...average) <= 14, 'average spread: ' + average.join(', '));
  const strong = Object.values(scores).map((s) => s.strong);
  assert.ok(Math.max(...strong) - Math.min(...strong) <= 10, 'strong spread: ' + strong.join(', '));
});

test('Brain blueprint rounds are solvable: every question has its bank answer and options shuffle fairly', () => {
  const GZ = freshGZ();
  const bank = GZ.brainBank;
  const cfg = GZ.engines.brainConfig;
  const E = GZ.engines.brainEngine;
  const answerPositions = {};
  for (let seed = 1; seed <= 40; seed++) {
    const engine = E.create(cfg, { now: fakeClock(0), rng: seededRng(seed) });
    engine.start();
    const seen = new Set();
    for (let i = 0; i < cfg.questionCount; i++) {
      const snap = engine.snapshot();
      assert.equal(seen.has(snap.question.id), false);
      seen.add(snap.question.id);
      const source = bank.find((item) => item.id === snap.question.id);
      assert.ok(source, 'question exists in bank: ' + snap.question.id);
      const correctText = source.options[source.correct];
      const idx = snap.options.findIndex((option) => option.text === correctText);
      assert.ok(idx >= 0, 'correct answer is among the options for ' + source.id);
      assert.equal(snap.options.filter((option) => option.text === correctText).length, 1, 'correct answer appears once');
      assert.equal(snap.question.category, source.category);
      assert.equal(snap.question.difficulty, source.difficulty);
      answerPositions[idx] = (answerPositions[idx] || 0) + 1;
      const ev = engine.answer(idx);
      assert.equal(ev.correct, true);
      engine.next();
    }
    assert.equal(engine.getStatus(), 'complete');
  }
  /* Options are shuffled: the correct answer is not stuck in one position. */
  [0, 1, 2, 3].forEach((index) => assert.ok((answerPositions[index] || 0) > 40, 'position ' + index + ' used often enough'));
});

test('Flag country dataset and all local SVG files are valid, unique and mapped correctly', () => {
  const GZ = freshGZ();
  const root = path.join(__dirname, '..');
  const dir = path.join(root, 'assets', 'flags');
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.svg')).sort();
  const countries = GZ.countries;
  assert.equal(countries.length, 32);
  assert.equal(new Set(countries.map((c) => c.code)).size, 32, 'unique ISO codes');
  assert.equal(new Set(countries.map((c) => c.name)).size, 32, 'unique display names');
  assert.deepEqual(files, countries.map((c) => c.code + '.svg').sort(), 'one SVG per country and no orphans');
  countries.forEach((country) => {
    assert.match(country.code, /^[A-Z]{2}$/);
    assert.ok(country.name.length >= 3, country.code);
    assert.ok(['familiar', 'moderate', 'challenging'].includes(country.difficulty), country.code);
    assert.equal(country.flag, 'assets/flags/' + country.code + '.svg');
    assert.ok(Array.isArray(country.aliases));
    const svg = fs.readFileSync(path.join(dir, country.code + '.svg'), 'utf8');
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), country.code + ' has an SVG root');
    assert.ok(svg.includes('viewBox="0 0 60 40"'), country.code + ' keeps the 3:2 viewBox');
    assert.ok(svg.includes('</svg>'), country.code + ' closes the SVG');
    assert.ok(svg.length > 80, country.code + ' has drawing content');
  });
  assert.equal(GZ.countries.filter((c) => c.difficulty === 'familiar').length, 12);
  assert.equal(GZ.countries.filter((c) => c.difficulty === 'moderate').length, 10);
  assert.equal(GZ.countries.filter((c) => c.difficulty === 'challenging').length, 10);
  /* Spot-check well-known codes are mapped to the right names. */
  const expected = { JP: 'Japan', FR: 'France', DE: 'Germany', IN: 'India', BR: 'Brazil', CA: 'Canada', KR: 'South Korea', TR: 'Türkiye', CZ: 'Czechia', NP: 'Nepal', QA: 'Qatar' };
  Object.keys(expected).forEach((code) => assert.equal(GZ.countryByCode[code].name, expected[code]));
  /* Alternates are accepted for the same country and never create duplicate names. */
  assert.ok(GZ.countryByCode.TR.aliases.includes('Turkey'));
  assert.ok(GZ.countryByCode.CZ.aliases.includes('Czech Republic'));
});

/* ---------- Storage failure ---------- */

test('submitRun reports persisted false on a storage failure while the visit stays usable', () => {
  const { GZ, backend } = boot();
  const visit = start(GZ, 'FULLDISK');
  backend.setItem = function () { throw new Error('QuotaExceededError'); };
  const res = submit(GZ, visit, 'memory', 66, { durationMs: 45000 });
  assert.equal(res.ok, true, 'the run is accepted in memory for this page');
  assert.equal(res.persisted, false, 'the caller is told the save did not persist');
  assert.equal(res.value.run.finalScore, 66);
  assert.equal(res.value.isPersonalBest, true);
  assert.equal(res.value.best.bestScore, 66);
  assert.equal(GZ.db.storageAvailable, false);
  assert.equal(GZ.db.notices().some((line) => /last only until/.test(line)), true);
  const state = GZ.db.getState();
  assert.equal(state.runs.length, 1);
  assert.equal(GZ.leaderboard.game(state, 'memory')[0].score, 66);
  /* The visit can still finish more games in memory for this page. */
  const second = submit(GZ, visit, 'reflex', 50);
  assert.equal(second.ok, true);
  assert.equal(second.persisted, false);
  assert.equal(GZ.leaderboard.summaryForPlayer(GZ.db.getState(), visit.player.id).total, 116);
});

test('blocked storage from the first moment still lets a guest play and reports unsaved results', () => {
  const GZ = freshGZ();
  const { memoryBackend } = require('./helpers.js');
  const data = memoryBackend();
  const blocked = {
    getItem: data.getItem,
    setItem: function () { throw new Error('SecurityError'); },
    removeItem: data.removeItem
  };
  const adapter = GZ.storage.createAdapter(blocked);
  const db = GZ.dbModule.create(adapter);
  db.load();
  GZ.db = db;
  assert.equal(db.storageAvailable, false);
  const visit = start(GZ, 'READONLY');
  assert.equal(GZ.db.storageAvailable, false);
  const res = submit(GZ, visit, 'flag', 70);
  assert.equal(res.ok, true);
  assert.equal(res.persisted, false);
  assert.equal(GZ.db.notices().some((line) => /Storage is full or blocked/.test(line)), true);
  assert.equal(GZ.leaderboard.game(GZ.db.getState(), 'flag')[0].score, 70);
});
