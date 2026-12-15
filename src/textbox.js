(function (SS) {
  'use strict';

  const { CFG } = SS;

  // Typewriter text split into pages. Each page may contain "\n" line breaks.
  class TextBox {
    constructor() {
      this.pages = [];
      this.pageIndex = 0;
      this.charCount = 0;
      this.progress = 0;
      this.finished = true;
      this.onChar = null;
      this.onFinish = null;
    }

    show(pages, { onChar = null, onFinish = null } = {}) {
      this.pages = Array.isArray(pages) ? pages : [pages];
      this.pageIndex = 0;
      this.charCount = 0;
      this.progress = 0;
      this.finished = false;
      this.onChar = onChar;
      this.onFinish = onFinish;
    }

    clear() {
      this.pages = [];
      this.finished = true;
      this.charCount = 0;
    }

    get page() {
      return this.pages[this.pageIndex] || '';
    }

    get typing() {
      return !this.finished && this.charCount < this.page.length;
    }

    update(dt) {
      if (!this.typing) return;

      this.progress += dt * CFG.TEXT_SPEED;
      while (this.progress >= 1 && this.typing) {
        this.progress -= 1;
        this.charCount++;
        const char = this.page[this.charCount - 1];
        if (this.onChar && char !== ' ' && char !== '\n' && this.charCount % 2 === 0) this.onChar();
      }
    }

    // Reveals the page if still typing, otherwise moves on. Returns false when already finished.
    confirm() {
      if (this.finished) return false;

      if (this.typing) {
        this.charCount = this.page.length;
      } else if (this.pageIndex < this.pages.length - 1) {
        this.pageIndex++;
        this.charCount = 0;
        this.progress = 0;
      } else {
        this.finished = true;
        if (this.onFinish) this.onFinish();
      }
      return true;
    }

    // Reveals the current page without advancing.
    skipTyping() {
      if (this.typing) this.charCount = this.page.length;
    }

    fullLines() {
      return this.page.split('\n');
    }

    visibleLines() {
      return this.page.slice(0, this.charCount).split('\n');
    }
  }

  // Breaks every line of every page so it fits `maxWidth` pixels in the current font of `ctx`.
  // Lines that start with "* " (or two spaces) keep a hanging indent.
  SS.wrapPages = function wrapPages(ctx, pages, maxWidth) {
    const wrapLine = (line) => {
      const indent = line.startsWith('* ') || line.startsWith('  ') ? '  ' : '';
      const words = line.trim().split(' ');
      const lines = [];
      let current = '';
      for (const word of words) {
        const attempt = current ? `${current} ${word}` : word;
        if (current && ctx.measureText(attempt).width > maxWidth) {
          lines.push(current);
          current = indent + word;
        } else {
          current = attempt;
        }
      }
      lines.push(line.startsWith('  ') ? `  ${current}` : current);
      return lines;
    };

    return (Array.isArray(pages) ? pages : [pages]).map((page) => page.split('\n').flatMap(wrapLine).join('\n'));
  };

  SS.TextBox = TextBox;
})(window.SS = window.SS || {});
