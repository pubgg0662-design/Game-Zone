/* Brain Twister engine (DOM-free).
   Selects unique questions, shuffles options, runs a deadline-based timer and
   scores correct answers with a small speed bonus. The clock is injected. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  /* Picks unique questions. With a blueprint, each slot asks for a category and
     difficulty (for example easy numbers, then harder logic) so rounds progress
     in difficulty and keep a fair category mix. Missing slots fall back to the
     same category, then to any unused question. Without a blueprint the pick is
     a plain random sample, which keeps small custom banks and tools working. */
  function selectQuestions(bank, count, rng, blueprint) {
    var seen = {};
    var unique = [];
    var used = {};
    (bank || []).forEach(function (item) {
      if (!item || typeof item.id !== 'string' || seen[item.id]) return;
      if (!Array.isArray(item.options) || item.options.length < 2) return;
      if (!Number.isInteger(item.correct) || item.correct < 0 || item.correct >= item.options.length) return;
      seen[item.id] = true;
      unique.push(item);
    });
    var picked = [];

    function pickOne(match) {
      var pool = GZ.util.shuffle(unique.filter(function (item) {
        return !used[item.id] && match(item);
      }), rng);
      if (!pool.length) return false;
      used[pool[0].id] = true;
      picked.push(pool[0]);
      return true;
    }

    if (Array.isArray(blueprint) && blueprint.length) {
      for (var b = 0; b < blueprint.length && picked.length < count; b++) {
        var slot = blueprint[b] || {};
        if (!pickOne(function (item) {
          return item.category === slot.category && item.difficulty === slot.difficulty;
        })) {
          if (!pickOne(function (item) { return item.category === slot.category; })) {
            pickOne(function () { return true; });
          }
        }
      }
    }
    if (picked.length < count) {
      GZ.util.shuffle(unique.filter(function (item) { return !used[item.id]; }), rng)
        .slice(0, count - picked.length)
        .forEach(function (item) {
          used[item.id] = true;
          picked.push(item);
        });
    }
    return picked;
  }

  function create(config, options) {
    var cfg = config || GZ.engines.brainConfig;
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var now = typeof opts.now === 'function' ? opts.now : GZ.timing.now;
    var U = GZ.util;
    var bank = opts.bank || GZ.brainBank || [];
    var questionCount = typeof opts.questionCount === 'number' && opts.questionCount > 0 ? opts.questionCount : cfg.questionCount;
    var blueprint = opts.blueprint !== undefined ? opts.blueprint : (opts.bank ? null : cfg.blueprint);
    var state = null;

    function buildItems() {
      return selectQuestions(bank, questionCount, rng, blueprint).map(function (question) {
        var optionsList = U.shuffle(question.options.map(function (text, index) {
          return { text: text, correct: index === question.correct };
        }), rng);
        return {
          id: question.id,
          category: question.category,
          difficulty: question.difficulty,
          text: question.q,
          explanation: question.explanation,
          timeLimitMs: question.timeLimitMs || cfg.timePerQuestionMs,
          options: optionsList
        };
      });
    }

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
      return GZ.engines.brainScoring.normalize(state.rawPoints, state.items.length, cfg);
    }

    function beginQuestion() {
      var item = currentItem();
      state.shownAt = now();
      state.deadlineAt = state.shownAt + item.timeLimitMs;
      state.status = 'question';
    }

    function record(entry) {
      state.answers.push(entry);
      state.rawPoints += entry.points;
      state.status = 'answered';
    }

    function start() {
      var items = buildItems();
      state = {
        status: 'idle',
        paused: false,
        pausedAt: 0,
        pausedTotal: 0,
        items: items,
        index: 0,
        answers: [],
        rawPoints: 0,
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
      var points = chosen.correct ? GZ.engines.brainScoring.questionPoints(elapsed, cfg) : 0;
      var entry = {
        questionId: item.id,
        category: item.category,
        chosenIndex: optionIndex,
        correctIndex: correctIndex,
        correct: chosen.correct,
        timedOut: false,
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
        explanation: item.explanation,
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
          questionId: item.id,
          category: item.category,
          chosenIndex: null,
          correctIndex: correctIndex,
          correct: false,
          timedOut: true,
          elapsedMs: item.timeLimitMs,
          points: 0
        };
        record(entry);
        return {
          type: 'timeout',
          correctIndex: correctIndex,
          explanation: item.explanation,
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
      if (!state) return { questionCount: 0, answered: 0, correct: 0, incorrect: 0, timedOut: 0, rawPoints: 0, score: 0, durationMs: 0, completed: false, answers: [] };
      var correct = 0;
      var timedOut = 0;
      var incorrect = 0;
      state.answers.forEach(function (entry) {
        if (entry.correct) correct += 1;
        else if (entry.timedOut) timedOut += 1;
        else incorrect += 1;
      });
      return {
        questionCount: state.items.length,
        answered: state.answers.length,
        correct: correct,
        incorrect: incorrect,
        timedOut: timedOut,
        rawPoints: state.rawPoints,
        score: scoreNow(),
        durationMs: Math.round(roundDuration()),
        completed: state.status === 'complete',
        answers: state.answers.map(function (entry) { return U.clone(entry); })
      };
    }

    function snapshot() {
      if (!state) return null;
      var item = state.items[state.index] || null;
      var correctCount = state.answers.filter(function (entry) { return entry.correct; }).length;
      return {
        status: state.status,
        paused: state.paused,
        index: state.index,
        indexNumber: state.items.length ? state.index + 1 : 0,
        questionCount: state.items.length,
        question: item ? { id: item.id, category: item.category, difficulty: item.difficulty, text: item.text } : null,
        options: item ? item.options.map(function (option) { return { text: option.text }; }) : [],
        timeLimitMs: item ? item.timeLimitMs : cfg.timePerQuestionMs,
        remainingMs: state.status === 'question' ? Math.max(0, Math.round(state.deadlineAt - clampTime())) : 0,
        marks: state.answers.map(function (entry) { return entry.correct ? 'correct' : 'wrong'; }),
        answeredCount: state.answers.length,
        correctCount: correctCount,
        score: scoreNow()
      };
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

  GZ.engines.brainEngine = {
    create: create,
    selectQuestions: selectQuestions
  };
})(typeof window !== 'undefined' ? window : globalThis);
