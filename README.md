# GAMEZONE

[![Automated tests](https://github.com/pubgg0662-design/Game-Zone/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/pubgg0662-design/Game-Zone/actions/workflows/tests.yml)

GAMEZONE is a browser-based arcade application containing four mini-games: Memory Match, Reflex Rush, Brain Twister, and Flag Master. It is designed for offline use on a shared computer, with player profiles, local scores, achievements, and leaderboards.

The application uses HTML, CSS, and vanilla JavaScript. Game logic and required assets are included in the repository. Core gameplay does not require an account, cloud backend, or external game service.

## Games

| Game | Description |
| --- | --- |
| **Memory Match** | Find matching pairs across three boards with increasing numbers of pairs. |
| **Reflex Rush** | React to a visual signal across five timed attempts. Early inputs are treated as false starts. |
| **Brain Twister** | Answer ten timed questions covering number patterns, logic, and riddles. |
| **Flag Master** | Identify countries from ten flags across three difficulty levels. |

## Features

- Four independent mini-games in one application.
- Player profiles with nickname and guest options.
- Per-game scores and personal-best tracking.
- Combined score out of **400**, based on the best score in each game.
- Achievement levels based on combined score.
- Individual-game and overall leaderboards.
- Local data persistence and an optional shared leaderboard that syncs completed scores when online.
- Backup export, validation, import, and reset.
- Bundled flag artwork, fonts, and question data.
- Sound controls, instructions, results, and replay.
- Automated tests for game engines, scoring, storage, achievements, leaderboards, backup validation, and application integration.

## Scoring and achievements

Each game has a maximum score of 100. The combined score is calculated from the player's best score in each of the four games.

| Combined score | Achievement |
| ---: | --- |
| 0–79 | Rookie Player |
| 80–159 | Quick Learner |
| 160–239 | Brain Challenger |
| 240–319 | Arcade Pro |
| 320–379 | Master Gamer |
| 380–400 | GAMEZONE Champion |

The overall leaderboard includes players with a saved best score in all four games. Individual leaderboards show the best result for the selected game.

## Technology

| Technology | Purpose |
| --- | --- |
| HTML5 | Defines the application structure and interface elements. |
| CSS | Controls layout, styling, responsive presentation, and animations. |
| Vanilla JavaScript | Implements navigation, game logic, scoring, state management, and application behaviour without a frontend framework. |
| Browser local storage | Persists player records, scores, settings, and related data on the current device and browser profile. |
| Node.js test runner | Runs the automated test suite without requiring an additional test framework. |
| Python HTTP server | Serves the static application files locally during development and testing. |

## Requirements

- A modern browser, such as a current version of Chrome, Edge, or Firefox.
- Python 3 for the local development server.
- Node.js for running the automated tests.

The application is made from static files and does not require a build step or package installation for normal browser use.

## Run locally

From the repository root, start the local server.

**Linux and macOS**

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

**Windows PowerShell**

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Open the following address in a browser:

```text
http://127.0.0.1:8000
```

Keep the terminal window open while using the application. Stop the server with `Ctrl+C`.

## Run automated tests

The test suite uses Node.js's built-in test runner.

```bash
node --test tests/*.test.js
```

Individual test files can be run separately:

```bash
node --test tests/brain.test.js
node --test tests/leaderboard.test.js
node --test tests/storage.test.js
node --test tests/phase3.test.js
```

## Automated test status

The GitHub Actions workflow completed successfully on the `main` branch on **17 December 2026**.

- 115 tests passed.
- 0 tests failed.
- 0 tests were skipped.

[View the successful workflow run](https://github.com/pubgg0662-design/Game-Zone/actions/runs/50058464399).

Automated tests verify the behaviours covered by the test suite. They do not replace manual testing on each target browser, operating system, or exhibition device.

## Offline operation

The application includes its game scripts, question data, fonts, and artwork locally. Core gameplay is designed to operate without an internet connection. The local server serves the application files. With shared leaderboard sync enabled, the application queues completed runs locally and uses Firebase Firestore to share them when internet access is available. Core gameplay remains offline-capable.

## Data storage and privacy

- Player records, scores, settings, and leaderboard data are stored in the current browser profile on the current device.
- Shared leaderboard sync is enabled in the distributed configuration. Completed runs can upload the nickname (or guest label), score, game, timing and version information, source platform, and identifiers for the run, player and anonymous Firebase account. Other players can view shared scores; use a nickname rather than a real name.
- Offline runs queue for sync after reconnecting. Selecting the **This device** leaderboard view changes the display only; it does not disable score sharing.
- Reset clears records and pending uploads on this device, not scores already shared.
- Clearing browser data or using a different browser profile may make existing records unavailable.
- Backup export and import are provided for transferring or preserving local records.
- Nicknames, initials, or guest identities should be used instead of personal contact information.

## Security and limitations

- A Content Security Policy restricts the sources from which the application can load scripts, images, fonts, and other resources.
- Backup imports are checked for schema, record relationships, timestamps, score consistency, and file size before being accepted.
- There is no server-side identity verification or score validation.
- The automated workflow runs the Node.js test suite on Ubuntu. Other operating systems can serve the static application in a modern browser, but platform-specific behaviour should be verified on the intended devices.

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
│   ├── engines/
│   ├── games/
│   ├── screens/
│   ├── services/
│   ├── app.js
│   ├── store.js
│   ├── ui.js
│   └── audio.js
└── tests/
```
