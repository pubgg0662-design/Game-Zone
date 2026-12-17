'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { freshGZ } = require('./helpers.js');

const GZ = freshGZ();
const A = GZ.achievements;

test('achievement table matches the project plan exactly', () => {
  const expected = [
    [0, 79, 'Rookie Player', 'Your arcade journey begins!'],
    [80, 159, 'Quick Learner', "You're getting the hang of it."],
    [160, 239, 'Brain Challenger', 'Great effort across the games!'],
    [240, 319, 'Arcade Pro', "You're a strong all-round player!"],
    [320, 379, 'Master Gamer', 'Excellent performance!'],
    [380, 400, 'GAMEZONE Champion', 'An outstanding arcade score!']
  ];
  assert.equal(A.tiers.length, 6);
  expected.forEach(([min, max, name, message], index) => {
    const tier = A.tiers[index];
    assert.equal(tier.min, min);
    assert.equal(tier.max, max);
    assert.equal(tier.name, name);
    assert.equal(tier.message, message);
    assert.equal(typeof tier.id, 'string');
    assert.deepEqual(tier.range, { min, max });
  });
});

test('every achievement boundary resolves to the correct tier', () => {
  const cases = [
    [0, 'Rookie Player'], [79, 'Rookie Player'],
    [80, 'Quick Learner'], [159, 'Quick Learner'],
    [160, 'Brain Challenger'], [239, 'Brain Challenger'],
    [240, 'Arcade Pro'], [319, 'Arcade Pro'],
    [320, 'Master Gamer'], [379, 'Master Gamer'],
    [380, 'GAMEZONE Champion'], [400, 'GAMEZONE Champion']
  ];
  cases.forEach(([score, name]) => {
    const result = A.tierFor(score);
    assert.equal(result.name, name, 'score ' + score);
    assert.equal(result.total, score);
  });
});

test('tierFor returns the next tier and points needed', () => {
  const r = A.tierFor(70);
  assert.equal(r.id, 'rookie-player');
  assert.equal(r.next.name, 'Quick Learner');
  assert.equal(r.pointsToNext, 10);
  assert.equal(r.progress.nextId, 'quick-learner');
  assert.equal(r.progress.pointsNeeded, 10);
  const top = A.tierFor(390);
  assert.equal(top.next, null);
  assert.equal(top.pointsToNext, 0);
  assert.equal(top.progress.nextId, null);
});

test('tierFor clamps out-of-range values instead of throwing', () => {
  assert.equal(A.tierFor(-50).name, 'Rookie Player');
  assert.equal(A.tierFor(999).name, 'GAMEZONE Champion');
  assert.equal(A.tierFor(999).total, 400);
});

test('partial totals never issue a final achievement', () => {
  const r = A.evaluate({ memory: 90, reflex: 95 });
  assert.equal(r.eligible, false);
  assert.equal(r.achievement, null);
  assert.equal(r.total, 185);
  assert.deepEqual(r.playedGames, ['memory', 'reflex']);
  assert.deepEqual(r.missingGames, ['brain', 'flag']);
  assert.equal(r.gamesPlayed, 2);
  assert.equal(r.gamesNeeded, 2);
  assert.equal(r.preview.name, 'Brain Challenger');
  assert.equal(r.preview.id, 'brain-challenger');
  assert.equal(r.next.name, 'Arcade Pro');
  assert.equal(r.pointsToNext, 240 - 185);
  assert.equal(r.progress.gamesPlayed, 2);
});

test('missing and invalid game scores are treated as unplayed, not zero', () => {
  const r = A.evaluate({ memory: 50, reflex: null, brain: '70', flag: undefined });
  assert.equal(r.total, 50);
  assert.equal(r.gamesPlayed, 1);
  assert.equal(r.eligible, false);
  assert.equal(r.missingGames.length, 3);
  assert.equal(r.achievement, null);
  const empty = A.evaluate({});
  assert.equal(empty.total, 0);
  assert.equal(empty.gamesPlayed, 0);
  assert.equal(empty.eligible, false);
  assert.equal(empty.achievement, null);
});

test('all four valid bests issue the final achievement with exact ranges', () => {
  const r = A.evaluate({ memory: 100, reflex: 100, brain: 100, flag: 80 });
  assert.equal(r.eligible, true);
  assert.equal(r.total, 380);
  assert.deepEqual(r.missingGames, []);
  assert.equal(r.achievement.id, 'gamezone-champion');
  assert.equal(r.achievement.name, 'GAMEZONE Champion');
  assert.equal(r.achievement.message, 'An outstanding arcade score!');
  assert.deepEqual(r.achievement.range, { min: 380, max: 400 });
  assert.equal(r.pointsToNext, 0);
});

test('zero scores still count as played games when all four exist', () => {
  const r = A.evaluate({ memory: 0, reflex: 0, brain: 0, flag: 0 });
  assert.equal(r.eligible, true);
  assert.equal(r.total, 0);
  assert.equal(r.achievement.id, 'rookie-player');
});
