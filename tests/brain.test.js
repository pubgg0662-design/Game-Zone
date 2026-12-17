'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { freshGZ, fakeClock, seededRng } = require('./helpers.js');

const GZ = freshGZ();
const cfg = GZ.engines.brainConfig;
const E = GZ.engines.brainEngine;
const scoring = GZ.engines.brainScoring;
const bank = GZ.brainBank;

function make(clock, seed, options) {
  const c = clock || fakeClock(0);
  const engine = E.create(cfg, Object.assign({ now: c, rng: seededRng(seed || 21) }, options || {}));
  engine.start();
  return { engine, clock: c };
}

function correctTextFor(questionId) {
  const source = bank.find((item) => item.id === questionId);
  return source.options[source.correct];
}

function correctIndex(engine) {
  const snap = engine.snapshot();
  const text = correctTextFor(snap.question.id);
  return snap.options.findIndex((option) => option.text === text);
}

test('question bank is valid: 600 unique questions, four options, explanations, balanced categories and difficulties', () => {
  assert.equal(bank.length, 600, 'brain-v3.0 bank has 600 questions');
  const ids = new Set();
  const texts = new Set();
  const fingerprints = new Map();
  const byCategory = {};
  const byDifficulty = { 1: 0, 2: 0, 3: 0, 4: 0 };
  bank.forEach((item) => {
    assert.equal(typeof item.id, 'string');
    assert.equal(ids.has(item.id), false, 'duplicate id ' + item.id);
    ids.add(item.id);
    assert.equal(typeof item.q, 'string');
    assert.ok(item.q.length > 8, item.id);
    const fp = item.q.toLowerCase().replace(/[^a-z0-9]/g, '');
    assert.equal(fingerprints.has(fp), false, 'semantic duplicate: ' + item.q);
    fingerprints.set(fp, item.id);
    assert.equal(texts.has(item.q), false, 'duplicate question text: ' + item.q);
    texts.add(item.q);
    assert.ok(['numbers', 'logic', 'riddles'].includes(item.category), item.id);
    assert.ok([1, 2, 3, 4].includes(item.difficulty), item.id);
    byCategory[item.category] = byCategory[item.category] || { total: 0, difficulties: {} };
    byCategory[item.category].total += 1;
    byCategory[item.category].difficulties[item.difficulty] = (byCategory[item.category].difficulties[item.difficulty] || 0) + 1;
    byDifficulty[item.difficulty] += 1;
    assert.equal(item.options.length, 4, item.id + ' has ' + item.options.length + ' options');
    assert.equal(new Set(item.options).size, 4, 'options must be unique in ' + item.id);
    assert.ok(Number.isInteger(item.correct) && item.correct >= 0 && item.correct < 4, item.id);
    assert.ok(item.explanation.length > 10, item.id);
    assert.ok(item.timeLimitMs > 0);
    assert.equal(typeof item.points.base, 'number');
    assert.equal(typeof item.points.bonus, 'number');
  });
  ['logic', 'numbers', 'riddles'].forEach((category) => {
    assert.equal(byCategory[category].total, 200, category + ' should have 200 questions');
    [1, 2, 3, 4].forEach((level) => assert.equal(byCategory[category].difficulties[level], 50, category + ' needs ' + 50 + ' at difficulty ' + level));
  });
  assert.equal(byDifficulty[1] + byDifficulty[2] + byDifficulty[3] + byDifficulty[4], 600);
});

test('question selection is random but never repeats inside a round', () => {
  const { engine } = make(fakeClock(0), 4);
  const ids = new Set();
  for (let i = 0; i < cfg.questionCount; i++) {
    const snap = engine.snapshot();
    assert.equal(ids.has(snap.question.id), false, 'repeated question ' + snap.question.id);
    ids.add(snap.question.id);
    engine.answer(correctIndex(engine));
    engine.next();
  }
  assert.equal(ids.size, cfg.questionCount);
  assert.equal(engine.getStatus(), 'complete');
});

test('every round follows the blueprint: 10 unique questions, easier to harder, fair category mix', () => {
  const expectedCounts = { numbers: 3, logic: 4, riddles: 3 };
  const expectedDifficulty = { 1: 3, 2: 3, 3: 2, 4: 2 };
  for (let seed = 1; seed <= 60; seed++) {
    const { engine } = make(fakeClock(0), seed);
    const items = [];
    for (let i = 0; i < cfg.questionCount; i++) {
      items.push(engine.snapshot().question);
      engine.answer(correctIndex(engine));
      engine.next();
    }
    assert.equal(new Set(items.map((q) => q.id)).size, 10, 'no repeats in round ' + seed);
    const counts = {};
    const levels = {};
    items.forEach((q, index) => {
      counts[q.category] = (counts[q.category] || 0) + 1;
      levels[q.difficulty] = (levels[q.difficulty] || 0) + 1;
      if (index > 0) assert.ok(q.difficulty >= items[index - 1].difficulty, 'difficulty must not drop inside a round');
    });
    assert.deepEqual(counts, expectedCounts, 'category mix in seed ' + seed);
    assert.deepEqual(levels, expectedDifficulty, 'difficulty mix in seed ' + seed);
    assert.equal(items[items.length - 1].difficulty, 4, 'round ends on an expert question');
  }
  // Across many rounds the pool actually rotates.
  const seenIds = new Set();
  for (let seed = 1; seed <= 25; seed++) {
    const { engine } = make(fakeClock(0), seed);
    for (let i = 0; i < cfg.questionCount; i++) {
      seenIds.add(engine.snapshot().question.id);
      engine.answer(correctIndex(engine));
      engine.next();
    }
  }
  assert.ok(seenIds.size >= 26, 'most of the 30-question bank appears across rounds: ' + seenIds.size);
});

test('blueprint falls back gracefully when a category or difficulty has too few questions', () => {
  const small = [
    { id: 'a', category: 'numbers', difficulty: 1, q: 'A', options: ['1', '2'], correct: 0 },
    { id: 'b', category: 'numbers', difficulty: 2, q: 'B', options: ['1', '2'], correct: 1 },
    { id: 'c', category: 'logic', difficulty: 3, q: 'C', options: ['1', '2'], correct: 0 }
  ];
  const blueprint = [
    { category: 'numbers', difficulty: 3 },
    { category: 'logic', difficulty: 3 },
    { category: 'riddles', difficulty: 3 }
  ];
  const picked = E.selectQuestions(small, 5, seededRng(3), blueprint);
  assert.equal(picked.length, 3, 'never invents questions');
  assert.equal(new Set(picked.map((q) => q.id)).size, 3);
  assert.equal(picked[0].category, 'numbers', 'missing difficulty falls back to the slot category first');
  assert.equal(picked[1].category, 'logic');
  assert.equal(picked[2].category, 'numbers', 'missing category falls back to any unused question');
  const fewer = E.selectQuestions(small, 2, seededRng(4), blueprint);
  assert.equal(fewer.length, 2);
  assert.equal(fewer[0].category, 'numbers');
  assert.equal(fewer[1].category, 'logic');
});

test('selectQuestions removes duplicate ids and respects limits', () => {
  const duplicate = [
    { id: 'a', q: 'A', options: ['1', '2'], correct: 0 },
    { id: 'a', q: 'A again', options: ['1', '2'], correct: 0 },
    { id: 'b', q: 'B', options: ['1', '2'], correct: 1 }
  ];
  const picked = E.selectQuestions(duplicate, 10, seededRng(1));
  assert.equal(picked.length, 2);
  assert.equal(new Set(picked.map((item) => item.id)).size, 2);
  const many = E.selectQuestions(bank, 5, seededRng(2));
  assert.equal(many.length, 5);
});

test('answer validation: correct earns base plus speed bonus, wrong earns zero', () => {
  const { engine, clock } = make(fakeClock(0), 5);
  const idx = correctIndex(engine);
  clock.advance(2000);
  const good = engine.answer(idx);
  assert.equal(good.type, 'answer');
  assert.equal(good.correct, true);
  assert.equal(good.points, cfg.basePoints + cfg.speedBonus);
  assert.equal(good.score, 10);
  engine.next();

  const wrongIdx = (correctIndex(engine) + 1) % 4;
  clock.advance(1500);
  const bad = engine.answer(wrongIdx);
  assert.equal(bad.correct, false);
  assert.equal(bad.points, 0);
  assert.equal(bad.score, 10, 'wrong answers add nothing');
  assert.equal(engine.metrics().incorrect, 1);
  assert.equal(engine.snapshot().marks[1], 'wrong');
});

test('speed bonus boundary: 8000 ms earns the bonus, 8001 ms does not', () => {
  assert.equal(cfg.speedThresholdMs, 8000, 'Phase 3 balancing value');
  assert.equal(cfg.rulesVersion, 'brain-v3.0');
  assert.equal(scoring.questionPoints(0, cfg), 10);
  assert.equal(scoring.questionPoints(8000, cfg), 10);
  assert.equal(scoring.questionPoints(8001, cfg), 8);
  const a = make(fakeClock(1000), 6);
  a.clock.advance(8001);
  const slow = a.engine.answer(correctIndex(a.engine));
  assert.equal(slow.points, 8);
  assert.equal(slow.score, 8);
});

test('timer is deadline based: tick reports remaining time and timeout earns zero', () => {
  const { engine, clock } = make(fakeClock(0), 7);
  clock.advance(15000);
  const tick = engine.tick();
  assert.equal(tick.type, 'tick');
  assert.equal(Math.round(tick.remainingMs), 5000);
  assert.equal(Math.round(tick.fraction * 100) / 100, 0.25);
  clock.advance(5001);
  const out = engine.tick();
  assert.equal(out.type, 'timeout');
  assert.equal(out.score, 0);
  assert.equal(engine.getStatus(), 'answered');
  assert.equal(engine.answer(0).type, 'ignored', 'answered questions reject input');
  const m = engine.metrics();
  assert.equal(m.timedOut, 1);
  assert.equal(m.correct, 0);
  const next = engine.next();
  assert.equal(next.type, 'question');
  assert.equal(engine.snapshot().indexNumber, 2);
});

test('timer does not add time after a pause or resume', () => {
  const { engine, clock } = make(fakeClock(0), 8);
  clock.advance(8000);
  assert.equal(engine.pause(), true);
  clock.advance(120000); // a long pause while the tab is away
  assert.equal(engine.tick().type, 'none');
  assert.equal(engine.answer(0).type, 'ignored');
  assert.equal(engine.resume(), true);
  let snap = engine.snapshot();
  assert.equal(Math.round(snap.remainingMs), 12000);
  clock.advance(7000); // total active elapsed = 15 s
  engine.tick();
  const good = engine.answer(correctIndex(engine));
  assert.equal(good.type, 'answer');
  assert.equal(good.elapsedMs, 15000, 'paused time is not counted as thinking time');
  assert.equal(good.points, 8, '15000 ms active time is past the speed threshold');
  clock.advance(0);
  snap = engine.snapshot();
  assert.equal(snap.status, 'answered');
  engine.next();
  clock.advance(1000);
  assert.equal(Math.round(engine.tick().remainingMs), 19000, 'next question starts with its full 20 s limit at t=136000');
});

test('pause freezes the countdown so a timeout cannot fire during pause', () => {
  const { engine, clock } = make(fakeClock(0), 9);
  clock.advance(19000);
  engine.pause();
  clock.advance(5000);
  assert.equal(engine.tick().type, 'none');
  engine.resume();
  assert.equal(engine.tick().type, 'tick');
  clock.advance(1001);
  assert.equal(engine.tick().type, 'timeout');
});

test('round completes after the configured number of questions with a 0 to 100 score', () => {
  const { engine, clock } = make(fakeClock(0), 10);
  for (let i = 0; i < cfg.questionCount; i++) {
    clock.advance(1000);
    const res = engine.answer(correctIndex(engine));
    assert.equal(res.correct, true);
    const step = engine.next();
    if (i < cfg.questionCount - 1) assert.equal(step.type, 'question');
    else assert.equal(step.type, 'complete');
  }
  const m = engine.metrics();
  assert.equal(m.completed, true);
  assert.equal(m.score, 100);
  assert.equal(m.correct, cfg.questionCount);
  assert.equal(m.questionCount, cfg.questionCount);
  assert.equal(m.rawPoints, cfg.questionCount * 10);
  assert.equal(m.durationMs, cfg.questionCount * 1000);
  assert.equal(engine.next().type, 'ignored');
});

test('all wrong answers score zero and the score never exceeds 100', () => {
  const { engine, clock } = make(fakeClock(0), 11);
  for (let i = 0; i < cfg.questionCount; i++) {
    clock.advance(1000);
    engine.answer((correctIndex(engine) + 1) % 4);
    engine.next();
  }
  assert.equal(engine.metrics().score, 0);
  const max = scoring.normalize(1000, 10, cfg);
  assert.equal(max, 100);
  assert.equal(scoring.normalize(5, 1, cfg), 50, 'custom question counts normalise to 100');
  assert.equal(scoring.normalize(200, 3, cfg), 100, 'score is clamped at 100');
});

test('question count is configurable', () => {
  const { engine, clock } = make(fakeClock(0), 12, { questionCount: 3 });
  assert.equal(engine.snapshot().questionCount, 3);
  for (let i = 0; i < 3; i++) {
    clock.advance(1000);
    engine.answer(correctIndex(engine));
    engine.next();
  }
  assert.equal(engine.getStatus(), 'complete');
  assert.equal(engine.metrics().score, 100);
});

test('snapshot never exposes the correct answer before answering', () => {
  const { engine } = make(fakeClock(0), 13);
  const snap = engine.snapshot();
  assert.equal(snap.options.length, 4);
  snap.options.forEach((option) => assert.deepEqual(Object.keys(option), ['text']));
  assert.equal(/"correct"/.test(JSON.stringify(snap.options)), false);
});
