/* Leaderboard screen: overall and per-game boards from saved best scores,
   an in-progress list for incomplete players, plus backup, restore and reset. */
(function () {
  'use strict';
  var GZ = window.GZ;
  GZ.screens = GZ.screens || {};

  var SHORT = { memory: 'Memory', reflex: 'Reflex', brain: 'Brain', flag: 'Flags' };
  var BOARDS = [
    { id: 'overall', label: 'Overall' },
    { id: 'memory', label: 'Memory' },
    { id: 'reflex', label: 'Reflex' },
    { id: 'brain', label: 'Brain' },
    { id: 'flag', label: 'Flags' }
  ];

  function render(root, opts) {
    var limit = GZ.config.LEADERBOARD_LIMIT;
    var summary = GZ.store.summary();
    var ach = GZ.achievements.evaluate(summary ? summary.bests : {});
    var notices = GZ.store.notices;
    var activeBoard = 'overall';
    var syncEnabled = !!(GZ.syncService && GZ.syncService.isConfigured());
    var activeSource = syncEnabled ? 'shared' : 'device';
    var sharedState = GZ.syncService && GZ.syncService.getSharedState
      ? GZ.syncService.getSharedState()
      : { players: [], bestScores: [] };

    var tabButtons = BOARDS.map(function (board) {
      return '<button class="tab" type="button" data-board="' + board.id + '" aria-pressed="' + (board.id === activeBoard ? 'true' : 'false') + '">' +
        board.label + '</button>';
    }).join('');

    var noticeHtml = notices.length
      ? '<p class="note">' + GZ.art.icon('info') + '<span>' + GZ.ui.esc(notices.join(' ')) + '</span></p>'
      : '';
    if (!GZ.store.storageAvailable && !notices.length) {
      noticeHtml = '<p class="note">' + GZ.art.icon('info') + '<span>This browser blocked local storage. Scores cannot be saved after the page closes.</span></p>';
    }

    root.innerHTML =
      '<div class="shell">' +
      '<section class="board" aria-labelledby="board-title">' +
      '<div class="page-head">' +
      '<div class="page-head__text">' +
      '<p class="kicker">High scores</p>' +
      '<h1 id="board-title">The board</h1>' +
      '<p>Each board shows up to ' + limit + ' players. A game board ranks by best score in that game. The overall board only includes players with a saved best in all four games. ' +
      GZ.ui.platformCopy('Scores stay on this laptop.', 'Scores stay on this device.') + '</p>' +
      '</div>' +
      '<div class="select__meta"><span class="chip">' + (summary && !ach.eligible ? 'Partial total' : 'Your total') + '</span>' +
      '<b>' + (summary ? ach.total : '—') + '</b><span class="dim">/ 400</span>' +
      (summary ? '<span class="tag">' + (ach.eligible ? GZ.ui.esc(ach.achievement.name) : ach.gamesPlayed + ' of 4') + '</span>' : '') + '</div>' +
      '</div>' +
      noticeHtml +
      '<div class="board__grid">' +
      '<div class="board__main">' +
      '<div class="board__panel">' +
      '<div class="board__panel-head">' +
      '<div><h2 data-board-title>Overall board</h2><p data-board-sub>Best four scores added together. Top ' + limit + '.</p></div>' +
      '<div class="tabs" role="group" aria-label="Choose a leaderboard">' + tabButtons + '</div>' +
      (syncEnabled
        ? '<div class="board-sync" data-sync-controls>' +
          '<div class="board-sync__views" role="group" aria-label="Choose score source">' +
          '<button class="board-sync__view" type="button" data-sync-source="shared" aria-pressed="true">Shared</button>' +
          '<button class="board-sync__view" type="button" data-sync-source="device" aria-pressed="false">This device</button>' +
          '</div>' +
          '<span class="board-sync__status" data-sync-status role="status" aria-live="polite">Loading shared board…</span>' +
          '</div>'
        : '') +
      '</div>' +
      '<div class="table-wrap" data-board-table></div>' +
      '</div>' +
      '<div class="progress-board" data-progress-board hidden></div>' +
      '</div>' +
      '<aside class="board__side">' +
      GZ.ui.tourneyCard() +
      '<div class="board__admin">' +
      '<h3>Data and backup</h3>' +
      '<div class="board__admin-actions">' +
      '<button class="btn btn--small" type="button" data-export>Export backup</button>' +
      '<button class="btn btn--small" type="button" data-import>Import backup</button>' +
      '<input type="file" accept="application/json,.json" data-import-file hidden>' +
      '</div>' +
      '<label class="board__check"><input type="checkbox" data-reduce-motion' + (GZ.store.reducedMotion === 'reduce' ? ' checked' : '') + '> Reduce motion</label>' +
      '<button class="btn btn--small btn--quiet" type="button" data-reset>' + GZ.art.icon('trash') + 'Reset all data</button>' +
      '<p>Backups are JSON files. An import is checked in full before anything changes. Reset clears players, runs and best scores. Sound and motion settings stay.</p>' +
      '<p>' + (GZ.store.storageAvailable ? 'Local storage is working in this browser.' : 'This browser blocked storage. Scores cannot be saved after the page closes.') + '</p>' +
      '</div>' +
      '</aside>' +
      '</div>' +
      '</section></div>';

    var tableWrap = root.querySelector('[data-board-table]');
    var progressWrap = root.querySelector('[data-progress-board]');
    var titleEl = root.querySelector('[data-board-title]');
    var subEl = root.querySelector('[data-board-sub]');
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-board]'));
    var sourceButtons = Array.prototype.slice.call(root.querySelectorAll('[data-sync-source]'));
    var statusEl = root.querySelector('[data-sync-status]');

    function boardState() {
      return activeSource === 'shared' && GZ.syncService.status === 'live'
        ? sharedState
        : GZ.db.getState();
    }

    function syncStatusText(snapshot) {
      if (!syncEnabled) return '';
      if (snapshot.status === 'offline') return 'Offline · local board';
      if (snapshot.status === 'error') return 'Sync unavailable · local board';
      if (snapshot.status === 'syncing') return snapshot.pending ? 'Syncing… · unverified' : 'Loading shared board · unverified';
      if (snapshot.status === 'live') return snapshot.pending ? 'Syncing… · unverified' : 'Live board · unverified';
      return 'Shared board unavailable · local board';
    }

    function updateSync(snapshot) {
      if (!syncEnabled || !statusEl) return;
      statusEl.textContent = syncStatusText(snapshot);
      if (activeSource === 'shared') {
        sharedState = snapshot.state;
        paint();
      }
    }

    function head(cols) {
      return '<table class="score-table"><thead><tr>' + cols.map(function (col) {
        return '<th scope="col"' + (col.right ? ' style="text-align:right"' : '') + '>' + col.label + '</th>';
      }).join('') + '</tr></thead><tbody>';
    }

    function playerCell(row) {
      return '<td class="col-name">' + GZ.ui.esc(row.nickname) +
        (row.isGuest ? ' <span class="tag">Guest</span>' : '') + '</td>';
    }

    function cardPlayerName(row) {
      return '<p class="android-rank-card__name">' + GZ.ui.esc(row.nickname) +
        (row.isGuest && row.nickname !== GZ.config.GUEST_NICKNAME
          ? ' <span class="tag" aria-label="Guest player">Guest</span>'
          : '') + '</p>';
    }

    function rankedCards(rows, scoreMax, dateLabel) {
      return '<ol class="android-rank-cards">' + rows.map(function (row) {
        return '<li><article class="android-rank-card">' +
          '<div class="android-rank-card__top">' +
          '<span class="android-rank-card__rank">Rank ' + row.rank + '</span>' +
          '<strong class="android-rank-card__score">' + row.score + '<span> / ' + scoreMax + '</span></strong>' +
          '</div>' +
          cardPlayerName(row) +
          '<div class="android-rank-card__meta">' +
          '<p><span>Time</span><b>' + GZ.ui.esc(GZ.ui.fmtDuration(row.durationMs)) + '</b></p>' +
          '<p><span>' + dateLabel + '</span><b>' + GZ.ui.esc(GZ.ui.relTime(row.achievedAt)) + '</b></p>' +
          '</div>' +
          '</article></li>';
      }).join('') + '</ol>';
    }

    function progressCards(rows) {
      return '<ol class="android-progress-cards">' + rows.map(function (row) {
        return '<li><article class="android-rank-card android-rank-card--progress">' +
          '<div class="android-rank-card__top">' +
          '<span class="android-rank-card__rank">In progress</span>' +
          '<strong class="android-rank-card__score">' + row.partialTotal + '<span> / 400</span></strong>' +
          '</div>' +
          cardPlayerName(row) +
          '<div class="android-rank-card__meta">' +
          '<p><span>Games</span><b>' + row.gamesPlayed + ' of 4</b></p>' +
          '<p><span>Missing</span><b>' + GZ.ui.esc(row.missingGames.map(function (id) { return SHORT[id]; }).join(', ')) + '</b></p>' +
          '</div>' +
          '</article></li>';
      }).join('') + '</ol>';
    }

    function emptyState(title, text, href, cta) {
      return '<div class="empty">' + GZ.art.icon('trophy') +
        '<h3>' + GZ.ui.esc(title) + '</h3><p>' + GZ.ui.esc(text) + '</p>' +
        (href ? '<a class="btn btn--primary btn--small" href="' + GZ.ui.esc(href) + '">' + GZ.ui.esc(cta) + '</a>' : '') +
        '</div>';
    }

    function paintOverall() {
      var isShared = activeSource === 'shared' && GZ.syncService.status === 'live';
      var state = boardState();
      var rows = GZ.leaderboard.overall(state, { limit: limit });
      titleEl.textContent = 'Overall board';
      subEl.textContent = 'Combined total of each player’s four best game scores. Showing up to ' + limit + ' complete players; incomplete players appear below.';

      if (!rows.length) {
        tableWrap.innerHTML = emptyState(
          'No completed overall scores yet',
          'A player needs a best score in Memory, Reflex, Brain and Flag to enter the overall board.',
          '#/games', 'Choose a game'
        );
      } else if (GZ.ui.isAndroid()) {
        tableWrap.innerHTML = rankedCards(rows, 400, 'Completed');
      } else {
        tableWrap.innerHTML = head([
          { label: 'Rank' }, { label: 'Player' }, { label: 'Total', right: true }, { label: 'Time' }, { label: 'Completed' }
        ]) + rows.map(function (row) {
          return '<tr>' +
            '<td class="col-rank">' + row.rank + '</td>' +
            playerCell(row) +
            '<td class="col-score">' + row.score + '<span class="dim" style="font-size:11px;font-weight:600"> / 400</span></td>' +
            '<td class="col-time">' + GZ.ui.esc(GZ.ui.fmtDuration(row.durationMs)) + '</td>' +
            '<td class="col-when">' + GZ.ui.esc(GZ.ui.relTime(row.achievedAt)) + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table>';
      }

      var pending = isShared ? [] : GZ.leaderboard.progress(state, { limit: limit });
      if (!pending.length) {
        progressWrap.hidden = true;
        progressWrap.innerHTML = '';
        return;
      }
      progressWrap.hidden = false;
      progressWrap.innerHTML =
        '<div class="progress-board__head">' +
        '<h2>In progress</h2>' +
        '<p>Partial totals are not ranked on the overall board. Each player below is still missing a best score in at least one game.</p>' +
        '</div>' + (GZ.ui.isAndroid()
          ? progressCards(pending)
          : '<div class="table-wrap">' +
            head([{ label: 'Player' }, { label: 'Games' }, { label: 'Missing' }, { label: 'Partial total', right: true }]) +
            pending.map(function (row) {
              return '<tr>' +
                playerCell(row) +
                '<td>' + row.gamesPlayed + ' of 4</td>' +
                '<td class="col-missing">' + GZ.ui.esc(row.missingGames.map(function (id) { return SHORT[id]; }).join(', ')) + '</td>' +
                '<td class="col-score">' + row.partialTotal + '<span class="dim" style="font-size:11px;font-weight:600"> partial</span></td>' +
                '</tr>';
            }).join('') + '</tbody></table></div>');
    }

    function paintGame(gameId) {
      var state = boardState();
      var rows = GZ.leaderboard.game(state, gameId, { limit: limit });
      titleEl.textContent = SHORT[gameId] + ' board';
      subEl.textContent = 'Each player’s best ' + SHORT[gameId] + ' score. Faster runs rank higher when scores tie. Showing up to ' + limit + ' players.';
      progressWrap.hidden = true;
      progressWrap.innerHTML = '';

      if (!rows.length) {
        tableWrap.innerHTML = emptyState(
          'No ' + SHORT[gameId] + ' scores yet',
          'Play ' + SHORT[gameId] + ' to put the first name on this board.',
          '#/how/' + gameId, 'Play ' + SHORT[gameId]
        );
        return;
      }
      if (GZ.ui.isAndroid()) {
        tableWrap.innerHTML = rankedCards(rows, 100, 'Achieved');
        return;
      }
      tableWrap.innerHTML = head([
        { label: 'Rank' }, { label: 'Player' }, { label: 'Score', right: true }, { label: 'Time' }, { label: 'Achieved' }
      ]) + rows.map(function (row) {
        return '<tr>' +
          '<td class="col-rank">' + row.rank + '</td>' +
          playerCell(row) +
          '<td class="col-score">' + row.score + '<span class="dim" style="font-size:11px;font-weight:600"> / 100</span></td>' +
          '<td class="col-time">' + GZ.ui.esc(GZ.ui.fmtDuration(row.durationMs)) + '</td>' +
          '<td class="col-when">' + GZ.ui.esc(GZ.ui.relTime(row.achievedAt)) + '</td>' +
          '</tr>';
      }).join('') + '</tbody></table>';
    }

    function paint() {
      if (activeBoard === 'overall') paintOverall();
      else paintGame(activeBoard);
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        activeBoard = tab.getAttribute('data-board');
        tabs.forEach(function (other) {
          other.setAttribute('aria-pressed', other === tab ? 'true' : 'false');
        });
        GZ.audio.play('click');
        paint();
        GZ.ui.announce('Showing the ' + (BOARDS.filter(function (b) { return b.id === activeBoard; })[0] || {}).label + ' board.');
      });
    });

    sourceButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        activeSource = button.getAttribute('data-sync-source');
        sourceButtons.forEach(function (other) {
          other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
        });
        GZ.audio.play('click');
        paint();
        GZ.ui.announce(activeSource === 'shared' ? 'Showing the shared leaderboard.' : 'Showing scores saved on this device.');
      });
    });

    /* ---- Export ---- */
    root.querySelector('[data-export]').addEventListener('click', function () {
      GZ.audio.play('click');
      try {
        var backup = GZ.backupService.exportBackup();
        var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
        var filename = 'gamezone-backup-' + stamp + '.json';
        var contents = JSON.stringify(backup, null, 2);
        if (GZ.native && typeof GZ.native.exportBackup === 'function') {
          GZ.native.exportBackup(contents, filename).then(function () {
            GZ.ui.announce('Backup is ready to save or share.');
          }).catch(showExportError);
          return;
        }

        var blob = new Blob([contents], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        GZ.ui.announce('Backup file exported.');
      } catch (error) {
        showExportError(error);
      }
    });

    function showExportError(error) {
      GZ.ui.modal({
        eyebrow: 'Export backup',
        title: 'Export failed',
        body: error && error.message ? error.message : 'The backup could not be exported.',
        actions: [{ label: 'Close', value: 'close', variant: 'btn--primary' }]
      });
    }

    /* ---- Import ---- */
    var fileInput = root.querySelector('[data-import-file]');
    root.querySelector('[data-import]').addEventListener('click', function () {
      GZ.audio.play('click');
      fileInput.value = '';
      fileInput.click();
    });

    function readFile(file) {
      if (file && typeof file.text === 'function') return file.text();
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { reject(new Error('The file could not be read.')); };
        reader.readAsText(file);
      });
    }

    function importErrors(title, errors) {
      GZ.ui.modal({
        eyebrow: 'Import backup',
        title: title,
        body: (errors || ['The file is not valid.']).slice(0, 3).join(' '),
        actions: [{ label: 'Close', value: 'close', variant: 'btn--primary' }]
      });
    }

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      var maxImportBytes = GZ.backupService.MAX_IMPORT_BYTES;
      if (typeof file.size === 'number' && file.size > maxImportBytes) {
        importErrors('Import failed', ['This file is larger than 10 MB. Choose a smaller GAMEZONE backup.']);
        fileInput.value = '';
        return;
      }
      readFile(file).then(function (text) {
        var parsed;
        try {
          parsed = JSON.parse(text);
        } catch (error) {
          importErrors('Import failed', ['This file is not valid JSON.']);
          return;
        }
        var checked = GZ.backupService.validateBackup(parsed);
        if (!checked.ok) {
          importErrors('Import failed', checked.errors);
          return;
        }
        var p = checked.preview;
        var when = parsed.exportedAt && isFinite(Date.parse(parsed.exportedAt))
          ? new Date(parsed.exportedAt).toLocaleString()
          : 'an unknown time';
        GZ.ui.modal({
          eyebrow: 'Import backup',
          title: 'Import this backup?',
          body: 'Backup from ' + when + ': ' + p.players + ' player records, ' + p.runs + ' runs and ' + p.completedPlayers + ' complete players. Merge keeps this device\'s data and adds records that are missing. Replace swaps in the backup only.',
          actions: [
            { label: 'Cancel', value: 'cancel', variant: 'btn--primary' },
            { label: 'Merge into this device', value: 'merge', variant: 'btn--ink' },
            { label: 'Replace all data', value: 'replace', variant: 'btn--ink' }
          ]
        }).result.then(function (action) {
          if (action !== 'merge' && action !== 'replace') return;
          var result = GZ.backupService.importBackup(parsed, action);
          if (!result.ok) {
            importErrors('Import failed', result.errors);
            return;
          }
          GZ.app.pendingResult = null;
          GZ.ui.announce(action === 'merge' ? 'Backup merged.' : 'Backup restored.');
          GZ.audio.play('win');
          opts.reload();
        });
      }).catch(function () {
        importErrors('Import failed', ['The file could not be read.']);
      });
    });

    /* ---- Reduce motion preference ---- */
    root.querySelector('[data-reduce-motion]').addEventListener('change', function (event) {
      var on = event.target.checked;
      GZ.store.setReducedMotion(on ? 'reduce' : 'system');
      GZ.ui.announce(on ? 'Reduced motion is on.' : 'Reduced motion follows the system setting.');
    });

    /* ---- Full reset ---- */
    root.querySelector('[data-reset]').addEventListener('click', function () {
      GZ.audio.play('click');
      GZ.ui.modal({
        eyebrow: 'Data reset',
        title: 'Clear every visitor record?',
        body: GZ.ui.platformCopy(
          'This removes all players, sessions, saved runs and best scores on this laptop, ready for a fresh exhibition. A JSON backup can keep a copy. Sound and motion settings stay.',
          'This removes all players, sessions, saved runs and best scores on this device. A JSON backup can keep a copy. Sound and motion settings stay.'
        ),
        actions: [
          { label: 'Keep my data', value: 'cancel', variant: 'btn--primary' },
          { label: 'Clear everything', value: 'clear', variant: 'btn--ink' }
        ]
      }).result.then(function (action) {
        if (action !== 'clear') return;
        var result = GZ.backupService.resetAll();
        if (!result.ok) {
          GZ.ui.announce(result.error || 'The data could not be cleared.');
          return;
        }
        GZ.app.pendingResult = null;
        GZ.ui.announce('All visitor records cleared.');
        opts.reload();
      });
    });

    if (syncEnabled) {
      var stopWatching = GZ.syncService.watchLeaderboard(updateSync);
      paint();
      return { dispose: stopWatching };
    }
    paint();
  }

  GZ.screens.leaderboard = { render: render };
})();
