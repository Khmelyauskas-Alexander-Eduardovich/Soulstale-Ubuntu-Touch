(function (SS) {
  'use strict';

  const WIDTH = 640;
  const HEIGHT = 480;

  SS.CFG = {
    WIDTH,
    HEIGHT,
    STEP: 1 / 60,

    FONT_FAMILY: '"DTM-Mono", "DejaVu Sans Mono", "Courier New", monospace',
    FONT_SIZE: 26,
    LINE_HEIGHT: 36,
    TEXT_SPEED: 45, // characters per second

    // Enemy sprites are drawn at 2x, like in the original game.
    ENEMY_SCALE: 2,

    PLAYER: {
      name: 'FRISK',
      lv: 20,
      maxHp: 99,
      atk: 10,
      items: [
        { name: 'Monster Candy', heal: 10 },
        { name: 'Monster Candy', heal: 10 },
      ],
    },

    SOUL: { speed: 120, size: 16, hitRadius: 4 },
    INVINCIBLE_TIME: 1.0,

    // Karmic Retribution: poison damage that keeps draining HP (down to 1) after a hit.
    KR_TICK: 0.07, // seconds per HP drained
    HP_BAR_SCALE: 2, // pixels of HP bar per point of max HP

    BOX_BORDER: 5,
    BOX_LERP: 14,
    MENU_BOX: { x: 32, y: 250, w: 570, h: 135 },

    BUTTON_Y: 432,
    BUTTONS: [
      { id: 'fight', x: 32 },
      { id: 'act', x: 185 },
      { id: 'item', x: 345 },
      { id: 'mercy', x: 500 },
    ],

    TARGET: { width: 562, barSpeed: 510 },
  };

  // Bullet-phase box: horizontally centered, bottom edge fixed.
  SS.bulletBox = function (w, h) {
    const menu = SS.CFG.MENU_BOX;
    return { x: WIDTH / 2 - w / 2, y: menu.y + menu.h - h, w, h };
  };

  // Random picks without immediate repeats: shuffles the items, serves them all, then reshuffles.
  SS.createBag = function (items) {
    let queue = [];
    let last = null;
    return {
      next() {
        if (items.length === 0) return undefined;
        if (queue.length === 0) {
          queue = items.slice();
          for (let i = queue.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [queue[i], queue[j]] = [queue[j], queue[i]];
          }
          // Items are served from the end: never start a new round with the last one served.
          if (queue.length > 1 && queue[queue.length - 1] === last) {
            [queue[0], queue[queue.length - 1]] = [queue[queue.length - 1], queue[0]];
          }
        }
        last = queue.pop();
        return last;
      },
    };
  };

  SS.clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  SS.rand = (min, max) => min + Math.random() * (max - min);
  SS.randInt = (min, max) => Math.floor(SS.rand(min, max + 1));
})(window.SS = window.SS || {});
