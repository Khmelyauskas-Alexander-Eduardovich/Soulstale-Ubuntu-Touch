(function (SS) {
  'use strict';

  const { CFG, Assets, Input } = SS;

  const GRAVITY = 720;
  const JUMP_SPEED = 270;
  const JUMP_CUT_SPEED = 80; // releasing the key early cuts the jump short
  const SLAM_SPEED = 380; // speed when the soul is thrown at a wall
  const SLAM_THRESHOLD = 200;

  // The blue soul falls toward the wall its gravity points at, and jumps away from it.
  const GRAVITY_DIRS = {
    down: { x: 0, y: 1 },
    up: { x: 0, y: -1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const JUMP_KEY = { down: 'up', up: 'down', left: 'right', right: 'left' };
  const SPRITE_ANGLE = { down: 0, up: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };

  class Soul {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.visible = false;
      this.invincible = 0;
      this.mode = 'red';
      this.gravity = 'down';
      this.fall = 0; // speed toward the floor (the wall gravity points at)
      this.moving = false; // blue bones only hurt a soul that moves
      this.slammed = false; // set when the blue soul hits a wall hard; the battle reads it
    }

    place(x, y) {
      this.x = x;
      this.y = y;
    }

    // 'red' moves freely, 'blue' is pulled toward a wall by gravity and can jump.
    setMode(mode, { slam = false, gravity = 'down' } = {}) {
      this.mode = mode;
      this.gravity = gravity;
      this.fall = mode === 'blue' && slam ? SLAM_SPEED : 0;
    }

    // Throws the blue soul at another wall.
    slamTo(gravity) {
      this.gravity = gravity;
      this.fall = SLAM_SPEED;
    }

    // `bounds` is the inner area the soul must stay inside: { x, y, w, h }.
    update(dt, bounds) {
      const before = { x: this.x, y: this.y };
      const half = CFG.SOUL.size / 2;

      if (this.mode === 'blue') {
        this.updateBlue(dt, bounds, half);
      } else {
        this.x += Input.axis('left', 'right') * CFG.SOUL.speed * dt;
        this.y += Input.axis('up', 'down') * CFG.SOUL.speed * dt;
        this.x = SS.clamp(this.x, bounds.x + half, bounds.x + bounds.w - half);
        this.y = SS.clamp(this.y, bounds.y + half, bounds.y + bounds.h - half);
      }

      this.moving = Math.abs(this.x - before.x) + Math.abs(this.y - before.y) > 0.01;
      if (this.invincible > 0) this.invincible = Math.max(0, this.invincible - dt);
    }

    updateBlue(dt, bounds, half) {
      const dir = GRAVITY_DIRS[this.gravity];
      const vertical = dir.y !== 0;
      const sign = dir.x + dir.y;
      const lo = (vertical ? bounds.y : bounds.x) + half;
      const hi = (vertical ? bounds.y + bounds.h : bounds.x + bounds.w) - half;
      const floor = sign > 0 ? hi : lo;
      const ceiling = sign > 0 ? lo : hi;
      const key = JUMP_KEY[this.gravity];

      // Free movement along the wall.
      if (vertical) {
        this.x = SS.clamp(this.x + Input.axis('left', 'right') * CFG.SOUL.speed * dt, bounds.x + half, bounds.x + bounds.w - half);
      } else {
        this.y = SS.clamp(this.y + Input.axis('up', 'down') * CFG.SOUL.speed * dt, bounds.y + half, bounds.y + bounds.h - half);
      }

      let pos = vertical ? this.y : this.x;
      if (Math.abs(pos - floor) < 0.01 && this.fall >= 0 && Input.down(key)) this.fall = -JUMP_SPEED;
      if (this.fall < -JUMP_CUT_SPEED && !Input.down(key)) this.fall = -JUMP_CUT_SPEED;

      this.fall += GRAVITY * dt;
      pos += this.fall * sign * dt;

      if (sign > 0 ? pos >= floor : pos <= floor) {
        if (this.fall > SLAM_THRESHOLD) this.slammed = true;
        pos = floor;
        this.fall = 0;
      } else if (sign > 0 ? pos <= ceiling : pos >= ceiling) {
        pos = ceiling;
        this.fall = Math.max(0, this.fall);
      }

      if (vertical) this.y = pos;
      else this.x = pos;
    }

    hurt(time = CFG.INVINCIBLE_TIME) {
      this.invincible = time;
    }

    draw(ctx) {
      if (!this.visible) return;
      // Blink while invincible.
      if (this.invincible > 0 && Math.floor(this.invincible * 16) % 2 === 1) return;

      const img = Assets.get(this.mode === 'blue' ? 'soul/heart_blue' : 'soul/heart');
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y));
      if (this.mode === 'blue') ctx.rotate(SPRITE_ANGLE[this.gravity]);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    }
  }

  SS.Soul = Soul;
})(window.SS = window.SS || {});
