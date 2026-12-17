/* Memory Match stage: draws the state of the Memory engine and forwards clicks.
   Rules: docs/GAME-ENGINE-AND-DATA-REPORT.md and design-system. */
(function () {
  'use strict';
  var GZ = window.GZ;
  var cfg = GZ.engines.memoryConfig;

  function mount(root, ctx) {
    var engine = GZ.engines.memoryEngine.create(cfg);
    var scheduler = GZ.timing.createScheduler();
    var st = { paused: false, dead: false, tickTimer: null, cards: [], advanceTimer: null };

    var initial = engine.start();

    root.innerHTML =
      '<div class="stage game-memory" data-game="memory">' +
      GZ.ui.stageBar({
        game: 'memory',
        hud: [
          { key: 'score', label: 'Score', value: '0', className: 'hud__value--game' },
          { key: 'level', label: 'Level', value: '1 / ' + initial.levelCount },
          { key: 'pairs', label: 'Pairs', value: '0 / ' + initial.totalPairs },
          { key: 'moves', label: 'Moves', value: '0' },
          { key: 'time', label: 'Time left', value: GZ.ui.fmtTime(initial.levelTimeLimitMs / 1000) }
        ]
      }) +
      '<div class="stage-body memory">' +
      '<div class="memory__board" role="group" aria-label="Memory board"></div>' +
      '<p class="memory__foot"><span data-foot-left>Find all pairs to clear the board</span>' +
      '<span>A wrong pair costs 2 points</span></p>' +
      '</div></div>';

    var view = root.querySelector('.stage');
    var board = view.querySelector('.memory__board');
    var footLeft = view.querySelector('[data-foot-left]');

    function paint() {
      var s = engine.snapshot();
      if (!s) return;
      GZ.ui.setHud(view, 'score', String(s.score));
      GZ.ui.setHud(view, 'level', s.levelNumber + ' / ' + s.levelCount);
      GZ.ui.setHud(view, 'pairs', s.matched + ' / ' + s.totalPairs);
      GZ.ui.setHud(view, 'moves', String(s.moves));
      GZ.ui.setHud(view, 'time', GZ.ui.fmtTime(Math.ceil(s.remainingMs / 1000)));
      var timeEl = view.querySelector('[data-hud="time"]');
      if (timeEl) timeEl.dataset.low = s.remainingMs <= 5000 ? 'true' : 'false';
      footLeft.textContent = s.locked
        ? 'Wrong pair. Cards turn back.'
        : 'Level ' + s.levelNumber + ': ' + s.pairs + ' pairs, ' + s.levelTimeLimitMs / 1000 + ' seconds';

      st.cards.forEach(function (el, index) {
        var card = s.cards[index];
        el.dataset.flipped = card.flipped ? 'true' : 'false';
        el.dataset.matched = card.matched ? 'true' : 'false';
        if (s.locked && (s.first === index || s.second === index)) el.dataset.miss = 'true';
        else delete el.dataset.miss;
        el.disabled = card.matched;
        el.setAttribute('aria-label', card.matched
          ? 'Card ' + (index + 1) + ', matched ' + card.symbol
          : card.flipped
            ? 'Card ' + (index + 1) + ', ' + card.symbol
            : 'Card ' + (index + 1) + ', face down');
      });
    }

    function renderBoard() {
      var s = engine.snapshot();
      board.setAttribute('aria-label', 'Memory board: ' + s.cards.length + ' cards, ' + s.pairs + ' pairs');
      board.innerHTML = s.cards.map(function (card, index) {
        return (
          '<button class="mcard" type="button" data-index="' + index + '" data-flipped="false" data-matched="false" ' +
          'aria-label="Card ' + (index + 1) + ', face down">' +
          '<span class="mcard__inner">' +
          '<span class="mcard__face mcard__face--back"><span class="mcard__mono">GZ</span></span>' +
          '<span class="mcard__face mcard__face--front">' + GZ.art.glyph(card.symbol) +
          '<span class="mcard__badge">' + GZ.art.icon('check') + '</span></span>' +
          '</span></button>'
        );
      }).join('');
      st.cards = Array.prototype.slice.call(board.querySelectorAll('.mcard'));
      paint();
    }

    function submit() {
      if (st.dead) return;
      var metrics = engine.metrics();
      var score = engine.score();
      ctx.finish({
        score: score.total,
        durationMs: metrics.elapsedMs,
        metrics: metrics,
        rulesVersion: cfg.rulesVersion
      });
    }

    function endRound(kind) {
      if (st.dead || st.advanceTimer) return;
      window.clearInterval(st.tickTimer);
      st.tickTimer = null;
      if (kind === 'complete') GZ.audio.play('win');
      else GZ.audio.play('wrong');
      var total = engine.score().total;
      GZ.ui.announce((kind === 'complete' ? 'All three levels cleared.' : 'Time is up for this level.') +
        ' Your score is ' + total + ' out of 100.');
      st.advanceTimer = scheduler.after(1000, submit);
    }

    function onBoardClick(event) {
      if (st.dead || st.paused) return;
      var el = event.target.closest ? event.target.closest('.mcard') : null;
      if (!el) return;
      var ev = engine.flip(Number(el.dataset.index));
      if (ev.type === 'ignored') return;

      if (ev.type === 'flip') {
        GZ.audio.play('flip');
        paint();
        return;
      }
      if (ev.type === 'match') {
        GZ.audio.play('match');
        paint();
        var s = engine.snapshot();
        GZ.ui.announce('Pair found. ' + s.matched + ' of ' + s.totalPairs + ' pairs.');
        if (ev.levelStatus === 'level-complete') {
          GZ.ui.announce('Level ' + s.levelNumber + ' cleared. Next level: ' + cfg.levels[s.levelIndex + 1].pairs + ' pairs.');
          scheduler.after(cfg.matchDelayMs + 550, function () {
            if (st.dead) return;
            var next = engine.nextLevel();
            if (next.type !== 'level') return;
            GZ.audio.play('start');
            renderBoard();
            GZ.ui.announce('Level ' + next.snapshot.levelNumber + '. ' + next.snapshot.pairs + ' pairs.');
          });
        } else if (ev.levelStatus === 'complete') {
          endRound('complete');
        }
        return;
      }
      if (ev.type === 'mismatch') {
        GZ.audio.play('miss');
        paint();
        GZ.ui.announce('No pair. Cards turn back.');
        scheduler.after(cfg.mismatchDelayMs, function () {
          if (st.dead) return;
          engine.resolveMismatch();
          paint();
        });
      }
    }

    function onTick() {
      if (st.dead || st.paused) return;
      var ev = engine.tick();
      if (ev.type === 'timeout') {
        paint();
        endRound('timeout');
        return;
      }
      if (ev.type === 'tick') paint();
    }

    function startTicking() {
      window.clearInterval(st.tickTimer);
      st.tickTimer = window.setInterval(onTick, 100);
    }

    function pause() {
      if (st.dead || st.paused || engine.isOver()) return;
      st.paused = true;
      engine.pause();
      scheduler.pause();
      GZ.audio.play('click');
      var dialog = GZ.ui.modal({
        eyebrow: 'Memory Match',
        title: 'Round paused',
        body: 'The clock is stopped. Resume when the next visitor is ready.',
        actions: [
          { label: 'Resume', value: 'resume', variant: 'btn--primary' },
          { label: 'Restart round', value: 'restart' },
          { label: 'Back to games', value: 'quit' }
        ]
      });
      dialog.result.then(function (action) {
        if (st.dead) return;
        if (action === 'restart') {
          ctx.reload();
          return;
        }
        if (action === 'quit') {
          ctx.exit();
          return;
        }
        st.paused = false;
        engine.resume();
        scheduler.resume();
        paint();
      });
    }

    function onKey(event) {
      if (event.repeat) return;
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        pause();
      }
    }

    /* If the tab or window is hidden, stop the clock until the visitor resumes. */
    function onVisibility() {
      if (document.hidden) pause();
    }

    board.addEventListener('click', onBoardClick);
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

    renderBoard();
    startTicking();
    if (st.cards[0]) st.cards[0].focus({ preventScroll: true });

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
  GZ.stages.memory = { mount: mount };
})();
