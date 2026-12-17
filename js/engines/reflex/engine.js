/* Reflex Rush engine: explicit state machine.
   idle → preparing → waiting → signal-active → attempt-complete → results
                         ↘ too-early ↗
   Times come from an injected monotonic clock (performance.now by default).
   The signal time is recorded when the stage actually shows the signal. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  function create(config, options) {
    var cfg = config || GZ.engines.reflexConfig;
    var S = GZ.engines.REFLEX_STATES;
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var now = typeof opts.now === 'function' ? opts.now : GZ.timing.now;

    var state = S.IDLE;
    var attempts = [];
    var paused = false;
    var delayMs = 0;
    var attemptStartedAt = 0;
    var readyAt = 0;
    var dueAt = 0;
    var signalAt = 0;

    function randomDelay() {
      return Math.round(cfg.minDelayMs + rng() * (cfg.maxDelayMs - cfg.minDelayMs));
    }

    function arm() {
      if (state === S.RESULTS || attempts.length >= cfg.attempts) return { type: 'ignored', state: state };
      paused = false;
      state = S.PREPARING;
      delayMs = randomDelay();
      attemptStartedAt = now();
      readyAt = attemptStartedAt + cfg.readyMs;
      dueAt = readyAt + delayMs;
      signalAt = 0;
      return {
        type: 'preparing',
        state: state,
        delayMs: delayMs,
        readyAt: readyAt,
        dueAt: dueAt,
        attemptNumber: attempts.length + 1
      };
    }

    /* Called by the stage when its timers fire. Moves the machine forward
       according to the clock, so a late timer never shifts the measurement. */
    function sync() {
      if (paused) return { type: 'none', state: state };
      var t = now();
      if (state === S.PREPARING && t >= readyAt) state = S.WAITING;
      if ((state === S.PREPARING || state === S.WAITING) && t >= dueAt) {
        state = S.SIGNAL_ACTIVE;
        signalAt = t;
        return { type: 'signal', state: state, attemptNumber: attempts.length + 1 };
      }
      return { type: 'none', state: state };
    }

    function press() {
      if (paused) return { type: 'ignored', state: state };
      if (state === S.IDLE) return arm();
      if (state === S.PREPARING || state === S.WAITING) {
        var early = {
          attemptNumber: attempts.length + 1,
          ms: null,
          falseStart: true,
          points: 0,
          startedAt: attemptStartedAt,
          completedAt: now()
        };
        attempts.push(early);
        state = S.TOO_EARLY;
        return {
          type: 'too-early',
          state: state,
          attempt: early,
          attemptsUsed: attempts.length,
          attemptsTotal: cfg.attempts,
          roundOver: attempts.length >= cfg.attempts
        };
      }
      if (state === S.SIGNAL_ACTIVE) {
        var ms = Math.max(0, Math.round(now() - signalAt));
        var points = GZ.engines.reflexScoring.scoreFor(ms, cfg);
        var rec = {
          attemptNumber: attempts.length + 1,
          ms: ms,
          falseStart: false,
          points: points,
          startedAt: attemptStartedAt,
          completedAt: now()
        };
        attempts.push(rec);
        state = S.ATTEMPT_COMPLETE;
        return {
          type: 'reaction',
          state: state,
          attempt: rec,
          ms: ms,
          points: points,
          attemptsUsed: attempts.length,
          attemptsTotal: cfg.attempts,
          roundOver: attempts.length >= cfg.attempts
        };
      }
      return { type: 'ignored', state: state };
    }

    function finish() {
      if (state !== S.ATTEMPT_COMPLETE && state !== S.TOO_EARLY) return { type: 'ignored', state: state };
      if (attempts.length < cfg.attempts) return { type: 'ignored', state: state };
      state = S.RESULTS;
      return { type: 'results', state: state, score: score(), result: scoreBreakdown() };
    }

    function pause() {
      if (state === S.RESULTS) return false;
      paused = true;
      if (state === S.PREPARING || state === S.WAITING || state === S.SIGNAL_ACTIVE) {
        /* An attempt in progress is cancelled and not counted. */
        state = S.IDLE;
        signalAt = 0;
      }
      return true;
    }

    function resume() {
      if (!paused) return { type: 'ignored', state: state };
      paused = false;
      if (attempts.length >= cfg.attempts) return finish();
      return arm();
    }

    function score() {
      return GZ.engines.reflexScoring.compute(attempts, cfg).total;
    }

    function scoreBreakdown() {
      return GZ.engines.reflexScoring.compute(attempts, cfg);
    }

    function metrics() {
      var breakdown = scoreBreakdown();
      return {
        attempts: attempts.map(function (item) { return Object.assign({}, item); }),
        attemptsTotal: cfg.attempts,
        validAttempts: breakdown.validAttempts,
        falseStarts: breakdown.falseStarts,
        bestMs: breakdown.bestMs,
        averageMs: breakdown.averageMs,
        score: breakdown.total,
        completed: state === S.RESULTS,
        status: state
      };
    }

    function reset() {
      state = S.IDLE;
      attempts = [];
      paused = false;
      delayMs = 0;
      attemptStartedAt = 0;
      readyAt = 0;
      dueAt = 0;
      signalAt = 0;
      return snapshot();
    }

    function snapshot() {
      return {
        state: state,
        paused: paused,
        attempts: attempts.map(function (item) { return Object.assign({}, item); }),
        attemptsUsed: attempts.length,
        attemptsTotal: cfg.attempts,
        attemptNumber: Math.min(attempts.length + 1, cfg.attempts),
        delayMs: delayMs,
        readyAt: readyAt,
        dueAt: dueAt,
        signalAt: signalAt,
        ms: null
      };
    }

    return {
      reset: reset,
      arm: arm,
      sync: sync,
      press: press,
      finish: finish,
      pause: pause,
      resume: resume,
      score: score,
      scoreBreakdown: scoreBreakdown,
      metrics: metrics,
      snapshot: snapshot,
      getState: function () { return state; },
      isOver: function () { return state === S.RESULTS; }
    };
  }

  GZ.engines.reflexEngine = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
