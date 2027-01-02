/* Welcome screen: the cabinet marquee, plus the visitor bar. */
(function () {
  'use strict';
  var GZ = window.GZ;
  GZ.screens = GZ.screens || {};

  function render(root) {
    var summary = GZ.store.summary();
    var bests = summary ? summary.bests : {};
    var ach = GZ.achievements.evaluate(bests);
    var notices = GZ.store.notices;

    var rows = GZ.games
      .map(function (game) {
        var has = Object.prototype.hasOwnProperty.call(bests, game.id);
        return (
          '<li data-game="' + game.id + '">' +
          '<i style="--dot:' + 'var(--game)' + '"></i>' +
          '<span>' + GZ.ui.esc(game.name) + '</span>' +
          '<b>' + (has ? bests[game.id] : '—') + '</b>' +
          '</li>'
        );
      })
      .join('');

    var rail = GZ.games
      .map(function (game) {
        return (
          '<a class="rail-card" data-game="' + game.id + '" href="#/how/' + game.id + '">' +
          '<span class="rail-card__bar" aria-hidden="true"></span>' +
          '<span class="rail-card__name">' + GZ.ui.esc(game.name) + '</span>' +
          '<span class="rail-card__go" aria-hidden="true">' + GZ.art.icon('arrowRight') + '</span>' +
          '</a>'
        );
      })
      .join('');

    var cabinetLabel;
    var cabinetTag;
    if (!summary) {
      cabinetLabel = 'Nobody here yet';
      cabinetTag = 'Play as guest or add a nickname';
    } else if (ach.eligible) {
      cabinetLabel = 'Your best total — 4 of 4 games';
      cabinetTag = ach.achievement.name;
    } else {
      cabinetLabel = 'Your partial total — ' + ach.gamesPlayed + ' of 4 games';
      cabinetTag = 'Play all four games for a title';
    }

    var playerLine;
    if (summary) {
      playerLine = ach.eligible
        ? ach.gamesPlayed + ' of 4 games · ' + ach.total + ' pts'
        : ach.gamesPlayed + ' of 4 games · ' + ach.total + ' pts (partial)';
    } else {
      playerLine = 'Add a nickname or play as guest.';
    }

    var finePrint = GZ.ui.isAndroid()
      ? '<span>' + GZ.art.icon('clock') + 'A round takes about a minute</span>'
      : '<span>' + GZ.art.icon('check') + 'No internet needed</span>' +
        '<span>' + GZ.art.icon('users') + 'No sign-in</span>' +
        '<span>' + GZ.art.icon('clock') + 'A round takes about a minute</span>';

    var noticeHtml = notices.length
      ? '<p class="note">' + GZ.art.icon('info') + '<span>' + GZ.ui.esc(notices.join(' ')) + '</span></p>'
      : '';
    if (!GZ.store.storageAvailable && !notices.length) {
      noticeHtml = '<p class="note">' + GZ.art.icon('info') + '<span>This browser blocked local storage. Scores last only until the page closes.</span></p>';
    }

    root.innerHTML =
      '<div class="shell">' +
      '<section class="welcome" aria-labelledby="welcome-title">' +
      '<div class="welcome__intro">' +
      '<div class="lampstrip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<p class="kicker">Offline arcade · school exhibition</p>' +
      '<h1 class="wordmark" id="welcome-title">GAMEZONE</h1>' +
      '<p class="welcome__lede">' + GZ.ui.platformCopy(
        'Four quick games on one laptop. Play a round, post a score, then let the next visitor try to beat it.',
        'Four quick games in one app. Play a round, post a score, then let the next visitor try to beat it.'
      ) + '</p>' +
      '<div class="player-bar" data-player-state="' + (summary ? (ach.eligible ? 'complete' : 'partial') : 'none') + '">' +
      '<div class="player-bar__who">' +
      '<span class="player-bar__label">' + (summary ? 'Now playing' : 'Visitor') + '</span>' +
      '<span class="player-bar__name" data-player-name>' + (summary ? GZ.ui.esc(summary.player.nickname) : 'Nobody here yet') + '</span>' +
      '<span class="player-bar__meta">' + GZ.ui.esc(playerLine) + '</span>' +
      '</div>' +
      '<button class="btn btn--small" type="button" data-open-player>' +
      (summary ? 'Switch visitor' : 'Enter nickname') + '</button>' +
      '</div>' +
      '<div class="welcome__actions">' +
      '<a class="btn btn--primary btn--large" href="#/games">' + GZ.ui.platformCopy(
        'Press start <span class="key">Enter</span>',
        'Tap to start'
      ) + '</a>' +
      '<a class="btn btn--ghost" href="#/board">See high scores</a>' +
      '</div>' +
      '<p class="welcome__fine">' + finePrint + '</p>' +
      '<p class="note">' + GZ.art.icon('info') + '<span>' + GZ.ui.esc(GZ.ui.scoreSharingNotice()) + '</span></p>' +
      '<div class="welcome__notice" data-notice>' + noticeHtml + '</div>' +
      '</div>' +
      '<aside class="cabinet" aria-label="' + GZ.ui.platformCopy(
        'Your best scores on this laptop',
        'Your best scores on this device'
      ) + '">' +
      '<div class="cabinet__lamps" aria-hidden="true">' +
      '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="cabinet__screen">' +
      '<p class="cabinet__label">' + GZ.ui.esc(cabinetLabel) + '</p>' +
      '<p class="cabinet__total"><span>' + ach.total + '</span><small>/400</small></p>' +
      '<p class="cabinet__tag">' + GZ.ui.esc(cabinetTag) + '</p>' +
      '<ul class="cabinet__games">' + rows + '</ul>' +
      '</div>' +
      '<p class="cabinet__foot">Best score per game, saved on this device</p>' +
      '</aside>' +
      '<nav class="welcome__rail" aria-label="Games in this arcade">' + rail + '</nav>' +
      '<div class="welcome__foot">' +
      '<p>Pick a game. Read the rules. Play it.</p>' +
      '<p>Four scores of 100 make 400</p>' +
      '</div>' +
      '</section>' +
      '</div>';

    function onKey(event) {
      if (event.key !== 'Enter' || event.defaultPrevented) return;
      var target = event.target;
      if (target && target.closest && target.closest('a, button, input, textarea, select')) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      location.hash = '#/games';
    }

    document.addEventListener('keydown', onKey);
    return {
      destroy: function () {
        document.removeEventListener('keydown', onKey);
      }
    };
  }

  GZ.screens.welcome = { render: render };
})();
