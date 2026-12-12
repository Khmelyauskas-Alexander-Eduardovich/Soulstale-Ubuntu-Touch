(function (SS) {
  'use strict';

  const { CFG, Assets, Input } = SS;

  const GRAVITY = 720;
  const JUMP_SPEED = 270;
  const JUMP_CUT_SPEED = 80; // releasing the key early cuts the jump short
  const SLAM_SPEED = 380; // speed when the soul is thrown to the ground on turning blue
  const SLAM_THRESHOLD = 200;

  class Soul {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.visible = false;
      this.invincible = 0;
      this.mode = 'red';
      this.vy = 0;
      this.slammed = false; // set when the blue soul hits the ground hard; the battle reads it
    }

    place(x, y) {
      this.x = x;
      this.y = y;
    }

    // 'red' moves freely, 'blue' is pulled down by gravity and can jump.
    setMode(mode, { slam = false } = {}) {
      this.mode = mode;
      this.vy = mode === 'blue' && slam ? SLAM_SPEED : 0;
    }

    // `bounds` is the inner area the soul must stay inside: { x, y, w, h }.
    update(dt, bounds) {
      const half = CFG.SOUL.size / 2;
      this.x += Input.axis('left', 'right') * CFG.SOUL.speed * dt;
      this.x = SS.clamp(this.x, bounds.x + half, bounds.x + bounds.w - half);

      if (this.mode === 'blue') this.updateBlue(dt, bounds, half);
      else this.y = SS.clamp(this.y + Input.axis('up', 'down') * CFG.SOUL.speed * dt, bounds.y + half, bounds.y + bounds.h - half);

      if (this.invincible > 0) this.invincible = Math.max(0, this.invincible - dt);
    }

    updateBlue(dt, bounds, half) {
      const floor = bounds.y + bounds.h - half;
      const ceiling = bounds.y + half;

      if (this.y >= floor - 0.01 && this.vy >= 0 && Input.down('up')) this.vy = -JUMP_SPEED;
      if (this.vy < -JUMP_CUT_SPEED && !Input.down('up')) this.vy = -JUMP_CUT_SPEED;

      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;

      if (this.y >= floor) {
        if (this.vy > SLAM_THRESHOLD) this.slammed = true;
        this.y = floor;
        this.vy = 0;
      } else if (this.y <= ceiling) {
        this.y = ceiling;
        this.vy = Math.max(0, this.vy);
      }
    }

    hurt(time = CFG.INVINCIBLE_TIME) {
      this.invincible = time;
    }

    draw(ctx) {
      if (!this.visible) return;
      // Blink while invincible.
      if (this.invincible > 0 && Math.floor(this.invincible * 16) % 2 === 1) return;

      const img = Assets.get(this.mode === 'blue' ? 'soul/heart_blue' : 'soul/heart');
      ctx.drawImage(img, Math.round(this.x - img.width / 2), Math.round(this.y - img.height / 2));
    }
  }

  SS.Soul = Soul;
})(window.SS = window.SS || {});
