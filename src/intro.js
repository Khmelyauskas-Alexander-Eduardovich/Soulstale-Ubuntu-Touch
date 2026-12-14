(function (SS) {
  'use strict';

  const { CFG, Assets } = SS;

  const CHARA_SCALE = 8;
  const FADE_IN = 1.5; // seconds for Chara to appear
  const WHITE_OUT = 2.2; // seconds for the screen to turn white at the end
  const BOX_Y = 316;

  // Which of her two sprites she wears while saying each line (default: the normal one).
  const LINES = [
    { text: "Hello, I'm Chara." },
    { text: '...You really freed everyone.' },
    { text: 'But humans are...' },
    { text: 'Cruel.', sprite: 'ow/chara_weird' },
    { text: 'So... here, take your 20 LOVE to defend yourself better.' },
    { text: 'Even so...' },
    { text: "Don't be cruel." },
    { text: 'Thank you...' },
    { text: '...I think.' },
  ];

  // The first time the game is opened: Chara talks, then everything turns white
  // and the title menu appears.
  class Intro {
    constructor({ ctx, onDone }) {
      this.ctx = ctx;
      this.onDone = onDone;
      this.dialogue = new SS.Dialogue(ctx);
      this.clock = 0;
      this.whiteTime = null; // set once the last line is read
      this.started = false;
    }

    update(dt) {
      this.clock += dt;

      if (this.whiteTime !== null) {
        this.whiteTime += dt;
        if (this.whiteTime >= WHITE_OUT) this.onDone();
        return;
      }

      // She is alone in the dark for a moment before she speaks.
      if (!this.started) {
        if (this.clock < FADE_IN) return;
        this.started = true;
        this.dialogue.start(LINES.map((line) => ({ text: line.text, voice: 'chara' })), {
          onDone: () => { this.whiteTime = 0; },
        });
      }
      this.dialogue.update(dt);
    }

    sprite() {
      const index = this.dialogue.textBox.pageIndex;
      const line = this.started && this.dialogue.active ? LINES[index] : null;
      return Assets.get((line && line.sprite) || 'ow/chara');
    }

    draw(ctx) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);

      const image = this.sprite();
      const w = image.width * CHARA_SCALE;
      const h = image.height * CHARA_SCALE;
      ctx.globalAlpha = Math.min(1, this.clock / FADE_IN);
      ctx.drawImage(image, Math.round((CFG.WIDTH - w) / 2), 40, w, h);
      ctx.globalAlpha = 1;

      if (this.started && this.dialogue.active) this.dialogue.draw(ctx, BOX_Y);

      if (this.whiteTime !== null) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, this.whiteTime / WHITE_OUT)})`;
        ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
      }
    }
  }

  SS.Intro = Intro;
})(window.SS = window.SS || {});
