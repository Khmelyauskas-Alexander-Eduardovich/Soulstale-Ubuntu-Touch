(function (SS) {
  'use strict';

  // Runtime state of one enemy in a battle. The static data lives in its def (SS.Enemies.*).
  class Enemy {
    // `entry` is an encounter slot: { def, pos?, bubbleSide? }.
    constructor(entry) {
      const def = entry.def;
      this.def = def;
      this.pos = { ...(entry.pos || def.pos) };
      this.bubble = { ...def.bubble, side: entry.bubbleSide || def.bubble.side };

      // Stats that can change mid-fight (see the `phase2` block of the enemy data).
      const { maxHp, def: defense, idleMood, attackMood, flavor, acts, dialogue, attacks } = def;
      this.stats = { maxHp, def: defense, idleMood, attackMood, flavor, acts, dialogue, attacks };

      this.hp = maxHp;
      this.hpShown = maxHp;
      this.mood = idleMood;
      this.talking = false;
      this.alpha = 1;
      this.hidden = false;
      this.shake = null;
      this.dodge = null;
      this.barTimer = 0;
      this.animTime = 0;
      this.riseFrame = null;
      this.laughing = false;
      this.revived = false;
      this.defeated = false;
      this.asleep = false;
      this.leaving = false; // walking off the screen
      this.pose = null; // { name, time }: attack animation some enemies have
      this.makeBags();
    }

    // Acts can change with the story (a sleeping enemy has different ones).
    currentActs() {
      return (this.asleep && this.def.story && this.def.story.asleepActs) || this.stats.acts;
    }

    get killable() {
      return this.def.killable !== false;
    }

    get alive() {
      return !this.defeated;
    }

    // Random pickers (no immediate repeats) built from the current stats.
    makeBags() {
      this.attackBag = SS.createBag(this.stats.attacks);
      this.dialogueBag = SS.createBag(this.stats.dialogue);
    }

    // Stronger stats and a fresh attack/dialogue cycle for the second half of the fight.
    enterPhaseTwo() {
      Object.assign(this.stats, this.def.phase2);
      this.makeBags();
    }

    blip() {
      this.def.blip(this);
    }

    update(dt) {
      this.animTime += dt;
      if (this.shake) {
        this.shake.time += dt;
        if (this.shake.time > this.shake.duration) this.shake = null;
      }
      if (this.dodge) {
        this.dodge.time += dt;
        if (this.dodge.time > this.dodge.duration) this.dodge = null;
      }
      if (this.barTimer > 0) this.barTimer -= dt;
      if (this.pose) this.pose.time += dt;

      // The HP bar drains (or refills) smoothly toward the real value.
      const diff = this.hp - this.hpShown;
      this.hpShown = Math.abs(diff) < 0.5 ? this.hp : this.hpShown + diff * Math.min(1, dt * 7);
    }

    offsetX() {
      let offset = 0;
      if (this.shake) {
        const t = this.shake.time / this.shake.duration;
        offset += Math.sin(this.shake.time * 70) * 14 * (1 - t);
      }
      if (this.laughing) offset += Math.sin(this.animTime * 45) * 3;
      if (this.dodge) offset += Math.sin(Math.PI * (this.dodge.time / this.dodge.duration)) * this.def.dodgeDistance;
      return Math.round(offset);
    }

    // Where this enemy's own projectiles come from.
    origin() {
      return { x: this.pos.x + this.def.origin.x, y: this.pos.y + this.def.origin.y };
    }

    headY() {
      return this.pos.y - this.def.height;
    }

    centerY() {
      return this.pos.y - this.def.height / 2;
    }

    draw(ctx) {
      if (this.alpha <= 0 || this.hidden) return;
      ctx.globalAlpha = this.alpha;
      this.def.render(ctx, this, this.pos.x + this.offsetX());
      ctx.globalAlpha = 1;
    }
  }

  SS.Enemy = Enemy;
})(window.SS = window.SS || {});
