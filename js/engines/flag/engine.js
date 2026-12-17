/* Flag Master engine (DOM-free).
   Selects unique countries per difficulty slot (familiar → moderate → challenging),
   builds four unique answer options and runs a deadline-based timer.
   The same country never repeats inside a round. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  /* Picks unique countries for the configured slots, in slot order. */
  function selectCountries(countries, config, rng) {
    var cfg = config || GZ.engines.flagConfig;
    var U = GZ.util;
    var used = {};
    var picks = [];
    cfg.slots.forEach(function (slot) {
      var pool = U.shuffle((countries || []).filter(function (country) {
        return country.difficulty === slot.difficulty && !used[country.code];
      }), rng);
      pool.slice(0, slot.count).forEach(function (country) {
        picks.push({ country: country, slot: slot });
        used[country.code] = true;
      });
    });
    var needed = cfg.slots.reduce(function (sum, slot) { return sum + slot.count; }, 0);
    if (picks.length < needed) {
      var last = cfg.slots[cfg.slots.length - 1];
      var rest = U.shuffle((countries || []).filter(function (country) { return !used[country.code]; }), rng);
      rest.slice(0, needed - picks.length).forEach(function (country) {
        picks.push({ country: country, slot: last });
        used[country.code] = true;
      });
    }
    return picks;
  }

  function buildItems(countries, config, rng) {
    var cfg = config || GZ.engines.flagConfig;
    var U = GZ.util;
    return selectCountries(countries, cfg, rng).map(function (pick) {
      var correct = pick.country;
      var others = (countries || []).filter(function (country) { return country.code !== correct.code; });
      var same = U.shuffle(others.filter(function (country) { return country.difficulty === correct.difficulty; }), rng);
      var rest = U.shuffle(others.filter(function (country) { return country.difficulty !== correct.difficulty; }), rng);
      var distractors = same.concat(rest).slice(0, Math.max(1, cfg.optionCount - 1));
      var options = U.shuffle(
        [{ code: correct.code, name: correct.name, correct: true }].concat(
          distractors.map(function (country) { return { code: country.code, name: country.name, correct: false }; })
        ),
        rng
      );
      return {
        country: correct,
        slot: pick.slot,
        difficulty: correct.difficulty,
        timeLimitMs: pick.slot.timeLimitMs,
        options: options
      };
    });
  }

  function create(config, options) {
    var cfg = config || GZ.engines.flagConfig;
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var now = typeof opts.now === 'function' ? opts.now : GZ.timing.now;
    var U = GZ.util;
    var countries = opts.countries || GZ.countries || [];
    var state = null;

    function clampTime() {
      return state.paused && state.pausedAt ? state.pausedAt : now();
    }

    function roundDuration() {
      if (!state) return 0;
      return Math.max(0, clampTime() - state.roundStartedAt - state.pausedTotal);
    }

    function currentItem() {
      return state.items[state.index];
    }

    function scoreNow() {
      if (!state) return 0;
      return GZ.engines.flagScoring.compute(state.answers, cfg).total;
    }

    function beginQuestion() {
      var item = currentItem();
      state.shownAt = now();
      state.deadlineAt = state.shownAt + item.timeLimitMs;
      state.status = 'question';
    }

    function record(entry) {
      state.answers.push(entry);
      state.status = 'answered';
    }

    function start() {
      var items = buildItems(countries, cfg, rng);
      state = {
        status: 'idle',
        paused: false,
        pausedAt: 0,
        pausedTotal: 0,
        items: items,
        index: 0,
        answers: [],
        roundStartedAt: now(),
        shownAt: 0,
        deadlineAt: 0
      };
      if (!items.length) {
        state.status = 'complete';
        state.completedAt = now();
        return snapshot();
      }
      beginQuestion();
      return snapshot();
    }

    function answer(optionIndex) {
      if (!state || state.status !== 'question' || state.paused) return { type: 'ignored' };
      var item = currentItem();
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= item.options.length) {
        return { type: 'ignored' };
      }
      var elapsed = Math.max(0, now() - state.shownAt);
      var chosen = item.options[optionIndex];
      var correctIndex = -1;
      item.options.forEach(function (option, index) { if (option.correct) correctIndex = index; });
      var points = GZ.engines.flagScoring.questionPoints(chosen.correct, elapsed, item.slot);
      var entry = {
        countryCode: item.country.code,
        chosenCode: chosen.code,
        correct: chosen.correct,
        correctIndex: correctIndex,
        chosenIndex: optionIndex,
        timedOut: false,
        difficulty: item.difficulty,
        elapsedMs: Math.round(elapsed),
        points: points
      };
      record(entry);
      return {
        type: 'answer',
        correct: chosen.correct,
        correctIndex: correctIndex,
        chosenIndex: optionIndex,
        points: points,
        country: item.country.name,
        elapsedMs: entry.elapsedMs,
        score: scoreNow(),
        snapshot: snapshot()
      };
    }

    function tick() {
      if (!state || state.status !== 'question' || state.paused) return { type: 'none' };
      var item = currentItem();
      var remaining = state.deadlineAt - now();
      if (remaining <= 0) {
        var correctIndex = -1;
        item.options.forEach(function (option, index) { if (option.correct) correctIndex = index; });
        var entry = {
          countryCode: item.country.code,
          chosenCode: null,
          correct: false,
          correctIndex: correctIndex,
          chosenIndex: null,
          timedOut: true,
          difficulty: item.difficulty,
          elapsedMs: item.timeLimitMs,
          points: 0
        };
        record(entry);
        return {
          type: 'timeout',
          correctIndex: correctIndex,
          country: item.country.name,
          score: scoreNow(),
          snapshot: snapshot()
        };
      }
      return {
        type: 'tick',
        remainingMs: remaining,
        fraction: Math.max(0, Math.min(1, remaining / item.timeLimitMs)),
        snapshot: snapshot()
      };
    }

    function next() {
      if (!state || state.status !== 'answered') return { type: 'ignored' };
      if (state.index + 1 >= state.items.length) {
        state.status = 'complete';
        state.completedAt = now();
        return { type: 'complete', score: scoreNow(), snapshot: snapshot() };
      }
      state.index += 1;
      beginQuestion();
      return { type: 'question', snapshot: snapshot() };
    }

    function pause() {
      if (!state || state.status !== 'question' || state.paused) return false;
      state.paused = true;
      state.pausedAt = now();
      return true;
    }

    function resume() {
      if (!state || !state.paused) return false;
      var shift = Math.max(0, now() - state.pausedAt);
      state.pausedTotal += shift;
      state.shownAt += shift;
      state.deadlineAt += shift;
      state.pausedAt = 0;
      state.paused = false;
      return true;
    }

    function metrics() {
      if (!state) return { rounds: 0, answered: 0, correct: 0, incorrect: 0, timedOut: 0, rawPoints: 0, score: 0, durationMs: 0, completed: false, answers: [] };
      var breakdown = GZ.engines.flagScoring.compute(state.answers, cfg);
      var raw = state.answers.reduce(function (sum, entry) { return sum + (entry.points || 0); }, 0);
      return {
        rounds: state.items.length,
        answered: state.answers.length,
        correct: breakdown.correct,
        incorrect: breakdown.incorrect,
        timedOut: breakdown.timedOut,
        rawPoints: raw,
        score: breakdown.total,
        durationMs: Math.round(roundDuration()),
        completed: state.status === 'complete',
        answers: state.answers.map(function (entry) { return U.clone(entry); })
      };
    }

    function snapshot() {
      if (!state) return null;
      var item = state.items[state.index] || null;
      return {
        status: state.status,
        paused: state.paused,
        index: state.index,
        indexNumber: state.items.length ? state.index + 1 : 0,
        rounds: state.items.length,
        country: item ? { code: item.country.code, name: item.country.name, flag: item.country.flag, difficulty: item.difficulty } : null,
        options: item ? item.options.map(function (option) { return { code: option.code, name: option.name }; }) : [],
        timeLimitMs: item ? item.timeLimitMs : 0,
        remainingMs: state.status === 'question' ? Math.max(0, Math.round(state.deadlineAt - clampTime())) : 0,
        marks: state.answers.map(function (entry) { return entry.correct ? 'hit' : 'miss'; }),
        answeredCount: state.answers.length,
        correctCount: state.answers.filter(function (entry) { return entry.correct; }).length,
        streak: streakOf(state.answers),
        score: scoreNow()
      };
    }

    function streakOf(answers) {
      var streak = 0;
      for (var i = answers.length - 1; i >= 0; i--) {
        if (answers[i].correct) streak += 1;
        else break;
      }
      return streak;
    }

    return {
      start: start,
      answer: answer,
      tick: tick,
      next: next,
      pause: pause,
      resume: resume,
      metrics: metrics,
      score: scoreNow,
      snapshot: snapshot,
      getStatus: function () { return state ? state.status : 'idle'; },
      isOver: function () { return !!state && state.status === 'complete'; }
    };
  }

  GZ.engines.flagEngine = {
    create: create,
    selectCountries: selectCountries,
    buildItems: buildItems
  };
})(typeof window !== 'undefined' ? window : globalThis);
