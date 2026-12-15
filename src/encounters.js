(function (SS) {
  'use strict';

  const E = SS.Enemies;

  // A battle is an encounter: one or more enemies plus the texts that belong to the fight as a
  // whole. Anything left out falls back to the data of the first enemy.
  //   enemies: [{ def, pos?, bubbleSide? }]
  //   finale:  lines spoken after the last killable enemy falls: { enemy: id, mood, text }
  SS.Encounters = {
    flowey: {
      id: 'flowey',
      label: 'Flowey',
      enemies: [{ def: E.flowey }],
    },

    sans: {
      id: 'sans',
      label: 'Sans',
      enemies: [{ def: E.sans }],
      winText: ['* YOU WON!\n* You earned 0 EXP and 0 G.\n* Sans left you with one last pun.'],
    },
  };
})(window.SS = window.SS || {});
