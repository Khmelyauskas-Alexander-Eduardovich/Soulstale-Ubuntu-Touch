(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const BOX = { x: 32, w: 576, h: 140 };
  const PAD = 24;
  const FACE_SCALE = 2;
  const FACE_GAP = 20;
  const MOUTH_TIME = 0.12; // seconds per mouth frame while a face is talking

  // Who is speaking: the blip played for each letter.
  const VOICES = {
    flowey: (line) => Audio.floweyBlip(line.face),
    chara: () => Audio.textBlip(),
    sans: () => Audio.sansBlip(),
  };

  // An Undertale style dialogue box: typewriter text, an optional face on the left
  // and an optional row of choices once the last line has been read.
  //
  //   lines:   strings, or { text, face?, voice? }   (face: a Flowey face such as 'nice')
  //   choices: [{ label, lines?, onPick?, then? }]   (left/right + confirm; onPick runs when chosen)
  class Dialogue {
    constructor(ctx) {
      this.ctx = ctx;
      this.textBox = new SS.TextBox();
      this.lines = [];
      this.choices = null;
      this.choice = 0;
      this.choosing = false;
      this.onDone = null;
      this.clock = 0;
    }

    get active() {
      return !this.textBox.finished || this.choosing;
    }

    // True while letters are still appearing (faces and sprites move their mouths then).
    get talking() {
      return !this.textBox.finished && this.textBox.typing;
    }

    get current() {
      return this.lines[this.textBox.pageIndex] || null;
    }

    start(lines, { choices = null, onDone = null } = {}) {
      this.lines = lines.map((line) => (typeof line === 'string' ? { text: line } : line));
      this.choices = choices;
      this.choice = 0;
      this.choosing = false;
      this.onDone = onDone;

      this.ctx.font = `${CFG.FONT_SIZE}px ${CFG.FONT_FAMILY}`;
      const pages = this.lines.map((line) => {
        const text = line.text.startsWith('* ') ? line.text : `* ${line.text}`;
        return SS.wrapPages(this.ctx, [text], this.textWidth(line))[0];
      });

      this.textBox.show(pages, {
        onChar: () => {
          const line = this.current;
          const voice = line && VOICES[line.voice || (Assets.FLOWEY_FACES[line.face] ? 'flowey' : '')];
          if (voice) voice(line);
          else Audio.textBlip();
        },
        onFinish: () => this.finishLines(),
      });
    }

    textX(line) {
      return BOX.x + PAD + (line.face ? this.faceSize(line).w + FACE_GAP : 0);
    }

    textWidth(line) {
      return BOX.x + BOX.w - PAD - CFG.BOX_BORDER - this.textX(line);
    }

    // Flowey's faces have two frames (the mouth moves while he talks); any other face
    // (assets/face/<name>.png, like Sans' portraits) is a single picture.
    faceImage(line, frame = 0) {
      if (Assets.FLOWEY_FACES[line.face]) return Assets.get(`flowey/${line.face}_${frame}`);
      return Assets.get(`face/${line.face}`);
    }

    faceSize(line) {
      const image = this.faceImage(line);
      return { w: image.width * FACE_SCALE, h: image.height * FACE_SCALE };
    }

    finishLines() {
      if (this.choices && this.choices.length) {
        this.choosing = true;
        return;
      }
      this.end();
    }

    end() {
      const done = this.onDone;
      this.onDone = null;
      if (done) done();
    }

    update(dt) {
      this.clock += dt;

      if (this.choosing) {
        this.updateChoices();
        return;
      }
      this.textBox.update(dt);
      if (Input.pressed('cancel')) this.textBox.skipTyping();
      if (Input.pressed('confirm')) this.textBox.confirm();
    }

    updateChoices() {
      const count = this.choices.length;
      if (Input.pressed('left')) {
        this.choice = (this.choice + count - 1) % count;
        Audio.move();
      } else if (Input.pressed('right')) {
        this.choice = (this.choice + 1) % count;
        Audio.move();
      }
      if (!Input.pressed('confirm')) return;

      Audio.select();
      const picked = this.choices[this.choice];
      this.choosing = false;
      this.choices = null;
      if (picked.onPick) picked.onPick();
      if (picked.lines && picked.lines.length) this.start(picked.lines, { onDone: picked.then || null });
      else {
        this.textBox.clear();
        if (picked.then) picked.then();
      }
    }

    // `y` is the top of the box.
    draw(ctx, y) {
      const { x, w, h } = BOX;
      const b = CFG.BOX_BORDER;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#000';
      ctx.fillRect(x + b, y + b, w - b * 2, h - b * 2);

      const line = this.current;
      if (!line) return;

      if (line.face) this.drawFace(ctx, line, y);

      ctx.font = `${CFG.FONT_SIZE}px ${CFG.FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      const textX = this.textX(line);
      this.textBox.visibleLines().forEach((text, i) => {
        ctx.fillText(text, textX, y + 18 + i * CFG.LINE_HEIGHT);
      });

      if (this.choosing) this.drawChoices(ctx, textX, y + h - 52);
    }

    drawFace(ctx, line, y) {
      const frames = Assets.FLOWEY_FACES[line.face] || 1;
      const frame = this.talking ? Math.floor(this.clock / MOUTH_TIME) % frames : 0;
      const image = this.faceImage(line, frame);
      const { w, h } = this.faceSize(line);
      ctx.drawImage(image, BOX.x + PAD - 4, y + (BOX.h - h) / 2, w, h);
    }

    drawChoices(ctx, x, y) {
      const heart = Assets.get('soul/heart');
      let cursor = x;
      this.choices.forEach((choice, i) => {
        if (i === this.choice) ctx.drawImage(heart, cursor, y + 6);
        ctx.fillStyle = '#fff';
        ctx.fillText(choice.label, cursor + 24, y);
        cursor += 24 + ctx.measureText(choice.label).width + 18;
      });
    }
  }

  SS.Dialogue = Dialogue;
})(window.SS = window.SS || {});
