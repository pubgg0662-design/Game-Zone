/* Memory Match engine (DOM-free).
   Levels: clear a board to move to the next level. A level clock can end the
   round early. The engine owns the rules; stages only draw state and call methods.
   Options: {rng, now} can be injected for deterministic tests. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function create(config, options) {
    var cfg = config || GZ.engines.memoryConfig;
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var now = typeof opts.now === 'function' ? opts.now : GZ.timing.now;
    var U = GZ.util;
    var state = null;

    function totalPairs() {
      return cfg.levels.reduce(function (sum, level) { return sum + level.pairs; }, 0);
    }

    function buildDeck(pairs) {
      var cards = [];
      for (var p = 0; p < pairs; p++) {
        var symbol = cfg.symbols[p % cfg.symbols.length];
        cards.push({ id: p * 2, symbol: symbol, pairId: p, flipped: false, matched: false });
        cards.push({ id: p * 2 + 1, symbol: symbol, pairId: p, flipped: false, matched: false });
      }
      return U.shuffle(cards, rng);
    }

    function setupLevel() {
      var level = cfg.levels[state.levelIndex];
      state.cards = buildDeck(level.pairs);
      state.pairs = level.pairs;
      state.first = null;
      state.second = null;
      state.locked = false;
      state.levelMatched = 0;
      state.levelStart = now();
      state.deadline = state.levelStart + level.timeLimitMs;
      state.status = 'playing';
    }

    function clockNow() {
      return state.paused && state.pausedAt ? state.pausedAt : now();
    }

    function totalElapsed() {
      if (state.status === 'playing') {
        return state.elapsedBefore + Math.max(0, clockNow() - state.levelStart);
      }
      return state.elapsedBefore;
    }

    function metrics() {
      if (!state) return { levelReached: 0, levelsTotal: cfg.levels.length, totalPairs: totalPairs(), pairsFound: 0, moves: 0, correctMatches: 0, incorrectMatches: 0, mistakes: 0, accuracy: 0, elapsedMs: 0, completed: false, status: 'idle' };
      var found = state.totalMatched;
      return {
        levelReached: state.levelIndex + 1,
        levelsTotal: cfg.levels.length,
        totalPairs: totalPairs(),
        pairsFound: found,
        moves: state.moves,
        correctMatches: found,
        incorrectMatches: state.mistakes,
        mistakes: state.mistakes,
        accuracy: state.moves > 0 ? Math.round((found / state.moves) * 100) / 100 : 0,
        elapsedMs: Math.round(totalElapsed()),
        completed: state.status === 'complete',
        status: state.status
      };
    }

    function scoreNow() {
      return GZ.engines.memoryScoring.compute(metrics(), cfg);
    }

    function snapshot() {
      if (!state) return null;
      var t = clockNow();
      return {
        status: state.status,
        levelIndex: state.levelIndex,
        levelNumber: state.levelIndex + 1,
        levelCount: cfg.levels.length,
        levelDifficulty: cfg.levels[state.levelIndex] ? cfg.levels[state.levelIndex].difficulty : 0,
        levelTimeLimitMs: cfg.levels[state.levelIndex] ? cfg.levels[state.levelIndex].timeLimitMs : 0,
        pairs: state.pairs,
        totalPairs: totalPairs(),
        cards: state.cards.map(function (card) {
          return { symbol: card.symbol, pairId: card.pairId, flipped: card.flipped, matched: card.matched };
        }),
        first: state.first,
        second: state.second,
        locked: state.locked,
        paused: state.paused,
        matched: state.totalMatched,
        levelMatched: state.levelMatched,
        mistakes: state.mistakes,
        moves: state.moves,
        elapsedMs: Math.round(totalElapsed()),
        remainingMs: state.status === 'playing' ? Math.max(0, Math.round(state.deadline - t)) : 0,
        score: scoreNow().total
      };
    }

    function start() {
      state = {
        status: 'idle',
        levelIndex: 0,
        cards: [],
        pairs: 0,
        first: null,
        second: null,
        locked: false,
        paused: false,
        pausedAt: 0,
        levelStart: 0,
        deadline: 0,
        elapsedBefore: 0,
        moves: 0,
        mistakes: 0,
        totalMatched: 0,
        levelMatched: 0
      };
      setupLevel();
      return snapshot();
    }

    function flip(index) {
      if (!state || state.status !== 'playing' || state.paused || state.locked) {
        return { type: 'ignored', snapshot: snapshot() };
      }
      var card = state.cards[index];
      if (!card || card.matched || card.flipped) return { type: 'ignored', snapshot: snapshot() };

      card.flipped = true;
      if (state.first === null) {
        state.first = index;
        return { type: 'flip', index: index, snapshot: snapshot() };
      }

      state.second = index;
      state.moves += 1;
      var first = state.cards[state.first];

      if (first.pairId === card.pairId) {
        first.matched = true;
        card.matched = true;
        first.flipped = true;
        card.flipped = true;
        state.totalMatched += 1;
        state.levelMatched += 1;
        state.first = null;
        state.second = null;
        var event = { type: 'match', index: index, matchedPairs: state.totalMatched, completed: false, levelStatus: null };
        if (state.levelMatched === state.pairs) {
          state.elapsedBefore += Math.max(0, now() - state.levelStart);
          if (state.levelIndex + 1 >= cfg.levels.length) {
            state.status = 'complete';
            event.completed = true;
            event.levelStatus = 'complete';
          } else {
            state.status = 'level-complete';
            event.levelStatus = 'level-complete';
          }
        }
        event.score = scoreNow().total;
        event.snapshot = snapshot();
        return event;
      }

      state.mistakes += 1;
      state.locked = true;
      return {
        type: 'mismatch',
        first: state.first,
        second: state.second,
        score: scoreNow().total,
        snapshot: snapshot()
      };
    }

    function resolveMismatch() {
      if (!state || !state.locked) return { type: 'ignored', snapshot: snapshot() };
      var first = state.cards[state.first];
      var second = state.cards[state.second];
      if (first) first.flipped = false;
      if (second) second.flipped = false;
      state.first = null;
      state.second = null;
      state.locked = false;
      return { type: 'mismatch-resolved', snapshot: snapshot() };
    }

    function nextLevel() {
      if (!state || state.status !== 'level-complete') return { type: 'ignored', snapshot: snapshot() };
      state.levelIndex += 1;
      setupLevel();
      return { type: 'level', snapshot: snapshot() };
    }

    function tick() {
      if (!state || state.status !== 'playing' || state.paused) return { type: 'none', snapshot: snapshot() };
      var remaining = state.deadline - now();
      if (remaining <= 0) {
        state.elapsedBefore += Math.max(0, state.deadline - state.levelStart);
        state.locked = false;
        state.first = null;
        state.second = null;
        state.cards.forEach(function (card) {
          if (!card.matched) card.flipped = false;
        });
        state.status = 'timeout';
        return { type: 'timeout', score: scoreNow().total, snapshot: snapshot() };
      }
      return {
        type: 'tick',
        remainingMs: remaining,
        fraction: Math.max(0, Math.min(1, remaining / cfg.levels[state.levelIndex].timeLimitMs)),
        snapshot: snapshot()
      };
    }

    function pause() {
      if (!state || state.status !== 'playing' || state.paused) return false;
      state.paused = true;
      state.pausedAt = now();
      return true;
    }

    function resume() {
      if (!state || !state.paused) return false;
      var shift = Math.max(0, now() - state.pausedAt);
      state.levelStart += shift;
      state.deadline += shift;
      state.pausedAt = 0;
      state.paused = false;
      return true;
    }

    function isOver() {
      return !!state && (state.status === 'complete' || state.status === 'timeout');
    }

    return {
      start: start,
      flip: flip,
      resolveMismatch: resolveMismatch,
      nextLevel: nextLevel,
      tick: tick,
      pause: pause,
      resume: resume,
      metrics: metrics,
      score: function () { return scoreNow(); },
      snapshot: snapshot,
      isOver: isOver,
      getStatus: function () { return state ? state.status : 'idle'; },
      getLevel: function () { return state ? state.levelIndex + 1 : 0; }
    };
  }

  GZ.engines.memoryEngine = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
