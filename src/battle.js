(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const STRIKE_FRAME_TIME = 0.075;
  const STRIKE_FRAMES = 6;
  const STRIKE_HIT_TIME = STRIKE_FRAME_TIME * STRIKE_FRAMES;
  const STRIKE_TOTAL_TIME = 1.7;
  const TALK_LINGER = 1.2;
  const LIST_ROWS = 3; // rows of a list that fit in the box
  const DAMAGE_DIGIT_WIDTH = 36;
  const HP_BAR_WIDTH = 100;
  const RISE_LAST_FRAME = 8;
  const RISE_FRAME_TIME = 0.1;
  const FLEE_PAUSE = 0.4; // seconds the soul stands still with its new legs
  const FLEE_TIME = 1.8; // seconds the soul runs before the fight ends
  const GAME_OVER_TIME = 6; // seconds of GAME OVER before going back to the last save
  const REVIVE_RECOVER_TIME = 1.0;
  const REVIVE_UNDERGROUND_TIME = 0.6;
  const REVIVE_PAUSE_TIME = 0.7;
  const LAUGH_TIME = 3.6;
  const LEAVE_SPEED = 80; // px/s: how fast an enemy walks off the screen
  const MENU_HIT_WARNING = 0.6;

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
    // onExit: where to go when the fight ends (won or fled). onGameOver: where to go after dying.
    constructor(encounter, ctx, { onExit = null, onGameOver = null } = {}) {
      this.encounter = encounter;
      this.ctx = ctx;
      this.onExit = onExit;
      this.onGameOver = onGameOver;
      this.textBox = new SS.TextBox();
      this.soul = new SS.Soul();
      this.reset();
    }

    // ------------------------------------------------------------------ setup

    // The fight is over: `outcome` is 'won' or 'fled'. Goes back to where it started
    // (or restarts when there is nowhere to go).
    leave(outcome) {
      if (this.onExit) this.onExit(outcome);
      else this.reset();
    }

    reset() {
      const base = CFG.PLAYER;
      this.krTimer = 0;
      this.turns = 0;
      // The inventory comes from the save file: it starts empty, you buy food at Sans' stand.
      const items = SS.Save.inventory.map((id) => {
        const { name, heal } = SS.Items.byId(id);
        return { id, name, heal };
      });
      this.player = { ...base, hp: base.maxHp, kr: 0, items };
      this.enemies = this.encounter.enemies.map((entry) => new SS.Enemy(entry));

      this.box = { ...CFG.MENU_BOX };
      this.boxTarget = { ...CFG.MENU_BOX };
      this.hazards = [];
      this.menuIndex = 0;
      this.list = null;
      this.target = null;
      this.targetEnemy = null;
      this.strike = null;
      this.popup = null;
      this.attack = null;
      this.attackTime = 0;
      this.talkTimer = 0;
      this.plan = null;
      this.speech = null;
      this.speaker = null;
      this.screenShake = null;
      this.makeFlavorBag();
      this.death = null;
      this.revive = null;
      this.defeat = null;
      this.reviveFromHp = 0;

      // Scripted story of the fight (see `story` in the enemy data). It moves through the stages
      // normal > flurry > flurryDone > lastTurn > asleep > leaving > trapped.
      this.story = this.enemies[0].def.story || null;
      this.stage = 'normal';
      this.offering = false; // the fake Spare is on offer this turn
      this.offerDone = false;
      this.lastAction = null;
      this.afterSpeech = null;
      this.menuHitTimer = 0;
      this.menuWarn = null;
      this.menuMoveTimer = 0;
      this.prevSoul = null;
      this.escWarning = 0;

      this.soul.visible = false;
      this.soul.invincible = 0;
      this.soul.setMode('red');

      // A hand-edited save gets no intro and no music: Sans just deals with the hacker.
      if (this.caughtHacker()) {
        Audio.stopMusic();
        this.startTamperedFight();
        return;
      }

      const music = this.encounter.music || this.enemies[0].def.music;
      if (music) Audio.playMusic(music);
      else Audio.stopMusic();

      this.startText(this.encounter.intro || this.enemies[0].def.intro, () => this.enterMenu());
    }

    // Flowey: his words, a long laugh, then the ring with no gap.
    startTamperedLaugh(enemy) {
      const { lines, entry } = enemy.def.tamper;
      this.sayLines(enemy, lines, () => {
        enemy.mood = 'laugh';
        enemy.laughing = true;
        Audio.floweyLaugh();
        this.laughTimer = 0;
        this.state = 'tamperLaugh';
        this.plan = [{ enemy, entry }];
      });
    }

    updateTamperLaugh(dt) {
      this.laughTimer += dt;
      if (this.laughTimer < LAUGH_TIME) return;
      this.enemies[0].laughing = false;
      this.startAttack();
    }

    caughtHacker() {
      const def = this.enemies[0].def;
      return Boolean((def.tamper || (this.story && this.story.tampered)) && SS.Save.tampered);
    }

    // Same as the fake Spare: his words, then the bone walls close in.
    startTamperedFight() {
      const first = this.enemies[0];
      if (first.def.tamper) {
        this.startTamperedLaugh(first);
        return;
      }
      const sans = this.enemies[0];
      this.sayLines(sans, this.story.tampered, () => {
        this.plan = [{ enemy: sans, entry: this.story.suffocateLethal }];
        this.startAttack();
      });
    }

    flavorSource() {
      return this.encounter.flavor || this.enemies[0].stats.flavor;
    }

    makeFlavorBag() {
      this.flavorBag = SS.createBag(this.flavorSource());
    }

    living() {
      return this.enemies.filter((e) => e.alive);
    }

    enemyById(id) {
      return this.enemies.find((e) => e.def.id === id);
    }

    // The fight is over once every enemy that can be beaten has been.
    killableLeft() {
      return this.enemies.some((e) => e.alive && e.killable);
    }

    shake(amount, duration) {
      this.screenShake = { amount, duration, time: 0 };
    }

    // ----------------------------------------------------------------- states

    // Breaks long lines of box text at word boundaries so they never leave the box. Continuation
    // lines are indented by two spaces, like in the game.
    wrapPages(pages) {
      this.ctx.font = `${CFG.FONT_SIZE}px ${CFG.FONT_FAMILY}`;
      return SS.wrapPages(this.ctx, pages, CFG.MENU_BOX.w - 22 * 2 - CFG.BOX_BORDER * 2);
    }

    startText(pages, onDone) {
      this.state = 'text';
      this.soul.visible = false;
      this.textBox.show(this.wrapPages(pages), { onChar: Audio.textBlip, onFinish: onDone });
    }

    enterMenu() {
      this.state = 'menu';
      this.soul.visible = true;
      this.soul.invincible = 0;
      this.menuHitTimer = SS.rand(2.2, 3.6);
      this.menuWarn = null;
      this.hazards = [];
      for (const enemy of this.living()) enemy.mood = enemy.asleep ? 'sleepy' : enemy.stats.idleMood;
      this.textBox.show(this.wrapPages(this.menuFlavor()), { onChar: Audio.textBlip });
    }

    // What the narrator says in the menu; some story stages have their own texts.
    menuFlavor() {
      const story = this.story;
      const pick = (list) => list[SS.randInt(0, list.length - 1)];
      if (story) {
        if (this.stage === 'lastTurn') return pick(story.lastTurnFlavor);
        if (this.stage === 'asleep') return pick(story.asleepFlavor);
        if (this.stage === 'trapped') return pick(story.trappedFlavor);
        if (this.stage === 'normal' && !this.offerDone && this.turns === story.fakeSpareTurn) {
          this.offering = true;
          return pick(story.offerFlavor);
        }
      }
      return this.flavorBag.next();
    }

    openList(entries, onCancel = () => this.enterMenu()) {
      this.state = 'list';
      this.list = { entries, index: 0, top: 0, onCancel };
      this.textBox.clear();
    }

    // Like Undertale, FIGHT and ACT first ask which enemy you mean (FIGHT also shows its HP).
    openEnemyList(showHp, onSelect) {
      this.openList(this.living().map((enemy) => ({
        label: enemy.def.label,
        hpEnemy: showHp ? enemy : null,
        select: () => onSelect(enemy),
      })));
    }

    openActList() {
      this.openEnemyList(false, (enemy) => {
        this.openList(this.actEntries(enemy), () => this.openActList());
      });
    }

    startTarget(enemy) {
      this.state = 'target';
      this.targetEnemy = enemy;
      this.soul.visible = false;
      this.textBox.clear();
      const width = CFG.TARGET.width;
      const left = this.box.x + (this.box.w - width) / 2;
      this.target = { left, width, barX: left, stopped: false, time: 0, damage: 0 };
    }

    startStrike(damage) {
      this.state = 'strike';
      this.lastAction = 'fight';
      const enemy = this.targetEnemy;
      enemy.asleep = false; // a sleeping enemy wakes up to dodge
      // Some enemies always dodge: the slash plays, but it can never hurt them.
      if (enemy.def.dodgesAll) {
        this.strike = { time: 0, damage: 0, slash: true, dodging: false, applied: false };
      } else {
        // A blow that would kill him is dodged: he buries himself before it lands.
        const dodging = damage > 0 && damage >= enemy.hp && Boolean(enemy.def.revive) && !enemy.revived;
        this.strike = { time: 0, damage: dodging ? 0 : damage, slash: damage > 0, dodging, applied: false };
      }
      if (this.strike.slash) Audio.slash();
    }

    // Who attacks this turn (a plan is a list of { enemy, entry }): one of them alone, or all
    // at once. An `exclusive` attack (like the blue soul one) always runs alone.
    makePlan() {
      const alive = this.living();
      const pick = (enemy) => ({ enemy, entry: enemy.attackBag.next() });

      if (alive.length <= 1 || Math.random() < 0.6) return [pick(alive[SS.randInt(0, alive.length - 1)])];

      const plan = alive.map(pick);
      const exclusive = plan.find((p) => p.entry.exclusive);
      return exclusive ? [exclusive] : plan;
    }

    startEnemyTurn() {
      this.state = 'talk';
      this.soul.visible = false;

      // The attacks are chosen first: they may come with their own lines.
      this.plan = this.makePlan();
      let queue = this.plan.filter((p) => p.entry.line).map((p) => ({ enemy: p.enemy, line: p.entry.line }));
      if (queue.length === 0) {
        const member = this.plan[SS.randInt(0, this.plan.length - 1)].enemy;
        queue = [{ enemy: member, line: member.dialogueBag.next() }];
      }
      this.speech = { queue, index: 0 };
      this.showSpeech(queue[0].enemy, queue[0].line);
    }

    showSpeech(enemy, line) {
      this.speaker = enemy;
      this.speechLine = line;
      enemy.mood = line.mood;
      this.talkTimer = 0;
      this.textBox.show(line.text, { onChar: () => enemy.blip() });
    }

    // Merges the attacks of everyone in the plan into one: the box fits the biggest of them.
    buildAttack(plan) {
      return SS.mergeAttacks(plan.map(({ enemy, entry }) => ({
        enemy,
        attack: entry.create({ combo: plan.length > 1 }),
      })));
    }

    startAttack() {
      const plan = this.plan || this.makePlan();
      this.plan = null;
      this.attack = this.buildAttack(plan);
      this.attackTime = 0;
      this.hazards = [];
      for (const enemy of this.living()) {
        enemy.talking = false;
        enemy.mood = plan.some((p) => p.enemy === enemy) ? enemy.stats.attackMood : enemy.stats.idleMood;
      }
      for (const { enemy, pose } of this.attack.poses) enemy.pose = { name: pose, time: 0 };
      this.boxTarget = { ...this.attack.box };
      this.soul.place(this.boxTarget.x + this.boxTarget.w / 2, this.boxTarget.y + this.boxTarget.h / 2);
      this.soul.setMode(this.attack.soulMode, { slam: true });
      this.soul.visible = true;
      this.soul.invincible = 0;
      this.textBox.clear();
      this.state = 'attack';
    }

    endAttack() {
      this.hazards = [];
      this.attack = null;
      this.soul.visible = false;
      this.soul.invincible = 0;
      this.soul.setMode('red');
      this.turns++;
      for (const enemy of this.living()) {
        enemy.mood = enemy.stats.idleMood;
        enemy.pose = null;
      }
      this.boxTarget = { ...CFG.MENU_BOX };

      const story = this.story;
      if (story && this.stage === 'flurry') {
        this.stage = 'flurryDone';
      } else if (story && this.stage === 'normal' && this.turns === story.tiredTurn) {
        // The enemy has had enough: one last flurry, then it falls asleep.
        this.stage = 'flurry';
        const sans = this.enemies[0];
        this.sayLines(sans, story.flurryIntro, () => {
          this.plan = [{ enemy: sans, entry: story.flurry }];
          this.startAttack();
        });
        return;
      }
      this.state = 'boxReturn';
    }

    startRevive(enemy) {
      enemy.revived = true;
      this.state = 'revive';
      this.soul.visible = false;
      this.revive = { enemy, phase: 'underground', time: 0, line: 0 };
      enemy.hidden = true;
      enemy.mood = enemy.stats.idleMood;
    }

    // Stronger stats and a fresh attack/dialogue cycle for the second half of the fight.
    enterPhaseTwo(enemy) {
      enemy.enterPhaseTwo();
      this.makeFlavorBag();
      this.plan = null;
      this.menuIndex = 0;
    }

    setRevivePhase(phase) {
      this.revive.phase = phase;
      this.revive.time = 0;
    }

    showReviveLine() {
      const r = this.revive;
      this.showSpeech(r.enemy, r.enemy.def.revive.lines[r.line]);
    }

    startDefeat(enemy) {
      this.state = 'defeat';
      this.soul.visible = false;
      this.defeat = { enemy, phase: 'speak', lines: enemy.def.defeat.lines, line: 0, time: 0, finale: false };
      this.showDefeatLine();
    }

    // The enemy speaks a list of lines, then `then` runs.
    sayLines(enemy, lines, then) {
      this.state = 'talk';
      this.soul.visible = false;
      this.speech = { queue: lines.map((line) => ({ enemy, line })), index: 0 };
      this.afterSpeech = then;
      this.showSpeech(enemy, lines[0]);
    }

    // Every player action ends here. The story can step in before the enemy's turn.
    afterPlayerAction() {
      const wasFight = this.lastAction === 'fight';
      this.lastAction = null;
      const story = this.story;
      const sans = this.enemies[0];

      if (story) {
        if (this.stage === 'lastTurn') {
          this.sayLines(sans, story.nap, () => {
            sans.asleep = true;
            this.stage = 'asleep';
            this.enterMenu();
          });
          return;
        }
        if (this.stage === 'asleep' && wasFight) {
          this.stage = 'leaving';
          this.sayLines(sans, story.wake, () => {
            Audio.stopMusic();
            sans.leaving = true;
            this.state = 'leaving';
          });
          return;
        }
        if (this.stage === 'asleep' || this.stage === 'trapped') {
          this.enterMenu();
          return;
        }
        if (this.offering) {
          // The player did not take the bait.
          this.offering = false;
          this.offerDone = true;
          this.sayLines(sans, story.refused, () => this.startEnemyTurn());
          return;
        }
      }
      this.startEnemyTurn();
    }

    // The tempting Spare was a trap: he smothers you in bones.
    startFakeSpare() {
      const sans = this.enemies[0];
      this.offering = false;
      this.offerDone = true;
      this.sayLines(sans, this.story.fakeSpare, () => {
        this.plan = [{ enemy: sans, entry: this.story.suffocate }];
        this.startAttack();
      });
    }

    updateLeaving(dt) {
      const sans = this.enemies[0];
      sans.pos.x += LEAVE_SPEED * dt;
      if (sans.pos.x < CFG.WIDTH + 120) return;
      sans.defeated = true;
      this.stage = 'trapped';
      SS.Save.finishSans(); // he left you here: the game remembers it
      this.enterMenu();
    }

    // Defeat lines belong to the fallen enemy; finale lines name who says them.
    showDefeatLine() {
      const d = this.defeat;
      const line = d.lines[d.line];
      const speaker = line.enemy ? this.enemyById(line.enemy) : d.enemy;
      if (line.shake) {
        speaker.shake = { time: 0, duration: 0.9 };
        Audio.enemyHurt();
      }
      this.showSpeech(speaker, line);
    }

    startDeath() {
      this.state = 'dead';
      Audio.stopMusic();
      this.soul.invincible = 0;
      this.death = { time: 0, broke: false, shattered: false, shards: [], x: this.soul.x, y: this.soul.y };
    }

    // ----------------------------------------------------------------- update

    update(dt) {
      // There is no leaving a fight with Esc. Only Sans, once he has left you here, makes a joke of it.
      if (Input.pressed('back') && this.stage === 'trapped') this.escWarning = 3;
      if (this.escWarning > 0) this.escWarning -= dt;

      this.updateBox(dt);
      for (const enemy of this.enemies) enemy.update(dt);
      this.updatePopup(dt);
      if (this.state !== 'dead' && this.state !== 'won') this.updateKarma(dt);
      if (this.screenShake) {
        this.screenShake.time += dt;
        if (this.screenShake.time > this.screenShake.duration) this.screenShake = null;
      }

      switch (this.state) {
        case 'text': this.updateText(dt); break;
        case 'menu': this.updateMenu(dt); break;
        case 'list': this.updateList(); break;
        case 'target': this.updateTarget(dt); break;
        case 'strike': this.updateStrike(dt); break;
        case 'talk': this.updateTalk(dt); break;
        case 'revive': this.updateRevive(dt); break;
        case 'tamperLaugh': this.updateTamperLaugh(dt); break;
        case 'attack': this.updateAttack(dt); break;
        case 'boxReturn': this.updateBoxReturn(); break;
        case 'defeat': this.updateDefeat(dt); break;
        case 'won': if (Input.pressed('confirm')) this.leave('won'); break;
        case 'dead': this.updateDeath(dt); break;
        case 'fleeing': this.updateFlee(dt); break;
        case 'leaving': this.updateLeaving(dt); break;
        default: break;
      }
      this.updateMenuAttacks(dt);
    }

    // ------------------------------------------------------ attacks in the menu

    // While you pick a command the enemy keeps attacking, like in the game: a column of bones
    // flashes under your soul and then shoots up. Blue ones only hurt if you move.
    menuAttacksActive() {
      const def = this.enemies[0].def;
      return Boolean(def.menuAttack) && this.stage === 'normal' && this.turns >= 1
        && (this.state === 'menu' || this.state === 'list');
    }

    updateMenuAttacks(dt) {
      if (!this.menuAttacksActive()) {
        if (this.state !== 'attack') {
          this.hazards = [];
          this.menuWarn = null;
        }
        return;
      }

      const soul = this.soul;
      // The soul "moves" for a moment after you change the selection.
      const prev = this.prevSoul;
      if (prev && Math.abs(soul.x - prev.x) + Math.abs(soul.y - prev.y) > 0.5) this.menuMoveTimer = 0.25;
      this.prevSoul = { x: soul.x, y: soul.y };
      this.menuMoveTimer = Math.max(0, this.menuMoveTimer - dt);
      soul.moving = this.menuMoveTimer > 0;
      if (soul.invincible > 0) soul.invincible = Math.max(0, soul.invincible - dt);

      if (this.menuWarn) {
        this.menuWarn.time += dt;
        if (this.menuWarn.time >= MENU_HIT_WARNING) this.eruptMenuBones();
      } else {
        this.menuHitTimer -= dt;
        if (this.menuHitTimer <= 0) {
          this.menuWarn = { time: 0, x: soul.x, list: this.state === 'list', blue: Math.random() < 0.35 };
          this.menuHitTimer = SS.rand(3, 5);
          Audio.boneWarn();
        }
      }

      this.updateHazards(dt);
    }

    menuHitArea(warn) {
      const b = this.box;
      return warn.list
        ? { clip: { x: b.x, y: b.y, w: b.w, h: b.h }, bottom: b.y + b.h, peak: b.h - 8 }
        : { clip: { x: 0, y: 0, w: CFG.WIDTH, h: CFG.HEIGHT }, bottom: CFG.HEIGHT, peak: 90 };
    }

    eruptMenuBones() {
      const warn = this.menuWarn;
      const { clip, bottom, peak } = this.menuHitArea(warn);
      for (const dx of [-10, 0, 10]) {
        this.hazards.push(SS.eruptingBone({
          wall: 'down', base: bottom, along: warn.x + dx, peak, damage: 1, karma: 5, iframes: 0.5, blue: warn.blue, clip,
        }));
      }
      this.menuWarn = null;
      Audio.impact();
      this.shake(2, 0.15);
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
      if (this.encounter.empty) {
        // Nobody is here: every button gets the same answer.
        this.startText(this.encounter.intro, () => this.enterMenu());
        return;
      }
      if (this.stage === 'trapped' && button.id !== 'item') {
        this.trappedAction(button.id);
        return;
      }
      switch (button.id) {
        case 'fight': this.openEnemyList(true, (enemy) => this.startTarget(enemy)); break;
        case 'act': this.openActList(); break;
        case 'item': {
          const entries = this.itemEntries();
          if (entries.length > 0) this.openList(entries);
          else this.startText(['* Your inventory is empty.\n* Sans sells food at his stand.'], () => this.enterMenu());
          break;
        }
        case 'mercy': this.openList(this.mercyEntries()); break;
        default: break;
      }
    }

    // After the enemy has left there is nobody to fight, talk to or spare.
    trappedAction(id) {
      const text = this.story.trapped[id];
      this.startText([text], () => this.afterPlayerAction());
    }

    actEntries(enemy) {
      return enemy.currentActs().map((act) => ({
        label: act.name,
        select: () => {
          if (act.sound) Audio.play(act.sound);
          this.startText(act.text, () => this.afterPlayerAction());
        },
      }));
    }

    itemEntries() {
      return this.player.items.map((item, index) => ({
        label: item.name,
        select: () => this.useItem(index),
      }));
    }

    mercyEntries() {
      const mercy = this.encounter.mercy || this.enemies[0].def.mercy;
      const sparing = this.stage === 'asleep' ? this.story.asleepSpare : mercy.spare;
      // The Spare that looks like the way out is a trap (see `story`).
      const spare = this.offering
        ? { label: 'Spare', highlight: true, select: () => this.startFakeSpare() }
        : { label: 'Spare', select: () => this.startText(sparing, () => this.afterPlayerAction()) };
      return [
        spare,
        mercy.canFlee === false
          ? { label: 'Flee', select: () => this.startText(mercy.flee, () => this.afterPlayerAction()) }
          : { label: 'Flee', select: () => this.startFlee() },
      ];
    }

    // The soul grows little legs and runs off to the left; then the fight is over.
    startFlee() {
      this.state = 'fleeing';
      this.flee = { time: 0, x: this.soul.x, y: this.soul.y };
      this.soul.visible = false;
      Audio.escaped();
      this.textBox.show(this.wrapPages(["* I'm outta here."]), { onChar: Audio.textBlip });
    }

    updateFlee(dt) {
      const flee = this.flee;
      flee.time += dt;
      this.textBox.update(dt);
      // It stands there for a moment, then starts running and speeds up.
      if (flee.time > FLEE_PAUSE) flee.x -= (30 + (flee.time - FLEE_PAUSE) * 140) * dt;
      if (flee.time >= FLEE_TIME) this.leave('fled');
    }

    useItem(index) {
      const item = this.player.items.splice(index, 1)[0];
      SS.Save.removeItemAt(index);
      const before = this.player.hp;
      this.player.kr = 0; // food cures the poison
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.heal);
      Audio.heal();

      const result = this.player.hp === this.player.maxHp
        ? '* Your HP was maxed out.'
        : `* You recovered ${this.player.hp - before} HP!`;
      this.startText([`* You ate the ${item.name}.\n${result}`], () => this.afterPlayerAction());
    }

    updateList() {
      const list = this.list;
      const dir = (Input.pressed('down') ? 1 : 0) - (Input.pressed('up') ? 1 : 0);
      if (dir !== 0) {
        list.index = SS.clamp(list.index + dir, 0, list.entries.length - 1);
        Audio.move();
      }

      // Long lists (a full inventory) scroll.
      if (list.index < list.top) list.top = list.index;
      if (list.index >= list.top + LIST_ROWS) list.top = list.index - LIST_ROWS + 1;

      this.soul.place(this.box.x + 40, this.box.y + 18 + CFG.LINE_HEIGHT * (list.index - list.top) + 14);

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
      const base = this.player.atk - this.targetEnemy.stats.def + SS.randInt(0, 2);
      const multiplier = distance <= 12 ? 2.2 : Math.max(0.2, (1 - distance / halfWidth) * 2);
      return Math.max(1, Math.round(base * multiplier));
    }

    updateStrike(dt) {
      const s = this.strike;
      const e = this.targetEnemy;
      s.time += dt;

      if (s.dodging) this.updateBurrow(e, s.time);

      const hitTime = s.slash ? STRIKE_HIT_TIME : 0.15;
      if (!s.applied && s.time >= hitTime) {
        s.applied = true;
        this.applyPlayerAttack(e, s.damage, s.dodging);
      }

      if (s.time >= STRIKE_TOTAL_TIME) {
        this.strike = null;
        if (s.dodging) this.startRevive(e);
        else if (e.hp > 0 || !e.killable) this.afterPlayerAction();
        else this.startDefeat(e);
      }
    }

    // Plays the rise animation backwards, then hides him underground.
    updateBurrow(enemy, time) {
      const frame = RISE_LAST_FRAME - Math.floor(time / RISE_FRAME_TIME);
      enemy.riseFrame = frame >= 0 ? frame : null;
      enemy.hidden = frame < 0;
    }

    applyPlayerAttack(enemy, damage, buried = false) {
      this.popup = { enemy, value: damage, time: 0 };
      if (damage <= 0) {
        if (!buried) enemy.dodge = { time: 0, duration: 0.7 };
        return;
      }
      enemy.hp = Math.max(0, enemy.hp - damage);
      enemy.barTimer = 2.0;
      enemy.shake = { time: 0, duration: 1.0 };
      Audio.enemyHurt();
    }

    // Types out the current speech; returns true once the player (or the timer) moves it along.
    updateSpeech(dt) {
      const speaker = this.speaker;
      this.textBox.update(dt);
      speaker.talking = this.textBox.typing;

      if (this.textBox.typing) {
        if (Input.pressed('confirm') || Input.pressed('cancel')) this.textBox.skipTyping();
        return false;
      }

      this.talkTimer += dt;
      if (this.talkTimer < TALK_LINGER && !Input.pressed('confirm')) return false;

      // A line with several pages (a joke: setup, then punchline) goes on to the next page.
      if (this.textBox.pageIndex < this.textBox.pages.length - 1) {
        this.textBox.confirm();
        this.talkTimer = 0;
        const line = this.speechLine;
        if (line && line.punchMood && this.textBox.pageIndex === this.textBox.pages.length - 1) {
          speaker.mood = line.punchMood;
        }
        return false;
      }

      this.textBox.clear();
      speaker.talking = false;
      return true;
    }

    // Everyone who has something to say speaks in turn, then the attack starts.
    updateTalk(dt) {
      if (!this.updateSpeech(dt)) return;
      const sp = this.speech;
      sp.index++;
      if (sp.index < sp.queue.length) {
        this.showSpeech(sp.queue[sp.index].enemy, sp.queue[sp.index].line);
        return;
      }
      const then = this.afterSpeech;
      this.afterSpeech = null;
      if (then) then();
      else this.startAttack();
    }

    // He buries himself, comes back at full HP, taunts you and laughs.
    updateRevive(dt) {
      const r = this.revive;
      const e = r.enemy;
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
            this.enterPhaseTwo(e);
            e.mood = e.stats.attackMood;
            this.reviveFromHp = e.hp;
            Audio.heal();
            this.setRevivePhase('recover');
          }
          break;
        }

        // Back above ground, his HP refills.
        case 'recover': {
          const t = Math.min(1, r.time / REVIVE_RECOVER_TIME);
          e.hp = Math.round(this.reviveFromHp + (e.stats.maxHp - this.reviveFromHp) * t);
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
          if (r.line < e.def.revive.lines.length) {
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
      const blue = this.soul.mode === 'blue';
      // A blue soul only starts to fall once the box has finished moving.
      if (!blue || this.boxSettled()) this.soul.update(dt, this.innerBounds());
      if (!this.boxSettled()) return;

      if (this.soul.slammed) {
        this.soul.slammed = false;
        Audio.impact();
        this.shake(4, 0.2);
      }

      this.attackTime += dt;
      const api = {
        soul: this.soul,
        box: this.box,
        inner: this.innerBounds(),
        spawn: (hazard) => this.hazards.push(hazard),
        shake: (amount, duration) => this.shake(amount, duration),
      };
      this.attack.update(dt, api);

      this.updateHazards(dt);
      if (this.state === 'dead') return;

      if (this.attackTime >= this.attack.duration) this.endAttack();
    }

    updateHazards(dt) {
      for (const hazard of this.hazards) {
        hazard.update(dt);
        if (this.soul.invincible <= 0 && hazard.collides(this.soul)) {
          this.damagePlayer(hazard);
          if (this.state === 'dead') return;
        }
      }
      this.hazards = this.hazards.filter((h) => !h.dead && !h.isOffscreen());
    }

    damagePlayer(hazard) {
      const p = this.player;
      p.hp = Math.max(0, p.hp - Math.round(hazard.damage));
      // Karma can poison you down to 1 HP, but only a direct hit can kill.
      p.kr = Math.min(p.kr + (hazard.karma || 0), Math.max(0, p.hp - 1));
      this.soul.hurt(hazard.iframes ?? CFG.INVINCIBLE_TIME);
      Audio.hit();
      if (p.hp <= 0) this.startDeath();
    }

    // Karmic Retribution keeps draining HP after a hit, until it runs out or you are at 1 HP.
    updateKarma(dt) {
      const p = this.player;
      if (p.kr <= 0) { this.krTimer = 0; return; }
      this.krTimer += dt;
      while (this.krTimer >= CFG.KR_TICK && p.kr > 0) {
        this.krTimer -= CFG.KR_TICK;
        if (p.hp > 1) {
          p.hp--;
          p.kr--;
        } else {
          p.kr = 0;
        }
      }
      p.kr = Math.min(p.kr, Math.max(0, p.hp - 1));
    }

    updateBoxReturn() {
      if (!this.boxSettled()) return;
      if (this.stage === 'flurryDone') {
        this.stage = 'lastTurn';
        this.sayLines(this.enemies[0], this.story.afterFlurry, () => this.enterMenu());
      } else {
        this.enterMenu();
      }
    }

    // The fallen enemy's last words, then it fades away. Once the last beatable enemy is gone
    // the others (if any) get their finale, leave, and the victory text appears.
    updateDefeat(dt) {
      const d = this.defeat;

      if (d.phase === 'speak') {
        if (!this.updateSpeech(dt)) return;
        d.line++;
        if (d.line < d.lines.length) {
          this.showDefeatLine();
        } else {
          d.phase = d.finale ? 'leave' : 'fade';
          d.time = 0;
        }
        return;
      }

      d.time += dt;

      if (d.phase === 'fade') {
        d.enemy.alpha = Math.max(0, 1 - d.time / 1.5);
        if (d.time < 1.8) return;
        d.enemy.alpha = 0;
        d.enemy.defeated = true;

        const finale = this.encounter.finale;
        if (this.killableLeft()) {
          this.startEnemyTurn();
        } else if (finale && finale.length > 0) {
          Object.assign(d, { phase: 'speak', lines: finale, line: 0, finale: true });
          this.showDefeatLine();
        } else {
          d.phase = 'leave';
          d.time = 0;
        }
        return;
      }

      // 'leave': whoever is still standing walks off.
      for (const enemy of this.living()) enemy.alpha = Math.max(0, 1 - d.time / 1.2);
      if (d.time >= (this.living().length > 0 ? 1.5 : 0.2)) {
        for (const enemy of this.living()) enemy.alpha = 0;
        Audio.stopMusic();
        // Gold goes straight into the save file.
        const reward = this.encounter.reward ?? this.enemies[0].def.reward ?? 0;
        if (reward > 0) SS.Save.addGold(reward * 10);
        const winText = (this.encounter.winText || this.enemies[0].def.winText)
          .map((page) => page.replace('{gold}', String(reward)));
        this.startText(winText, () => { this.state = 'won'; });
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

      // No retry: after a moment the game goes back to the last save.
      if (d.time >= GAME_OVER_TIME) {
        if (this.onGameOver) this.onGameOver();
        else this.reset();
      }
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

      ctx.save();
      if (this.screenShake) {
        const k = 1 - this.screenShake.time / this.screenShake.duration;
        const amount = this.screenShake.amount * k;
        ctx.translate(Math.round(SS.rand(-amount, amount)), Math.round(SS.rand(-amount, amount)));
      }

      for (const enemy of this.enemies) enemy.draw(ctx);
      this.drawStrike();
      for (const enemy of this.enemies) this.drawEnemyBar(enemy);
      this.drawPopup();
      this.drawBox();
      this.drawBoxContent();
      this.drawStats();
      this.drawButtons();
      const inner = this.innerBounds();
      if (this.state === 'attack' && this.attack.draw && this.boxSettled()) {
        this.attack.draw(ctx, { box: this.box, inner, soul: this.soul });
      }
      for (const hazard of this.hazards) hazard.draw(ctx, inner);
      this.drawMenuWarning();
      if (this.bubbleVisible()) this.drawBubble();

      if (this.state === 'dead') {
        this.drawBrokenHeart();
      } else if (this.state === 'fleeing') {
        const legs = Assets.get(`soul/flee_${Math.floor(this.flee.time / 0.08) % 2}`);
        ctx.drawImage(legs, Math.round(this.flee.x - legs.width / 2), Math.round(this.flee.y - 8));
      } else {
        this.soul.draw(ctx);
      }
      ctx.restore();

      if (this.state === 'won') this.drawText('Press Z to continue', 230, 440, '#888', 20);
      if (this.escWarning > 0) this.drawEscWarning();
    }

    // The column of bones about to shoot up in the menu.
    drawMenuWarning() {
      const warn = this.menuWarn;
      if (!warn) return;
      const ctx = this.ctx;
      const { bottom, peak } = this.menuHitArea(warn);
      const flash = Math.floor(warn.time / 0.08) % 2;
      ctx.fillStyle = `rgba(${warn.blue ? '0,162,232' : '255,60,60'},${flash ? 0.4 : 0.15})`;
      ctx.fillRect(warn.x - 16, bottom - peak, 32, peak);
      const mark = Assets.get(`ui/exclamation_${flash}`);
      const w = mark.width * 0.5;
      const h = mark.height * 0.5;
      ctx.drawImage(mark, Math.round(warn.x - w / 2), Math.round(bottom - peak - h - 2), w, h);
    }

    drawEscWarning() {
      const ctx = this.ctx;
      ctx.font = `${CFG.FONT_SIZE}px ${CFG.FONT_FAMILY}`;
      const lines = this.wrapPages(this.story.escText)[0].split('\n');
      lines.forEach((line, i) => {
        this.drawText(line, (CFG.WIDTH - ctx.measureText(line).width) / 2, 30 + i * 34, '#f00');
      });
    }

    drawText(text, x, y, color = '#fff', size = CFG.FONT_SIZE, font = CFG.FONT_FAMILY) {
      const ctx = this.ctx;
      ctx.font = `${size}px ${font}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = color;
      ctx.fillText(text, Math.round(x), Math.round(y));
    }

    drawStrike() {
      if (this.state !== 'strike' || !this.strike.slash) return;
      const frame = Math.floor(this.strike.time / STRIKE_FRAME_TIME);
      if (frame >= STRIKE_FRAMES) return;

      const e = this.targetEnemy;
      const img = Assets.get(`strike/${frame}`);
      const w = img.width * CFG.ENEMY_SCALE;
      const h = img.height * CFG.ENEMY_SCALE;
      this.ctx.drawImage(img, Math.round(e.pos.x - w / 2), Math.round(e.centerY() - h / 2), w, h);
    }

    drawEnemyBar(enemy) {
      if (enemy.barTimer <= 0 || enemy.hidden) return;
      const ctx = this.ctx;
      const x = enemy.pos.x - HP_BAR_WIDTH / 2;
      const y = enemy.headY() - 24;
      ctx.fillStyle = '#f00';
      ctx.fillRect(x, y, HP_BAR_WIDTH, 14);
      ctx.fillStyle = '#0f0';
      ctx.fillRect(x, y, Math.round(HP_BAR_WIDTH * enemy.hpShown / enemy.stats.maxHp), 14);
    }

    drawPopup() {
      if (!this.popup) return;
      const ctx = this.ctx;
      const { enemy, value, time } = this.popup;
      const bounce = Math.abs(Math.sin(time * 7)) * 36 * Math.exp(-time * 3.5);
      const baseY = enemy.headY() - 24 - 44; // above the HP bar
      const y = Math.max(2, Math.round(baseY - bounce));

      if (value <= 0) {
        const miss = Assets.tinted('damage/miss', '#aaa');
        ctx.drawImage(miss, Math.round(enemy.pos.x - miss.width / 2), y);
        return;
      }

      const digits = String(value).split('');
      const x0 = enemy.pos.x - (digits.length * DAMAGE_DIGIT_WIDTH) / 2;
      digits.forEach((digit, i) => {
        ctx.drawImage(Assets.tinted(`damage/${digit}`, '#f00'), Math.round(x0 + i * DAMAGE_DIGIT_WIDTH), y);
      });
    }

    // Little triangles on the right edge of the box when the list goes on above or below.
    drawScrollArrows(top, total) {
      const ctx = this.ctx;
      const b = this.box;
      const x = b.x + b.w - 30;
      ctx.fillStyle = '#fff';
      if (top > 0) {
        ctx.beginPath();
        ctx.moveTo(x, b.y + 20); ctx.lineTo(x + 16, b.y + 20); ctx.lineTo(x + 8, b.y + 10);
        ctx.fill();
      }
      if (top + LIST_ROWS < total) {
        ctx.beginPath();
        ctx.moveTo(x, b.y + b.h - 20); ctx.lineTo(x + 16, b.y + b.h - 20); ctx.lineTo(x + 8, b.y + b.h - 10);
        ctx.fill();
      }
    }

    bubbleVisible() {
      if (!this.speaker) return false;
      if (this.state === 'talk') return true;
      if (this.state === 'revive') return this.revive.phase === 'speak' && this.textBox.pages.length > 0;
      if (this.state === 'defeat') return this.defeat.phase === 'speak' && this.textBox.pages.length > 0;
      return false;
    }

    drawBubble() {
      const ctx = this.ctx;
      const speaker = this.speaker;
      const spec = speaker.bubble;
      const font = (typeof spec.font === 'function' ? spec.font(speaker.mood) : spec.font) || CFG.FONT_FAMILY;
      const full = this.textBox.fullLines();
      const visible = this.textBox.visibleLines();
      const size = 22;
      const lineH = 28;

      ctx.font = `${size}px ${font}`;
      const textW = Math.max(...full.map((line) => ctx.measureText(line).width));
      const w = Math.ceil(textW) + 36;
      const h = full.length * lineH + 24;
      const opensLeft = spec.side === 'left';
      const x = opensLeft ? speaker.pos.x - spec.dx - w : speaker.pos.x + spec.dx;
      const y = Math.min(speaker.headY() + spec.dy, this.box.y - 6 - h); // never overlaps the fight box

      ctx.fillStyle = '#fff';
      roundedRect(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.beginPath();
      if (opensLeft) {
        ctx.moveTo(x + w - 2, y + 24);
        ctx.lineTo(x + w + 18, y + 34);
        ctx.lineTo(x + w - 2, y + 44);
      } else {
        ctx.moveTo(x + 2, y + 24);
        ctx.lineTo(x - 18, y + 34);
        ctx.lineTo(x + 2, y + 44);
      }
      ctx.closePath();
      ctx.fill();

      visible.forEach((line, i) => this.drawText(line, x + 18, y + 12 + i * lineH, '#000', size, font));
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
        const { entries, top } = this.list;
        entries.slice(top, top + LIST_ROWS).forEach((entry, row) => {
          const y = textY + row * CFG.LINE_HEIGHT;
          this.drawText(`* ${entry.label}`, b.x + 62, y, entry.highlight ? '#ff0' : '#fff');
          if (entry.hpEnemy) this.drawListHpBar(b.x + 280, y + 6, entry.hpEnemy);
        });
        this.drawScrollArrows(top, entries.length);
      } else if (this.state === 'target') {
        this.drawTarget();
      } else if (this.state === 'strike' && this.target) {
        this.drawTarget();
      } else if (['text', 'menu', 'won', 'fleeing'].includes(this.state)) {
        this.textBox.visibleLines().forEach((line, i) => {
          this.drawText(line, textX, textY + i * CFG.LINE_HEIGHT);
        });
      }
    }

    drawListHpBar(x, y, enemy) {
      const ctx = this.ctx;
      ctx.fillStyle = '#f00';
      ctx.fillRect(x, y, HP_BAR_WIDTH, 17);
      ctx.fillStyle = '#0f0';
      ctx.fillRect(x, y, Math.round(HP_BAR_WIDTH * enemy.hp / enemy.stats.maxHp), 17);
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

      const barW = Math.round(p.maxHp * CFG.HP_BAR_SCALE);
      const px = (hp) => Math.round(barW * hp / p.maxHp);
      ctx.fillStyle = '#f00';
      ctx.fillRect(284, 403, barW, 21);
      ctx.fillStyle = '#ff0';
      ctx.fillRect(284, 403, px(p.hp), 21);
      // The part of the HP that Karmic Retribution is about to take.
      if (p.kr > 0) {
        ctx.fillStyle = '#f0f';
        ctx.fillRect(284 + px(p.hp - p.kr), 403, px(p.hp) - px(p.hp - p.kr), 21);
      }
      const labelX = 284 + barW + 12;
      this.drawText('KR', labelX, 402, '#fff', 22);
      this.drawText(`${p.hp} / ${p.maxHp}`, labelX + 40, 402, p.kr > 0 ? '#f0f' : '#fff', 22);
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
        ctx.textAlign = 'left';
      }
    }
  }

  SS.Battle = Battle;
})(window.SS = window.SS || {});
