# GAMEZONE — Offline Arcade

GAMEZONE is a browser-based arcade project for a school computer exhibition. It brings four short mini-games into one application so visitors can play on a shared device, earn scores, and compare their results on a local leaderboard.

The project is built with **HTML, CSS, and vanilla JavaScript**. Its core gameplay and assets are designed to run locally without requiring an online account or a live game service.

## Games

| Game | How to play |
| --- | --- |
| **Memory Match** | Reveal cards and find matching pairs. Higher levels introduce larger card sets. |
| **Reflex Rush** | Wait for the signal, then react as quickly as possible. Early reactions are treated as false starts. |
| **Brain Twister** | Solve timed logic puzzles, number patterns, and riddles across multiple difficulty levels. |
| **Flag Master** | Identify countries from locally bundled flag artwork, with difficulty tiers. |

## Features

- Four mini-games in one arcade-style interface.
- Local player profiles using nicknames or guest play.
- Per-game scores and personal-best tracking.
- Combined score out of **400**, calculated from a player's best result in each game.
- Achievement titles based on the combined score.
- Local individual-game and overall leaderboards.
- Local persistence, backup and restore support in the application data layer.
- Bundled flag SVGs, fonts, and Brain Twister question data.
- Sound controls, instructions, results, replay, and visitor/session flows.
- Automated tests for game engines, scoring, storage, achievements, leaderboards, and Phase 3 integration behaviour.

## Achievement levels

The combined score uses the ranges defined in the project plan:

| Combined score | Achievement |
| ---: | --- |
| 0–79 | Rookie Player |
| 80–159 | Quick Learner |
| 160–239 | Brain Challenger |
| 240–319 | Arcade Pro |
| 320–379 | Master Gamer |
| 380–400 | GAMEZONE Champion |

A final combined ranking is intended for visitors who have completed all four games. Individual game boards can show a player's best result for that game.

## Technology

- HTML5
- CSS
- Vanilla JavaScript
- Browser local storage / local data adapter
- Node.js built-in test runner for the test suite

There is no required cloud backend or account service for core gameplay. Player records and scores are stored on the device running the application.

## Run locally

The app is made from static files. From the repository root, start a local static server:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

A local server is recommended for consistent browser behaviour when loading scripts and assets. Do not use a CDN or remote service as a substitute for the bundled files.

## Run tests

The test suite uses Node.js's built-in test runner:

```bash
node --test tests/*.test.js
```

Run an individual test file when diagnosing a specific area:

```bash
node --test tests/brain.test.js
node --test tests/leaderboard.test.js
node --test tests/storage.test.js
node --test tests/phase3.test.js
```

## Project structure

```text
.
├── index.html
├── assets/
│   ├── art/
│   ├── flags/
│   └── fonts/
├── css/
│   ├── tokens.css
│   ├── base.css
│   ├── components.css
│   ├── screens.css
│   └── games.css
├── js/
│   ├── core/
│   ├── data/
│   │   ├── repos/
│   │   └── storage/
│   ├── engines/
│   │   ├── memory/
│   │   ├── reflex/
│   │   ├── brain/
│   │   └── flag/
│   ├── games/
│   ├── screens/
│   ├── services/
│   ├── app.js
│   ├── store.js
│   ├── ui.js
│   ├── art.js
│   └── audio.js
└── tests/
```

## Offline use

Core gameplay is intended to work without Wi-Fi or mobile data. Keep required fonts, images, flags, questions, and scripts bundled in the project. Before an exhibition, test the complete app on the actual laptop with networking disabled, including first launch, all four games, score saving, leaderboard updates, and a browser restart.

## Data and privacy

- Use a nickname, initials, or guest identity; do not collect personal contact details.
- Scores and player records are local to the device and are not synchronised to a cloud leaderboard.
- Back up local records before clearing browser data or resetting the device.
- A local leaderboard is suitable for friendly exhibition play, not tamper-proof competitive ranking.

## Project status

This repository contains the application source, game engines, local data, assets, and automated tests. The presence of tests does not by itself guarantee that every feature has been manually verified on the exhibition device. Run the test suite and complete an offline rehearsal before presenting GAMEZONE.

## Project plan

The original project was designed for a school computer exhibition: four quick games, local high scores, score-based player titles, and offline operation. See the project plan supplied separately with the project for the original requirements.
