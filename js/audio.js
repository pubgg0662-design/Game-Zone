/* GAMEZONE sound: small synthesised cues, generated in the browser.
   No audio files, so nothing can fail to load offline. */
(function () {
  var GZ = (window.GZ = window.GZ || {});
  var enabled = true;
  var ctx = null;

  var CUES = {
    click: [{ f: 260, d: 0.05, type: 'triangle', g: 0.05 }],
    flip: [{ f: 340, d: 0.07, type: 'triangle', g: 0.05, slide: 420 }],
    match: [{ f: 660, d: 0.08, type: 'sine', g: 0.06 }, { f: 880, d: 0.12, type: 'sine', g: 0.055, t: 0.07 }],
    miss: [{ f: 220, d: 0.14, type: 'sawtooth', g: 0.035, slide: 140 }],
    tick: [{ f: 900, d: 0.035, type: 'square', g: 0.02 }],
    early: [{ f: 160, d: 0.22, type: 'sawtooth', g: 0.04, slide: 110 }],
    signal: [{ f: 520, d: 0.06, type: 'square', g: 0.04 }, { f: 780, d: 0.09, type: 'square', g: 0.035, t: 0.06 }],
    correct: [{ f: 580, d: 0.07, type: 'sine', g: 0.05 }, { f: 760, d: 0.1, type: 'sine', g: 0.045, t: 0.06 }],
    wrong: [{ f: 210, d: 0.16, type: 'triangle', g: 0.045, slide: 150 }],
    start: [{ f: 330, d: 0.08, type: 'triangle', g: 0.045 }, { f: 495, d: 0.12, type: 'triangle', g: 0.04, t: 0.07 }],
    win: [
      { f: 523, d: 0.1, type: 'sine', g: 0.055 },
      { f: 659, d: 0.1, type: 'sine', g: 0.055, t: 0.1 },
      { f: 784, d: 0.1, type: 'sine', g: 0.055, t: 0.2 },
      { f: 1046, d: 0.22, type: 'sine', g: 0.05, t: 0.3 }
    ]
  };

  function ensureContext() {
    if (ctx) return ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch (error) {
      ctx = null;
    }
    return ctx;
  }

  function tone(spec) {
    var audio = ctx;
    if (!audio) return;
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    var now = audio.currentTime + (spec.t || 0);
    osc.type = spec.type || 'sine';
    osc.frequency.setValueAtTime(spec.f, now);
    if (spec.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.slide), now + spec.d);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(spec.g || 0.05, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.d);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + spec.d + 0.03);
  }

  var audio = {
    setEnabled: function (on) {
      enabled = !!on;
    },
    isEnabled: function () {
      return enabled;
    },
    /* Call once from a user gesture so the browser allows playback. */
    unlock: function () {
      var audioCtx = ensureContext();
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
    },
    play: function (name) {
      if (!enabled) return;
      var cue = CUES[name];
      if (!cue) return;
      var audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
      cue.forEach(tone);
    }
  };

  GZ.audio = audio;
})();
