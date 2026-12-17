# GAMEZONE — Interaction and motion principles

The motion system follows the `animate` skill’s decisions: first decide whether something should move, name the purpose, then use the cheapest tool that fits.

## The gate

| Frequency | Decision |
|---|---|
| Gameplay feedback (flip, match, signal, answer) | Animate. It is state, not decoration. |
| Screen changes (welcome → list → rules → game) | Short fade and rise, 200–240 ms. |
| Hover on a plate or button | 2 px lift, 120–200 ms, pointer devices only. |
| Every tap | 100 ms press, shadow collapses. |
| Waiting for a reflex signal | One slow breathing target. No other motion. |
| Achievement reveal | One orchestrated 320 ms reveal per results screen. |
| Continuous background loops | None. |

Nothing animates behind an active reflex or quiz timer except the timer itself.

## Named purposes

- **Feedback** — button press, card flip, answer selection.
- **State indication** — reflex panel turns yellow, correct answer turns pine, wrong answer turns tomato, timer low turns red.
- **Spatial consistency** — the results screen replaces the stage; the page fades and rises 6 px so the change is not a teleport.
- **Delight** — only the achievement stamp, once per run.

## Ingredients

| Element | Tool | Property | Curve | Duration |
|---|---|---|---|---|
| Button hover | CSS transition | transform, box-shadow | `cubic-bezier(0.23, 1, 0.32, 1)` | 120–200 ms |
| Button press | CSS transition | transform, box-shadow | same | 80–120 ms |
| Game plate hover | CSS transition | transform, box-shadow, SVG scale | same | 200 ms |
| Card flip | CSS 3D transition | transform: rotateY | same | 340 ms |
| Card mismatch | CSS keyframes | rotate | same | 300 ms |
| Reflex signal | CSS transition | background-color, color, border-color | linear | 120 ms |
| Timer fill | CSS transition | transform: scaleX | linear | 120 ms |
| Dialog | CSS animation | opacity, transform | `cubic-bezier(0.23, 1, 0.32, 1)` | 200 ms |
| Reward stamp | CSS animation | opacity, transform: scale | `cubic-bezier(0.23, 1, 0.32, 1)` | 320 ms |
| Screen mount | CSS animation | opacity, translateY(6px) | `cubic-bezier(0.23, 1, 0.32, 1)` | 220 ms |

Only `transform` and `opacity` are animated, with `background-color` and `color` for state feedback. Width, height, margin and top are never animated.

## Never

- `transition: all`
- `scale(0)` entrances; the reward starts at 1.05, not zero
- `ease-in` on an interface transition
- Hover movement on touch screens
- Animation on the pause/restart buttons beyond press feedback
- A looping animation behind a game timer

## Reduced motion

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

The state still changes; only the movement goes. The card still reveals its face, the reflex panel still changes colour, and the achievement still appears.

## Focus and keyboard

- Focus ring: 3 px marigold, 3 px offset.
- On the dark stage an extra 2 px screen-coloured ring separates the marigold from the panel.
- `:focus-visible` only, so a mouse click does not leave a ring.
- Dialogs are native, so focus is trapped and Escape closes them (or resumes the game).
- Game keys: Enter/Space on cards and the reflex panel, 1–4 for quizzes, Escape for pause.

## Sound

- WebAudio cues, generated locally: click, flip, match, miss, tick, early, signal, correct, wrong, start, win.
- Short, low volume, sine/triangle dominated. No loop starts automatically.
- A single mute control appears in the header and in every stage bar. The preference is saved in local storage.
- Sound is incidental. No game state depends on it.
