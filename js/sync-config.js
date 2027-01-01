/* Optional shared leaderboard configuration. Firebase web keys identify the
   project; Firestore Security Rules, not this file, control database access. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  GZ.syncConfig = {
    enabled: true,
    projectId: 'game-zone-d5c33',
    apiKey: 'AIzaSyDab0UUvx0MuVgT8f_lhVRC5jDibEP6EuA',
    authDomain: 'game-zone-d5c33.firebaseapp.com',
    appId: '1:808594071021:web:b9f32f2639e4397390dbe4',
    collection: 'runs'
  };
})(typeof window !== 'undefined' ? window : globalThis);
