(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const LOGO = { centerX: CFG.WIDTH / 2, top: 30, maxW: 440, maxH: 150 };
  const LIST_TOP = 255;
  const ROW_HEIGHT = 44;
  const OPTION_SIZE = 36;

  const CREDITS = [
    { text: 'CREDITS', size: 34, color: '#ff0' },
    { text: '' },
    { text: 'UNDERTALE by Toby Fox', size: 26 },
    { text: 'Sprites, sound effects and font', size: 20, color: '#aaa' },
    { text: 'come from UNDERTALE.', size: 20, color: '#aaa' },
    { text: '' },
    { text: 'Soulstale is an unofficial fan project,', size: 20 },
    { text: 'not affiliated with or endorsed by Toby Fox.', size: 20 },
    { text: 'Please support the official game!', size: 20 },
    { text: '' },
    { text: 'Font: DTM-Mono', size: 20, color: '#aaa' },
    { text: '' },
    { text: 'Soulstale by swinit', size: 30, color: '#ff0' },
  ];

  class Menu {
    constructor({ onPlay, onShop }) {
      this.onPlay = onPlay;
      this.onShop = onShop;
      this.stack = [{ id: 'main', index: 0 }];
      this.screens = {
        main: () => [
          { label: 'Play', go: 'play' },
          { label: 'Shop', run: () => this.onShop() },
          { label: 'Options', go: 'options' },
          { label: 'Exit', run: () => this.exitGame() },
        ],
        play: () => [
          { label: 'Officials', go: 'officials' },
          { label: 'Customs', go: 'customs' },
        ],
        // Everything made by us.
        officials: () => Object.values(SS.Encounters).map((encounter) => ({
          label: encounter.label,
          run: () => this.onPlay(encounter),
        })),
        // Mods made by other people live in the game's `mods/` folder (nothing there yet).
        customs: () => [{ label: 'TBA', disabled: true }],
        options: () => [{ label: 'Credits', go: 'credits' }],
      };
    }

    get current() {
      return this.stack[this.stack.length - 1];
    }

    push(id) {
      this.stack.push({ id, index: 0 });
    }

    back() {
      if (this.stack.length > 1) this.stack.pop();
    }

    exitGame() {
      // The desktop app can quit by itself.
      if (window.soulstaleNative && window.soulstaleNative.quit) {
        window.soulstaleNative.quit();
        return;
      }
      // Browsers only allow closing tabs the script opened, so fall back to a goodbye screen.
      window.close();
      this.push('bye');
    }

    // ----------------------------------------------------------------- update

    update() {
      const screen = this.current;

      if (screen.id === 'credits' || screen.id === 'bye') {
        if (Input.pressed('confirm') || Input.pressed('cancel')) {
          Audio.select();
          this.back();
        }
        return;
      }

      const items = this.screens[screen.id]();
      const dir = (Input.pressed('down') ? 1 : 0) - (Input.pressed('up') ? 1 : 0);
      if (dir !== 0) {
        screen.index = (screen.index + dir + items.length) % items.length;
        Audio.move();
      }

      if (Input.pressed('cancel')) {
        this.back();
      } else if (Input.pressed('confirm')) {
        const item = items[screen.index];
        if (item.disabled) return;
        Audio.select();
        if (item.go) this.push(item.go);
        else if (item.run) item.run();
      }
    }

    // ------------------------------------------------------------------- draw

    draw(ctx) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
      ctx.textAlign = 'center';

      const id = this.current.id;
      if (id === 'credits') this.drawCredits(ctx);
      else if (id === 'bye') this.drawBye(ctx);
      else this.drawList(ctx);

      ctx.textAlign = 'left';
    }

    text(ctx, text, x, y, size, color = '#fff') {
      ctx.font = `${size}px ${CFG.FONT_FAMILY}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = color;
      ctx.fillText(text, Math.round(x), Math.round(y));
    }

    drawLogo(ctx) {
      const logo = Assets.find('logo');
      if (!logo) {
        // Placeholder until assets/Soulstale.svg exists.
        this.text(ctx, 'SOULSTALE', LOGO.centerX, LOGO.top + 40, 72);
        return;
      }

      const natural = { w: logo.naturalWidth || LOGO.maxW, h: logo.naturalHeight || LOGO.maxH };
      const scale = Math.min(LOGO.maxW / natural.w, LOGO.maxH / natural.h);
      const w = natural.w * scale;
      const h = natural.h * scale;

      // The logo is a vector: let it scale smoothly instead of using the pixel-art filter.
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(logo, LOGO.centerX - w / 2, LOGO.top + (LOGO.maxH - h) / 2, w, h);
      ctx.imageSmoothingEnabled = false;
    }

    drawList(ctx) {
      this.drawLogo(ctx);

      const screen = this.current;
      const items = this.screens[screen.id]();

      items.forEach((item, i) => {
        const selected = i === screen.index;
        const y = LIST_TOP + i * ROW_HEIGHT;
        let color = selected ? '#ff0' : '#fff';
        if (item.disabled) color = selected ? '#aa8' : '#777';
        this.text(ctx, item.label, CFG.WIDTH / 2, y, OPTION_SIZE, color);

        if (selected) {
          ctx.font = `${OPTION_SIZE}px ${CFG.FONT_FAMILY}`;
          const half = ctx.measureText(item.label).width / 2;
          const heart = Assets.get('soul/heart');
          ctx.drawImage(heart, Math.round(CFG.WIDTH / 2 - half - 40), Math.round(y + OPTION_SIZE / 2 - heart.height / 2 + 2));
        }
      });

      this.text(ctx, '[Z] Confirm    [X] Back', CFG.WIDTH / 2, 448, 18, '#666');
      if (screen.id === 'main') {
        ctx.textAlign = 'right';
        this.text(ctx, `${SS.formatGold(SS.Save.gold)} G`, CFG.WIDTH - 20, 20, 22, '#ff0');
        ctx.textAlign = 'center';
      }
    }

    drawCredits(ctx) {
      let y = 28;
      for (const line of CREDITS) {
        const size = line.size || 20;
        if (line.text) this.text(ctx, line.text, CFG.WIDTH / 2, y, size, line.color || '#fff');
        y += size + 8;
      }
      this.text(ctx, '[X] Back', CFG.WIDTH / 2, 448, 18, '#666');
    }

    drawBye(ctx) {
      this.text(ctx, 'Thanks for playing!', CFG.WIDTH / 2, 190, 34, '#ff0');
      this.text(ctx, 'You can close this tab now.', CFG.WIDTH / 2, 250, 24);
      this.text(ctx, '[Z] Back to the menu', CFG.WIDTH / 2, 448, 18, '#666');
    }
  }

  SS.Menu = Menu;
})(window.SS = window.SS || {});
