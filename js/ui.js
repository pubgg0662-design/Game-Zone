/* GAMEZONE shared UI helpers. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  function live() {
    return typeof document !== 'undefined' ? document.getElementById('live') : null;
  }

  function isAndroid() {
    return typeof document !== 'undefined' &&
      document.body &&
      document.body.classList.contains('platform-android');
  }

  function platformCopy(browserText, androidText) {
    return isAndroid() ? androidText : browserText;
  }

  function scoreSharingNotice() {
    var sharing = GZ.syncService && GZ.syncService.isConfigured();
    return 'You can play offline. ' + (sharing
      ? 'Your nickname and completed scores can appear on the shared leaderboard when you reconnect or play online. '
      : 'Scores are saved on this device. ') +
      'Use a nickname, not your real name.';
  }

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function fmtTime(seconds) {
    var s = Math.max(0, Math.floor(seconds || 0));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }

  function fmtDuration(ms) {
    if (ms === null || ms === undefined) return '—';
    var s = ms / 1000;
    if (s < 60) return (Math.round(s * 10) / 10) + ' s';
    return fmtTime(s);
  }

  function relTime(iso) {
    var then = new Date(iso).getTime();
    if (!isFinite(then)) return '';
    var days = Math.floor((Date.now() - then) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 7) return days + ' days ago';
    return new Date(then).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function announce(message) {
    var region = live();
    if (!region) return;
    region.textContent = '';
    window.setTimeout(function () {
      region.textContent = message;
    }, 40);
  }

  function keycaps(keys) {
    return keys
      .map(function (key) {
        return '<span class="key">' + esc(key) + '</span>';
      })
      .join('');
  }

  function soundButton() {
    var on = GZ.store.sound;
    return (
      '<button class="tool-btn" type="button" data-sound-toggle aria-pressed="' + on + '" ' +
      'aria-label="' + (on ? 'Sound on. Mute sound.' : 'Sound off. Turn sound on.') + '" title="' + (on ? 'Sound on' : 'Sound off') + '">' +
      '<span data-sound-icon>' + GZ.art.icon(on ? 'volume' : 'volumeOff') + '</span>' +
      '<span class="tool-btn__text" data-sound-label>' + (on ? 'Sound on' : 'Sound off') + '</span></button>'
    );
  }

  function stageBar(options) {
    var game = GZ.gameById(options.game);
    var hud = (options.hud || [])
      .map(function (item) {
        return (
          '<div class="hud__item"' + (item.low ? ' data-priority="low"' : '') + '>' +
          '<span class="hud__label">' + esc(item.label) + '</span>' +
          '<span class="hud__value ' + esc(item.className || '') + '" data-hud="' + esc(item.key) + '">' + esc(item.value) + '</span>' +
          '</div>'
        );
      })
      .join('');
    var pause = options.pause === false ? '' :
      '<button class="tool-btn" type="button" data-action="pause">' + GZ.art.icon('pause') +
      '<span class="tool-btn__text">Pause</span></button>';
    return (
      '<header class="stage-bar">' +
      '<h1 class="stage-bar__id"><span class="stage-bar__mark">' + GZ.art.gameMark(game.id) + '</span>' +
      esc(game.name) + '<span class="stage-tag">v2.0</span></h1>' +
      '<div class="hud">' + hud + '</div>' +
      '<div class="stage-bar__tools">' + pause +
      '<button class="tool-btn" type="button" data-action="restart">' + GZ.art.icon('restart') +
      '<span class="tool-btn__text">Restart</span></button>' +
      soundButton() +
      '<button class="tool-btn" type="button" data-action="home">' + GZ.art.icon('home') +
      '<span class="tool-btn__text">Home</span></button>' +
      '</div></header>'
    );
  }

  function setHud(root, key, value) {
    var el = root.querySelector('[data-hud="' + key + '"]');
    if (el) el.textContent = value;
  }

  function modal(options) {
    var root = document.getElementById('dialog-root');
    var dialog = document.createElement('dialog');
    dialog.className = 'gz-dialog';
    var actions = (options.actions || [])
      .map(function (action, index) {
        return (
          '<button class="btn ' + esc(action.variant || 'btn--ghost') + '" type="button" data-value="' + esc(action.value) + '"' +
          (index === 0 ? ' data-autofocus' : '') + '>' + esc(action.label) + '</button>'
        );
      })
      .join('');
    dialog.innerHTML =
      '<div class="gz-dialog__panel">' +
      (options.eyebrow ? '<p class="kicker">' + esc(options.eyebrow) + '</p>' : '') +
      '<h2>' + esc(options.title) + '</h2>' +
      (options.body ? '<p>' + esc(options.body) + '</p>' : '') +
      '<div class="gz-dialog__actions">' + actions + '</div>' +
      '</div>';
    root.appendChild(dialog);

    var resolveResult;
    var result = new Promise(function (resolve) {
      resolveResult = resolve;
    });
    var finished = false;

    function close(value) {
      if (finished) return;
      finished = true;
      resolveResult(value);
      if (dialog.open) dialog.close();
      dialog.remove();
    }

    dialog.querySelectorAll('[data-value]').forEach(function (button) {
      button.addEventListener('click', function () {
        close(button.getAttribute('data-value'));
      });
    });

    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      if (options.dismissible === false) return;
      close('dismiss');
    });

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog && options.dismissible !== false) close('dismiss');
    });

    dialog.showModal();
    var focusTarget = dialog.querySelector('[data-autofocus]');
    if (focusTarget) focusTarget.focus();
    return { el: dialog, close: close, result: result };
  }

  /* Visitor dialog: start a named player, play as guest, or pick a returning
     local player. Resolves {action, nickname|playerId} or null when cancelled. */
  function playerDialog() {
    var root = document.getElementById('dialog-root');
    var dialog = document.createElement('dialog');
    dialog.className = 'gz-dialog gz-dialog--player';
    var returning = GZ.playerService.listReturning().filter(function (player) {
      return !player.guest && !player.current;
    }).slice(0, 6);

    var returningHtml = '';
    if (returning.length) {
      returningHtml =
        '<div class="player-dialog__returning">' +
        '<h3>Returning players</h3>' +
        '<ul class="player-dialog__list">' +
        returning.map(function (player) {
          return (
            '<li><button type="button" data-return-id="' + esc(player.id) + '">' +
            '<span class="player-dialog__pick-name">' + esc(player.nickname) + '</span>' +
            '<span class="player-dialog__pick-meta">' + player.gamesPlayed + ' of 4 games · ' + player.total + ' pts</span>' +
            '</button></li>'
          );
        }).join('') +
        '</ul></div>';
    }

    dialog.innerHTML =
      '<div class="gz-dialog__panel">' +
      '<p class="kicker">Visitor</p>' +
      '<h2>Who is playing?</h2>' +
      '<p id="gz-player-privacy">' + esc(scoreSharingNotice()) + '</p>' +
      '<form class="player-dialog__form" data-player-form novalidate>' +
      '<label class="player-dialog__label" for="gz-nickname">Nickname or initials</label>' +
      '<input class="nick-input" id="gz-nickname" name="nickname" type="text" maxlength="12" autocomplete="off" spellcheck="false" ' +
      'placeholder="e.g. AKR" aria-describedby="gz-player-privacy gz-nickname-hint gz-nickname-error" data-nickname>' +
      '<p class="player-dialog__hint" id="gz-nickname-hint">One to 12 characters. Letters, numbers, spaces, dots, hyphens, underscores or apostrophes. Leave empty to play as guest.</p>' +
      '<p class="player-dialog__error" id="gz-nickname-error" data-error role="alert" hidden></p>' +
      '<div class="gz-dialog__actions">' +
      '<button class="btn btn--primary" type="submit">Start playing</button>' +
      '<button class="btn btn--ghost" type="button" data-guest>Play as guest</button>' +
      '<button class="btn btn--quiet" type="button" data-cancel>Cancel</button>' +
      '</div>' +
      '</form>' +
      returningHtml +
      '</div>';
    root.appendChild(dialog);

    var resolveResult;
    var result = new Promise(function (resolve) { resolveResult = resolve; });
    var finished = false;

    function close(value) {
      if (finished) return;
      finished = true;
      resolveResult(value);
      if (dialog.open) dialog.close();
      dialog.remove();
    }

    var form = dialog.querySelector('[data-player-form]');
    var input = dialog.querySelector('[data-nickname]');
    var error = dialog.querySelector('[data-error]');

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var raw = input.value;
      if (!String(raw || '').trim()) {
        close({ action: 'guest' });
        return;
      }
      var cleaned = GZ.util.cleanNickname(raw);
      if (!cleaned.ok) {
        error.hidden = false;
        error.textContent = cleaned.error;
        input.focus();
        return;
      }
      close({ action: 'start', nickname: cleaned.value });
    });

    input.addEventListener('input', function () {
      error.hidden = true;
      error.textContent = '';
    });

    dialog.querySelector('[data-guest]').addEventListener('click', function () {
      close({ action: 'guest' });
    });
    dialog.querySelector('[data-cancel]').addEventListener('click', function () {
      close(null);
    });
    dialog.querySelectorAll('[data-return-id]').forEach(function (button) {
      button.addEventListener('click', function () {
        close({ action: 'select', playerId: button.getAttribute('data-return-id') });
      });
    });

    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      close(null);
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) close(null);
    });

    dialog.showModal();
    input.focus();
    return result;
  }

  function tourneyCard(options) {
    var opts = options || {};
    var summary = GZ.store.summary();
    var bests = summary ? summary.bests : {};
    var ach = GZ.achievements.evaluate(bests);
    var total = ach.total;
    var next = ach.next;
    var short = { memory: 'Memory', reflex: 'Reflex', brain: 'Brain', flag: 'Flags' };
    var bars = GZ.games
      .map(function (game) {
        var has = Object.prototype.hasOwnProperty.call(bests, game.id);
        var value = has ? bests[game.id] : 0;
        return (
          '<div class="bar-row" data-game="' + game.id + '">' +
          '<span class="bar-row__name">' + short[game.id] + '</span>' +
          '<span class="bar-row__track"><span class="bar-row__fill" style="width:' + value + '%"></span></span>' +
          '<span class="bar-row__value"' + (has ? '' : ' data-empty="true"') + '>' + (has ? value : '—') + '</span>' +
          '</div>'
        );
      })
      .join('');

    var note;
    if (!summary || !ach.gamesPlayed) {
      note = summary ? 'Play one game to start your total.' : 'Enter a nickname or play as guest to start your total.';
    } else if (!ach.eligible) {
      note = '<b>Partial total</b> · ' + ach.gamesPlayed + ' of 4 games. ' +
        (next ? 'Play all four games to unlock a title. ' + ach.pointsToNext + ' points more to reach ' + esc(next.name) + '.' : 'Play all four games to unlock your title.');
    } else if (next) {
      note = '<b>' + Math.max(0, next.min - total) + ' points</b> more to reach ' + esc(next.name) + '.';
    } else {
      note = 'Top title unlocked. Nothing left to beat.';
    }

    var title = opts.title || (ach.eligible ? 'Your four bests' : 'Your bests so far');
    return (
      '<div class="tourney-card">' +
      '<div class="tourney-card__head"><h2>' + esc(title) + '</h2>' +
      '<span class="tourney-card__score">' + total + '<small> / 400</small></span></div>' +
      (summary && !ach.eligible ? '<p class="tourney-card__flag">Partial total · ' + ach.gamesPlayed + ' of 4 games played</p>' : '') +
      '<div class="bars">' + bars + '</div>' +
      '<p class="tourney-card__next">' + note + '</p>' +
      '</div>'
    );
  }

  function flagImg(country, cls) {
    return '<img class="flagimg ' + (cls || '') + '" src="' + esc(country.flag) + '" alt="" width="60" height="40" decoding="async">';
  }

  GZ.ui = {
    isAndroid: isAndroid,
    platformCopy: platformCopy,
    scoreSharingNotice: scoreSharingNotice,
    esc: esc,
    pad: pad,
    fmtTime: fmtTime,
    fmtDuration: fmtDuration,
    relTime: relTime,
    announce: announce,
    keycaps: keycaps,
    stageBar: stageBar,
    tourneyCard: tourneyCard,
    setHud: setHud,
    modal: modal,
    playerDialog: playerDialog,
    flagImg: flagImg,
    icon: GZ.art.icon
  };
})(typeof window !== 'undefined' ? window : globalThis);
