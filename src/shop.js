(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio, Items, Save } = SS;

  const SANS_POS = { x: 190, y: 190 };
  const BOX = { x: 32, y: 215, w: 570, h: 215 };
  const ROW = 32;
  const LIST_SIZE = 24;
  const PAGE_LINGER = 1.7; // seconds before a multi-page line moves on by itself
  const LEAVE_DELAY = 1.4;
const SLAM_DELAY = 1.8; // how long he stares at a hacker before the stand closes

  const MAIN_ROWS = ['Buy', 'Talk', 'Exit'];
  const CONFIRM_ROWS = ['Yes', 'No'];

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  // Sans' stand. Scene with the same shape as the title menu and the battle: update(dt) / draw(ctx).
  class Shop {
    constructor({ onExit }) {
      this.onExit = onExit;
      this.sans = new SS.Enemy({ def: SS.Enemies.sans, pos: SANS_POS });
      this.speech = new SS.TextBox();
      this.speechLine = null;
      this.pageTimer = 0;

      this.state = 'main'; // main | buy | confirm | leaving
      this.index = 0;
      this.buyIndex = 0;
      this.confirmIndex = 0;
      this.leaveTimer = 0;
      this.talkBag = SS.createBag(SS.Enemies.sans.dialogue);

      // Sans' theme, except for a hacker: he has nothing to play for them.
      if (!Save.tampered) Audio.playMusic('sans');

      if (Save.tampered) {
        // Somebody edited the save: no shopping, he just closes the stand.
        this.state = 'closed';
        this.say(Items.tampered);
      } else {
        this.say(Save.sansDone ? Items.afterSans : Items.greeting);
      }
    }

    // ----------------------------------------------------------------- speech

    say(line) {
      this.speechLine = line;
      this.sans.mood = line.mood;
      this.pageTimer = 0;
      this.speech.show(line.text, { onChar: () => Audio.sansBlip() });
    }

    updateSpeech(dt) {
      this.speech.update(dt);
      this.sans.talking = this.speech.typing;
      const moods = this.speechLine && this.speechLine.moods;
      if (moods && moods[this.speech.pageIndex]) this.sans.mood = moods[this.speech.pageIndex];
      if (this.speech.typing) return;
      if (this.speech.pageIndex < this.speech.pages.length - 1) {
        this.pageTimer += dt;
        if (this.pageTimer >= PAGE_LINGER) {
          this.speech.confirm();
          this.pageTimer = 0;
        }
      }
    }

    speechDone() {
      return !this.speech.typing && this.speech.pageIndex >= this.speech.pages.length - 1;
    }

    // ----------------------------------------------------------------- update

    update(dt) {
      this.sans.update(dt);
      this.updateSpeech(dt);

      switch (this.state) {
        case 'main': this.updateMain(); break;
        case 'buy': this.updateBuy(); break;
        case 'confirm': this.updateConfirm(); break;
        case 'leaving': this.updateLeaving(dt); break;
        case 'closed': this.updateClosed(dt); break;
        default: break;
      }
    }

    // Moves a cursor through `count` rows; returns true when it moved.
    moveCursor(key, count, setter) {
      const dir = (Input.pressed('down') ? 1 : 0) - (Input.pressed('up') ? 1 : 0);
      if (dir === 0) return false;
      setter((key + dir + count) % count);
      Audio.move();
      return true;
    }

    updateMain() {
      this.moveCursor(this.index, MAIN_ROWS.length, (i) => { this.index = i; });

      if (Input.pressed('cancel') || Input.pressed('back')) {
        this.startLeaving();
      } else if (Input.pressed('confirm')) {
        Audio.select();
        switch (MAIN_ROWS[this.index]) {
          case 'Buy':
            this.state = 'buy';
            this.say(Items.list[this.buyIndex].hover);
            break;
          case 'Talk': this.say(this.talkBag.next()); break;
          default: this.startLeaving(); break;
        }
      }
    }

    updateBuy() {
      const moved = this.moveCursor(this.buyIndex, Items.list.length, (i) => { this.buyIndex = i; });
      if (moved) this.say(Items.list[this.buyIndex].hover);

      if (Input.pressed('cancel') || Input.pressed('back')) {
        this.state = 'main';
        this.say(Save.sansDone ? Items.afterSans : Items.greeting);
      } else if (Input.pressed('confirm')) {
        Audio.select();
        this.state = 'confirm';
        this.confirmIndex = 0;
      }
    }

    updateConfirm() {
      this.moveCursor(this.confirmIndex, CONFIRM_ROWS.length, (i) => { this.confirmIndex = i; });

      if (Input.pressed('cancel') || Input.pressed('back')) {
        this.state = 'buy';
      } else if (Input.pressed('confirm')) {
        Audio.select();
        this.state = 'buy';
        if (CONFIRM_ROWS[this.confirmIndex] === 'Yes') this.buy(Items.list[this.buyIndex]);
      }
    }

    buy(item) {
      if (Save.gold < item.price) {
        this.say(pick(Items.tooPoor));
        return;
      }
      if (!item.joke && Save.inventoryFull) {
        this.say(pick(Items.inventoryFull));
        return;
      }

      Save.spendGold(item.price);
      if (item.joke) Audio.trombone();
      else {
        Save.addItem(item.id);
        Audio.heal();
      }
      this.say(item.bought);
    }

    startLeaving() {
      this.state = 'leaving';
      this.leaveTimer = 0;
      this.say(Items.goodbye);
    }

    updateLeaving(dt) {
      if (!this.speechDone()) return;
      this.leaveTimer += dt;
      if (this.leaveTimer >= LEAVE_DELAY) this.onExit();
    }

    // Nothing to do for the player: he says his piece and the stand is gone.
    updateClosed(dt) {
      if (!this.speechDone()) return;
      this.leaveTimer += dt;
      if (this.leaveTimer >= SLAM_DELAY) this.onExit();
    }

    // ------------------------------------------------------------------- draw

    text(ctx, text, x, y, size = CFG.FONT_SIZE, color = '#fff', align = 'left') {
      ctx.font = `${size}px ${CFG.FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(text, Math.round(x), Math.round(y));
      ctx.textAlign = 'left';
    }

    heart(ctx, x, rowY, rowH = ROW) {
      const heart = Assets.get('soul/heart');
      ctx.drawImage(heart, Math.round(x), Math.round(rowY + rowH / 2 - heart.height / 2 - 2));
    }

    draw(ctx) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
      ctx.textAlign = 'left';

      this.sans.draw(ctx);
      if (this.state === 'closed') {
        this.drawBubble(ctx);
        return;
      }
      this.drawBox(ctx);

      if (this.state === 'main' || this.state === 'leaving') this.drawRows(ctx, MAIN_ROWS, this.index, this.state === 'main');
      else if (this.state === 'buy') this.drawBuyList(ctx);
      else if (this.state === 'confirm') this.drawConfirm(ctx);

      this.drawBubble(ctx);
      this.drawStatus(ctx);
    }

    drawBox(ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      ctx.fillStyle = '#000';
      const b = CFG.BOX_BORDER;
      ctx.fillRect(BOX.x + b, BOX.y + b, BOX.w - b * 2, BOX.h - b * 2);
    }

    drawRows(ctx, rows, index, showHeart) {
      rows.forEach((label, i) => {
        const y = BOX.y + 18 + i * (CFG.LINE_HEIGHT + 4);
        this.text(ctx, `* ${label}`, BOX.x + 62, y);
        if (showHeart && i === index) this.heart(ctx, BOX.x + 28, y, CFG.LINE_HEIGHT);
      });
    }

    drawBuyList(ctx) {
      Items.list.forEach((item, i) => {
        const y = BOX.y + 14 + i * ROW;
        const selected = i === this.buyIndex;
        this.text(ctx, `* ${item.name}`, BOX.x + 62, y, LIST_SIZE, selected ? '#ff0' : '#fff');
        if (!item.joke) this.text(ctx, `${item.heal}HP`, BOX.x + 390, y, LIST_SIZE, '#9cf');
        this.text(ctx, `${SS.formatGold(item.price)}G`, BOX.x + BOX.w - 22, y, LIST_SIZE, Save.gold >= item.price ? '#fff' : '#f55', 'right');
        if (selected) this.heart(ctx, BOX.x + 28, y, ROW);
      });
    }

    drawConfirm(ctx) {
      const item = Items.list[this.buyIndex];
      this.text(ctx, `* Buy ${item.name}`, BOX.x + 40, BOX.y + 22, LIST_SIZE);
      this.text(ctx, `  for ${SS.formatGold(item.price)}G?`, BOX.x + 40, BOX.y + 22 + ROW, LIST_SIZE);
      CONFIRM_ROWS.forEach((label, i) => {
        const y = BOX.y + 110 + i * ROW;
        this.text(ctx, label, BOX.x + 100, y, LIST_SIZE, i === this.confirmIndex ? '#ff0' : '#fff');
        if (i === this.confirmIndex) this.heart(ctx, BOX.x + 62, y, ROW);
      });
    }

    drawStatus(ctx) {
      this.text(ctx, `GOLD ${SS.formatGold(Save.gold)}G`, 36, 446, 24, '#ff0');
      this.text(ctx, `ITEMS ${Save.inventory.length}/${Save.MAX_ITEMS}`, CFG.WIDTH - 36, 446, 24, '#fff', 'right');
    }

    // Sans talks in a speech bubble next to his head, like in the fight.
    drawBubble(ctx) {
      if (this.speech.pages.length === 0) return;
      const spec = this.sans.bubble;
      const mood = this.sans.mood;
      const font = (typeof spec.font === 'function' ? spec.font(mood) : spec.font) || CFG.FONT_FAMILY;
      const size = 22;
      const lineH = 28;

      const full = this.speech.fullLines();
      const visible = this.speech.visibleLines();
      ctx.font = `${size}px ${font}`;
      const textW = Math.max(...full.map((l) => ctx.measureText(l).width));
      const w = Math.ceil(textW) + 36;
      const h = full.length * lineH + 24;
      const x = Math.min(this.sans.pos.x + spec.dx, CFG.WIDTH - 8 - w);
      const y = Math.max(6, Math.min(this.sans.headY() + spec.dy, BOX.y - 6 - h));

      ctx.fillStyle = '#fff';
      roundedRect(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 24);
      ctx.lineTo(x - 18, y + 34);
      ctx.lineTo(x + 2, y + 44);
      ctx.closePath();
      ctx.fill();

      ctx.textBaseline = 'top';
      ctx.fillStyle = '#000';
      visible.forEach((l, i) => ctx.fillText(l, x + 18, y + 12 + i * lineH));
    }
  }

  SS.Shop = Shop;
})(window.SS = window.SS || {});
