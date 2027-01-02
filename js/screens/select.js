/* Game selection screen: four cabinet plates. */
(function () {
  'use strict';
  var GZ = window.GZ;
  GZ.screens = GZ.screens || {};

  function render(root) {
    var summary = GZ.store.summary();
    var bests = summary ? summary.bests : {};
    var ach = GZ.achievements.evaluate(bests);

    var rows = GZ.games
      .map(function (game) {
        var hasScore = Object.prototype.hasOwnProperty.call(bests, game.id);
        var best = bests[game.id];
        return (
          '<li class="cabinet-row" data-game="' + game.id + '">' +
          '<a class="cabinet-row__link js-hover-lift" href="#/how/' + game.id + '">' +
          '<span class="cabinet-row__art" aria-hidden="true">' + GZ.art.gameArt(game.id) + '</span>' +
          '<span class="cabinet-row__body">' +
          '<span class="cabinet-row__name">' + GZ.ui.esc(game.name) + '</span>' +
          '<span class="cabinet-row__blurb">' + GZ.ui.esc(game.short) + '</span>' +
          '<span class="cabinet-row__skill">' + GZ.art.icon('spark') + GZ.ui.esc(game.skill) + '</span>' +
          '</span>' +
          '<span class="cabinet-row__side">' +
          '<span class="best-chip">' +
          '<span class="best-chip__label">' + (hasScore ? 'Your best' : 'No score yet') + '</span>' +
          '<span class="best-chip__value"' + (hasScore ? '' : ' data-empty="true"') + '>' +
          (hasScore ? best + '<small>/100</small>' : '—') + '</span></span>' +
          '<span class="cabinet-row__cta">How to play ' + GZ.art.icon('arrowRight') + '</span>' +
          '</span>' +
          '</a></li>'
        );
      })
      .join('');

    var metaTag = '';
    if (summary && ach.eligible) metaTag = '<span class="tag">' + GZ.ui.esc(ach.achievement.name) + '</span>';
    else if (summary) metaTag = '<span class="tag">Partial — ' + ach.gamesPlayed + ' of 4</span>';

    root.innerHTML =
      '<div class="shell">' +
      '<section class="select" aria-labelledby="select-title">' +
      '<div class="select__head">' +
      '<div><h1 id="select-title">Choose a game</h1>' +
      '<p>Every game is worth 100 points. Your best four scores add up to a total out of 400.</p>' +
      '<p class="select__visitor">' + (summary
        ? 'Playing as <b>' + GZ.ui.esc(summary.player.nickname) + '</b>.'
        : 'Nobody here yet. A guest visit starts when you start a game. <button class="link-btn" type="button" data-open-player>Enter a nickname</button>') +
      '</p><p class="note">' + GZ.art.icon('info') + '<span>' + GZ.ui.esc(GZ.ui.scoreSharingNotice()) + '</span></p></div>' +
      '<div class="select__meta">' +
      '<span class="chip">' + (summary && !ach.eligible ? 'Partial total' : 'Best total') + '</span>' +
      '<b>' + ach.total + '</b><span class="dim">/ 400</span>' +
      metaTag +
      '</div>' +
      '</div>' +
      '<ul class="cabinet-list">' + rows + '</ul>' +
      '</section></div>';
  }

  GZ.screens.select = { render: render };
})();
