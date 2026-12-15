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

    function startShop() {
      SS.Audio.stopMusic();
      scene = new SS.Shop({ onExit: () => startOverworld() });
      SS.scene = scene;
    }

    // The white that fades away after the intro, revealing the title menu.
    let veil = 0;

    function startIntro() {
      SS.Audio.stopMusic();
      scene = new SS.Intro({
        ctx,
        onDone: () => {
          SS.Save.markIntroSeen();
          showMenu();
          veil = 1;
        },
      });
      SS.scene = scene;
    }

    function showMenu() {
      SS.Audio.stopMusic();
      scene = new SS.Menu({ onPlay: (encounter) => startBattle(encounter, showMenu, showMenu), onExplore: () => startOverworld() });
      SS.scene = scene; // handy for debugging in the console
    }

    // Where Frisk is in the overworld; it outlives the scene, so a fight brings her back here.
    let world = null;

    // Where Frisk stands when the game is loaded: her last save, or the start of the first room.
    function placeFromSave() {
      const saved = SS.Save.checkpoint;
      if (saved && SS.Rooms[saved.room]) return { ...saved };
      const { spawn } = SS.Rooms.cliff;
      return { room: 'cliff', x: spawn.x, y: spawn.y, facing: spawn.facing };
    }

    // GAME OVER: back to the last save.
    function loadLastSave() {
      world = null;
      startOverworld();
    }

    // `won` is the id of the fight she just won, if any: the one she fought speaks afterwards.
    function startOverworld(won = null) {
      SS.Audio.stopMusic();
      if (!world) world = placeFromSave();
      scene = new SS.Overworld({
        world,
        ctx,
        onShop: startShop,
        afterWin: typeof won === 'string' ? won : null,
        onFight: (encounter) => startBattle(encounter, (outcome) => startOverworld(outcome === 'won' ? encounter.id : null), loadLastSave),
        onExit: showMenu,
      });
      SS.scene = scene;
    }

    // `back` is where to go when the fight ends, `lose` where to go after a GAME OVER.
    function startBattle(encounter, back, lose) {
      scene = new SS.Battle(encounter, ctx, { onExit: back, onGameOver: lose });
      SS.battle = scene;
      SS.scene = scene;
    }

    if (SS.Save.introSeen) showMenu();
    else startIntro();

    let last = performance.now();
    let accumulator = 0;

    function frame(now) {
      accumulator += Math.min(0.1, (now - last) / 1000);
      last = now;

      while (accumulator >= SS.CFG.STEP) {
        SS.Input.poll();
        scene.update(SS.CFG.STEP);
        SS.Input.endFrame();
        veil = Math.max(0, veil - SS.CFG.STEP / 1.8);
        accumulator -= SS.CFG.STEP;
      }

      scene.draw(ctx);
      if (veil > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${veil})`;
        ctx.fillRect(0, 0, SS.CFG.WIDTH, SS.CFG.HEIGHT);
      }
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    canvas.focus();
  }

  boot().catch(showError);
})(window.SS = window.SS || {});
