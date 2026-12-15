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

  // Gamepad (standard mapping): d-pad or left stick to move, A = confirm, B = cancel, Start = back.
  const PAD_BUTTONS = {
    0: 'confirm', 1: 'cancel', 2: 'cancel', 3: 'confirm',
    9: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right',
  };
  const STICK_DEADZONE = 0.5;

  const held = new Set(); // keyboard
  const padHeld = new Set(); // gamepad
  const justPressed = new Set();

  SS.Input = {
    attach(target) {
      target.addEventListener('keydown', (e) => {
        const action = codeToAction[e.code];
        if (!action) return;
        e.preventDefault();
        SS.Audio.unlock();
        if (!e.repeat && !held.has(action) && !padHeld.has(action)) justPressed.add(action);
        held.add(action);
      });

      target.addEventListener('keyup', (e) => {
        const action = codeToAction[e.code];
        if (action) held.delete(action);
      });

      target.addEventListener('blur', () => {
        held.clear();
        padHeld.clear();
        justPressed.clear();
      });
    },

    // Reads the first connected gamepad. Call once per simulation step, before the scene updates.
    poll() {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = Array.from(pads).find((p) => p && p.connected);
      const now = new Set();

      if (pad) {
        pad.buttons.forEach((button, index) => {
          if (button.pressed && PAD_BUTTONS[index]) now.add(PAD_BUTTONS[index]);
        });
        const [x = 0, y = 0] = pad.axes;
        if (x < -STICK_DEADZONE) now.add('left');
        if (x > STICK_DEADZONE) now.add('right');
        if (y < -STICK_DEADZONE) now.add('up');
        if (y > STICK_DEADZONE) now.add('down');
      }

      for (const action of now) {
        if (!padHeld.has(action) && !held.has(action)) justPressed.add(action);
      }
      padHeld.clear();
      for (const action of now) padHeld.add(action);
    },

    // Is the action currently held?
    down(action) {
      return held.has(action) || padHeld.has(action);
    },

    // Was the action pressed during this frame?
    pressed(action) {
      return justPressed.has(action);
    },

    // Axis helper: -1, 0 or 1.
    axis(negative, positive) {
      return (this.down(positive) ? 1 : 0) - (this.down(negative) ? 1 : 0);
    },

    // Call once per simulation step, after everything has read the input.
    endFrame() {
      justPressed.clear();
    },
  };
})(window.SS = window.SS || {});
