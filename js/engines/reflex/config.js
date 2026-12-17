/* Reflex Rush configuration and explicit state list. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.engines = GZ.engines || {};

  GZ.engines.REFLEX_STATES = {
    IDLE: 'idle',
    PREPARING: 'preparing',
    WAITING: 'waiting',
    SIGNAL_ACTIVE: 'signal-active',
    TOO_EARLY: 'too-early',
    ATTEMPT_COMPLETE: 'attempt-complete',
    RESULTS: 'results'
  };

  GZ.engines.reflexConfig = {
    attempts: 5,
    readyMs: 350,
    minDelayMs: 1200,
    maxDelayMs: 3000,
    targetMs: 250,
    /* Phase 3 balancing: 800 ms zero point (was 1000 ms) brings a typical
       350 ms reaction to 16 points per attempt (80 total). See docs/GAME-BALANCING-REPORT.md. */
    maxMeasureMs: 800,
    pointsPerAttempt: 20,
    rulesVersion: 'reflex-v2.1'
  };
})(typeof window !== 'undefined' ? window : globalThis);
