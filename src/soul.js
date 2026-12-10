(function (SS) {
  'use strict';

  const { CFG, Assets, Input } = SS;

  class Soul {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.visible = false;
      this.invincible = 0;
    }

    place(x, y) {
      this.x = x;
      this.y = y;
    }

    // `bounds` is the inner area the soul must stay inside: { x, y, w, h }.
    update(dt, bounds) {
      const half = CFG.SOUL.size / 2;
      const step = CFG.SOUL.speed * dt;

      this.x += Input.axis('left', 'right') * step;
      this.y += Input.axis('up', 'down') * step;

      this.x = SS.clamp(this.x, bounds.x + half, bounds.x + bounds.w - half);
      this.y = SS.clamp(this.y, bounds.y + half, bounds.y + bounds.h - half);

      if (this.invincible > 0) this.invincible = Math.max(0, this.invincible - dt);
    }

    hurt() {
      this.invincible = CFG.INVINCIBLE_TIME;
    }

    draw(ctx) {
      if (!this.visible) return;
      // Blink while invincible.
      if (this.invincible > 0 && Math.floor(this.invincible * 16) % 2 === 1) return;

      const img = Assets.get('soul/heart');
      ctx.drawImage(img, Math.round(this.x - img.width / 2), Math.round(this.y - img.height / 2));
    }
  }

  SS.Soul = Soul;
})(window.SS = window.SS || {});
