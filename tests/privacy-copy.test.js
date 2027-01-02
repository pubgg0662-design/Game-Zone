'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('score notice explains sharing even when player is offline, and discourages real names', () => {
  let enabled = true;
  const context = { GZ: { art: { icon: () => '' }, syncService: { isConfigured: () => enabled } } };
  vm.runInNewContext(read('js/ui.js'), context);
  assert.match(context.GZ.ui.scoreSharingNotice(), /nickname and completed scores can appear on the shared leaderboard when you reconnect/);
  assert.match(context.GZ.ui.scoreSharingNotice(), /not your real name/);
  enabled = false;
  assert.match(context.GZ.ui.scoreSharingNotice(), /Scores are saved on this device/);
  assert.doesNotMatch(context.GZ.ui.scoreSharingNotice(), /shared leaderboard/);
});

test('nickname and pre-game surfaces include the score-sharing notice', () => {
  for (const file of ['js/ui.js', 'js/screens/welcome.js', 'js/screens/select.js', 'js/screens/instructions.js', 'js/screens/results.js']) {
    assert.match(read(file), /scoreSharingNotice\(\)/, file);
  }
});

test('footer, leaderboard and reset do not promise local-only scores', () => {
  assert.match(read('index.html'), /nicknames and scores can sync when online/i);
  const board = read('js/screens/leaderboard.js');
  assert.match(board, /This device view does not turn off sharing/);
  assert.match(board, /Already-shared scores remain on the shared board/);
  assert.doesNotMatch(read('README.md'), /Data is not synchronised between devices/);
});
