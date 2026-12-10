(function (SS) {
  'use strict';

  const BINDINGS = {
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS'],
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    confirm: ['KeyZ', 'Enter'],
    cancel: ['KeyX', 'ShiftLeft', 'ShiftRight'],
    back: ['Escape'],
  };

  const codeToAction = {};
  for (const [action, codes] of Object.entries(BINDINGS)) {
    for (const code of codes) codeToAction[code] = action;
  }

  const held = new Set();
  const justPressed = new Set();

  SS.Input = {
    attach(target) {
      target.addEventListener('keydown', (e) => {
        const action = codeToAction[e.code];
        if (!action) return;
        e.preventDefault();
        SS.Audio.unlock();
        if (!e.repeat && !held.has(action)) justPressed.add(action);
        held.add(action);
      });

      target.addEventListener('keyup', (e) => {
        const action = codeToAction[e.code];
        if (action) held.delete(action);
      });

      target.addEventListener('blur', () => {
        held.clear();
        justPressed.clear();
      });
    },

    // Is the action currently held?
    down(action) {
      return held.has(action);
    },

    // Was the action pressed during this frame?
    pressed(action) {
      return justPressed.has(action);
    },

    // Axis helper: -1, 0 or 1.
    axis(negative, positive) {
      return (held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0);
    },

    // Call once per simulation step, after everything has read the input.
    endFrame() {
      justPressed.clear();
    },
  };
})(window.SS = window.SS || {});
