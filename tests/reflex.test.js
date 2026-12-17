'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { freshGZ, fakeClock, seededRng } = require('./helpers.js');

const GZ = freshGZ();
const cfg = GZ.engines.reflexConfig;
const S = GZ.engines.REFLEX_STATES;
const E = GZ.engines.reflexEngine;
const scoring = GZ.engines.reflexScoring;

function make(clock, seed, overrides) {
  const c = clock || fakeClock(0);
  const config = Object.assign({}, cfg, overrides || {});
  const engine = E.create(config, { now: c, rng: seededRng(seed || 11) });
  return { engine, clock: c, config };
}

/* Presses through five valid attempts with the given reaction time. */
function playReactions(engine, clock, ms) {
  for (let i = 0; i < cfg.attempts; i++) {
    const arm = engine.arm();
    assert.equal(arm.type, 'preparing');
    clock.set(arm.dueAt);
    assert.equal(engine.sync().type, 'signal');
    clock.advance(ms);
    const hit = engine.press();
    assert.equal(hit.type, 'reaction');
    assert.equal(hit.ms, ms);
  }
  return engine.finish();
}

test('state machine: idle → preparing → waiting → signal-active → attempt-complete → results', () => {
  const { engine, clock } = make(fakeClock(0), 1);
  assert.equal(engine.getState(), S.IDLE);
  const arm = engine.arm();
  assert.equal(arm.type, 'preparing');
  assert.equal(engine.getState(), S.PREPARING);
  assert.equal(arm.delayMs >= cfg.minDelayMs && arm.delayMs <= cfg.maxDelayMs, true);
  clock.set(arm.readyAt);
  engine.sync();
  assert.equal(engine.getState(), S.WAITING);
  clock.set(arm.dueAt);
  const sig = engine.sync();
  assert.equal(sig.type, 'signal');
  assert.equal(engine.getState(), S.SIGNAL_ACTIVE);
  clock.advance(180);
  const hit = engine.press();
  assert.equal(hit.type, 'reaction');
  assert.equal(engine.getState(), S.ATTEMPT_COMPLETE);
  const fin = engine.finish();
  assert.equal(fin.type, 'ignored', 'finish needs all attempts');
  assert.equal(engine.getState(), S.ATTEMPT_COMPLETE);
});

test('random delay scheduling uses the configured range', () => {
  const low = E.create(cfg, { now: fakeClock(0), rng: () => 0 });
  const a = low.arm();
  assert.equal(a.delayMs, cfg.minDelayMs);
  assert.equal(a.readyAt, cfg.readyMs);
  assert.equal(a.dueAt, cfg.readyMs + cfg.minDelayMs);
  const high = E.create(cfg, { now: fakeClock(0), rng: () => 0.999999 });
  const b = high.arm();
  assert.equal(b.delayMs, Math.round(cfg.minDelayMs + 0.999999 * (cfg.maxDelayMs - cfg.minDelayMs)));
  const mid = E.create(cfg, { now: fakeClock(0), rng: () => 0.5 });
  const c = mid.arm();
  assert.equal(c.delayMs, Math.round(cfg.minDelayMs + 0.5 * (cfg.maxDelayMs - cfg.minDelayMs)));
  assert.equal(c.dueAt - c.readyAt, c.delayMs);
});

test('early press in preparing or waiting is a false start worth zero', () => {
  const { engine, clock } = make(fakeClock(1000));
  const arm = engine.arm();
  clock.advance(100);
  const early = engine.press();
  assert.equal(early.type, 'too-early');
  assert.equal(early.attempt.ms, null);
  assert.equal(early.attempt.falseStart, true);
  assert.equal(early.attempt.points, 0);
  assert.equal(engine.getState(), S.TOO_EARLY);
  assert.equal(engine.score(), 0);

  const arm2 = engine.arm();
  clock.set(arm2.readyAt);
  engine.sync();
  assert.equal(engine.getState(), S.WAITING);
  const early2 = engine.press();
  assert.equal(early2.type, 'too-early');
  assert.equal(engine.snapshot().attemptsUsed, 2);
  assert.equal(engine.metrics().falseStarts, 2);
});

test('valid reaction is measured from the moment the signal is shown', () => {
  const { engine, clock } = make(fakeClock(0), 2);
  const arm = engine.arm();
  clock.set(arm.dueAt + 30); // a late timer: the signal actually lights at 30 ms after dueAt
  const sig = engine.sync();
  assert.equal(sig.type, 'signal');
  clock.advance(215);
  const hit = engine.press();
  assert.equal(hit.type, 'reaction');
  assert.equal(hit.ms, 215, 'measured from the actual signal time, not the scheduled time');
  assert.equal(hit.points, scoring.scoreFor(215, cfg));
  assert.equal(hit.points, cfg.pointsPerAttempt);
  assert.equal(hit.attempt.attemptNumber, 1);
  assert.equal(typeof hit.attempt.startedAt, 'number');
  assert.equal(typeof hit.attempt.completedAt, 'number');
});

test('reaction scoring boundaries: 250 ms full, 800 ms zero, linear in between', () => {
  assert.equal(cfg.maxMeasureMs, 800, 'Phase 3 balancing value');
  assert.equal(cfg.rulesVersion, 'reflex-v2.1');
  assert.equal(scoring.scoreFor(0, cfg), 20);
  assert.equal(scoring.scoreFor(250, cfg), 20);
  assert.equal(scoring.scoreFor(251, cfg), 20, 'rounding keeps 251 ms at full points');
  assert.equal(scoring.scoreFor(270, cfg), 19);
  assert.equal(scoring.scoreFor(350, cfg), 16);
  assert.equal(scoring.scoreFor(450, cfg), 13);
  assert.equal(scoring.scoreFor(625, cfg), 6);
  assert.equal(scoring.scoreFor(800, cfg), 0);
  assert.equal(scoring.scoreFor(1000, cfg), 0);
  assert.equal(scoring.scoreFor(1800, cfg), 0);
  assert.equal(scoring.scoreFor(null, cfg), 0);
  assert.equal(scoring.scoreFor(NaN, cfg), 0);
  // max must never exceed 100 or the per-attempt cap
  for (let ms = 0; ms <= 1200; ms += 37) {
    const pts = scoring.scoreFor(ms, cfg);
    assert.ok(pts >= 0 && pts <= cfg.pointsPerAttempt, 'ms ' + ms + ' → ' + pts);
  }
});

test('multiple attempts: five attempts, one fast reaction cannot dominate the score', () => {
  const fast = make(fakeClock(0), 3);
  const result = playReactions(fast.engine, fast.clock, 100);
  assert.equal(result.type, 'results');
  assert.equal(fast.engine.getState(), S.RESULTS);
  assert.equal(result.score, 100);
  assert.equal(fast.engine.metrics().attempts.length, 5);
  assert.equal(fast.engine.metrics().bestMs, 100);
  assert.equal(result.result.validAttempts, 5);

  // One perfect reaction and four too-early attempts: at most 20 points.
  const mix = make(fakeClock(0), 3);
  let arm = mix.engine.arm();
  mix.clock.set(arm.dueAt);
  mix.engine.sync();
  mix.clock.advance(120);
  assert.equal(mix.engine.press().type, 'reaction');
  for (let i = 0; i < cfg.attempts - 1; i++) {
    arm = mix.engine.arm();
    mix.clock.advance(50);
    assert.equal(mix.engine.press().type, 'too-early');
  }
  const fin = mix.engine.finish();
  assert.equal(fin.type, 'results');
  assert.equal(fin.score, 20, 'a single fast response is capped at one attempt share');
  assert.equal(fin.score <= 100, true);
});

test('score component clamps at 100 and adds attempts', () => {
  const attempts = Array.from({ length: 5 }, () => ({ falseStart: false, ms: 100, points: 20 }));
  assert.equal(scoring.compute(attempts, cfg).total, 100);
  const over = Array.from({ length: 8 }, () => ({ falseStart: false, ms: 100, points: 20 }));
  assert.equal(scoring.compute(over, cfg).total, 100);
  const mixed = [
    { falseStart: false, ms: 300, points: 18 },
    { falseStart: true, ms: null, points: 0 },
    { falseStart: false, ms: 500, points: 13 }
  ];
  const b = scoring.compute(mixed, cfg);
  assert.equal(b.total, 31);
  assert.equal(b.validAttempts, 2);
  assert.equal(b.falseStarts, 1);
  assert.equal(b.bestMs, 300);
  assert.equal(b.averageMs, 400);
});

test('pause cancels an attempt in progress and resume starts a fresh wait', () => {
  const { engine, clock } = make(fakeClock(0), 4);
  const arm = engine.arm();
  clock.advance(200);
  assert.equal(engine.pause(), true);
  assert.equal(engine.getState(), S.IDLE);
  assert.equal(engine.sync().type, 'none');
  const resumed = engine.resume();
  assert.equal(resumed.type, 'preparing');
  assert.equal(resumed.attemptNumber, 1, 'cancelled attempt is not counted');
  assert.equal(engine.snapshot().attemptsUsed, 0);
  clock.set(resumed.dueAt);
  engine.sync();
  clock.advance(300);
  const hit = engine.press();
  assert.equal(hit.ms, 300);

  // pause while a signal is active also discards that attempt
  const arm2 = engine.arm();
  clock.set(arm2.dueAt);
  engine.sync();
  clock.advance(50);
  engine.pause();
  assert.equal(engine.getState(), S.IDLE);
  const r2 = engine.resume();
  assert.equal(r2.type, 'preparing');
  assert.equal(r2.attemptNumber, 2);
});

test('pause and resume when every attempt is used ends in results', () => {
  const { engine, clock } = make(fakeClock(0), 5);
  for (let i = 0; i < cfg.attempts; i++) {
    const a = engine.arm();
    clock.set(a.dueAt);
    engine.sync();
    clock.advance(200);
    engine.press();
  }
  engine.pause();
  const res = engine.resume();
  assert.equal(res.type, 'results');
  assert.equal(engine.getState(), S.RESULTS);
});

test('restart clears attempts, score and state', () => {
  const { engine, clock } = make(fakeClock(0), 6);
  const arm = engine.arm();
  clock.set(arm.dueAt);
  engine.sync();
  clock.advance(100);
  engine.press();
  assert.equal(engine.score(), 20);
  engine.reset();
  assert.equal(engine.getState(), S.IDLE);
  assert.equal(engine.score(), 0);
  assert.equal(engine.snapshot().attemptsUsed, 0);
  assert.equal(engine.metrics().attempts.length, 0);
});

test('feeds are locked after a completed attempt until the next arm', () => {
  const { engine, clock } = make(fakeClock(0), 7);
  const arm = engine.arm();
  clock.set(arm.dueAt);
  engine.sync();
  clock.advance(200);
  engine.press();
  assert.equal(engine.press().type, 'ignored');
  assert.equal(engine.snapshot().attemptsUsed, 1);
});
