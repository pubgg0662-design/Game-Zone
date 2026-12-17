/* Settings repository: persisted user preferences. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.repos = GZ.repos || {};

  GZ.repos.settings = {
    get: function (doc) {
      return doc.settings;
    },
    setSound: function (doc, on) {
      doc.settings.soundEnabled = !!on;
      return doc.settings.soundEnabled;
    },
    setReducedMotion: function (doc, value) {
      doc.settings.reducedMotion = value === 'reduce' ? 'reduce' : 'system';
      return doc.settings.reducedMotion;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
