/* GAMEZONE app: boot, hash router, visitor lifecycle and shared chrome. */
(function () {
  'use strict';
  var GZ = window.GZ;
  var view = document.getElementById('view');
  var current = null;
  var pendingResult = null;
  var SCREENS = {
    welcome: 'welcome',
    games: 'select',
    how: 'instructions',
    results: 'results',
    board: 'leaderboard'
  };

  GZ.storeBoot();

  function parseRoute() {
    var hash = location.hash || '#/welcome';
    var path = hash.replace(/^#/, '');
    var parts = path.split('/').filter(Boolean);
    if (!parts.length) return { name: 'welcome' };
    var name = parts[0];
    if (name === 'welcome' || name === 'games' || name === 'board' || name === 'results') {
      return { name: name };
    }
    if (name === 'how' || name === 'play') {
      return { name: name, gameId: parts[1] };
    }
    return { name: 'missing' };
  }

  function go(hash, replace) {
    if (replace) {
      if (location.hash === hash) render();
      else location.replace(hash);
      return;
    }
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function closeDialogs() {
    document.querySelectorAll('#dialog-root dialog').forEach(function (dialog) {
      dialog.remove();
    });
  }

  function syncSound() {
    var on = GZ.store.sound;
    var iconHtml = GZ.art.icon(on ? 'volume' : 'volumeOff');
    document.querySelectorAll('[data-sound-icon]').forEach(function (el) {
      el.innerHTML = iconHtml;
    });
    document.querySelectorAll('[data-sound-label]').forEach(function (el) {
      el.textContent = on ? 'Sound on' : 'Sound off';
    });
    document.querySelectorAll('[data-sound-toggle]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', on ? 'Sound on. Mute sound.' : 'Sound off. Turn sound on.');
      button.setAttribute('title', on ? 'Sound on' : 'Sound off');
    });
  }

  function syncChrome() {
    var visit = GZ.playerService.current();
    var summary = visit ? GZ.leaderboard.summaryForPlayer(GZ.db.getState(), visit.player.id) : null;
    var ach = GZ.achievements.evaluate(summary ? summary.bests : {});
    document.querySelectorAll('[data-total]').forEach(function (el) {
      el.textContent = String(ach.total);
    });
    document.querySelectorAll('[data-tag]').forEach(function (el) {
      if (!visit) el.textContent = 'No visitor';
      else if (!ach.eligible) el.textContent = ach.gamesPlayed + ' of 4 games';
      else el.textContent = ach.achievement.name;
    });
    document.querySelectorAll('[data-total-label]').forEach(function (el) {
      el.textContent = visit && !ach.eligible ? 'Partial total' : 'Best total';
    });
    document.querySelectorAll('[data-visitor-name]').forEach(function (el) {
      el.textContent = visit ? visit.player.nickname : 'No visitor';
    });
    document.querySelectorAll('[data-visitor-chip]').forEach(function (el) {
      el.setAttribute('title', visit ? 'Playing as ' + visit.player.nickname + '. Change visitor.' : 'Enter a nickname or play as guest.');
      el.setAttribute('aria-label', visit ? 'Playing as ' + visit.player.nickname + '. Change visitor.' : 'No visitor yet. Enter a nickname or play as guest.');
    });
    syncSound();
  }

  /* A visitor must exist before a game starts. Guest play is always allowed. */
  function ensureVisitor() {
    var visit = GZ.playerService.current();
    if (visit) return visit;
    var started = GZ.playerService.startGuest();
    return started.ok ? { player: started.value.player, session: started.value.session } : null;
  }

  function finishRun(gameId, outcome) {
    var visit = ensureVisitor();
    if (!visit) {
      pendingResult = { game: gameId, error: 'No active visitor. Start a visit from the welcome screen.' };
      go('#/results');
      return;
    }
    var completedWall = Date.now();
    var durationMs = Math.max(0, Math.round((outcome && outcome.durationMs) || 0));
    var submission = GZ.scoringService.submitRun({
      runId: GZ.util.uid('run'),
      playerId: visit.player.id,
      sessionId: visit.session.id,
      gameId: gameId,
      finalScore: outcome.score,
      maximumScore: 100,
      durationMs: durationMs,
      startedAt: new Date(completedWall - durationMs).toISOString(),
      completedAt: new Date(completedWall).toISOString(),
      metrics: outcome.metrics || {},
      rulesVersion: outcome.rulesVersion || GZ.config.RULES_VERSION,
      status: 'completed'
    });

    if (!submission.ok) {
      pendingResult = { game: gameId, error: submission.error };
    } else {
      var value = submission.value;
      var summary = GZ.leaderboard.summaryForPlayer(GZ.db.getState(), value.playerId);
      var nowVisit = GZ.playerService.current();
      var persisted = submission.persisted !== false && GZ.db.storageAvailable !== false;
      pendingResult = {
        game: gameId,
        score: value.run.finalScore,
        isBest: value.isPersonalBest,
        improvedTime: value.improvedTime === true,
        previousBest: value.previousBest,
        best: value.best.bestScore,
        run: value.run,
        playerId: value.playerId,
        player: nowVisit ? nowVisit.player : null,
        summary: summary,
        achievement: GZ.achievements.evaluate(summary.bests),
        persisted: persisted
      };
    }
    go('#/results');
  }

  /* One context per mounted stage. finish() can succeed only once, and never
     after the stage is disposed, so stale timers or double calls cannot save
     a second run or change a later visitor's results. */
  function makeContext(gameId) {
    var ctx = { disposed: false, finished: false };
    ctx.finish = function (outcome) {
      if (ctx.disposed || ctx.finished) return;
      ctx.finished = true;
      finishRun(gameId, outcome);
    };
    ctx.exit = function () {
      go('#/games');
    };
    ctx.home = function () {
      go('#/welcome');
    };
    ctx.reload = function () {
      render();
    };
    ctx.dispose = function () {
      ctx.disposed = true;
    };
    return ctx;
  }

  function title(route) {
    var game = route.gameId ? GZ.gameById(route.gameId) : null;
    if (route.name === 'welcome') return 'GAMEZONE — Offline Arcade';
    if (route.name === 'games') return 'Choose a game — GAMEZONE';
    if (route.name === 'how' && game) return game.name + ' instructions — GAMEZONE';
    if (route.name === 'play' && game) return game.name + ' — GAMEZONE';
    if (route.name === 'results' && pendingResult) {
      var resultGame = GZ.gameById(pendingResult.game);
      return 'Result: ' + (resultGame ? resultGame.name : 'run') + ' — GAMEZONE';
    }
    if (route.name === 'board') return 'High scores — GAMEZONE';
    return 'GAMEZONE — Offline Arcade';
  }

  function render() {
    var route = parseRoute();
    var game = route.gameId ? GZ.gameById(route.gameId) : null;

    if (route.name === 'missing') return go('#/welcome', true);
    if ((route.name === 'how' || route.name === 'play') && !game) return go('#/games', true);
    if (route.name === 'results' && !pendingResult) return go('#/games', true);
    if (route.name === 'play' && game && !GZ.stages[game.id]) {
      return go('#/how/' + game.id, true);
    }

    closeDialogs();
    if (current && typeof current.dispose === 'function') {
      try {
        current.dispose();
      } catch (disposeError) {
        console.error('GAMEZONE: screen dispose failed', disposeError);
      }
    }
    if (current && typeof current.destroy === 'function') {
      try {
        current.destroy();
      } catch (error) {
        console.error('GAMEZONE: screen cleanup failed', error);
      }
    }
    current = null;
    view.innerHTML = '';

    var isPlay = route.name === 'play';
    document.body.dataset.view = isPlay ? 'play' : 'site';
    document.body.dataset.game = game ? game.id : '';
    document.title = title(route);

    if (isPlay) {
      ensureVisitor();
      current = GZ.stages[game.id].mount(view, makeContext(game.id));
    } else {
      var screen = GZ.screens[SCREENS[route.name]];
      if (!screen) return go('#/welcome', true);
      if (route.name === 'results' && current && typeof current.destroy === 'function') current.destroy();
      current = screen.render(view, {
        game: game,
        gameId: game ? game.id : null,
        navigate: go,
        reload: render
      }) || null;
      view.focus({ preventScroll: true });
    }

    window.scrollTo(0, 0);
    syncChrome();
  }

  function handleAndroidBack() {
    var dialog = document.querySelector('#dialog-root dialog[open]');
    if (dialog) {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      return 'handled';
    }

    var route = parseRoute();
    if (route.name === 'play') {
      document.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true
      }));
      if (!document.querySelector('#dialog-root dialog[open]')) go('#/games');
      return 'handled';
    }
    if (route.name === 'how') {
      go('#/games');
      return 'handled';
    }
    if (route.name === 'games' || route.name === 'board') {
      go('#/welcome');
      return 'handled';
    }
    if (route.name === 'results') {
      go('#/games');
      return 'handled';
    }
    return 'exit';
  }

  function toggleSound() {
    var next = !GZ.store.sound;
    GZ.store.setSound(next);
    GZ.audio.setEnabled(next);
    if (next) GZ.audio.play('click');
    syncSound();
    GZ.ui.announce(next ? 'Sound on.' : 'Sound off.');
  }

  function openPlayerDialog() {
    GZ.audio.play('click');
    GZ.ui.playerDialog().then(function (choice) {
      if (!choice) return;
      var result;
      if (choice.action === 'start') result = GZ.playerService.startVisit({ nickname: choice.nickname });
      else if (choice.action === 'guest') result = GZ.playerService.startGuest();
      else if (choice.action === 'select') result = GZ.playerService.selectPlayer(choice.playerId);
      if (!result) return;
      if (!result.ok) {
        GZ.ui.announce(result.error || 'The visit could not start.');
        return;
      }
      pendingResult = null;
      GZ.ui.announce('Playing as ' + result.value.player.nickname + '.');
      if (location.hash === '#/welcome' || location.hash === '' || location.hash === '#/') render();
      else go('#/welcome');
    });
  }

  function startNewVisitor() {
    var visit = GZ.playerService.current();
    GZ.ui.modal({
      eyebrow: 'Visitor',
      title: 'Start a new visitor?',
      body: visit
        ? 'This ends ' + visit.player.nickname + '\'s visit and clears the active game. Scores on the leaderboard stay.'
        : 'There is no active visitor. Enter a nickname or play as guest on the welcome screen.',
      actions: [
        { label: 'Keep this visit', value: 'cancel', variant: 'btn--primary' },
        { label: 'New visitor', value: 'confirm', variant: 'btn--ink' }
      ]
    }).result.then(function (action) {
      if (action !== 'confirm') return;
      GZ.playerService.endVisit();
      pendingResult = null;
      GZ.audio.play('click');
      GZ.ui.announce('New visitor ready. Enter a nickname or play as guest.');
      go('#/welcome');
    });
  }

  document.addEventListener('click', function (event) {
    var target = event.target.closest ? event.target.closest('[data-sound-toggle],[data-open-player],[data-new-visitor]') : null;
    if (!target) return;
    if (target.hasAttribute('data-sound-toggle')) {
      event.preventDefault();
      toggleSound();
      return;
    }
    if (target.hasAttribute('data-open-player')) {
      event.preventDefault();
      openPlayerDialog();
      return;
    }
    if (target.hasAttribute('data-new-visitor')) {
      event.preventDefault();
      GZ.audio.play('click');
      startNewVisitor();
    }
  });

  window.addEventListener('hashchange', render);

  GZ.app = {
    render: render,
    go: go,
    openPlayerDialog: openPlayerDialog,
    startNewVisitor: startNewVisitor,
    ensureVisitor: ensureVisitor,
    handleAndroidBack: handleAndroidBack,
    syncChrome: syncChrome,
    get pendingResult() {
      return pendingResult;
    },
    set pendingResult(value) {
      pendingResult = value;
    }
  };

  GZ.audio.setEnabled(GZ.store.sound);
  render();
  if (GZ.syncService && typeof GZ.syncService.start === 'function') GZ.syncService.start();
})();
