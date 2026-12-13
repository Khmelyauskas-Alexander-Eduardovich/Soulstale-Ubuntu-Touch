(function (SS) {
  'use strict';

  const { CFG, Assets, Input, Audio } = SS;

  const LOGO = { centerX: CFG.WIDTH / 2, top: 30, maxW: 440, maxH: 150 };
  const LIST_TOP = 255;
  const ROW_HEIGHT = 44;
  const OPTION_SIZE = 36;
  const MAX_ROWS = 4; // longer lists (many mods) scroll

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

  const clip = (text, max = 24) => (text.length > max ? `${text.slice(0, max - 1)}...` : text);

  class Menu {
    constructor({ onPlay, onShop }) {
      this.onPlay = onPlay;
      this.onShop = onShop;
      this.stack = [{ id: 'main', index: 0 }];
      this.openedMod = null;
      this.loadingMod = false;
      this.notice = null; // { text, color } shown at the bottom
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
        // Mods made by other people, from the mods folder of the desktop app (see MODDING.md).
        customs: () => this.customEntries(),
        modEncounters: () => this.modEncounterEntries(),
        options: () => [{ label: 'Credits', go: 'credits' }],
      };
    }

    customEntries() {
      if (!SS.Mods.available) {
        return [{ label: 'Desktop app only', disabled: true, hint: 'Mods live in a folder on your computer, so they need the desktop app.' }];
      }
      const rows = SS.Mods.list.map((mod) => {
        if (mod.error) return { label: clip(mod.folder), disabled: true, broken: true, hint: `Broken mod: ${mod.error}` };
        const { manifest } = mod;
        const hint = `${manifest.name} v${manifest.version} by ${manifest.author}`;
        if (manifest.encounters.length === 1) {
          return { label: clip(manifest.encounters[0].label), hint, run: () => this.startMod(mod, manifest.encounters[0].id) };
        }
        return { label: clip(manifest.name), hint, run: () => { this.openedMod = mod; this.push('modEncounters'); } };
      });
      if (rows.length === 0) rows.push({ label: 'No mods yet', disabled: true, hint: 'Put mods in the mods folder.' });
      rows.push({ label: 'Open mods folder', run: () => SS.Mods.openFolder() });
      return rows;
    }

    modEncounterEntries() {
      const mod = this.openedMod;
      return mod.manifest.encounters.map((encounter) => ({
        label: clip(encounter.label),
        hint: `${mod.manifest.name} by ${mod.manifest.author}`,
        run: () => this.startMod(mod, encounter.id),
      }));
    }

    startMod(mod, encounterId) {
      if (this.loadingMod) return;
      this.loadingMod = true;
      this.notice = { text: 'Loading...', color: '#aaa' };
      SS.Mods.start(mod, encounterId)
        .then((encounter) => this.onPlay(encounter))
        .catch((error) => { this.notice = { text: `Could not start the mod: ${error.message}`, color: '#f55' }; })
        .finally(() => { this.loadingMod = false; });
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
        this.notice = null;
        this.back();
      } else if (Input.pressed('confirm')) {
        const item = items[screen.index];
        if (item.disabled) return;
        Audio.select();
        this.notice = null;
        if (item.go) this.push(item.go);
        else if (item.run) item.run();
        if (item.go === 'customs') SS.Mods.refresh().catch(() => { this.notice = { text: 'Could not read the mods folder.', color: '#f55' }; });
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

      const top = items.length > MAX_ROWS ? Math.min(Math.max(0, screen.index - MAX_ROWS + 1), items.length - MAX_ROWS) : 0;
      items.slice(top, top + MAX_ROWS).forEach((item, row) => {
        const selected = top + row === screen.index;
        const y = LIST_TOP + row * ROW_HEIGHT;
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

      const hovered = items[screen.index];
      if (this.notice) this.text(ctx, this.notice.text, CFG.WIDTH / 2, 430, 16, this.notice.color);
      else if (hovered && hovered.hint) this.text(ctx, hovered.hint, CFG.WIDTH / 2, 430, 16, hovered.broken ? '#f55' : '#aaa');
      this.text(ctx, '[Z] Confirm    [X] Back', CFG.WIDTH / 2, 452, 16, '#666');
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
