/* Brain Twister stage: draws the question engine and forwards answers and keys.
   The countdown is driven by engine deadlines, not by interval counting. */
(function () {
  'use strict';
  var GZ = window.GZ;
  var cfg = GZ.engines.brainConfig;
  var LABELS = { logic: 'Logic', numbers: 'Numbers', riddles: 'Riddles' };

  function mount(root, ctx) {
    var engine = GZ.engines.brainEngine.create(cfg);
    var scheduler = GZ.timing.createScheduler();
    var st = { paused: false, dead: false, tickTimer: null, lastWhole: 20, questions: 0 };
    var initial = engine.start();
    st.questions = initial.questionCount;

    root.innerHTML =
      '<div class="stage game-brain" data-game="brain">' +
      GZ.ui.stageBar({
        game: 'brain',
        hud: [
          { key: 'score', label: 'Score', value: '0', className: 'hud__value--game' },
          { key: 'correct', label: 'Correct', value: '0 / ' + st.questions }
        ]
      }) +
      '<div class="stage-body brain">' +
      '<div class="brain__top">' +
      '<div class="brain__segments" aria-hidden="true">' +
      Array.from({ length: st.questions }, function () { return '<span class="brain__segment"></span>'; }).join('') +
      '</div>' +
      '<div class="brain__clock" data-clock><b>' + Math.round(cfg.timePerQuestionMs / 1000) + '</b><small>s</small></div>' +
      '</div>' +
      '<div class="brain__card" tabindex="-1">' +
      '<div class="brain__timebar" aria-hidden="true"><span class="brain__timefill" data-timefill></span></div>' +
      '<p class="brain__index"><span data-kind>Logic</span><span data-index>Puzzle 1 of ' + st.questions + '</span></p>' +
      '<h2 class="brain__question" data-question></h2>' +
      '<div class="brain__answers" data-answers></div>' +
      '<p class="brain__feedback" data-feedback aria-live="polite">Choose an answer. Keys 1 to 4 work too.</p>' +
      '</div></div></div>';

    var view = root.querySelector('.stage');
    var card = view.querySelector('.brain__card');
    var questionEl = view.querySelector('[data-question]');
    var answers = view.querySelector('[data-answers]');
    var feedback = view.querySelector('[data-feedback]');
    var clock = view.querySelector('[data-clock]');
    var fill = view.querySelector('[data-timefill]');
    var kindEl = view.querySelector('[data-kind]');
    var indexEl = view.querySelector('[data-index]');
    var segments = Array.prototype.slice.call(view.querySelectorAll('.brain__segment'));

    function paintClock(remainingMs, limitMs) {
      var seconds = Math.max(0, Math.ceil(remainingMs / 1000));
      clock.querySelector('b').textContent = String(seconds);
      var low = remainingMs <= 5000 ? 'true' : 'false';
      clock.dataset.low = low;
      fill.dataset.low = low;
      fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, limitMs > 0 ? remainingMs / limitMs : 0)).toFixed(4) + ')';
    }

    function paintSegments(snapshot) {
      if (!snapshot) return;
      segments.forEach(function (segment, index) {
        var mark = snapshot.marks[index];
        segment.dataset.state = mark || (index === snapshot.index && snapshot.status === 'question' ? 'now' : '');
      });
    }

    function updateHud(snapshot) {
      if (!snapshot) return;
      GZ.ui.setHud(view, 'score', String(snapshot.score));
      GZ.ui.setHud(view, 'correct', snapshot.correctCount + ' / ' + st.questions);
    }

    function paintProgress(snapshot) {
      paintClock(snapshot.remainingMs, snapshot.timeLimitMs);
      paintSegments(snapshot);
      updateHud(snapshot);
    }

    function renderQuestion() {
      var s = engine.snapshot();
      if (!s || !s.question) return;
      st.lastWhole = Math.ceil(s.timeLimitMs / 1000);
      kindEl.textContent = LABELS[s.question.category] || s.question.category;
      indexEl.textContent = 'Puzzle ' + s.indexNumber + ' of ' + s.questionCount;
      questionEl.textContent = s.question.text;
      feedback.textContent = 'Choose an answer. Keys 1 to 4 work too.';
      feedback.dataset.tone = '';
      answers.innerHTML = s.options.map(function (option, index) {
        return (
          '<button class="answer" type="button" data-option="' + index + '">' +
          '<span class="answer__key">' + (index + 1) + '</span>' +
          '<span>' + GZ.ui.esc(option.text) + '</span></button>'
        );
      }).join('');
      paintProgress(s);
      card.focus({ preventScroll: true });
    }

    function markAnswer(selectedIndex, correctIndex) {
      var buttons = Array.prototype.slice.call(answers.querySelectorAll('.answer'));
      buttons.forEach(function (button, index) {
        button.disabled = true;
        if (index === correctIndex) button.dataset.state = 'correct';
        else if (index === selectedIndex) button.dataset.state = 'wrong';
      });
    }

    function submit() {
      if (st.dead) return;
      var metrics = engine.metrics();
      ctx.finish({
        score: metrics.score,
        durationMs: metrics.durationMs,
        metrics: metrics,
        rulesVersion: cfg.rulesVersion
      });
    }

    function finishRound() {
      window.clearInterval(st.tickTimer);
      st.tickTimer = null;
      GZ.audio.play('win');
      var total = engine.score();
      GZ.ui.announce('Brain Twister complete. Score ' + total + ' out of 100.');
      scheduler.after(650, submit);
    }

    function scheduleNext(delay) {
      scheduler.after(delay, function () {
        if (st.dead) return;
        var ev = engine.next();
        if (ev.type === 'ignored') return;
        if (ev.type === 'complete') finishRound();
        else renderQuestion();
      });
    }

    function answer(optionIndex) {
      if (st.dead || st.paused) return;
      var before = engine.snapshot();
      if (!before || before.status !== 'question') return;
      var ev = engine.answer(optionIndex);
      if (ev.type !== 'answer') return;

      markAnswer(optionIndex, ev.correctIndex);
      paintClock(0, before.timeLimitMs);
      paintSegments(ev.snapshot);
      updateHud(ev.snapshot);

      if (ev.correct) {
        feedback.dataset.tone = 'good';
        feedback.textContent = 'Correct. +' + ev.points + ' points. ' + ev.explanation;
        GZ.audio.play('correct');
        GZ.ui.announce('Correct. Score ' + ev.score + '.');
      } else {
        var right = before.options[ev.correctIndex] ? before.options[ev.correctIndex].text : '';
        feedback.dataset.tone = 'bad';
        feedback.textContent = 'Not quite. The answer is ' + right + '. ' + ev.explanation;
        GZ.audio.play('wrong');
        GZ.ui.announce('Wrong. The answer is ' + right + '.');
      }
      scheduleNext(ev.correct ? 1250 : 1600);
    }

    function timeUp(ev, before) {
      var right = before.options[ev.correctIndex] ? before.options[ev.correctIndex].text : '';
      markAnswer(-1, ev.correctIndex);
      paintClock(0, before.timeLimitMs);
      paintSegments(ev.snapshot);
      updateHud(ev.snapshot);
      feedback.dataset.tone = 'bad';
      feedback.textContent = 'Time. The answer is ' + right + '. ' + ev.explanation;
      GZ.audio.play('wrong');
      GZ.ui.announce('Time. The answer is ' + right + '.');
      scheduleNext(1700);
    }

    function onTick() {
      if (st.dead || st.paused) return;
      var before = engine.snapshot();
      if (!before || before.status !== 'question') return;
      var ev = engine.tick();
      if (ev.type === 'none') return;
      if (ev.type === 'timeout') {
        timeUp(ev, before);
        return;
      }
      if (ev.type === 'tick') {
        var whole = Math.ceil(ev.remainingMs / 1000);
        if (whole <= 5 && whole > 0 && whole !== st.lastWhole) {
          st.lastWhole = whole;
          GZ.audio.play('tick');
        }
        paintClock(ev.remainingMs, before.timeLimitMs);
      }
    }

    function onAnswersClick(event) {
      var button = event.target.closest ? event.target.closest('.answer') : null;
      if (button && !button.disabled) answer(Number(button.dataset.option));
    }

    function pause() {
      if (st.dead || st.paused || engine.isOver()) return;
      st.paused = true;
      engine.pause();
      scheduler.pause();
      GZ.audio.play('click');
      var dialog = GZ.ui.modal({
        eyebrow: 'Brain Twister',
        title: 'Puzzle paused',
        body: 'The timer is stopped. Resume to carry on from this puzzle.',
        actions: [
          { label: 'Resume', value: 'resume', variant: 'btn--primary' },
          { label: 'Restart run', value: 'restart' },
          { label: 'Back to games', value: 'quit' }
        ]
      });
      dialog.result.then(function (action) {
        if (st.dead) return;
        if (action === 'restart') return ctx.reload();
        if (action === 'quit') return ctx.exit();
        st.paused = false;
        engine.resume();
        scheduler.resume();
        var s = engine.snapshot();
        if (s) paintProgress(s);
      });
    }

    function onKey(event) {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        pause();
        return;
      }
      if (event.repeat) return;
      var s = engine.snapshot();
      if (/^[1-4]$/.test(event.key) && s && s.status === 'question' && !st.paused) {
        event.preventDefault();
        answer(Number(event.key) - 1);
      }
    }

    /* If the tab or window is hidden, stop the timer until the visitor resumes. */
    function onVisibility() {
      if (document.hidden) pause();
    }

    answers.addEventListener('click', onAnswersClick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    view.querySelector('[data-action="pause"]').addEventListener('click', pause);
    view.querySelector('[data-action="restart"]').addEventListener('click', function () {
      GZ.audio.play('click');
      ctx.reload();
    });
    view.querySelector('[data-action="home"]').addEventListener('click', function () {
      ctx.home();
    });

    if (engine.getStatus() === 'complete') {
      finishRound();
    } else {
      renderQuestion();
      st.tickTimer = window.setInterval(onTick, 100);
    }

    return {
      destroy: function () {
        st.dead = true;
        window.clearInterval(st.tickTimer);
        scheduler.clear();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }

  GZ.stages = GZ.stages || {};
  GZ.stages.brain = { mount: mount };
})();
