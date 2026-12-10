(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const STRIKE_FRAME_TIME = 0.075;
  const STRIKE_FRAMES = 6;
  const STRIKE_HIT_TIME = STRIKE_FRAME_TIME * STRIKE_FRAMES;
  const STRIKE_TOTAL_TIME = 1.7;
  const TALK_LINGER = 1.2;
  const DAMAGE_DIGIT_WIDTH = 36;
  const ENEMY_SPRITE_HEIGHT = 44; // idle sprite height, before scaling
  const HP_BAR_WIDTH = 100;
  const RISE_LAST_FRAME = 8;
  const RISE_FRAME_TIME = 0.1;
  const REVIVE_RECOVER_TIME = 1.0;
  const REVIVE_UNDERGROUND_TIME = 0.6;
  const REVIVE_PAUSE_TIME = 0.7;
  const LAUGH_TIME = 3.6;

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  class Battle {
    constructor(enemyDef, ctx, { onExit = null } = {}) {
      this.def = enemyDef;
      this.ctx = ctx;
      this.onExit = onExit;
      this.textBox = new SS.TextBox();
      this.soul = new SS.Soul();
      this.reset();
    }

    // ------------------------------------------------------------------ setup

    // Back to the title menu (or restart when there is no menu).
    leave() {
      if (this.onExit) this.onExit();
      else this.reset();
    }

    reset() {
      // Stats that can change mid-fight (see the `phase2` block of the enemy data).
      const { maxHp, def, idleMood, attackMood, flavor, acts, dialogue, attacks } = this.def;
      this.stats = { maxHp, def, idleMood, attackMood, flavor, acts, dialogue, attacks };

      const base = CFG.PLAYER;
      this.player = { ...base, hp: base.maxHp, items: base.items.map((item) => ({ ...item })) };
      this.enemy = {
        hp: this.stats.maxHp,
        mood: this.stats.idleMood,
        talking: false,
        alpha: 1,
        shake: null,
        dodge: null,
        barTimer: 0,
        hpShown: this.stats.maxHp,
        animTime: 0,
        riseFrame: null,
        hidden: false,
        laughing: false,
      };

      this.box = { ...CFG.MENU_BOX };
      this.boxTarget = { ...CFG.MENU_BOX };
      this.pellets = [];
      this.menuIndex = 0;
      this.list = null;
      this.target = null;
      this.strike = null;
      this.popup = null;
      this.attack = null;
      this.attackTime = 0;
      this.talkTimer = 0;
      this.nextAttack = null;
      this.makeBags();
      this.death = null;
      this.revived = false;
      this.revive = null;
      this.defeat = null;
      this.reviveFromHp = 0;

      this.soul.visible = false;
      this.soul.invincible = 0;

      this.startText(this.def.intro, () => this.enterMenu());
    }

    // Random pickers (no immediate repeats) built from the current stats.
    makeBags() {
      this.attackBag = SS.createBag(this.stats.attacks);
      this.dialogueBag = SS.createBag(this.stats.dialogue);
      this.flavorBag = SS.createBag(this.stats.flavor);
    }

    // ----------------------------------------------------------------- states

    startText(pages, onDone) {
      this.state = 'text';
      this.soul.visible = false;
      this.textBox.show(pages, { onChar: Audio.textBlip, onFinish: onDone });
    }

    enterMenu() {
      this.state = 'menu';
      this.soul.visible = true;
      this.soul.invincible = 0;
      this.textBox.show(this.flavorBag.next(), { onChar: Audio.textBlip });
    }

    openList(entries, onCancel = () => this.enterMenu()) {
      this.state = 'list';
      this.list = { entries, index: 0, onCancel };
      this.textBox.clear();
    }

    // Like Undertale, FIGHT and ACT first ask which enemy you mean (FIGHT also shows its HP).
    openEnemyList(showHp, onSelect) {
      this.openList([{ label: this.def.label, hpBar: showHp, select: onSelect }]);
    }

    openActList() {
      this.openEnemyList(false, () => this.openList(this.actEntries(), () => this.openActList()));
    }

    startTarget() {
      this.state = 'target';
      this.soul.visible = false;
      this.textBox.clear();
      const width = CFG.TARGET.width;
      const left = this.box.x + (this.box.w - width) / 2;
      this.target = { left, width, barX: left, stopped: false, time: 0, damage: 0 };
    }

    startStrike(damage) {
      this.state = 'strike';
      // A blow that would kill him is dodged: he buries himself before it lands.
      const dodging = damage > 0 && damage >= this.enemy.hp && Boolean(this.def.revive) && !this.revived;
      this.strike = { time: 0, damage: dodging ? 0 : damage, slash: damage > 0, dodging, applied: false };
      if (this.strike.slash) Audio.slash();
    }

    startEnemyTurn() {
      this.state = 'talk';
      this.soul.visible = false;
      this.talkTimer = 0;

      // The attack is chosen first: it may come with its own line.
      this.nextAttack = this.attackBag.next();
      const line = this.nextAttack.line || this.dialogueBag.next();
      this.enemy.mood = line.mood;
      this.textBox.show(line.text, { onChar: () => Audio.floweyBlip(this.enemy.mood) });
    }

    startAttack() {
      const entry = this.nextAttack || this.attackBag.next();
      this.nextAttack = null;
      this.attack = entry.create();
      this.attackTime = 0;
      this.pellets = [];
      this.enemy.mood = this.stats.attackMood;
      this.enemy.talking = false;
      this.boxTarget = { ...this.attack.box };
      this.soul.place(this.boxTarget.x + this.boxTarget.w / 2, this.boxTarget.y + this.boxTarget.h / 2);
      this.soul.visible = true;
      this.soul.invincible = 0;
      this.textBox.clear();
      this.state = 'attack';
    }

    endAttack() {
      this.pellets = [];
      this.attack = null;
      this.soul.visible = false;
      this.soul.invincible = 0;
      this.enemy.mood = this.stats.idleMood;
      this.boxTarget = { ...CFG.MENU_BOX };
      this.state = 'boxReturn';
    }

    startRevive() {
      this.revived = true;
      this.state = 'revive';
      this.soul.visible = false;
      this.revive = { phase: 'underground', time: 0, line: 0 };
      this.enemy.hidden = true;
      this.enemy.mood = this.stats.idleMood;
    }

    // Stronger stats and a fresh attack/dialogue cycle for the second half of the fight.
    enterPhaseTwo() {
      Object.assign(this.stats, this.def.phase2);
      this.makeBags();
      this.nextAttack = null;
      this.menuIndex = 0;
    }

    setRevivePhase(phase) {
      this.revive.phase = phase;
      this.revive.time = 0;
    }

    showReviveLine() {
      const line = this.def.revive.lines[this.revive.line];
      this.enemy.mood = line.mood;
      this.talkTimer = 0;
      this.textBox.show(line.text, { onChar: () => Audio.floweyBlip(this.enemy.mood) });
    }

    startDefeat() {
      this.state = 'defeat';
      this.soul.visible = false;
      this.defeat = { phase: 'speak', line: 0, time: 0 };
      this.showDefeatLine();
    }

    showDefeatLine() {
      const line = this.def.defeat.lines[this.defeat.line];
      this.enemy.mood = line.mood;
      this.talkTimer = 0;
      if (line.shake) {
        this.enemy.shake = { time: 0, duration: 0.9 };
        Audio.enemyHurt();
      }
      this.textBox.show(line.text, { onChar: () => Audio.floweyBlip(this.enemy.mood) });
    }

    startDeath() {
      this.state = 'dead';
      this.soul.invincible = 0;
      this.death = { time: 0, broke: false, shattered: false, shards: [], x: this.soul.x, y: this.soul.y };
    }

    // ----------------------------------------------------------------- update

    update(dt) {
      if (Input.pressed('back') && this.onExit) {
        this.onExit();
        return;
      }

      this.updateBox(dt);
      this.updateEnemy(dt);
      this.updatePopup(dt);

      switch (this.state) {
        case 'text': this.updateText(dt); break;
        case 'menu': this.updateMenu(dt); break;
        case 'list': this.updateList(); break;
        case 'target': this.updateTarget(dt); break;
        case 'strike': this.updateStrike(dt); break;
        case 'talk': this.updateTalk(dt); break;
        case 'revive': this.updateRevive(dt); break;
        case 'attack': this.updateAttack(dt); break;
        case 'boxReturn': this.updateBoxReturn(); break;
        case 'defeat': this.updateDefeat(dt); break;
        case 'won': if (Input.pressed('confirm')) this.leave(); break;
        case 'dead': this.updateDeath(dt); break;
        default: break;
      }
    }

    boxSettled() {
      const a = this.box;
      const b = this.boxTarget;
      return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 1;
    }

    updateBox(dt) {
      const t = Math.min(1, dt * CFG.BOX_LERP);
      for (const key of ['x', 'y', 'w', 'h']) {
        this.box[key] += (this.boxTarget[key] - this.box[key]) * t;
      }
      if (this.boxSettled()) Object.assign(this.box, this.boxTarget);
    }

    innerBounds() {
      const b = CFG.BOX_BORDER;
      return { x: this.box.x + b, y: this.box.y + b, w: this.box.w - b * 2, h: this.box.h - b * 2 };
    }

    updateEnemy(dt) {
      const e = this.enemy;
      e.animTime += dt;
      if (e.shake) {
        e.shake.time += dt;
        if (e.shake.time > e.shake.duration) e.shake = null;
      }
      if (e.dodge) {
        e.dodge.time += dt;
        if (e.dodge.time > e.dodge.duration) e.dodge = null;
      }
      if (e.barTimer > 0) e.barTimer -= dt;

      // The HP bar drains (or refills) smoothly toward the real value.
      const diff = e.hp - e.hpShown;
      e.hpShown = Math.abs(diff) < 0.5 ? e.hp : e.hpShown + diff * Math.min(1, dt * 7);
    }

    updatePopup(dt) {
      if (!this.popup) return;
      this.popup.time += dt;
      if (this.popup.time > 1.2) this.popup = null;
    }

    updateText(dt) {
      this.textBox.update(dt);
      if (Input.pressed('confirm')) this.textBox.confirm();
      else if (Input.pressed('cancel')) this.textBox.skipTyping();
    }

    updateMenu(dt) {
      this.textBox.update(dt);

      const dir = (Input.pressed('right') ? 1 : 0) - (Input.pressed('left') ? 1 : 0);
      if (dir !== 0) {
        this.menuIndex = SS.clamp(this.menuIndex + dir, 0, CFG.BUTTONS.length - 1);
        Audio.move();
      }

      const button = CFG.BUTTONS[this.menuIndex];
      this.soul.place(button.x + 18, CFG.BUTTON_Y + 21);

      if (Input.pressed('cancel')) this.textBox.skipTyping();
      if (!Input.pressed('confirm')) return;

      Audio.select();
      switch (button.id) {
        case 'fight': this.openEnemyList(true, () => this.startTarget()); break;
        case 'act': this.openActList(); break;
        case 'item': {
          const entries = this.itemEntries();
          if (entries.length > 0) this.openList(entries);
          break;
        }
        case 'mercy': this.openList(this.mercyEntries()); break;
        default: break;
      }
    }

    actEntries() {
      return this.stats.acts.map((act) => ({
        label: act.name,
        select: () => this.startText(act.text, () => this.startEnemyTurn()),
      }));
    }

    itemEntries() {
      return this.player.items.map((item, index) => ({
        label: item.name,
        select: () => this.useItem(index),
      }));
    }

    mercyEntries() {
      const mercy = this.def.mercy;
      return [
        { label: 'Spare', select: () => this.startText(mercy.spare, () => this.startEnemyTurn()) },
        { label: 'Flee', select: () => this.startText(mercy.flee, () => this.startEnemyTurn()) },
      ];
    }

    useItem(index) {
      const item = this.player.items.splice(index, 1)[0];
      const before = this.player.hp;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.heal);
      Audio.heal();

      const result = this.player.hp === this.player.maxHp
        ? '* Your HP was maxed out.'
        : `* You recovered ${this.player.hp - before} HP!`;
      this.startText([`* You ate the ${item.name}.\n${result}`], () => this.startEnemyTurn());
    }

    updateList() {
      const list = this.list;
      const dir = (Input.pressed('down') ? 1 : 0) - (Input.pressed('up') ? 1 : 0);
      if (dir !== 0) {
        list.index = SS.clamp(list.index + dir, 0, list.entries.length - 1);
        Audio.move();
      }

      this.soul.place(this.box.x + 40, this.box.y + 18 + CFG.LINE_HEIGHT * list.index + 14);

      if (Input.pressed('cancel')) {
        list.onCancel();
      } else if (Input.pressed('confirm')) {
        Audio.select();
        list.entries[list.index].select();
      }
    }

    updateTarget(dt) {
      const t = this.target;
      t.time += dt;

      if (!t.stopped) {
        t.barX += CFG.TARGET.barSpeed * dt;
        const barRight = t.left + t.width - Assets.get('ui/targetchoice_0').width;

        if (Input.pressed('confirm')) {
          t.stopped = true;
          const barCenter = t.barX + Assets.get('ui/targetchoice_0').width / 2;
          t.damage = this.computeDamage(Math.abs(barCenter - (t.left + t.width / 2)), t.width / 2);
          this.startStrike(t.damage);
        } else if (t.barX > barRight) {
          t.stopped = true;
          this.startStrike(0);
        }
      }
    }

    // Closer to the center of the target = more damage.
    computeDamage(distance, halfWidth) {
      const base = this.player.atk - this.stats.def + SS.randInt(0, 2);
      const multiplier = distance <= 12 ? 2.2 : Math.max(0.2, (1 - distance / halfWidth) * 2);
      return Math.max(1, Math.round(base * multiplier));
    }

    updateStrike(dt) {
      const s = this.strike;
      s.time += dt;

      if (s.dodging) this.updateBurrow(s.time);

      const hitTime = s.slash ? STRIKE_HIT_TIME : 0.15;
      if (!s.applied && s.time >= hitTime) {
        s.applied = true;
        this.applyPlayerAttack(s.damage, s.dodging);
      }

      if (s.time >= STRIKE_TOTAL_TIME) {
        this.strike = null;
        if (s.dodging) this.startRevive();
        else if (this.enemy.hp > 0) this.startEnemyTurn();
        else this.startDefeat();
      }
    }

    // Plays the rise animation backwards, then hides him underground.
    updateBurrow(time) {
      const e = this.enemy;
      const frame = RISE_LAST_FRAME - Math.floor(time / RISE_FRAME_TIME);
      e.riseFrame = frame >= 0 ? frame : null;
      e.hidden = frame < 0;
    }

    applyPlayerAttack(damage, buried = false) {
      this.popup = { value: damage, time: 0 };
      if (damage <= 0) {
        if (!buried) this.enemy.dodge = { time: 0, duration: 0.7 };
        return;
      }
      this.enemy.hp = Math.max(0, this.enemy.hp - damage);
      this.enemy.barTimer = 2.0;
      this.enemy.shake = { time: 0, duration: 1.0 };
      Audio.enemyHurt();
    }

    // Types out the current speech; returns true once the player (or the timer) moves it along.
    updateSpeech(dt) {
      this.textBox.update(dt);
      this.enemy.talking = this.textBox.typing;

      if (this.textBox.typing) {
        if (Input.pressed('confirm') || Input.pressed('cancel')) this.textBox.skipTyping();
        return false;
      }

      this.talkTimer += dt;
      if (this.talkTimer < TALK_LINGER && !Input.pressed('confirm')) return false;

      this.textBox.clear();
      this.enemy.talking = false;
      return true;
    }

    updateTalk(dt) {
      if (this.updateSpeech(dt)) this.startAttack();
    }

    // He buries himself, comes back at full HP, taunts you and laughs.
    updateRevive(dt) {
      const r = this.revive;
      const e = this.enemy;
      r.time += dt;

      switch (r.phase) {
        case 'underground':
          if (r.time >= REVIVE_UNDERGROUND_TIME) {
            e.hidden = false;
            this.setRevivePhase('emerge');
          }
          break;

        case 'emerge': {
          const frame = Math.floor(r.time / RISE_FRAME_TIME);
          if (frame <= RISE_LAST_FRAME) {
            e.riseFrame = frame;
          } else {
            e.riseFrame = null;
            e.mood = this.stats.attackMood;
            this.enterPhaseTwo();
            this.reviveFromHp = e.hp;
            Audio.heal();
            this.setRevivePhase('recover');
          }
          break;
        }

        // Back above ground, his HP refills.
        case 'recover': {
          const t = Math.min(1, r.time / REVIVE_RECOVER_TIME);
          e.hp = Math.round(this.reviveFromHp + (this.stats.maxHp - this.reviveFromHp) * t);
          e.barTimer = 0.5;
          if (t >= 1) this.setRevivePhase('pause');
          break;
        }

        case 'pause':
          if (r.time >= REVIVE_PAUSE_TIME) {
            this.showReviveLine();
            this.setRevivePhase('speak');
          }
          break;

        case 'speak':
          if (!this.updateSpeech(dt)) break;
          r.line++;
          if (r.line < this.def.revive.lines.length) {
            this.showReviveLine();
          } else {
            e.mood = 'laugh';
            e.laughing = true;
            Audio.floweyLaugh();
            this.setRevivePhase('laugh');
          }
          break;

        case 'laugh':
          if (r.time >= LAUGH_TIME) {
            e.laughing = false;
            this.startAttack();
          }
          break;

        default: break;
      }
    }

    updateAttack(dt) {
      this.soul.update(dt, this.innerBounds());
      if (!this.boxSettled()) return;

      this.attackTime += dt;
      const api = {
        soul: this.soul,
        box: this.box,
        origin: this.def.origin,
        spawn: (pellet) => this.pellets.push(pellet),
      };
      this.attack.update(dt, api);

      for (const pellet of this.pellets) {
        pellet.update(dt);
        if (this.soul.invincible <= 0 && pellet.collides(this.soul)) {
          this.damagePlayer(pellet.damage);
          if (this.state === 'dead') return;
        }
      }
      this.pellets = this.pellets.filter((p) => !p.dead && !p.isOffscreen());

      if (this.attackTime >= this.attack.duration) this.endAttack();
    }

    damagePlayer(amount) {
      this.player.hp = Math.max(0, this.player.hp - amount);
      this.soul.hurt();
      Audio.hit();
      if (this.player.hp <= 0) this.startDeath();
    }

    updateBoxReturn() {
      if (this.boxSettled()) this.enterMenu();
    }

    // His last words, then he fades away and the victory text appears.
    updateDefeat(dt) {
      const d = this.defeat;

      if (d.phase === 'speak') {
        if (!this.updateSpeech(dt)) return;
        d.line++;
        if (d.line < this.def.defeat.lines.length) this.showDefeatLine();
        else d.phase = 'fade';
        return;
      }

      d.time += dt;
      this.enemy.alpha = Math.max(0, 1 - d.time / 1.5);
      if (d.time >= 1.8) {
        this.enemy.alpha = 0;
        this.startText(this.def.winText, () => { this.state = 'won'; });
      }
    }

    updateDeath(dt) {
      const d = this.death;
      d.time += dt;

      if (!d.broke && d.time >= 0.6) {
        d.broke = true;
        Audio.heartBreak();
      }

      if (!d.shattered && d.time >= 1.4) {
        d.shattered = true;
        Audio.shatter();
        for (let i = 0; i < 8; i++) {
          d.shards.push({
            x: d.x, y: d.y,
            vx: SS.rand(-120, 120), vy: SS.rand(-200, -40),
            frame: i % 4,
          });
        }
      }

      for (const shard of d.shards) {
        shard.vy += 500 * dt;
        shard.x += shard.vx * dt;
        shard.y += shard.vy * dt;
      }

      if (d.time >= 3.5 && Input.pressed('confirm')) this.reset();
    }

    // ------------------------------------------------------------------- draw

    draw() {
      const ctx = this.ctx;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);

      if (this.state === 'dead' && this.death.shattered) {
        this.drawGameOver();
        return;
      }

      this.drawEnemy();
      this.drawStrike();
      this.drawEnemyBar();
      this.drawPopup();
      this.drawBox();
      this.drawBoxContent();
      this.drawStats();
      this.drawButtons();
      if (this.state === 'attack' && this.attack.draw && this.boxSettled()) {
        this.attack.draw(this.ctx, { box: this.box, soul: this.soul });
      }
      if (this.bubbleVisible()) this.drawBubble();

      if (this.state === 'dead') {
        this.drawBrokenHeart();
      } else {
        this.soul.draw(ctx);
      }
      for (const pellet of this.pellets) pellet.draw(ctx);

      if (this.state === 'won') this.drawText('Press Z to return to the menu', 190, 440, '#888', 20);
    }

    drawText(text, x, y, color = '#fff', size = CFG.FONT_SIZE) {
      const ctx = this.ctx;
      ctx.font = `${size}px ${CFG.FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = color;
      ctx.fillText(text, Math.round(x), Math.round(y));
    }

    enemyImage() {
      const e = this.enemy;
      if (e.riseFrame !== null) return Assets.get(`rise/${e.riseFrame}`);

      const frames = Assets.FLOWEY_FACES[e.mood] || 1;
      // Mouth flaps while talking; while laughing the face alternates quickly.
      const laughFrame = Math.floor(e.animTime / 0.09) % 2;
      const frame = (e.laughing ? laughFrame : (e.talking ? 1 : 0)) && frames > 1 ? 1 : 0;
      return Assets.get(`flowey/${e.mood}_${frame}`);
    }

    enemyRect() {
      const img = this.enemyImage();
      const w = img.width * CFG.ENEMY_SCALE;
      const h = img.height * CFG.ENEMY_SCALE;
      return { x: this.def.pos.x - w / 2, y: this.def.pos.y - h, w, h, img };
    }

    enemyOffsetX() {
      const e = this.enemy;
      let offset = 0;
      if (e.shake) {
        const t = e.shake.time / e.shake.duration;
        offset += Math.sin(e.shake.time * 70) * 14 * (1 - t);
      }
      if (e.laughing) offset += Math.sin(e.animTime * 45) * 3;
      if (e.dodge) {
        offset += Math.sin(Math.PI * (e.dodge.time / e.dodge.duration)) * 34;
      }
      return Math.round(offset);
    }

    drawEnemy() {
      if (this.enemy.alpha <= 0 || this.enemy.hidden) return;
      const ctx = this.ctx;
      const r = this.enemyRect();
      ctx.globalAlpha = this.enemy.alpha;
      ctx.drawImage(r.img, Math.round(r.x + this.enemyOffsetX()), Math.round(r.y), r.w, r.h);
      ctx.globalAlpha = 1;
    }

    drawStrike() {
      if (this.state !== 'strike' || !this.strike.slash) return;
      const frame = Math.floor(this.strike.time / STRIKE_FRAME_TIME);
      if (frame >= STRIKE_FRAMES) return;

      const img = Assets.get(`strike/${frame}`);
      const w = img.width * CFG.ENEMY_SCALE;
      const h = img.height * CFG.ENEMY_SCALE;
      const centerY = this.def.pos.y - (ENEMY_SPRITE_HEIGHT * CFG.ENEMY_SCALE) / 2;
      this.ctx.drawImage(img, Math.round(this.def.pos.x - w / 2), Math.round(centerY - h / 2), w, h);
    }

    enemyHeadY() {
      return this.def.pos.y - ENEMY_SPRITE_HEIGHT * CFG.ENEMY_SCALE;
    }

    drawEnemyBar() {
      if (this.enemy.barTimer <= 0) return;
      const ctx = this.ctx;
      const x = this.def.pos.x - HP_BAR_WIDTH / 2;
      const y = this.enemyHeadY() - 24;
      ctx.fillStyle = '#f00';
      ctx.fillRect(x, y, HP_BAR_WIDTH, 14);
      ctx.fillStyle = '#0f0';
      ctx.fillRect(x, y, Math.round(HP_BAR_WIDTH * this.enemy.hpShown / this.stats.maxHp), 14);
    }

    drawPopup() {
      if (!this.popup) return;
      const ctx = this.ctx;
      const t = this.popup.time;
      const bounce = Math.abs(Math.sin(t * 7)) * 36 * Math.exp(-t * 3.5);
      const baseY = this.enemyHeadY() - 24 - 44; // above the HP bar
      const y = Math.round(baseY - bounce);

      if (this.popup.value <= 0) {
        const miss = Assets.tinted('damage/miss', '#aaa');
        ctx.drawImage(miss, Math.round(this.def.pos.x - miss.width / 2), y);
        return;
      }

      const digits = String(this.popup.value).split('');
      const x0 = this.def.pos.x - (digits.length * DAMAGE_DIGIT_WIDTH) / 2;
      digits.forEach((digit, i) => {
        ctx.drawImage(Assets.tinted(`damage/${digit}`, '#f00'), Math.round(x0 + i * DAMAGE_DIGIT_WIDTH), y);
      });
    }

    bubbleVisible() {
      if (this.state === 'talk') return true;
      if (this.state === 'revive') return this.revive.phase === 'speak' && this.textBox.pages.length > 0;
      if (this.state === 'defeat') return this.defeat.phase === 'speak' && this.textBox.pages.length > 0;
      return false;
    }

    drawBubble() {
      const ctx = this.ctx;
      const full = this.textBox.fullLines();
      const visible = this.textBox.visibleLines();
      const size = 22;
      const lineH = 28;

      ctx.font = `${size}px ${CFG.FONT_FAMILY}`;
      const textW = Math.max(...full.map((line) => ctx.measureText(line).width));
      const w = Math.ceil(textW) + 36;
      const h = full.length * lineH + 24;
      const x = 392;
      const y = Math.min(165 - 34, this.box.y - 6 - h); // never overlaps the fight box

      ctx.fillStyle = '#fff';
      roundedRect(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 24);
      ctx.lineTo(x - 18, y + 34);
      ctx.lineTo(x + 2, y + 44);
      ctx.closePath();
      ctx.fill();

      visible.forEach((line, i) => this.drawText(line, x + 18, y + 12 + i * lineH, '#000', size));
    }

    drawBox() {
      const ctx = this.ctx;
      const b = this.box;
      const border = CFG.BOX_BORDER;
      ctx.fillStyle = '#fff';
      ctx.fillRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
      ctx.fillStyle = '#000';
      ctx.fillRect(
        Math.round(b.x) + border, Math.round(b.y) + border,
        Math.round(b.w) - border * 2, Math.round(b.h) - border * 2,
      );
    }

    drawBoxContent() {
      const b = this.box;
      const textX = b.x + 22;
      const textY = b.y + 18;

      if (this.state === 'list') {
        this.list.entries.forEach((entry, i) => {
          const y = textY + i * CFG.LINE_HEIGHT;
          this.drawText(`* ${entry.label}`, b.x + 62, y);
          if (entry.hpBar) this.drawListHpBar(b.x + 280, y + 6);
        });
      } else if (this.state === 'target') {
        this.drawTarget();
      } else if (this.state === 'strike' && this.target) {
        this.drawTarget();
      } else if (['text', 'menu', 'won'].includes(this.state)) {
        this.textBox.visibleLines().forEach((line, i) => {
          this.drawText(line, textX, textY + i * CFG.LINE_HEIGHT);
        });
      }
    }

    drawListHpBar(x, y) {
      const ctx = this.ctx;
      ctx.fillStyle = '#f00';
      ctx.fillRect(x, y, HP_BAR_WIDTH, 17);
      ctx.fillStyle = '#0f0';
      ctx.fillRect(x, y, Math.round(HP_BAR_WIDTH * this.enemy.hp / this.stats.maxHp), 17);
    }

    drawTarget() {
      const ctx = this.ctx;
      const t = this.target;
      const img = Assets.get('ui/target');
      const y = Math.round(this.box.y + (this.box.h - img.height) / 2);
      ctx.drawImage(img, Math.round(t.left), y);

      // After the bar is stopped it blinks.
      const blink = t.stopped ? Math.floor(performance.now() / 80) % 2 : 0;
      const bar = Assets.get(`ui/targetchoice_${blink}`);
      ctx.drawImage(bar, Math.round(t.barX), y);
    }

    drawStats() {
      const ctx = this.ctx;
      const p = this.player;
      this.drawText(p.name, 30, 402, '#fff', 22);
      this.drawText(`LV ${p.lv}`, 150, 402, '#fff', 22);
      ctx.drawImage(Assets.get('ui/hpname'), 244, 405);

      const barW = Math.round(p.maxHp * 2.4);
      ctx.fillStyle = '#f00';
      ctx.fillRect(284, 403, barW, 21);
      ctx.fillStyle = '#ff0';
      ctx.fillRect(284, 403, Math.round(barW * p.hp / p.maxHp), 21);
      this.drawText(`${p.hp} / ${p.maxHp}`, 284 + barW + 14, 402, '#fff', 22);
    }

    drawButtons() {
      const highlightStates = ['menu', 'list', 'target', 'strike'];
      const active = highlightStates.includes(this.state);
      CFG.BUTTONS.forEach((button, i) => {
        const selected = active && i === this.menuIndex ? 1 : 0;
        this.ctx.drawImage(Assets.get(`ui/btn_${button.id}_${selected}`), button.x, CFG.BUTTON_Y);
      });
    }

    drawBrokenHeart() {
      const d = this.death;
      if (d.time < 0.6) {
        this.soul.draw(this.ctx);
      } else {
        const img = Assets.get('soul/break');
        this.ctx.drawImage(img, Math.round(d.x - img.width / 2), Math.round(d.y - img.height / 2));
      }
    }

    drawGameOver() {
      const ctx = this.ctx;
      for (const shard of this.death.shards) {
        const img = Assets.get(`soul/shard_${shard.frame}`);
        ctx.drawImage(img, Math.round(shard.x), Math.round(shard.y), img.width * 2, img.height * 2);
      }
      if (this.death.time >= 2.2) {
        ctx.textAlign = 'center';
        this.drawText('GAME OVER', 320 - 0, 170, '#fff', 64);
        this.drawText('Stay determined...', 320, 270, '#fff', 26);
        if (this.death.time >= 3.5) this.drawText('Press Z to try again', 320, 340, '#888', 20);
        ctx.textAlign = 'left';
      }
    }
  }

  SS.Battle = Battle;
})(window.SS = window.SS || {});
