# GAMEZONE — Tested Offline Arcade

[![GAMEZONE tests](https://github.com/pubgg0662-design/Game-Zone/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/pubgg0662-design/Game-Zone/actions/workflows/tests.yml)

GAMEZONE is an offline, browser-based arcade built for a school computer exhibition. It brings four short games into one application so visitors can play on a shared device, earn scores, and compare their results on a local leaderboard.

**Project status: tested application build — not a prototype.** The maintained `main` branch includes the security-hardening and cleanup changes, and its automated test suite runs in GitHub Actions.

The application is built with **HTML, CSS, and vanilla JavaScript**. Core gameplay and assets are bundled locally; no account, cloud backend, or live game service is required.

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
- Individual-game and overall local leaderboards.
- Local persistence, backup, and restore support.
- Bundled flag SVGs, fonts, and Brain Twister question data.
- Sound controls, instructions, results, replay, and visitor/session flows.
- Automated tests covering game engines, scoring, storage, achievements, leaderboards, backup validation, and integration behaviour.

## Achievement levels

The combined score uses these ranges:

| Combined score | Achievement |
| ---: | --- |
| 0–79 | Rookie Player |
| 80–159 | Quick Learner |
| 160–239 | Brain Challenger |
| 240–319 | Arcade Pro |
| 320–379 | Master Gamer |
| 380–400 | GAMEZONE Champion |

The overall ranking includes players who have a saved best score in all four games. Individual game boards show a player's best result for the relevant game.

## Technology

- HTML5
- CSS
- Vanilla JavaScript
- Browser local storage and a local data adapter
- Node.js built-in test runner

There is no required cloud backend or account service for core gameplay. Player records and scores are stored in the browser on the device running the application.

## Run locally

The application is made from static files. From the repository root, start a local server:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open the application at:

```text
http://127.0.0.1:8000
```

A local server is recommended for consistent browser behaviour when loading scripts and assets. The application does not need a CDN or remote service for core gameplay.

## Run automated tests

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

### Latest verified automated test result

The GitHub Actions run on the `main` branch completed successfully on **17 December 2026**:

- **115 tests passed**
- **0 tests failed**
- **0 tests skipped**

[View the successful GitHub Actions run](https://github.com/pubgg0662-design/Game-Zone/actions/runs/50058464399).

The workflow runs the test suite on pushes to `main` and pull requests. Passing automated tests verifies the behaviours covered by those tests; it is not a guarantee that every browser, phone, or exhibition setup has been manually tested.

## Mobile browser preview on a local network

You can preview GAMEZONE on a phone without publishing it to a hosting service. Connect the laptop and phone to the same trusted Wi-Fi or phone hotspot, then run this from the repository root:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

Find the laptop's local network IP address:

```bash
hostname -I
```

Open `http://<laptop-ip>:8000` in the phone's browser. Keep the server running while testing. This is a local browser preview, not an Android APK; touch controls and device-specific behaviour should be checked on the target phone.

## Offline use

Core gameplay is designed to work without Wi-Fi or mobile data. Required fonts, images, flags, questions, and scripts are bundled with the project. For an exhibition, rehearse on the actual device with networking disabled and verify first launch, all four games, score saving, leaderboard updates, backup and restore, and a browser restart.

## Data, privacy, and limitations

- Use a nickname, initials, or guest identity; do not enter personal contact details.
- Scores and player records are stored locally and are not synchronised to a cloud leaderboard.
- Each browser profile and device has its own local records; scores do not automatically transfer between a laptop and a phone.
- Back up local records before clearing browser data or resetting the device.
- The local leaderboard is intended for friendly play. Because the application runs entirely on the user's device, a person with access to browser developer tools or local storage can alter local data; scores are not tamper-proof competitive results.
- Backup import validation helps reject malformed or inconsistent data, but it does not turn local scores into server-verified results.

## Project status

GAMEZONE is maintained as a tested offline arcade application, not an experimental prototype. The current automated suite is green on the default branch. Manual checks should still be repeated on the specific laptop, browser, phone, or exhibition hardware that will be used, especially after changes to gameplay, storage, or layout.
