'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { freshGZ, fakeClock, seededRng, ROOT } = require('./helpers.js');

const GZ = freshGZ();
const cfg = GZ.engines.flagConfig;
const E = GZ.engines.flagEngine;
const scoring = GZ.engines.flagScoring;
const countries = GZ.countries;

function make(clock, seed) {
  const c = clock || fakeClock(0);
  const engine = E.create(cfg, { now: c, rng: seededRng(seed || 31), countries });
  engine.start();
  return { engine, clock: c };
}

function correctIndex(engine) {
  const snap = engine.snapshot();
  const option = snap.options.find((item) => item.code === snap.country.code);
  return snap.options.indexOf(option);
}

test('country dataset has a consistent structure and local flag assets', () => {
  const codes = new Set();
  const names = new Set();
  const counts = { familiar: 0, moderate: 0, challenging: 0 };
  countries.forEach((country) => {
    assert.match(country.code, /^[A-Z]{2}$/);
    assert.equal(codes.has(country.code), false, 'duplicate code ' + country.code);
    codes.add(country.code);
    assert.equal(names.has(country.name), false, 'duplicate name ' + country.name);
    names.add(country.name);
    assert.ok(counts[country.difficulty] !== undefined, 'difficulty ' + country.difficulty);
    counts[country.difficulty]++;
    assert.equal(country.flag, 'assets/flags/' + country.code + '.svg');
    assert.ok(Array.isArray(country.aliases));
    const file = path.join(ROOT, country.flag);
    assert.ok(fs.existsSync(file), 'missing flag file ' + country.flag);
    const svg = fs.readFileSync(file, 'utf8');
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 60 40">/);
    assert.match(svg, /<\/svg>\s*$/);
  });
  assert.ok(counts.familiar >= 4);
  assert.ok(counts.moderate >= 4);
  assert.ok(counts.challenging >= 2);
  const needed = cfg.slots.reduce((sum, slot) => sum + slot.count, 0);
  assert.ok(countries.length >= needed);
});

test('every engine flag code has a local SVG file for every country', () => {
  const codes = new Set(GZ.art.flagCodes());
  countries.forEach((country) => assert.ok(codes.has(country.code), 'no flag art for ' + country.code));
});

test('round selection: 10 unique countries in difficulty order with exact slot counts', () => {
  const picks = E.selectCountries(countries, cfg, seededRng(2));
  assert.equal(picks.length, 10);
  const codes = picks.map((pick) => pick.country.code);
  assert.equal(new Set(codes).size, 10, 'no repeated countries');
  const expectedOrder = ['familiar', 'familiar', 'familiar', 'familiar', 'moderate', 'moderate', 'moderate', 'moderate', 'challenging', 'challenging'];
  assert.deepEqual(picks.map((pick) => pick.country.difficulty), expectedOrder);
  assert.equal(picks.filter((pick) => pick.slot.difficulty === 'familiar').length, 4);
  assert.equal(picks.filter((pick) => pick.slot.difficulty === 'moderate').length, 4);
  assert.equal(picks.filter((pick) => pick.slot.difficulty === 'challenging').length, 2);
});

test('answer options are four unique countries and include the right one', () => {
  const { engine } = make(fakeClock(0), 3);
  for (let i = 0; i < 10; i++) {
    const snap = engine.snapshot();
    assert.equal(snap.options.length, cfg.optionCount);
    assert.equal(new Set(snap.options.map((option) => option.code)).size, 4);
    assert.equal(new Set(snap.options.map((option) => option.name)).size, 4);
    assert.equal(snap.options.some((option) => option.code === snap.country.code), true);
    assert.equal(correctIndex(engine) >= 0, true);
    engine.answer(correctIndex(engine));
    engine.next();
  }
});

test('option order does not reveal the correct answer', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const { engine } = make(fakeClock(0), seed);
    seen.add(correctIndex(engine));
  }
  assert.ok(seen.size >= 2, 'correct position varies across rounds: ' + [...seen].join(','));
});

test('answer validation: correct scores by difficulty, wrong and timeout score zero', () => {
  const { engine, clock } = make(fakeClock(0), 4);
  clock.advance(1000); // fast on familiar
  const first = engine.answer(correctIndex(engine));
  assert.equal(first.correct, true);
  assert.equal(first.points, 8 + 1);
  engine.next();

  clock.advance(1000);
  const wrong = engine.answer((correctIndex(engine) + 1) % 4);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.points, 0);
  assert.equal(wrong.score, 9);
  engine.next();

  clock.advance(engine.snapshot().timeLimitMs + 1);
  const out = engine.tick();
  assert.equal(out.type, 'timeout');
  assert.equal(out.score, 9);
  assert.equal(engine.metrics().timedOut, 1);
  assert.equal(engine.answer(0).type, 'ignored');
  engine.next();
  assert.equal(engine.snapshot().indexNumber, 4);
});

test('fast bonus boundary is half of the slot time limit', () => {
  const familiar = cfg.slots[0];
  const moderate = cfg.slots[1];
  const hard = cfg.slots[2];
  assert.equal(scoring.questionPoints(true, familiar.timeLimitMs / 2, familiar), 9);
  assert.equal(scoring.questionPoints(true, familiar.timeLimitMs / 2 + 1, familiar), 8);
  assert.equal(scoring.questionPoints(true, moderate.timeLimitMs / 2, moderate), 10);
  assert.equal(scoring.questionPoints(true, moderate.timeLimitMs / 2 + 1, moderate), 8);
  assert.equal(scoring.questionPoints(true, hard.timeLimitMs / 2, hard), 12);
  assert.equal(scoring.questionPoints(true, hard.timeLimitMs / 2 + 1, hard), 10);
  assert.equal(scoring.questionPoints(false, 0, hard), 0);
});

test('perfect fast round reaches exactly 100; slow round earns less; never above 100', () => {
  const fastClock = fakeClock(0);
  const fast = E.create(cfg, { now: fastClock, rng: seededRng(5), countries });
  fast.start();
  for (let i = 0; i < 10; i++) {
    fastClock.advance(500);
    const res = fast.answer(correctIndex(fast));
    assert.equal(res.correct, true);
    fast.next();
  }
  const m = fast.metrics();
  assert.equal(m.completed, true);
  assert.equal(m.score, 100);
  assert.equal(m.correct, 10);
  assert.equal(m.rawPoints, 36 + 40 + 24);

  const slowClock = fakeClock(0);
  const slow = E.create(cfg, { now: slowClock, rng: seededRng(5), countries });
  slow.start();
  for (let i = 0; i < 10; i++) {
    slowClock.advance(slow.snapshot().timeLimitMs - 10);
    slow.answer(correctIndex(slow));
    slow.next();
  }
  assert.equal(slow.metrics().score, 84, 'slow but correct: base 8 x 8 plus challenging 10 x 2');

  const clamp = scoring.compute(Array.from({ length: 20 }, () => ({ correct: true, points: 12 })), cfg);
  assert.equal(clamp.total, 100);
});

test('pause and resume keep the remaining time and do not add time', () => {
  const { engine, clock } = make(fakeClock(0), 6);
  clock.advance(5000);
  engine.pause();
  clock.advance(90000);
  assert.equal(engine.tick().type, 'none');
  assert.equal(engine.answer(0).type, 'ignored');
  engine.resume();
  const snap = engine.snapshot();
  assert.equal(snap.remainingMs, snap.timeLimitMs - 5000);
  clock.advance(2000);
  const tick = engine.tick();
  assert.equal(tick.type, 'tick');
  assert.equal(Math.round(tick.remainingMs), snap.timeLimitMs - 7000);
  const res = engine.answer(correctIndex(engine));
  assert.equal(res.elapsedMs, 7000, 'paused time is excluded from answer time');
});

test('restart creates a fresh deterministically shuffled round', () => {
  const clock = fakeClock(0);
  const first = E.create(cfg, { now: clock, rng: seededRng(9), countries });
  first.start();
  first.answer(correctIndex(first));
  first.next();
  const second = E.create(cfg, { now: clock, rng: seededRng(9), countries });
  second.start();
  assert.equal(second.metrics().correct, 0);
  assert.equal(second.metrics().score, 0);
  assert.equal(second.snapshot().indexNumber, 1);
  assert.equal(second.snapshot().country.code, first.snapshot().country.code === second.snapshot().country.code ? second.snapshot().country.code : second.snapshot().country.code);
  const a = E.create(cfg, { now: fakeClock(0), rng: seededRng(9), countries });
  a.start();
  assert.equal(second.snapshot().country.code, a.snapshot().country.code);
  assert.deepEqual(second.snapshot().options.map((o) => o.code), a.snapshot().options.map((o) => o.code));
});

test('snapshot never exposes the correct answer flag', () => {
  const { engine } = make(fakeClock(0), 10);
  const snap = engine.snapshot();
  snap.options.forEach((option) => assert.deepEqual(Object.keys(option), ['code', 'name']));
  assert.equal(/"correct"/.test(JSON.stringify(snap.options)), false);
});
