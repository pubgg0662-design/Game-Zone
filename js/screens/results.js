/* Results screen: run score, personal best, combined title (only when all four
   games are complete), nickname for guests and next actions. */
(function () {
  'use strict';
  var GZ = window.GZ;
  GZ.screens = GZ.screens || {};

  function nextGameId(currentId, bests) {
    var unplayed = GZ.games.filter(function (game) {
      return game.id !== currentId && !Object.prototype.hasOwnProperty.call(bests, game.id);
    });
    if (unplayed.length) return unplayed[0].id;
    var index = GZ.games.findIndex(function (game) { return game.id === currentId; });
    return GZ.games[(index + 1) % GZ.games.length].id;
  }

  function renderError(root, game, message) {
    root.innerHTML =
      '<div class="shell">' +
      '<section class="result" aria-labelledby="result-title">' +
      '<div class="result__main">' +
      '<p class="kicker">' + (game ? GZ.ui.esc(game.name) : 'Run') + '</p>' +
      '<h1 id="result-title">That run could not be saved</h1>' +
      '<p class="brief__objective">' + GZ.ui.esc(message || 'The score did not pass the checks.') + ' Nothing was added to the board.</p>' +
      '<div class="result__actions">' +
      '<a class="btn btn--primary" href="#/games">Back to games</a>' +
      '<a class="btn btn--ghost" href="#/board">See the board</a>' +
      '</div>' +
      '</div></section></div>';
  }

  function render(root) {
    var result = GZ.app.pendingResult;
    if (!result) return;
    var game = GZ.gameById(result.game);

    if (result.error) {
      renderError(root, game, result.error);
      return;
    }

    var state = GZ.db.getState();
    var summary = GZ.leaderboard.summaryForPlayer(state, result.playerId);
    var ach = GZ.achievements.evaluate(summary.bests);
    var player = result.player || (GZ.playerService.current() ? GZ.playerService.current().player : null);
    var nextId = nextGameId(game.id, summary.bests);
    var nextGame = GZ.gameById(nextId);

    var flag = '';
    if (result.isBest && result.previousBest !== null && result.previousBest !== undefined && result.previousBest > 0) flag = 'New personal best';
    else if (result.isBest) flag = 'First score for this game';
    else if (result.score === result.best && result.improvedTime) flag = 'Matched your best in a faster time';
    else if (result.score === result.best) flag = 'Matched your best';

    var saveWarning = result.persisted === false
      ? '<p class="note note--warn" data-save-warning role="alert">' + GZ.art.icon('info') +
        '<span><strong>' + GZ.ui.platformCopy('Not saved on this laptop.', 'Not saved on this device.') + '</strong> Local storage is blocked or full. This result is kept only until the page closes. Ask the supervisor to export a backup or free storage before closing.</span></p>'
      : '';

    var rewardHtml;
    if (ach.eligible) {
      rewardHtml =
        '<div class="reward" data-reveal="true">' +
        '<p class="reward__label">Achievement unlocked</p>' +
        '<p class="reward__tag">' + GZ.ui.esc(ach.achievement.name) + '</p>' +
        '<p class="reward__message">' + GZ.ui.esc(ach.achievement.message) + '</p>' +
        '<p class="reward__meta"><b>' + ach.total + '</b> / 400 <span>Four game bests</span></p>' +
        '</div>';
    } else {
      rewardHtml =
        '<div class="reward" data-reveal="true" data-locked="true">' +
        '<p class="reward__label">Combined title</p>' +
        '<p class="reward__tag">Locked</p>' +
        '<p class="reward__message">Play all four games to unlock your final title.' +
        (ach.next ? ' ' + ach.pointsToNext + ' points more to reach ' + GZ.ui.esc(ach.next.name) + '.' : '') + '</p>' +
        '<p class="reward__meta"><b>' + ach.total + '</b> / 400 <span>Partial total · ' + ach.gamesPlayed + ' of 4 games</span></p>' +
        '</div>';
    }

    var nicknameBlock;
    if (!player) {
      nicknameBlock = '';
    } else if (player.guest) {
      nicknameBlock =
        '<form class="initials-form" data-nickname-form novalidate>' +
        '<label class="initials-form__label" for="gz-result-nickname">Playing as Guest. Add a nickname for the board</label>' +
        '<p class="initials-form__hint" id="gz-result-hint">' + GZ.ui.platformCopy(
          'One to 12 characters. Saved on this laptop only.',
          'One to 12 characters. Saved on this device only.'
        ) + '</p>' +
        '<div class="initials-form__row">' +
        '<input class="nick-input" id="gz-result-nickname" name="nickname" type="text" maxlength="12" ' +
        'autocomplete="off" spellcheck="false" placeholder="e.g. AKR" aria-describedby="gz-result-hint" aria-label="Your nickname, one to twelve characters">' +
        '<button class="btn btn--primary" type="submit">Save nickname</button>' +
        '</div>' +
        '<p class="initials-form__error" data-error role="alert" hidden></p>' +
        '</form>';
    } else {
      nicknameBlock = '<p class="result__player">' + GZ.art.icon('users') + 'Playing as <b>' + GZ.ui.esc(player.nickname) + '</b></p>';
    }

    root.innerHTML =
      '<div class="shell">' +
      '<section class="result" data-game="' + game.id + '" aria-labelledby="result-title">' +
      '<div class="result__main">' +
      '<p class="result__game">' +
      '<span class="chip chip--soft"><i class="chip__dot"></i>' + GZ.ui.esc(game.name) + '</span>' +
      '<span>Round over</span><span class="tag">v2.0</span>' +
      '</p>' +
      '<h1 class="sr-only" id="result-title">' + GZ.ui.esc(game.name) + ' result</h1>' +
      '<p class="result__score"><span class="sr-only">Your score: </span><span>' + result.score + '</span>' +
      '<small aria-hidden="true">/100</small><span class="sr-only"> out of 100</span></p>' +
      '<div class="result__flagline">' +
      (flag ? '<span class="result__newbest">' + GZ.art.icon('spark') + GZ.ui.esc(flag) + '</span>' : '') +
      '<span class="result__best">Best <b>' + result.best + '</b> / 100</span>' +
      (result.previousBest !== null && result.previousBest !== undefined && result.previousBest > 0
        ? '<span class="dim">Previous best ' + result.previousBest + '</span>' : '') +
      '</div>' +
      saveWarning +
      nicknameBlock +
      '<div class="result__actions">' +
      '<button class="btn btn--primary" type="button" data-again>Play again</button>' +
      (ach.eligible
        ? '<a class="btn" href="#/games">All games</a>'
        : '<a class="btn" href="#/how/' + nextId + '">Next: ' + GZ.ui.esc(nextGame.name) + '</a>') +
      '<a class="btn btn--ghost" href="#/welcome">Home</a>' +
      '</div>' +
      '</div>' +
      '<aside class="result__side">' +
      rewardHtml +
      GZ.ui.tourneyCard() +
      (result.persisted === false
        ? ''
        : '<p class="note">' + GZ.art.icon('info') + '<span><strong>Local scores.</strong> Rules v' + GZ.ui.esc(GZ.config.RULES_VERSION) + '. ' +
          GZ.ui.platformCopy(
            'Records stay on this laptop and can be edited by anyone with device access.',
            'Records stay on this device and can be edited by anyone with device access.'
          ) + '</span></p>') +
      '</aside>' +
      '</section></div>';

    var again = root.querySelector('[data-again]');
    again.addEventListener('click', function () {
      GZ.audio.play('click');
      location.hash = '#/play/' + game.id;
    });
    again.focus({ preventScroll: true });

    var form = root.querySelector('[data-nickname-form]');
    if (form && player) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var input = form.querySelector('input');
        var error = form.querySelector('[data-error]');
        var cleaned = GZ.util.cleanNickname(input.value);
        if (!cleaned.ok) {
          error.hidden = false;
          error.textContent = cleaned.error;
          input.focus();
          return;
        }
        var updated = GZ.playerService.updateNickname(player.id, cleaned.value);
        if (!updated.ok) {
          error.hidden = false;
          error.textContent = updated.error || 'The nickname could not be saved.';
          input.focus();
          return;
        }
        result.player = updated.value;
        GZ.audio.play('correct');
        GZ.ui.announce('Playing as ' + updated.value.nickname + '.');
        GZ.app.render();
      });
    }
  }

  GZ.screens.results = { render: render };
})();
