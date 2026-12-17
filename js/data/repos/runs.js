/* Game run repository: completed runs only and unique ids. History is pruned after best-score references are updated. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});
  GZ.repos = GZ.repos || {};
  var config = GZ.config;

  GZ.repos.runs = {
    get: function (doc, id) {
      for (var i = 0; i < doc.runs.length; i++) {
        if (doc.runs[i].id === id) return doc.runs[i];
      }
      return null;
    },

    exists: function (doc, id) {
      return !!GZ.repos.runs.get(doc, id);
    },

    add: function (doc, run) {
      if (GZ.repos.runs.exists(doc, run.id)) throw new Error('This run was already saved.');
      doc.runs.push(run);
      /* Keep the new row until scoringService has attached any best-score link. */
      GZ.repos.runs.prune(doc, run.id);
      return run;
    },

    /* Keeps history bounded by removing the oldest runs that are not any
       player's current best run. Best runs and leaderboard data are never pruned. */
    prune: function (doc, preserveRunId) {
      var limit = config.MAX_RUNS_STORED || 500;
      if (doc.runs.length <= limit) return 0;
      var protectedIds = Object.create(null);
      if (preserveRunId) protectedIds[preserveRunId] = true;
      doc.bestScores.forEach(function (best) {
        if (best.bestRunId) protectedIds[best.bestRunId] = true;
      });
      var removed = 0;
      for (var i = 0; i < doc.runs.length && doc.runs.length > limit; ) {
        if (protectedIds[doc.runs[i].id]) {
          i++;
          continue;
        }
        doc.runs.splice(i, 1);
        removed++;
      }
      return removed;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
