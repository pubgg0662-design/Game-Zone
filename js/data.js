/* GAMEZONE game metadata. Achievement tiers live in the achievement service,
   questions in data/questions.js and countries in data/countries.js. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  GZ.games = [
    {
      id: 'memory',
      name: 'Memory Match',
      skill: 'Memory and focus',
      short: 'Clear three boards of hidden pairs.',
      blurb: 'Three boards, from 4 pairs up to 8. Match pairs before each board clock runs out and keep mistakes low.',
      max: 100,
      objective: 'Clear all three boards before each board clock runs out. Fewer mistakes and a faster round give a higher score.',
      rules: [
        'Level 1 has 4 pairs, level 2 has 6 pairs and level 3 has 8 pairs.',
        'Click or tap a card, then a second card. A matching pair stays open.',
        'Wrong pairs turn back after a moment and cost 2 points.',
        'Each board has its own clock: 45, 60 and 80 seconds. If it runs out, the round ends with the pairs you found.',
        'Clear all three boards for the speed and clean-round bonuses. A round that runs out of time keeps pair points minus mistakes only.'
      ],
      controls: [
        { keys: ['Click', 'Tap'], label: 'flip a card' },
        { keys: ['Enter', 'Space'], label: 'flip the focused card' }
      ],
      note: 'Scoring: 4 points per pair, up to 18 for speed and 10 for clearing all boards with no mistakes, minus 2 per wrong pair. If a clock runs out, only pair points minus penalties count. Maximum 100.'
    },
    {
      id: 'reflex',
      name: 'Reflex Rush',
      skill: 'Reaction speed and attention',
      short: 'Five signals. Hit the yellow panel fast.',
      blurb: 'Five attempts. The panel waits a random moment, then turns yellow. A fast reaction earns more points.',
      max: 100,
      objective: 'Hit the yellow panel as fast as you can after it appears. Do not tap early.',
      rules: [
        'The panel stays dark for a random wait of 1.2 to 3 seconds.',
        'When it turns yellow, tap the panel or press Space.',
        'Tap before the signal: that attempt shows "Too early" and scores nothing.',
        'Five attempts in total. Each valid reaction earns up to 20 points: full points at 250 ms or faster, none at 800 ms or slower.'
      ],
      controls: [
        { keys: ['Click', 'Tap'], label: 'hit the panel' },
        { keys: ['Space'], label: 'hit the panel from the keyboard' }
      ],
      note: 'Scoring: 5 attempts, 0 to 20 points each from reaction time. Full points at 250 ms or faster, zero at 800 ms or slower. One fast reaction can add at most 20 points. Maximum 100.'
    },
    {
      id: 'brain',
      name: 'Brain Twister',
      skill: 'Logic and problem-solving',
      short: 'Ten puzzles. Logic, number patterns and riddles.',
      blurb: 'Ten short puzzles from three categories, from easier to harder. Answer before each timer ends, and answer quickly for a small bonus.',
      max: 100,
      objective: 'Answer ten puzzles correctly before each timer ends.',
      rules: [
        'Each puzzle has four answers and a 20 second timer.',
        'Puzzles mix number patterns, logic and riddles, starting easier and getting harder.',
        'A correct answer earns 8 points. Answer within 8 seconds for 2 extra points.',
        'A wrong answer or a timeout earns nothing.',
        'The round ends after ten puzzles. Questions do not repeat inside a round.'
      ],
      controls: [
        { keys: ['Click', 'Tap'], label: 'choose an answer' },
        { keys: ['1', '2', '3', '4'], label: 'choose an answer from the keyboard' }
      ],
      note: 'Scoring: 8 points per correct answer plus 2 for a fast correct answer within 8 seconds. Maximum 100. The question bank is local content.'
    },
    {
      id: 'flag',
      name: 'Flag Master',
      skill: 'Geography and general knowledge',
      short: 'Name the country behind each flag.',
      blurb: 'Ten flags from a local country set. Familiar flags come first, then moderate, then challenging.',
      max: 100,
      objective: 'Name each country from its flag before the timer ends.',
      rules: [
        'Ten flags: four familiar, four moderate and two challenging.',
        'Choose one of four country names.',
        'Time limits: 12 seconds for familiar, 14 for moderate and 16 for challenging.',
        'A correct answer earns 8 points, plus a fast bonus, plus 2 extra on challenging flags.'
      ],
      controls: [
        { keys: ['Click', 'Tap'], label: 'choose a country' },
        { keys: ['1', '2', '3', '4'], label: 'choose a country from the keyboard' }
      ],
      note: 'Scoring: familiar flags up to 9 points, moderate up to 10, challenging up to 12. Maximum 100.'
    }
  ];

  GZ.gameById = function (id) {
    for (var i = 0; i < GZ.games.length; i++) {
      if (GZ.games[i].id === id) return GZ.games[i];
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
