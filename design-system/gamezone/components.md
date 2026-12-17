# GAMEZONE — Component conventions

This file records the markup patterns used by the runtime. All classes live in `css/components.css`, `css/screens.css` and `css/games.css`.

## Buttons

```html
<a class="btn btn--primary btn--large" href="#/games">Press start <span class="key">Enter</span></a>
<button class="btn btn--ghost" type="button">Back to games</button>
<button class="btn btn--quiet btn--small" type="button">Reset for the next visitor</button>
```

- Use `<a>` for navigation, `<button type="button">` for actions. There are no clickable divs.
- Minimum height is 44 px. Small buttons keep a 40 px target on mobile.
- One primary action per view. Secondary actions use paper, ghost or quiet styles.
- Hard shadow in ink. Shadows grow on hover on pointer devices and collapse on press.
- `btn--accent` takes the current game colour; it is only used for a game start action.
- Buttons on the dark stage use `btn--on-dark` or the global `.btn` with the stage overrides already defined.

## Keycaps

```html
<span class="key">Space</span>
```

- 1.5 px border with a 3 px bottom edge. Small, semi-transparent.
- Only in a real control hint. Never decorative.

## Chips and tags

```html
<span class="chip">Best total</span>
<span class="chip chip--soft"><i class="chip__dot"></i>Memory</span>
<span class="chip chip--sample">Sample data</span>
<span class="tag">Demo build</span>
```

- `chip` is a neutral label with an ink border.
- `chip--soft` takes the game soft colour and its ink-safe text colour. It needs an ancestor with `data-game`.
- `chip--sample` uses a dashed border. It marks demo leaderboard data.
- The tag is for build or status labels. It is not interactive.

## Cabinet plate (game list)

```html
<li class="cabinet-row" data-game="memory">
  <a class="cabinet-row__link js-hover-lift" href="#/how/memory">
    <span class="cabinet-row__art" aria-hidden="true"><!-- inline SVG --></span>
    <span class="cabinet-row__body">
      <span class="cabinet-row__name">Memory Match</span>
      <span class="cabinet-row__blurb">Flip two cards. Keep the pairs you find.</span>
      <span class="cabinet-row__skill">Memory and focus</span>
    </span>
    <span class="cabinet-row__side">
      <span class="best-chip">Best on this laptop 92 / 100</span>
      <span class="cabinet-row__cta">How to play</span>
    </span>
  </a>
</li>
```

- The art tile is a fixed-height grid cell. Its SVG is absolutely positioned so the illustration cannot grow the row.
- The whole plate is one link. Hover lifts the plate 2 px and grows the shadow.
- On mobile, the best score is hidden and the action becomes an arrow.

## Stage bar (gameplay)

```html
<header class="stage-bar">
  <h1 class="stage-bar__id">…</h1>
  <div class="hud">
    <div class="hud__item">
      <span class="hud__label">Score</span>
      <span class="hud__value hud__value--game">0</span>
    </div>
  </div>
  <div class="stage-bar__tools">
    <button class="tool-btn" data-action="pause">…</button>
    <button class="tool-btn" data-action="restart">…</button>
    <button class="tool-btn" data-sound-toggle>…</button>
    <button class="tool-btn" data-action="home">…</button>
  </div>
</header>
```

- Built by `GZ.ui.stageBar()`. HUD items use `data-hud="key"` so the game can update one value.
- The game name is the screen `h1`.
- Tool labels hide under 900 px; icons keep their accessible names.
- Pause opens a native dialog. Restart reloads the stage. Home returns to the welcome screen. “Back to games” in the dialog returns to the list.

## Timer meter

```html
<div class="meter"><div class="meter__fill" style="transform: scaleX(0.6)"></div></div>
```

- Fill is a block element with `transform-origin: left center`. Never animate width.
- `data-low="true"` turns the fill tomato.

## Dialog

```js
GZ.ui.modal({
  eyebrow: 'Memory Match',
  title: 'Round paused',
  body: 'The clock is stopped…',
  actions: [
    { label: 'Resume', value: 'resume', variant: 'btn--primary' },
    { label: 'Restart round', value: 'restart' },
    { label: 'Back to games', value: 'quit' }
  ]
}).result.then(handleChoice);
```

- Native `<dialog>` + `showModal()` for focus trapping and Escape.
- Actions stack vertically at full width. The first action is focused.
- Destructive confirms put the safe action first and the destructive action in the ink style.
- `overscroll-behavior: contain` on the dialog.

## Score table

- `<table class="score-table">` with real `<thead>`, `<th scope="col">` and `<tbody>`.
- Rank is a display numeral. Initials use display 700 with letter spacing. Score is right aligned and tabular.
- The date column hides under 760 px. The game column hides under 560 px.
- Sample rows carry `data-sample="true"` and sit in a separate dashed block with a visible “Sample data” chip and an explanatory line.

## Empty state

```html
<div class="empty">
  <svg class="ico">…</svg>
  <h3>The board is empty</h3>
  <p>Play any game, save your initials, and your name lands here.</p>
  <a class="btn btn--primary btn--small" href="#/how/memory">Play now</a>
</div>
```

- Always states what is missing and what to do next.
- Never fakes content to fill the space.

## Reward stamp (results)

- Dark card, 2 px ink border, 7 px hard shadow, −0.9° tilt on desktop.
- Shows the achievement name, the exact message from the plan, and the combined total.
- Reveals once with a 320 ms scale-and-fade. Static under reduced motion.

## Notes

- Dashed 1.5 px border, paper-raised at 60 %, info icon.
- Used for provisional scoring and for honest system messages (storage blocked, demo build).
