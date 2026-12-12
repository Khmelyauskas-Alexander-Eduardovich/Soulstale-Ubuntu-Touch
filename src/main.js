(function (SS) {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function showError(error) {
    console.error(error);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SS.CFG.WIDTH, SS.CFG.HEIGHT);
    ctx.fillStyle = '#f55';
    ctx.font = '16px monospace';
    ctx.fillText(String(error.message || error), 20, 40);
  }

  async function boot() {
    try {
      await document.fonts.load(`${SS.CFG.FONT_SIZE}px "DTM-Mono"`);
    } catch (e) { /* fall back to the system monospace font */ }
    try {
      await document.fonts.load('22px "PCS-Font"');
    } catch (e) { /* optional font: Sans falls back to a Comic Sans style font */ }

    await SS.Assets.load();
    await SS.Assets.loadOptional('logo', 'assets/Soulstale.svg');
    SS.Input.attach(window);

    // The active scene is either the title menu or a battle; both have update/draw.
    let scene;

    function showMenu() {
      SS.Audio.stopMusic();
      scene = new SS.Menu({ onPlay: startBattle, onShop: startShop });
      SS.scene = scene; // handy for debugging in the console
    }

    function startShop() {
      SS.Audio.stopMusic();
      scene = new SS.Shop({ onExit: showMenu });
      SS.scene = scene;
    }

    function startBattle(encounter) {
      scene = new SS.Battle(encounter, ctx, { onExit: showMenu });
      SS.battle = scene;
      SS.scene = scene;
    }

    showMenu();

    let last = performance.now();
    let accumulator = 0;

    function frame(now) {
      accumulator += Math.min(0.1, (now - last) / 1000);
      last = now;

      while (accumulator >= SS.CFG.STEP) {
        SS.Input.poll();
        scene.update(SS.CFG.STEP);
        SS.Input.endFrame();
        accumulator -= SS.CFG.STEP;
      }

      scene.draw(ctx);
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    canvas.focus();
  }

  boot().catch(showError);
})(window.SS = window.SS || {});
