(function (SS) {
  'use strict';

  const { CFG, Assets } = SS;

  const BONE_SHAFT = 6; // width of the bone body in pixels (the caps are 10px wide)
  const BONE_CAP_HEIGHT = 6;
  const SCREEN_MARGIN = 40;

  const BLUE = '#00a2e8';

  // A bone. Vertical by default: (x, y) is its top-center and `h` its length. With `horizontal`
  // it lies on its side: (x, y) is the left end (center height) and `h` is its length again.
  // A blue bone only hurts a soul that moves. Bones are clipped to the fight box when drawn.
  // Same interface as Pellet: update, collides, isOffscreen, draw, dead, damage.
  class Bone {
    constructor({
      x, y, h, vx = 0, vy = 0, damage = 3, karma = 0, iframes = null, limit = null, onUpdate = null,
      horizontal = false, blue = false, clip = null,
    }) {
      this.x = x;
      this.y = y;
      this.h = h;
      this.vx = vx;
      this.vy = vy;
      this.damage = damage;
      this.karma = karma; // KR added on a hit (poison that keeps draining HP)
      this.iframes = iframes; // invincibility after a hit (null = the default)
      this.limit = limit; // optional { x1, x2, y2 }: the bone dies once it leaves this range
      this.onUpdate = onUpdate;
      this.horizontal = horizontal;
      this.blue = blue;
      this.clip = clip; // own clip rectangle (null = the one given to draw)
      this.age = 0;
      this.dead = false;
    }

    update(dt) {
      this.age += dt;
      if (this.onUpdate) this.onUpdate(this, dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    collides(soul) {
      if (this.h <= 0) return false;
      if (this.blue && !soul.moving) return false;
      const reach = CFG.SOUL.hitRadius;
      const half = BONE_SHAFT / 2 + reach;
      if (this.horizontal) {
        return Math.abs(this.y - soul.y) < half && soul.x + reach > this.x && soul.x - reach < this.x + this.h;
      }
      return Math.abs(this.x - soul.x) < half && soul.y + reach > this.y && soul.y - reach < this.y + this.h;
    }

    isOffscreen() {
      if (this.limit && (this.x < this.limit.x1 || this.x > this.limit.x2)) return true;
      if (this.limit && this.limit.y2 !== undefined && this.y > this.limit.y2) return true;
      return this.x < -SCREEN_MARGIN || this.x > CFG.WIDTH + SCREEN_MARGIN;
    }

    draw(ctx, clip) {
      if (this.h <= 0) return;
      const box = this.clip || clip;
      const h = Math.round(this.h);
      const color = this.blue ? BLUE : '#fff';
      const top = this.blue ? Assets.tinted('bones/cap_top', BLUE) : Assets.get('bones/cap_top');
      const bottom = this.blue ? Assets.tinted('bones/cap_bottom', BLUE) : Assets.get('bones/cap_bottom');

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      ctx.translate(Math.round(this.x), Math.round(this.y));
      // A horizontal bone is a vertical one turned on its side.
      if (this.horizontal) ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = color;
      ctx.fillRect(-BONE_SHAFT / 2, BONE_CAP_HEIGHT, BONE_SHAFT, Math.max(0, h - BONE_CAP_HEIGHT * 2));
      ctx.drawImage(top, -top.width / 2, 0);
      ctx.drawImage(bottom, -bottom.width / 2, h - bottom.height);
      ctx.restore();
    }
  }

  const ERUPT_EXTRA = 12; // part of an erupting bone that stays hidden inside its wall

  // A bone that shoots out of a wall, holds, and sinks back. `wall` is the side it comes from
  // ('down' = the floor, ...), `base` the coordinate of that wall (y for floor/ceiling, x for
  // the sides), `along` where on the wall it appears and `peak` how far it sticks out.
  SS.eruptingBone = function ({ wall, base, along, peak, rise = 0.08, hold = 0.3, sink = 0.18, ...rest }) {
    const horizontal = wall === 'left' || wall === 'right';
    const bone = new Bone({
      x: horizontal ? base : along,
      y: horizontal ? along : base,
      h: ERUPT_EXTRA,
      horizontal,
      ...rest,
      onUpdate(b) {
        const t = b.age;
        let out = 0;
        if (t < rise) out = peak * (t / rise);
        else if (t < rise + hold) out = peak;
        else if (t < rise + hold + sink) out = peak * (1 - (t - rise - hold) / sink);
        else b.dead = true;
        b.h = out + ERUPT_EXTRA;
        if (wall === 'down') b.y = base - out;
        else if (wall === 'up') b.y = base - ERUPT_EXTRA;
        else if (wall === 'right') b.x = base - out;
        else b.x = base - ERUPT_EXTRA;
      },
    });
    return bone;
  };

  const BLASTER_SCALE = 2;
  const ARRIVE_TIME = 0.3;
  const ARRIVE_DISTANCE = 150;
  const BEAM_GROW = 0.08;
  const BEAM_SHRINK = 0.25;
  const BEAM_LENGTH = 900;

  // A Gaster Blaster: flies in, charges while aiming, fires a beam and leaves.
  // `angle` is the direction of the beam (radians, 0 = right, PI/2 = down) and the blaster
  // is placed at (x, y), the center of its sprite.
  class GasterBlaster {
    constructor({ x, y, angle, charge = 0.8, fire = 0.55, width = 54, damage = 4, karma = 0, iframes = null, onFire = null }) {
      this.dir = { x: Math.cos(angle), y: Math.sin(angle) };
      this.angle = angle;
      this.target = { x, y };
      this.width = width;
      this.damage = damage;
      this.karma = karma;
      this.iframes = iframes;
      this.chargeTime = charge;
      this.fireTime = fire;
      this.onFire = onFire;
      this.age = 0;
      this.fired = false;
      this.dead = false;
      this.x = x;
      this.y = y;
    }

    get phase() {
      if (this.age < ARRIVE_TIME) return 'arrive';
      if (this.age < ARRIVE_TIME + this.chargeTime) return 'charge';
      if (this.age < ARRIVE_TIME + this.chargeTime + this.fireTime) return 'fire';
      return 'leave';
    }

    // Distance the sprite center sits behind the mouth.
    mouthOffset() {
      return (Assets.get('blaster/0').height * BLASTER_SCALE) / 2;
    }

    mouth() {
      const o = this.mouthOffset();
      return { x: this.x + this.dir.x * o, y: this.y + this.dir.y * o };
    }

    beamWidth() {
      const t = this.age - ARRIVE_TIME - this.chargeTime;
      if (t < 0 || t > this.fireTime) return 0;
      const grow = Math.min(1, t / BEAM_GROW);
      const shrink = Math.min(1, (this.fireTime - t) / BEAM_SHRINK);
      return this.width * Math.min(grow, shrink);
    }

    update(dt) {
      this.age += dt;
      const phase = this.phase;

      if (phase === 'arrive') {
        const t = 1 - (1 - Math.min(1, this.age / ARRIVE_TIME)) ** 2;
        const back = (1 - t) * ARRIVE_DISTANCE;
        this.x = this.target.x - this.dir.x * back;
        this.y = this.target.y - this.dir.y * back;
      } else if (phase === 'leave') {
        const t = this.age - ARRIVE_TIME - this.chargeTime - this.fireTime;
        const back = 60 * t + 900 * t * t;
        this.x = this.target.x - this.dir.x * back;
        this.y = this.target.y - this.dir.y * back;
        if (t > 0.6) this.dead = true;
      } else {
        this.x = this.target.x;
        this.y = this.target.y;
      }

      if (phase === 'fire' && !this.fired) {
        this.fired = true;
        if (this.onFire) this.onFire(this);
      }
    }

    collides(soul) {
      const w = this.beamWidth();
      if (w <= 0) return false;
      const m = this.mouth();
      const rx = soul.x - m.x;
      const ry = soul.y - m.y;
      const along = rx * this.dir.x + ry * this.dir.y;
      const across = -rx * this.dir.y + ry * this.dir.x;
      return along > 0 && Math.abs(across) < w / 2 + CFG.SOUL.hitRadius;
    }

    isOffscreen() {
      return false; // it removes itself once it has left
    }

    draw(ctx) {
      const phase = this.phase;
      const m = this.mouth();

      // A thin guide line while charging shows where the beam will go.
      if (phase === 'charge') {
        const t = (this.age - ARRIVE_TIME) / this.chargeTime;
        const flash = Math.floor(this.age / 0.07) % 2;
        ctx.strokeStyle = flash ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 2 + t * 4;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + this.dir.x * BEAM_LENGTH, m.y + this.dir.y * BEAM_LENGTH);
        ctx.stroke();
      }

      const w = this.beamWidth();
      if (w > 0) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(this.angle);
        const wobble = Math.floor(this.age / 0.04) % 2 ? 4 : 0;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, -w / 2, BEAM_LENGTH, w);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(0, -w / 2 - wobble, BEAM_LENGTH, w + wobble * 2);
        ctx.restore();
      }

      let frame;
      if (phase === 'arrive') frame = 0;
      else if (phase === 'charge') frame = Math.min(2, Math.floor(((this.age - ARRIVE_TIME) / this.chargeTime) * 3));
      else frame = 3 + (Math.floor(this.age / 0.06) % 3);

      const img = Assets.get(`blaster/${frame}`);
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y));
      ctx.rotate(this.angle - Math.PI / 2); // the sprite's mouth points down
      ctx.drawImage(img, -img.width, -img.height, img.width * BLASTER_SCALE, img.height * BLASTER_SCALE);
      ctx.restore();
    }
  }

  SS.Bone = Bone;
  SS.GasterBlaster = GasterBlaster;
})(window.SS = window.SS || {});
