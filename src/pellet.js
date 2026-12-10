(function (SS) {
  'use strict';

  const { CFG, Assets } = SS;
  const OFFSCREEN_MARGIN = 40;

  // A friendliness pellet. Moves linearly unless `onUpdate` takes over its motion.
  class Pellet {
    constructor({ x, y, vx = 0, vy = 0, radius = 4, damage = 3, data = {}, onUpdate = null }) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.radius = radius;
      this.damage = damage;
      this.data = data;
      this.onUpdate = onUpdate;
      this.age = 0;
      this.dead = false;
    }

    // Pellet fired from `origin` in direction `angle` (radians, 0 = right, PI/2 = down).
    static fired(origin, angle, speed, options = {}) {
      return new Pellet({
        x: origin.x,
        y: origin.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        ...options,
      });
    }

    update(dt) {
      this.age += dt;
      if (this.onUpdate) {
        this.onUpdate(this, dt);
      } else {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
      }
    }

    collides(soul) {
      const dx = this.x - soul.x;
      const dy = this.y - soul.y;
      const reach = this.radius + CFG.SOUL.hitRadius;
      return dx * dx + dy * dy < reach * reach;
    }

    isOffscreen() {
      return this.x < -OFFSCREEN_MARGIN || this.x > CFG.WIDTH + OFFSCREEN_MARGIN
        || this.y < -OFFSCREEN_MARGIN || this.y > CFG.HEIGHT + OFFSCREEN_MARGIN;
    }

    draw(ctx) {
      const frame = Math.floor(this.age * 12) % 2;
      const img = Assets.get(`bullets/pellet_${frame}`);
      ctx.drawImage(img, Math.round(this.x - img.width / 2), Math.round(this.y - img.height / 2));
    }
  }

  SS.Pellet = Pellet;
})(window.SS = window.SS || {});
