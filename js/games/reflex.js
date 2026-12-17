/* Reflex Rush stage: draws the Reflex engine state machine and forwards input.
   Reaction times are measured by the engine with performance.now(). */
(function () {
  'use strict';
  var GZ = window.GZ;
  var cfg = GZ.engines.reflexConfig;
  var S = GZ.engines.REFLEX_STATES;

  function mount(root, ctx) {
    var engine = GZ.engines.reflexEngine.create(cfg);
    var st = {
      attempt: 0,
      paused: false,
      dead: false,
      startedWall: 0,
      readyTimer: null,
      signalTimer: null,
      nextTimer: null,
      finishTimer: null
    };

    var hud = [
      { key: 'score', label: 'Score', value: '0', className: 'hud__value--game' },
      { key: 'attempts', label: 'Attempts', value: '0 / ' + cfg.attempts },
      { key: 'best', label: 'Best time', value: '—', low: true }
    ];

    root.innerHTML =
      '<div class="stage game-reflex" data-game="reflex">' +
      GZ.ui.stageBar({ game: 'reflex', hud: hud }) +
      '<div class="stage-body reflex">' +
      '<button class="reflex__arena" type="button" data-state="ready" aria-label="Reflex panel">' +
      '<span class="reflex__inner">' +
      '<span class="reflex__eyebrow" data-eyebrow>Reflex Rush</span>' +
      '<span class="reflex__headline" data-headline>Tap when you are ready</span>' +
      '<span class="reflex__hint" data-hint>Five attempts. The panel turns yellow after a random wait.</span>' +
      '<span class="reflex__target" data-target aria-hidden="true"></span>' +
      '</span></button>' +
      '<div class="reflex__log" data-log aria-label="Attempt results"></div>' +
      '</div></div>';

    var view = root.querySelector('.stage');
    var arena = view.querySelector('.reflex__arena');
    var log = view.querySelector('.reflex__log');

    log.innerHTML = Array.from({ length: cfg.attempts }, function (_, i) {
      return (
        '<div class="attempt" data-slot="' + i + '">' +
        '<span class="attempt__label">Attempt ' + (i + 1) + '</span>' +
        '<span class="attempt__value">—</span>' +
        '</div>'
      );
    }).join('');

    function targetHtml(size) {
      return (
        '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" ' +
        'stroke-width="3" aria-hidden="true" focusable="false">' +
        '<circle cx="32" cy="32" r="24" stroke-dasharray="4 7" opacity=".55"/>' +
        '<circle cx="32" cy="32" r="12"/>' +
        '<circle cx="32" cy="32" r="3.4" fill="currentColor" stroke="none"/></svg>'
      );
    }

    function clearTimers() {
      window.clearTimeout(st.readyTimer);
      window.clearTimeout(st.signalTimer);
      window.clearTimeout(st.nextTimer);
      window.clearTimeout(st.finishTimer);
      st.readyTimer = null;
      st.signalTimer = null;
      st.nextTimer = null;
      st.finishTimer = null;
    }

    function fillArena(state, html) {
      arena.dataset.state = state;
      arena.querySelector('.reflex__inner').innerHTML = html;
    }

    function renderReady() {
      fillArena('ready',
        '<span class="reflex__eyebrow">Reflex Rush</span>' +
        '<span class="reflex__headline">Tap when you are ready</span>' +
        '<span class="reflex__hint">Five attempts. The panel turns yellow after a random wait of 1.2 to 3 seconds.</span>' +
        '<span class="reflex__target" aria-hidden="true">' + targetHtml(58) + '</span>');
      arena.setAttribute('aria-label', 'Start Reflex Rush. Five attempts.');
    }

    function renderWait(attemptNo) {
      fillArena('wait',
        '<span class="reflex__eyebrow">Attempt ' + attemptNo + ' of ' + cfg.attempts + '</span>' +
        '<span class="reflex__headline">Wait for it</span>' +
        '<span class="reflex__hint">Do not tap yet. The panel will turn yellow.</span>' +
        '<span class="reflex__target" aria-hidden="true">' + targetHtml(58) + '</span>');
      arena.setAttribute('aria-label', 'Attempt ' + attemptNo + ' of ' + cfg.attempts + '. Wait. Do not tap yet.');
    }

    function renderSignal(attemptNo) {
      fillArena('signal',
        '<span class="reflex__eyebrow">Attempt ' + attemptNo + ' of ' + cfg.attempts + '</span>' +
        '<span class="reflex__headline">Tap now</span>' +
        '<span class="reflex__hint">As fast as you can.</span>' +
        '<span class="reflex__target" aria-hidden="true">' + targetHtml(46) + '</span>');
      arena.setAttribute('aria-label', 'Signal. Tap now.');
    }

    function renderEarly(attempt) {
      var over = attempt.attemptNumber >= cfg.attempts;
      fillArena('early',
        '<span class="reflex__eyebrow">Attempt ' + attempt.attemptNumber + ' of ' + cfg.attempts + ' · too early</span>' +
        '<span class="reflex__headline">Too early</span>' +
        '<span class="reflex__hint">' + (over
          ? 'That was the last attempt. Your score is on its way.'
          : 'Wait for the yellow panel. Next attempt is coming up.') + '</span>');
      arena.setAttribute('aria-label', 'Too early. ' + (over ? 'Last attempt done.' : 'Next attempt is coming up.'));
    }

    function renderResult(attempt) {
      var over = attempt.attemptNumber >= cfg.attempts;
      fillArena('result',
        '<span class="reflex__eyebrow">Attempt ' + attempt.attemptNumber + ' of ' + cfg.attempts + ' · ' + attempt.points + ' points</span>' +
        '<span class="reflex__big">' + attempt.ms + '<small> ms</small></span>' +
        '<span class="reflex__hint">' + (over
          ? 'All five attempts are done. Your score is on its way.'
          : cfg.targetMs + ' ms or faster earns the full ' + cfg.pointsPerAttempt + ' points. Next attempt is coming up.') + '</span>');
      arena.setAttribute('aria-label', attempt.ms + ' milliseconds. ' + attempt.points + ' points.');
    }

    function updateHud() {
      var breakdown = engine.scoreBreakdown();
      GZ.ui.setHud(view, 'score', String(breakdown.total));
      GZ.ui.setHud(view, 'attempts', engine.snapshot().attemptsUsed + ' / ' + cfg.attempts);
      GZ.ui.setHud(view, 'best', breakdown.bestMs === null || breakdown.bestMs === undefined ? '—' : breakdown.bestMs + ' ms');
    }

    function updateLog() {
      var s = engine.snapshot();
      s.attempts.forEach(function (result, index) {
        var slot = log.querySelector('[data-slot="' + index + '"]');
        if (!slot) return;
        var value = slot.querySelector('.attempt__value');
        slot.dataset.state = result.falseStart ? 'early' : 'hit';
        value.innerHTML = result.falseStart ? 'early' : result.ms + '<small> ms</small>';
      });
      var activeSlot = null;
      if (s.state === S.PREPARING || s.state === S.WAITING || s.state === S.SIGNAL_ACTIVE) activeSlot = s.attemptsUsed;
      Array.prototype.slice.call(log.querySelectorAll('.attempt')).forEach(function (slot, index) {
        if (index === activeSlot) slot.dataset.current = 'true';
        else delete slot.dataset.current;
      });
    }

    function render() {
      var s = engine.snapshot();
      if (s.state === S.IDLE) renderReady();
      else if (s.state === S.PREPARING || s.state === S.WAITING) renderWait(s.attemptNumber);
      else if (s.state === S.SIGNAL_ACTIVE) renderSignal(s.attemptNumber);
      else if (s.state === S.TOO_EARLY) renderEarly(s.attempts[s.attempts.length - 1]);
      else if (s.state === S.ATTEMPT_COMPLETE) renderResult(s.attempts[s.attempts.length - 1]);
      else if (s.state === S.RESULTS) renderResult(s.attempts[s.attempts.length - 1]);
      updateHud();
      updateLog();
    }

    /* Browser timers can fire a fraction of a millisecond early. The engine
       only switches to the signal at or after dueAt, so re-check if needed. */
    function armSignal(dueAt, extra) {
      var wait = Math.max(0, dueAt - GZ.timing.now()) + (extra || 0);
      st.signalTimer = window.setTimeout(function () {
        if (st.dead || st.paused) return;
        var ev = engine.sync();
        var state = engine.getState();
        if (state === S.SIGNAL_ACTIVE) {
          if (ev.type === 'signal') {
            GZ.audio.play('signal');
            GZ.ui.announce('Signal. Tap now.');
          }
          render();
          return;
        }
        if (state === S.PREPARING || state === S.WAITING) armSignal(dueAt, 4);
      }, wait);
    }

    function scheduleFromArm(arm) {
      clearTimers();
      if (!st.startedWall) st.startedWall = Date.now();
      var now = GZ.timing.now();
      st.readyTimer = window.setTimeout(function () {
        if (st.dead || st.paused) return;
        engine.sync();
        render();
      }, Math.max(0, arm.readyAt - now));
      armSignal(arm.dueAt);
    }

    function submit() {
      if (st.dead) return;
      var metrics = engine.metrics();
      var durationMs = st.startedWall ? Math.max(0, Date.now() - st.startedWall) : 0;
      ctx.finish({
        score: metrics.score,
        durationMs: durationMs,
        metrics: metrics,
        rulesVersion: cfg.rulesVersion
      });
    }

    function afterAttempt(roundOver, delay) {
      window.clearTimeout(st.nextTimer);
      st.nextTimer = window.setTimeout(function () {
        if (st.dead || st.paused) return;
        if (roundOver) {
          var fin = engine.finish();
          if (fin.type !== 'results') return;
          render();
          GZ.ui.announce('Reflex Rush complete. Score ' + fin.score + ' out of 100.');
          GZ.audio.play('win');
          st.finishTimer = window.setTimeout(submit, 700);
        } else {
          startAttempt();
        }
      }, delay);
    }

    function startAttempt() {
      if (st.dead || st.paused) return;
      var arm = engine.arm();
      if (arm.type !== 'preparing') return;
      render();
      scheduleFromArm(arm);
      arena.focus({ preventScroll: true });
    }

    function handlePress() {
      if (st.dead || st.paused) return;
      GZ.audio.unlock();
      var state = engine.getState();

      if (state === S.IDLE) {
        GZ.audio.play('start');
        startAttempt();
        return;
      }
      if (state === S.TOO_EARLY || state === S.ATTEMPT_COMPLETE) {
        window.clearTimeout(st.nextTimer);
        var used = engine.snapshot().attemptsUsed;
        if (used >= cfg.attempts) {
          var fin = engine.finish();
          if (fin.type === 'results') {
            render();
            GZ.ui.announce('Reflex Rush complete. Score ' + fin.score + ' out of 100.');
            GZ.audio.play('win');
            st.finishTimer = window.setTimeout(submit, 700);
          }
        } else {
          GZ.audio.play('click');
          startAttempt();
        }
        return;
      }

      var ev = engine.press();
      if (ev.type === 'too-early') {
        GZ.audio.play('early');
        render();
        GZ.ui.announce('Too early.');
        afterAttempt(ev.roundOver, 1150);
        return;
      }
      if (ev.type === 'reaction') {
        GZ.audio.play(ev.points >= 12 ? 'correct' : 'click');
        render();
        GZ.ui.announce(ev.ms + ' milliseconds. ' + ev.points + ' points.');
        afterAttempt(ev.roundOver, 1050);
      }
    }

    arena.addEventListener('click', handlePress);

    function pause() {
      if (st.dead || st.paused || engine.isOver()) return;
      st.paused = true;
      engine.pause();
      clearTimers();
      GZ.audio.play('click');
      var dialog = GZ.ui.modal({
        eyebrow: 'Reflex Rush',
        title: 'Run paused',
        body: 'The timer is stopped. An attempt in progress is not counted. Resume to get a fresh wait before the next signal.',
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
        var res = engine.resume();
        if (res.type === 'preparing') {
          render();
          scheduleFromArm(res);
        } else if (res.type === 'results') {
          render();
          GZ.ui.announce('Reflex Rush complete. Score ' + res.score + ' out of 100.');
          GZ.audio.play('win');
          st.finishTimer = window.setTimeout(submit, 700);
        } else {
          render();
        }
        arena.focus({ preventScroll: true });
      });
    }

    function onKey(event) {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        pause();
      }
    }

    /* Hidden tab: pause and cancel any unfinished attempt; resume gives a fresh wait. */
    function onVisibility() {
      if (document.hidden) pause();
    }

    view.querySelector('[data-action="pause"]').addEventListener('click', pause);
    view.querySelector('[data-action="restart"]').addEventListener('click', function () {
      GZ.audio.play('click');
      ctx.reload();
    });
    view.querySelector('[data-action="home"]').addEventListener('click', function () {
      ctx.home();
    });
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);

    render();
    arena.focus({ preventScroll: true });

    return {
      destroy: function () {
        st.dead = true;
        clearTimers();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }

  GZ.stages = GZ.stages || {};
  GZ.stages.reflex = { mount: mount };
})();
