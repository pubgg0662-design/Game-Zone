/* Instructions screen: one brief per game, plus a mini demo of the interface. */
(function () {
  'use strict';
  var GZ = window.GZ;
  GZ.screens = GZ.screens || {};

  var LISTS = {
    memory: ['Three boards: 4, 6, then 8 pairs', 'A pair stays open', 'Wrong pairs turn back and cost 2 points'],
    reflex: ['Dark panel: wait', 'Yellow panel: tap', 'Early tap: no points'],
    brain: ['One puzzle at a time', '20 seconds per puzzle', 'Fast answers earn a bonus'],
    flag: ['Ten flags, familiar first', 'Four country names', '12 to 16 seconds per flag']
  };

  var DEMOS = {
    memory:
      '<div class="demo">' +
      '<div class="demo-cards" aria-hidden="true">' +
      '<span class="demo-card demo-card--back">GZ</span>' +
      '<span class="demo-card demo-card--face">' + GZ.art.glyph('star') + '</span>' +
      '<span class="demo-card demo-card--face">' + GZ.art.glyph('star') + '</span>' +
      '</div>' +
      '<p class="demo__caption">Two cards, one symbol: a pair.</p>' +
      '</div>',
    reflex:
      '<div class="demo">' +
      '<div class="demo-seq" aria-hidden="true">' +
      '<div class="demo-step"><span class="demo-step__label">1. Wait</span><span class="demo-step__panel demo-step__panel--wait"></span></div>' +
      '<div class="demo-step"><span class="demo-step__label">2. Signal</span><span class="demo-step__panel demo-step__panel--signal"></span></div>' +
      '<div class="demo-step"><span class="demo-step__label">3. Tap</span><span class="demo-step__panel demo-step__panel--tap">238 ms</span></div>' +
      '</div>' +
      '<p class="demo__caption">The panel lights up after a random wait.</p>' +
      '</div>',
    brain:
      '<div class="demo">' +
      '<div class="demo-quiz" aria-hidden="true">' +
      '<p class="demo-quiz__q">What comes next? 2, 4, 8, __</p>' +
      '<div class="demo-quiz__opts"><span>12</span><span class="is-right">16</span><span>18</span><span>24</span></div>' +
      '</div>' +
      '<p class="demo__caption">Four answers, one timer.</p>' +
      '</div>',
    flag:
      '<div class="demo">' +
      '<div class="demo-flag" aria-hidden="true">' +
      '<span class="demo-flag__plate">' + GZ.art.flag('JP') + '</span>' +
      '<span class="demo-flag__opts"><span>Brazil</span><span class="is-right">Japan</span><span>Kenya</span><span>Peru</span></span>' +
      '</div>' +
      '<p class="demo__caption">Name the country before the timer ends.</p>' +
      '</div>'
  };

  function render(root, opts) {
    var game = opts.game;
    var index = GZ.games.indexOf(game);
    var summary = GZ.store.summary();
    var hasBest = summary && Object.prototype.hasOwnProperty.call(summary.bests, game.id);
    var best = hasBest ? summary.bests[game.id] : null;

    var rules = game.rules
      .map(function (rule) { return '<li>' + GZ.ui.esc(rule) + '</li>'; })
      .join('');

    var controls = game.controls
      .map(function (control) {
        return '<span class="control">' + GZ.ui.keycaps(control.keys) + GZ.ui.esc(control.label) + '</span>';
      })
      .join('');

    var legend = (LISTS[game.id] || [])
      .map(function (item) { return '<li><i></i><span>' + GZ.ui.esc(item) + '</span></li>'; })
      .join('');

    root.innerHTML =
      '<div class="shell">' +
      '<section class="brief" data-game="' + game.id + '" aria-labelledby="brief-title">' +
      '<a class="back-link" href="#/games">' + GZ.art.icon('arrowLeft') + 'All games</a>' +
      '<div class="brief__grid">' +
      '<div class="brief__text">' +
      '<p class="kicker">Game ' + (index + 1) + ' of 4 · up to 100 points</p>' +
      '<div class="brief__title"><h1 id="brief-title">' + GZ.ui.esc(game.name) + '</h1>' +
      (hasBest ? '<span class="chip chip--soft">Your best ' + best + ' / 100</span>' : '') + '</div>' +
      '<p class="brief__objective">' + GZ.ui.esc(game.objective) + '</p>' +
      '<p class="note">' + GZ.art.icon('info') + '<span>' + GZ.ui.esc(GZ.ui.scoreSharingNotice()) + '</span></p>' +
      '<h2 class="brief__subhead">How to play</h2>' +
      '<ul class="rules">' + rules + '</ul>' +
      '<h2 class="brief__subhead">Controls</h2>' +
      '<div class="controls-line">' + controls + '</div>' +
      '<p class="note">' + GZ.art.icon('info') + '<span><strong>Rules v2.0.</strong> ' +
      GZ.ui.esc(game.note.replace(/^Scoring:\s*/, '')) + '</span></p>' +
      '</div>' +
      '<aside class="demo-board" aria-label="Interface preview">' +
      '<div class="demo-board__head"><span>Interface preview</span><b>' + GZ.ui.esc(game.name) + '</b></div>' +
      '<div class="demo-board__stage">' + (DEMOS[game.id] || '') + '</div>' +
      '<ul class="demo-board__legend">' + legend + '</ul>' +
      '</aside>' +
      '</div>' +
      '<div class="brief__actions">' +
      '<a class="btn btn--ghost" href="#/games">' + GZ.art.icon('arrowLeft') + 'Back to games</a>' +
      '<div class="brief__actions-right">' +
      '<span class="dim" style="font-size:var(--text-sm)">' + GZ.ui.esc(game.skill) + '</span>' +
      '<a class="btn btn--primary btn--accent" href="#/play/' + game.id + '">Start game ' + GZ.art.icon('play') + '</a>' +
      '</div>' +
      '</div>' +
      '</section></div>';
  }

  GZ.screens.instructions = { render: render };
})();
