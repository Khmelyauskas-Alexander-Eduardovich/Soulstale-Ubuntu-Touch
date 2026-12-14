(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const VIEW = { w: 320, h: 240 }; // what the camera sees, in room pixels
  const SCALE = CFG.WIDTH / VIEW.w;

  const WALK_SPEED = 90; // room pixels per second
  const FEET = { w: 10, h: 6 }; // Frisk's collision box at her feet
  const REACH = 10; // how far in front of her she can interact
  const WALK_FRAME_TIME = 0.14;
  const FRAMES = { down: 'd', up: 'u', left: 'l', right: 'r' };
  const FRAME_COUNT = { down: 4, up: 4, left: 2, right: 2 };
  const FACING_VECTOR = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

  const DIALOGUE_TOP = 24; // where the dialogue box goes: the top or the bottom of the screen
  const DIALOGUE_BOTTOM = 316;
  const GOLD_RADIUS = 9;

  const TRANSITION = { flash: 0.7, fall: 0.55 };
  const ROOM_FADE = 0.22; // seconds to fade out, and again to fade in, when changing rooms

  // Paints a room's fixed picture once: its background image or tile map, then its decorations.
  function renderBackdrop(room) {
    const canvas = document.createElement('canvas');
    canvas.width = room.size.w;
    canvas.height = room.size.h;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;

    if (room.background) g.drawImage(Assets.get(room.background), 0, 0);
    if (room.tiles) {
      const { image, size, legend, map } = room.tiles;
      const sheet = Assets.get(image);
      map.forEach((row, ty) => {
        [...row].forEach((letter, tx) => {
          const tile = legend[letter];
          if (tile) g.drawImage(sheet, tile[0] * size, tile[1] * size, size, size, tx * size, ty * size, size, size);
        });
      });
    }
    for (const decor of room.decor || []) g.drawImage(Assets.get(decor.image), decor.x, decor.y);
    return canvas;
  }

  const rectsOverlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  // The overworld: Frisk walks around a room, reads signs, talks to people and starts fights.
  // `world` is the player's place ({ room, x, y, facing }); it lives outside the scene so it
  // survives a battle.
  class Overworld {
    constructor({ world, ctx, onFight, onShop, onExit, afterWin = null }) {
      this.world = world;
      this.ctx = ctx;
      this.onFight = onFight;
      this.onShop = onShop;
      this.onExit = onExit;
      this.roomFade = null; // { time, exit, switched } while walking into another room
      this.setRoom(world.room);

      this.walkTime = 0;
      this.moving = false;
      this.dialogue = new SS.Dialogue(ctx);
      this.speaker = null; // the thing that is talking, so it can move its mouth
      this.transition = null; // { time, encounter }
      this.clock = 0;


      // Back from a won fight: whoever she fought has something to say.
      const loser = afterWin && this.room.things.find((thing) => thing.afterWin && (thing.choices || []).some((choice) => choice.fight === afterWin));
      if (loser) this.say(loser.afterWin, { speaker: loser });
    }

    // ----------------------------------------------------------------- helpers

    setRoom(id) {
      this.room = SS.Rooms[id];
      this.world.room = id;
      this.backdrop = renderBackdrop(this.room);
      if (this.room.music) Audio.ensureMusic(this.room.music);
    }

    get things() {
      return this.room.things.filter((thing) => thing.kind !== 'gold' || !SS.Save.hasFound(thing.id));
    }

    // Solid things Frisk cannot walk through.
    bodyRect(thing) {
      const [w, h] = thing.body;
      return [thing.x - w / 2, thing.y - h, thing.x + w / 2, thing.y];
    }

    feetRect(x, y) {
      return [x - FEET.w / 2, y - FEET.h, x + FEET.w / 2, y];
    }

    insideWalkable(x, y) {
      const corners = [[x - FEET.w / 2, y - FEET.h], [x + FEET.w / 2, y - FEET.h], [x - FEET.w / 2, y], [x + FEET.w / 2, y]];
      return corners.every(([cx, cy]) => this.room.walkable.some(([x1, y1, x2, y2]) => cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2));
    }

    canStand(x, y) {
      if (!this.insideWalkable(x, y)) return false;
      const feet = this.feetRect(x, y);
      return !this.things.some((thing) => thing.body && rectsOverlap(feet, this.bodyRect(thing)));
    }

    get dialogueActive() {
      return this.dialogue.active;
    }

    say(lines, { choices = null, then = null, speaker = null } = {}) {
      this.speaker = speaker;
      this.dialogue.start(lines, {
        choices,
        onDone: () => {
          this.speaker = null;
          if (then) then();
        },
      });
    }

    // ------------------------------------------------------------------ update

    update(dt) {
      this.clock += dt;

      if (Input.pressed('back')) {
        this.onExit();
        return;
      }
      if (this.transition) {
        this.updateTransition(dt);
        return;
      }
      if (this.roomFade) {
        this.updateRoomFade(dt);
        return;
      }
      if (this.dialogueActive) {
        this.updateDialogue(dt);
        return;
      }

      this.updateWalking(dt);
      this.pickUpGold();
      this.checkExits();
      if (Input.pressed('confirm')) this.interact();
    }

    // Stepping into an exit fades out, moves Frisk into the other room and fades back in.
    checkExits() {
      const { x, y } = this.world;
      const exit = (this.room.exits || []).find((e) => x >= e.rect[0] && x <= e.rect[2] && y >= e.rect[1] && y <= e.rect[3]);
      if (!exit) return;
      this.moving = false;
      this.walkTime = 0;
      this.roomFade = { time: 0, exit, switched: false };
    }

    updateRoomFade(dt) {
      const fade = this.roomFade;
      fade.time += dt;
      if (!fade.switched && fade.time >= ROOM_FADE) {
        fade.switched = true;
        const { to, x, y, facing } = fade.exit;
        Object.assign(this.world, { x, y, facing });
        this.setRoom(to);
      }
      if (fade.time >= ROOM_FADE * 2) this.roomFade = null;
    }

    updateDialogue(dt) {
      this.moving = false;
      this.dialogue.update(dt);
    }

    updateWalking(dt) {
      const world = this.world;
      let dx = Input.axis('left', 'right');
      let dy = Input.axis('up', 'down');

      this.moving = dx !== 0 || dy !== 0;
      if (!this.moving) {
        this.walkTime = 0;
        return;
      }

      if (dx !== 0) world.facing = dx < 0 ? 'left' : 'right';
      else world.facing = dy < 0 ? 'up' : 'down';

      if (dx !== 0 && dy !== 0) { // diagonals are not faster
        dx *= Math.SQRT1_2;
        dy *= Math.SQRT1_2;
      }
      this.walkTime += dt;

      // Each axis on its own, so Frisk slides along walls instead of sticking to them.
      const nextX = world.x + dx * WALK_SPEED * dt;
      if (this.canStand(nextX, world.y)) world.x = nextX;
      const nextY = world.y + dy * WALK_SPEED * dt;
      if (this.canStand(world.x, nextY)) world.y = nextY;
    }

    pickUpGold() {
      const { x, y } = this.world;
      const coin = this.things.find((t) => t.kind === 'gold' && Math.hypot(t.x - x, t.y - 4 - y) < GOLD_RADIUS);
      if (!coin) return;

      SS.Save.markFound(coin.id);
      SS.Save.addGold(coin.amount * 10);
      Audio.heal();
      this.say([`You found ${coin.amount} G.`]);
    }

    // The thing right in front of Frisk, if any.
    facingThing() {
      const { x, y, facing } = this.world;
      const [fx, fy] = FACING_VECTOR[facing];
      const cx = x + fx * REACH;
      const cy = y - FEET.h / 2 + fy * REACH;
      const probe = [cx - 6, cy - 6, cx + 6, cy + 6];
      return this.things.find((thing) => (thing.text || thing.action) && thing.body && rectsOverlap(probe, this.bodyRect(thing))) || null;
    }

    interact() {
      const thing = this.facingThing();
      if (!thing) return;

      Audio.select();
      const choices = thing.choices && thing.choices.map((choice) => {
        const encounter = choice.fight && SS.Encounters[choice.fight];
        return {
          label: choice.label,
          lines: typeof choice.lines === 'function' ? choice.lines() : choice.lines,
          onPick: choice.save ? () => this.saveGame() : null,
          then: encounter ? () => this.startFight(encounter) : (choice.action === 'shop' ? () => this.onShop() : null),
        };
      });
      this.say(typeof thing.text === 'function' ? thing.text() : thing.text, { choices, speaker: thing });
    }

    // A save point: Frisk comes back here after a GAME OVER.
    saveGame() {
      SS.Save.setCheckpoint(this.world);
      Audio.save();
    }

    // ------------------------------------------------------------- fight start

    startFight(encounter) {
      this.transition = { time: 0, encounter, fell: false, lastBlink: -1 };
    }

    // Undertale's entrance: the heart flashes over Frisk, then drops to the fight.
    updateTransition(dt) {
      const t = this.transition;
      t.time += dt;

      // One beep for every time the heart blinks on.
      const blink = Math.floor(t.time / (TRANSITION.flash / 6));
      if (blink < 6 && blink % 2 === 0 && blink !== t.lastBlink) {
        t.lastBlink = blink;
        Audio.battleBlink();
      }
      if (!t.fell && t.time >= TRANSITION.flash) {
        t.fell = true;
        Audio.battleFall();
      }
      if (t.time >= TRANSITION.flash + TRANSITION.fall) this.onFight(t.encounter);
    }

    // -------------------------------------------------------------------- draw

    camera() {
      const { size } = this.room;
      return {
        x: SS.clamp(this.world.x - VIEW.w / 2, 0, Math.max(0, size.w - VIEW.w)),
        y: SS.clamp(this.world.y - 14 - VIEW.h / 2, 0, Math.max(0, size.h - VIEW.h)),
      };
    }

    draw(ctx) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);

      const camera = this.camera();
      ctx.save();
      ctx.scale(SCALE, SCALE);
      ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
      ctx.drawImage(this.backdrop, 0, 0);
      this.drawActors(ctx);
      ctx.restore();

      if (this.dialogueActive) this.drawDialogue(ctx, camera);
      if (this.roomFade) {
        const k = this.roomFade.time / ROOM_FADE;
        ctx.fillStyle = `rgba(0, 0, 0, ${k < 1 ? k : 2 - k})`;
        ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
      }
      if (this.transition) this.drawTransition(ctx, camera);
    }

    // Things and Frisk, the ones lower on the screen in front.
    drawActors(ctx) {
      const actors = this.things.map((thing) => ({ y: thing.y, draw: () => this.drawThing(ctx, thing) }));
      actors.push({ y: this.world.y, draw: () => this.drawFrisk(ctx) });
      actors.sort((a, b) => a.y - b.y).forEach((actor) => actor.draw());
    }

    drawThing(ctx, thing) {
      if (thing.kind === 'gold') {
        const bob = Math.sin(this.clock * 4) * 1.2;
        ctx.fillStyle = '#ffd800';
        ctx.fillRect(thing.x - 3, thing.y - 7 + bob, 6, 6);
        ctx.fillStyle = '#fff6a0';
        ctx.fillRect(thing.x - 2, thing.y - 6 + bob, 2, 2);
        return;
      }
      const sprites = Array.isArray(thing.sprite) ? thing.sprite : [thing.sprite];
      const frame = Math.floor(this.clock / (thing.frameTime || 1)) % sprites.length;
      const talking = thing.talkSprite && this.speaker === thing && this.dialogue.talking;
      const image = Assets.get(talking ? thing.talkSprite : sprites[frame]);
      ctx.drawImage(image, Math.round(thing.x - image.width / 2), Math.round(thing.y - image.height));
    }

    drawFrisk(ctx) {
      const { x, y, facing } = this.world;
      const count = FRAME_COUNT[facing];
      const frame = this.moving ? Math.floor(this.walkTime / WALK_FRAME_TIME) % count : 0;
      const image = Assets.get(`ow/frisk_${FRAMES[facing]}_${frame}`);
      ctx.drawImage(image, Math.round(x - image.width / 2), Math.round(y - image.height));
    }

    drawDialogue(ctx, camera) {
      // The box stays out of Frisk's way: at the top when she is in the lower half.
      const screenY = (this.world.y - camera.y) * SCALE;
      this.dialogue.draw(ctx, screenY > CFG.HEIGHT / 2 ? DIALOGUE_TOP : DIALOGUE_BOTTOM);
    }

    drawTransition(ctx, camera) {
      const t = this.transition;
      const heart = Assets.get('soul/heart');
      const startX = (this.world.x - camera.x) * SCALE - heart.width / 2;
      const startY = (this.world.y - 14 - camera.y) * SCALE - heart.height / 2;

      if (t.time < TRANSITION.flash) {
        // Blinks three times while the screen goes dark.
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.75, t.time / TRANSITION.flash)})`;
        ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
        if (Math.floor(t.time / (TRANSITION.flash / 6)) % 2 === 0) {
          ctx.drawImage(heart, Math.round(startX), Math.round(startY));
        }
        return;
      }

      // Then it drops to where the heart sits in the fight menu.
      const k = Math.min(1, (t.time - TRANSITION.flash) / TRANSITION.fall);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.75 + 0.25 * k})`;
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
      const targetX = 48;
      const targetY = CFG.BUTTON_Y + 10;
      ctx.drawImage(heart, Math.round(startX + (targetX - startX) * k), Math.round(startY + (targetY - startY) * k));
    }
  }

  SS.Overworld = Overworld;
})(window.SS = window.SS || {});
