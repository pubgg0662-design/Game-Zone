/* Flag Master stage: shows a local SVG flag image, four option buttons and a
   countdown driven by the Flag engine. Correct answers never appear in DOM data. */
(function () {
  'use strict';
  var GZ = window.GZ;
  var cfg = GZ.engines.flagConfig;

  function mount(root, ctx) {
    var engine = GZ.engines.flagEngine.create(cfg);
    var scheduler = GZ.timing.createScheduler();
    var st = { paused: false, dead: false, tickTimer: null, lastWhole: 12, rounds: 0 };
    var initial = engine.start();
    st.rounds = initial.rounds;

    root.innerHTML =
      '<div class="stage game-flag" data-game="flag">' +
      GZ.ui.stageBar({
        game: 'flag',
        hud: [
          { key: 'score', label: 'Score', value: '0', className: 'hud__value--game' },
          { key: 'streak', label: 'Streak', value: '0' },
          { key: 'flag', label: 'Flag', value: '1 / ' + st.rounds }
        ]
      }) +
      '<div class="stage-body flaggame">' +
      '<div class="flaggame__layout">' +
      '<div class="flaggame__display">' +
      '<div class="flagplate"><div class="flagplate__inner" data-flag role="img" aria-label="Flag to identify"></div></div>' +
      '<div class="flaggame__caption">' +
      '<span data-progress>Flag 1 of ' + st.rounds + '</span>' +
      '<span class="dots" data-dots aria-hidden="true">' +
      Array.from({ length: st.rounds }, function () { return '<span class="dots__dot"></span>'; }).join('') +
      '</span>' +
      '<span data-clock>12s left</span>' +
      '</div>' +
      '</div>' +
      '<div class="flaggame__panel">' +
      '<div class="meter flaggame__timer" aria-hidden="true"><div class="meter__fill" data-meter></div></div>' +
      '<h2 class="flaggame__prompt">Which country is this?</h2>' +
      '<div class="flaggame__options" data-options></div>' +
      '<p class="flaggame__feedback" data-feedback aria-live="polite">Choose a country, or press 1 to 4.</p>' +
      '</div></div></div></div>';

    var view = root.querySelector('.stage');
    var flagEl = view.querySelector('[data-flag]');
    var optionsEl = view.querySelector('[data-options]');
    var feedback = view.querySelector('[data-feedback]');
    var meter = view.querySelector('[data-meter]');
    var clockEl = view.querySelector('[data-clock]');
    var progressEl = view.querySelector('[data-progress]');
    var dots = Array.prototype.slice.call(view.querySelectorAll('.dots__dot'));

    function paintClock(remainingMs, limitMs) {
      meter.style.transform = 'scaleX(' + Math.max(0, Math.min(1, limitMs > 0 ? remainingMs / limitMs : 0)).toFixed(4) + ')';
      var low = remainingMs <= 4000 ? 'true' : 'false';
      meter.dataset.low = low;
      clockEl.textContent = Math.max(0, Math.ceil(remainingMs / 1000)) + 's left';
      clockEl.dataset.low = low;
    }

    function paintDots(snapshot) {
      if (!snapshot) return;
      dots.forEach(function (dot, index) {
        var mark = snapshot.marks[index];
        dot.dataset.state = mark || (index === snapshot.index && snapshot.status === 'question' ? 'now' : '');
      });
    }

    function updateHud(snapshot) {
      if (!snapshot) return;
      GZ.ui.setHud(view, 'score', String(snapshot.score));
      GZ.ui.setHud(view, 'streak', String(snapshot.streak));
      GZ.ui.setHud(view, 'flag', snapshot.indexNumber + ' / ' + snapshot.rounds);
    }

    function paintProgress(snapshot) {
      paintClock(snapshot.status === 'question' ? snapshot.remainingMs : 0, snapshot.timeLimitMs);
      paintDots(snapshot);
      updateHud(snapshot);
    }

    function renderFlag() {
      var s = engine.snapshot();
      if (!s || !s.country) return;
      st.lastWhole = Math.ceil(s.timeLimitMs / 1000);
      progressEl.textContent = 'Flag ' + s.indexNumber + ' of ' + s.rounds;
      flagEl.innerHTML = GZ.ui.flagImg(s.country);
      flagEl.setAttribute('aria-label', 'Flag to identify');
      feedback.dataset.tone = '';
      feedback.textContent = 'Choose a country, or press 1 to 4.';
      optionsEl.innerHTML = s.options.map(function (option, index) {
        return (
          '<button class="flagoption" type="button" data-option="' + index + '">' +
          '<span class="flagoption__key">' + (index + 1) + '</span>' +
          '<span>' + GZ.ui.esc(option.name) + '</span></button>'
        );
      }).join('');
      paintProgress(s);
      var first = optionsEl.querySelector('.flagoption');
      if (first) first.focus({ preventScroll: true });
    }

    function markOptions(selectedIndex, correctIndex) {
      var buttons = Array.prototype.slice.call(optionsEl.querySelectorAll('.flagoption'));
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
      GZ.ui.announce('Flag Master complete. Score ' + total + ' out of 100.');
      scheduler.after(650, submit);
    }

    function scheduleNext(delay) {
      scheduler.after(delay, function () {
        if (st.dead) return;
        var ev = engine.next();
        if (ev.type === 'ignored') return;
        if (ev.type === 'complete') finishRound();
        else renderFlag();
      });
    }

    function answer(optionIndex) {
      if (st.dead || st.paused) return;
      var before = engine.snapshot();
      if (!before || before.status !== 'question') return;
      var ev = engine.answer(optionIndex);
      if (ev.type !== 'answer') return;

      markOptions(optionIndex, ev.correctIndex);
      paintClock(0, before.timeLimitMs);
      paintDots(ev.snapshot);
      updateHud(ev.snapshot);

      if (ev.correct) {
        feedback.dataset.tone = 'good';
        feedback.textContent = 'Right. +' + ev.points + ' points.';
        GZ.audio.play('correct');
        GZ.ui.announce('Correct. Score ' + ev.score + '.');
      } else {
        feedback.dataset.tone = 'bad';
        feedback.textContent = 'That is ' + ev.country + '.';
        GZ.audio.play('wrong');
        GZ.ui.announce('Wrong. That is ' + ev.country + '.');
      }
      scheduleNext(1250);
    }

    function timeUp(ev, before) {
      markOptions(-1, ev.correctIndex);
      paintClock(0, before.timeLimitMs);
      paintDots(ev.snapshot);
      updateHud(ev.snapshot);
      feedback.dataset.tone = 'bad';
      feedback.textContent = 'Time. That is ' + ev.country + '.';
      GZ.audio.play('wrong');
      GZ.ui.announce('Time. That is ' + ev.country + '.');
      scheduleNext(1400);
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
        if (whole <= 4 && whole > 0 && whole !== st.lastWhole) {
          st.lastWhole = whole;
          GZ.audio.play('tick');
        }
        paintClock(ev.remainingMs, before.timeLimitMs);
      }
    }

    function onOptionsClick(event) {
      var button = event.target.closest ? event.target.closest('.flagoption') : null;
      if (button && !button.disabled) answer(Number(button.dataset.option));
    }

    function pause() {
      if (st.dead || st.paused || engine.isOver()) return;
      st.paused = true;
      engine.pause();
      scheduler.pause();
      GZ.audio.play('click');
      var dialog = GZ.ui.modal({
        eyebrow: 'Flag Master',
        title: 'Round paused',
        body: 'The timer is stopped. Resume to carry on from this flag.',
        actions: [
          { label: 'Resume', value: 'resume', variant: 'btn--primary' },
          { label: 'Restart round', value: 'restart' },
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

    /* If the tab or window is hidden, stop the clock until the visitor resumes. */
    function onVisibility() {
      if (document.hidden) pause();
    }

    optionsEl.addEventListener('click', onOptionsClick);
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
      renderFlag();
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
  GZ.stages.flag = { mount: mount };
})();
