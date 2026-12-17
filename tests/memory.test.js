'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { freshGZ, fakeClock, seededRng } = require('./helpers.js');

const GZ = freshGZ();
const cfg = GZ.engines.memoryConfig;
const E = GZ.engines.memoryEngine;
const S = GZ.engines.memoryScoring;

function make(clock, seed) {
  const c = clock || fakeClock(1000);
  const engine = E.create(cfg, { now: c, rng: seededRng(seed || 42) });
  engine.start();
  return { engine, clock: c };
}

function pairIndices(snapshot, pairId) {
  const out = [];
  snapshot.cards.forEach((card, index) => { if (card.pairId === pairId) out.push(index); });
  return out;
}

function clearLevel(engine) {
  const pairs = engine.snapshot().pairs;
  for (let p = 0; p < pairs; p++) {
    const idx = pairIndices(engine.snapshot(), p);
    const a = engine.flip(idx[0]);
    assert.equal(a.type, 'flip');
    const b = engine.flip(idx[1]);
    assert.equal(b.type, 'match');
    if (b.levelStatus) return b;
  }
  return null;
}

test('deck generation and pair uniqueness', () => {
  const { engine } = make();
  const snap = engine.snapshot();
  assert.equal(snap.cards.length, 8, 'level 1 has 4 pairs = 8 cards');
  assert.equal(snap.pairs, 4);
  const counts = {};
  snap.cards.forEach((card) => {
    counts[card.pairId] = (counts[card.pairId] || 0) + 1;
    assert.equal(typeof card.symbol, 'string');
    assert.equal(card.flipped, false);
    assert.equal(card.matched, false);
  });
  assert.deepEqual(Object.keys(counts).map(Number).sort(), [0, 1, 2, 3]);
  Object.values(counts).forEach((n) => assert.equal(n, 2));
});

test('shuffle is deterministic with a seeded rng and changes the deck order', () => {
  const a = make(fakeClock(0), 7).engine.snapshot().cards.map((c) => c.pairId);
  const b = make(fakeClock(0), 7).engine.snapshot().cards.map((c) => c.pairId);
  assert.deepEqual(a, b);
  const unshuffled = [0, 0, 1, 1, 2, 2, 3, 3];
  assert.notDeepEqual(a, unshuffled, 'seeded shuffle must not return the sorted deck');
  const c = make(fakeClock(0), 8).engine.snapshot().cards.map((card) => card.pairId);
  assert.notDeepEqual(a, c, 'different seeds should give different decks');
  assert.deepEqual([...a].sort(), unshuffled, 'shuffle keeps every card');
});

test('correct matching keeps cards open and marks them matched', () => {
  const { engine, clock } = make();
  const idx = pairIndices(engine.snapshot(), 2);
  const first = engine.flip(idx[0]);
  assert.equal(first.type, 'flip');
  assert.equal(engine.snapshot().cards[idx[0]].flipped, true);
  clock.advance(500);
  const second = engine.flip(idx[1]);
  assert.equal(second.type, 'match');
  assert.equal(second.matchedPairs, 1);
  const snap = engine.snapshot();
  assert.equal(snap.cards[idx[0]].matched, true);
  assert.equal(snap.cards[idx[1]].matched, true);
  assert.equal(snap.locked, false);
  assert.equal(snap.moves, 1);
  assert.equal(snap.mistakes, 0);
  assert.equal(engine.flip(idx[0]).type, 'ignored', 'matched cards cannot be selected again');
  assert.equal(engine.flip(idx[1]).type, 'ignored');
});

test('incorrect matching locks input until the mismatch resolves', () => {
  const { engine } = make();
  const a = pairIndices(engine.snapshot(), 0)[0];
  const b = pairIndices(engine.snapshot(), 1)[0];
  assert.equal(engine.flip(a).type, 'flip');
  const miss = engine.flip(b);
  assert.equal(miss.type, 'mismatch');
  assert.equal(engine.snapshot().locked, true);
  assert.equal(engine.snapshot().mistakes, 1);
  const other = pairIndices(engine.snapshot(), 2)[0];
  assert.equal(engine.flip(other).type, 'ignored', 'input is locked during the mismatch');
  const resolved = engine.resolveMismatch();
  assert.equal(resolved.type, 'mismatch-resolved');
  const snap = engine.snapshot();
  assert.equal(snap.locked, false);
  assert.equal(snap.cards[a].flipped, false);
  assert.equal(snap.cards[b].flipped, false);
  assert.equal(snap.cards[a].matched, false);
  assert.equal(snap.cards[b].matched, false);
  assert.equal(engine.flip(other).type, 'flip', 'cards work again after the mismatch');
});

test('first card cannot be flipped twice or flipped back alone', () => {
  const { engine } = make();
  const a = pairIndices(engine.snapshot(), 3)[0];
  assert.equal(engine.flip(a).type, 'flip');
  assert.equal(engine.flip(a).type, 'ignored');
  assert.equal(engine.metrics().moves, 0);
});

test('level progression: 4 pairs → 6 pairs → 8 pairs → complete', () => {
  const { engine, clock } = make();
  assert.equal(engine.snapshot().levelNumber, 1);
  const l1 = clearLevel(engine);
  assert.equal(l1.levelStatus, 'level-complete');
  assert.equal(engine.getStatus(), 'level-complete');
  assert.equal(engine.flip(0).type, 'ignored', 'no flips between levels');
  clock.advance(1000);
  const next = engine.nextLevel();
  assert.equal(next.type, 'level');
  assert.equal(engine.snapshot().levelNumber, 2);
  assert.equal(engine.snapshot().cards.length, 12);
  assert.equal(engine.snapshot().pairs, 6);

  const l2 = clearLevel(engine);
  assert.equal(l2.levelStatus, 'level-complete');
  engine.nextLevel();
  assert.equal(engine.snapshot().levelNumber, 3);
  assert.equal(engine.snapshot().cards.length, 16);
  assert.equal(engine.snapshot().pairs, 8);

  const l3 = clearLevel(engine);
  assert.equal(l3.levelStatus, 'complete');
  assert.equal(l3.completed, true);
  assert.equal(engine.getStatus(), 'complete');
  assert.equal(engine.isOver(), true);
  const m = engine.metrics();
  assert.equal(m.pairsFound, 18);
  assert.equal(m.completed, true);
  assert.equal(m.levelReached, 3);
  assert.equal(m.totalPairs, 18);
  assert.equal(m.mistakes, 0);
  assert.equal(m.accuracy, 1);
  assert.equal(engine.nextLevel().type, 'ignored');
});

test('score formula boundaries and 100-point cap', () => {
  const s = cfg.scoring;
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: 0, completed: true }, cfg).total, 100);
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: s.timeParMs, completed: true }, cfg).total, 100);
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: s.timeCapMs, completed: true }, cfg).total, 82);
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: s.timeCapMs + 50000, completed: true }, cfg).total, 82);
  const midTime = (s.timeParMs + s.timeCapMs) / 2;
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: midTime, completed: true }, cfg).total, 72 + 9 + 10);
  assert.equal(S.compute({ pairsFound: 18, mistakes: 2, elapsedMs: 0, completed: true }, cfg).total, 72 + 18 + 0 - 4);
  assert.equal(S.compute({ pairsFound: 10, mistakes: 30, elapsedMs: 90000, completed: false }, cfg).total, 0);
  assert.equal(S.compute({ pairsFound: 18, mistakes: 0, elapsedMs: 0, completed: true }, cfg).total <= 100, true);
  const timeoutPartial = S.compute({ pairsFound: 4, mistakes: 0, elapsedMs: 45000, completed: false }, cfg);
  assert.equal(timeoutPartial.cleanBonus, 0, 'clean bonus needs a completed round');
  assert.equal(timeoutPartial.timeBonus, 0, 'speed bonus needs a completed round');
  assert.equal(timeoutPartial.total, 16, 'timeout keeps pairs x points only');
  const slowPartial = S.compute({ pairsFound: 4, mistakes: 1, elapsedMs: 130000, completed: false }, cfg);
  assert.equal(slowPartial.timeBonus, 0);
  assert.equal(slowPartial.total, 16 - 2);
});

test('round timeout ends the round with the pairs found', () => {
  const { engine, clock } = make();
  const idx = pairIndices(engine.snapshot(), 0);
  engine.flip(idx[0]);
  engine.flip(idx[1]);
  clock.advance(cfg.levels[0].timeLimitMs + 1);
  const ev = engine.tick();
  assert.equal(ev.type, 'timeout');
  assert.equal(engine.getStatus(), 'timeout');
  assert.equal(engine.isOver(), true);
  const m = engine.metrics();
  assert.equal(m.completed, false);
  assert.equal(m.pairsFound, 1);
  assert.equal(m.elapsedMs, cfg.levels[0].timeLimitMs);
  assert.equal(engine.flip(0).type, 'ignored');
  assert.equal(ev.score <= 100, true);
});

test('pause freezes the level clock and resume adds the pause time back', () => {
  const { engine, clock } = make();
  clock.advance(5000);
  assert.equal(engine.pause(), true);
  clock.advance(60000);
  assert.equal(engine.tick().type, 'none', 'no timeout while paused');
  assert.equal(engine.flip(pairIndices(engine.snapshot(), 0)[0]).type, 'ignored');
  assert.equal(engine.resume(), true);
  const snap = engine.snapshot();
  assert.equal(Math.round(snap.remainingMs), cfg.levels[0].timeLimitMs - 5000);
  assert.equal(engine.metrics().elapsedMs, 5000, 'paused time is not counted');
  clock.advance(1000);
  assert.equal(engine.metrics().elapsedMs, 6000);
});

test('restart creates a clean round', () => {
  const clock = fakeClock(0);
  const first = E.create(cfg, { now: clock, rng: seededRng(5) });
  first.start();
  const idx = pairIndices(first.snapshot(), 0);
  first.flip(idx[0]);
  first.flip(idx[1]);
  first.flip(pairIndices(first.snapshot(), 1)[0]);
  const second = E.create(cfg, { now: clock, rng: seededRng(5) });
  second.start();
  const m = second.metrics();
  assert.equal(m.pairsFound, 0);
  assert.equal(m.moves, 0);
  assert.equal(m.mistakes, 0);
  assert.equal(m.elapsedMs, 0);
  assert.equal(second.snapshot().cards.length, 8);
  assert.equal(second.snapshot().cards.every((card) => !card.flipped && !card.matched), true);
});

test('config levels are bounded and ordered', () => {
  assert.equal(cfg.levels.length, 3);
  assert.deepEqual(cfg.levels.map((l) => l.pairs), [4, 6, 8]);
  cfg.levels.forEach((level) => {
    assert.ok(level.timeLimitMs > 0);
    assert.ok(level.pairs <= cfg.symbols.length);
  });
});
