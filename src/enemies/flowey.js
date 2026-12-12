(function (SS) {
  'use strict';

  const { Pellet, Assets } = SS;

  // Each attack factory returns { box, duration, update(dt, api), draw?(ctx, api) }.
  // `api` provides: soul, box (current rect), origin (enemy center), spawn(pellet).

  // ------------------------------------------------------------- warnings

  // Flashing strip along one side of the box with a [!] marking where pellets will come from.
  function drawSideWarning(ctx, box, side, time) {
    const border = SS.CFG.BOX_BORDER;
    const thickness = 34;
    const horizontal = side === 'left' || side === 'right';
    const inner = { x: box.x + border, y: box.y + border, w: box.w - border * 2, h: box.h - border * 2 };

    const strip = {
      left: { x: inner.x, y: inner.y, w: thickness, h: inner.h },
      right: { x: inner.x + inner.w - thickness, y: inner.y, w: thickness, h: inner.h },
      top: { x: inner.x, y: inner.y, w: inner.w, h: thickness },
      bottom: { x: inner.x, y: inner.y + inner.h - thickness, w: inner.w, h: thickness },
    }[side];

    const flash = Math.floor(time / 0.08) % 2;
    ctx.fillStyle = flash ? 'rgba(255, 60, 60, 0.45)' : 'rgba(255, 60, 60, 0.15)';
    ctx.fillRect(strip.x, strip.y, strip.w, strip.h);

    const mark = Assets.get(`ui/exclamation_${flash}`);
    const scale = horizontal ? 1 : 0.5;
    const w = mark.width * scale;
    const h = mark.height * scale;
    ctx.drawImage(mark, Math.round(strip.x + strip.w / 2 - w / 2), Math.round(strip.y + strip.h / 2 - h / 2), w, h);
  }

  // Spawns a pellet just outside `side` of the box, flying across it.
  function spawnFromSide(api, side, along, speed, damage) {
    const b = api.box;
    const margin = 50;
    const options = { damage };
    switch (side) {
      case 'left': return api.spawn(new Pellet({ x: b.x - margin, y: along, vx: speed, ...options }));
      case 'right': return api.spawn(new Pellet({ x: b.x + b.w + margin, y: along, vx: -speed, ...options }));
      case 'top': return api.spawn(new Pellet({ x: along, y: b.y - margin, vy: speed, ...options }));
      default: return api.spawn(new Pellet({ x: along, y: b.y + b.h + margin, vy: -speed, ...options }));
    }
  }

  // ------------------------------------------------------------- attacks

  // Fan of pellets aimed at the soul; every other volley leaves a gap on the soul.
  function spreadAttack({ speed = 190, interval = 0.85, half = 2, step = 0.25, duration = 6.5, damage = 3 } = {}) {
    let timer = 0.5;
    let volley = 0;
    return {
      box: SS.bulletBox(140, 140),
      duration,
      update(dt, api) {
        timer -= dt;
        if (timer > 0) return;
        timer = interval;

        const aim = Math.atan2(api.soul.y - api.origin.y, api.soul.x - api.origin.x);
        const shift = volley % 2 === 0 ? 0 : 0.5; // odd volleys leave the aimed line empty
        volley++;

        for (let k = -half; k <= half; k++) {
          const index = k + shift;
          if (shift && k === half) continue;
          api.spawn(Pellet.fired(api.origin, aim + index * step, speed, { damage }));
        }
      },
    };
  }

  // A ring of pellets closes in around the soul. Escape through the gap.
  // With `sealed` the ring has no gap, the box is tiny and one touch kills: the punishment for
  // editing the save file (see `tamper` in the data below).
  function ringAttack({ count = 16, closeSpeed = 55, rings = 3, interval = 2.4, damage = 3, sealed = false } = {}) {
    const START_RADIUS = 110;
    let timer = 0.6;
    let spawned = 0;

    function spawnRing(api) {
      const cx = api.soul.x;
      const cy = api.soul.y;
      const box = api.box;
      const toCenterX = box.x + box.w / 2 - cx;
      const toCenterY = box.y + box.h / 2 - cy;

      // Open the gap toward the middle of the box so the escape route always exists.
      const nearCenter = Math.hypot(toCenterX, toCenterY) < 6;
      const baseAngle = nearCenter ? SS.rand(0, Math.PI * 2) : Math.atan2(toCenterY, toCenterX);
      const gapAngle = baseAngle + SS.rand(-0.6, 0.6);
      const step = (Math.PI * 2) / count;

      for (let i = sealed ? 0 : 2; i < (sealed ? count : count - 1); i++) { // pellets 0, 1 and count-1 are the gap
        const angle = gapAngle + step * i;
        api.spawn(new Pellet({
          x: cx + Math.cos(angle) * START_RADIUS,
          y: cy + Math.sin(angle) * START_RADIUS,
          damage,
          data: { cx, cy, angle, dist: START_RADIUS },
          onUpdate(p, dt) {
            p.data.dist -= closeSpeed * dt;
            if (p.data.dist < 2) { p.dead = true; return; }
            p.x = p.data.cx + Math.cos(p.data.angle) * p.data.dist;
            p.y = p.data.cy + Math.sin(p.data.angle) * p.data.dist;
          },
        }));
      }
    }

    return {
      box: sealed ? SS.bulletBox(100, 100) : SS.bulletBox(150, 150),
      duration: 0.6 + (rings - 1) * interval + START_RADIUS / closeSpeed + 0.6,
      update(dt, api) {
        timer -= dt;
        if (timer > 0 || spawned >= rings) return;
        timer = interval;
        spawned++;
        spawnRing(api);
      },
    };
  }

  // Pellets fall from the top of the screen, drifting side to side.
  function rainAttack() {
    let timer = 0.4;
    let count = 0;
    return {
      box: SS.bulletBox(250, 140),
      duration: 6,
      update(dt, api) {
        timer -= dt;
        if (timer > 0) return;
        timer = 0.12;
        count++;

        const box = api.box;
        const baseX = count % 5 === 0 ? api.soul.x : SS.rand(box.x - 10, box.x + box.w + 10);
        api.spawn(new Pellet({
          x: baseX,
          y: -10,
          data: { baseX, phase: SS.rand(0, 6.28), speed: SS.rand(140, 200) },
          onUpdate(p, dt2) {
            p.y += p.data.speed * dt2;
            p.x = p.data.baseX + Math.sin(p.age * 3 + p.data.phase) * 12;
          },
        }));
      },
    };
  }

  // Crossing streams swept from Flowey.
  function sweepAttack({ speed = 170, interval = 0.08, streams = 2, frequency = 1.8, duration = 6, damage = 3 } = {}) {
    let timer = 0.5;
    let time = 0;
    return {
      box: SS.bulletBox(140, 140),
      duration,
      update(dt, api) {
        time += dt;
        timer -= dt;
        if (timer > 0) return;
        timer = interval;

        for (let i = 0; i < streams; i++) {
          const phase = (Math.PI * 2 * i) / streams;
          const angle = Math.PI / 2 + Math.sin(time * frequency + phase) * 1.15;
          api.spawn(Pellet.fired(api.origin, angle, speed, { damage }));
        }
      },
    };
  }

  // Flowey's spinning flower: arms of pellets spiral out of him.
  function spiralAttack({ arms = 3, speed = 130, interval = 0.15, spin = 1.3, duration = 6.5, damage = 3 } = {}) {
    let timer = 0.5;
    let time = 0;
    return {
      box: SS.bulletBox(160, 150),
      duration,
      update(dt, api) {
        time += dt;
        timer -= dt;
        if (timer > 0) return;
        timer = interval;

        for (let k = 0; k < arms; k++) {
          const angle = time * spin + (Math.PI * 2 * k) / arms;
          api.spawn(Pellet.fired(api.origin, angle, speed, { damage }));
        }
      },
    };
  }

  // [!] on one side, then a machine gun of pellets from that side; then the other side.
  function crossfireAttack({ rounds = 4, warn = 0.7, burst = 0.9, interval = 0.15, speed = 215, damage = 3 } = {}) {
    const START_DELAY = 0.4;
    let sides = Math.random() < 0.5 ? ['left', 'right'] : ['right', 'left'];
    let round = 0;
    let stage = 'delay';
    let stageTime = 0;
    let shotTimer = 0;

    return {
      box: SS.bulletBox(200, 150),
      duration: START_DELAY + rounds * (warn + burst) + 0.5,
      update(dt, api) {
        if (round >= rounds) return;
        stageTime += dt;

        if (stage === 'delay' && stageTime >= START_DELAY) {
          stage = 'warn'; stageTime = 0;
        } else if (stage === 'warn' && stageTime >= warn) {
          stage = 'fire'; stageTime = 0; shotTimer = 0;
        } else if (stage === 'fire') {
          shotTimer -= dt;
          while (shotTimer <= 0) {
            shotTimer += interval;
            const b = api.box;
            const y = SS.clamp(api.soul.y + SS.rand(-60, 60), b.y + 8, b.y + b.h - 8);
            spawnFromSide(api, sides[round % 2], y, speed, damage);
          }
          if (stageTime >= burst) { round++; stage = 'warn'; stageTime = 0; }
        }
      },
      draw(ctx, api) {
        if (stage === 'warn' && round < rounds) drawSideWarning(ctx, api.box, sides[round % 2], stageTime);
      },
    };
  }

  // Pellets rain in from the top, then the right, then the bottom, then the left.
  function surroundAttack({ warn = 0.65, burst = 1.1, interval = 0.16, damage = 3 } = {}) {
    const ORDER = ['top', 'right', 'bottom', 'left'];
    const START_DELAY = 0.4;
    let index = 0;
    let stage = 'delay';
    let stageTime = 0;
    let shotTimer = 0;
    let count = 0;

    return {
      box: SS.bulletBox(210, 150),
      duration: START_DELAY + ORDER.length * (warn + burst) + 0.5,
      update(dt, api) {
        if (index >= ORDER.length) return;
        stageTime += dt;

        if (stage === 'delay' && stageTime >= START_DELAY) {
          stage = 'warn'; stageTime = 0;
        } else if (stage === 'warn' && stageTime >= warn) {
          stage = 'fire'; stageTime = 0; shotTimer = 0;
        } else if (stage === 'fire') {
          shotTimer -= dt;
          while (shotTimer <= 0) {
            shotTimer += interval;
            count++;
            const side = ORDER[index];
            const b = api.box;
            const vertical = side === 'top' || side === 'bottom';
            const aimed = count % 4 === 0;
            const along = vertical
              ? (aimed ? api.soul.x : SS.rand(b.x + 6, b.x + b.w - 6))
              : (aimed ? api.soul.y : SS.rand(b.y + 6, b.y + b.h - 6));
            spawnFromSide(api, side, along, SS.rand(180, 240), damage);
          }
          if (stageTime >= burst) { index++; stage = 'warn'; stageTime = 0; }
        }
      },
      draw(ctx, api) {
        if (stage === 'warn' && index < ORDER.length) drawSideWarning(ctx, api.box, ORDER[index], stageTime);
      },
    };
  }

  // ------------------------------------------------------------- sprite

  function drawFlowey(ctx, e, x) {
    let img;
    if (e.riseFrame !== null) {
      img = Assets.get(`rise/${e.riseFrame}`);
    } else {
      const frames = Assets.FLOWEY_FACES[e.mood] || 1;
      // Mouth flaps while talking; while laughing the face alternates quickly.
      const laughFrame = Math.floor(e.animTime / 0.09) % 2;
      const frame = (e.laughing ? laughFrame : (e.talking ? 1 : 0)) && frames > 1 ? 1 : 0;
      img = Assets.get(`flowey/${e.mood}_${frame}`);
    }
    const w = img.width * SS.CFG.ENEMY_SCALE;
    const h = img.height * SS.CFG.ENEMY_SCALE;
    ctx.drawImage(img, Math.round(x - w / 2), Math.round(e.pos.y - h), w, h);
  }

  // ---------------------------------------------------------------- data

  // Attacks are picked at random (never the same one twice in a row). An attack may carry its
  // own `line`: if it is picked, Flowey says that instead of a random line from `dialogue`.

  SS.Enemies = SS.Enemies || {};
  SS.Enemies.flowey = {
    name: 'FLOWEY',
    label: 'Flowey',
    maxHp: 60,
    def: 0,
    id: 'flowey',
    // Bottom-center anchor of the sprite (default position) and sprite height once scaled.
    pos: { x: 320, y: 215 },
    height: 88,
    // Where pellets are fired from, relative to `pos`.
    origin: { x: 0, y: -40 },
    // Speech bubble: which side of the enemy it opens on, and its offset.
    bubble: { side: 'right', dx: 72, dy: 4 },
    dodgeDistance: 34,
    // The player has 99 HP (LV 20): his pellets hit 5x harder than the numbers in the attacks.
    damageScale: 5,
    blip: (enemy) => SS.Audio.floweyBlip(enemy.mood),
    render: drawFlowey,
    idleMood: 'nice',
    attackMood: 'evil',
    hurtMood: 'hurt',

    intro: ['* Flowey blocks your path.'],
    flavor: [
      '* Flowey is smiling at you.',
      '* The petals sway without wind.',
      '* It smells like flowers.',
      '* The air feels heavy.',
    ],

    acts: [
      {
        name: 'Check',
        text: ['* FLOWEY - ATK 1  DEF 0\n* A friendly face with ill intent.'],
      },
      {
        name: 'Talk',
        text: ['* You said hello.\n* Flowey just keeps smiling.'],
      },
    ],

    mercy: {
      spare: ['* You tried to spare Flowey.\n* He is not the forgiving type.'],
      flee: ['* There is no way out.'],
    },

    dialogue: [
      { mood: 'wink', text: 'Hee hee hee!\nStay right\nwhere you are.' },
      { mood: 'nice', text: "Don't you just\nlove being\nfriends?" },
      { mood: 'evil', text: 'Hold still...\nThis won\'t\nhurt a bit.' },
      { mood: 'pissed', text: 'Why won\'t you\njust DIE?!' },
      { mood: 'grin', text: 'Hee hee hee...\nYou can\'t win.' },
    ],

    // Said when the save file was edited by hand: he laughs, then a ring with no gap closes in.
    tamper: {
      lines: [
        { mood: 'grin', text: 'Hee hee hee...' },
        { mood: 'evil', text: 'Did you really\nthink I wouldn\'t\nnotice you\nmessing with\nthe SAVE file?' },
        { mood: 'evil', text: 'You were\nmistaken.' },
      ],
      entry: { create: () => ringAttack({ count: 40, closeSpeed: 55, rings: 2, interval: 1.6, damage: 99, sealed: true }) },
    },

    attacks: [
      { create: () => spreadAttack() },
      { create: () => ringAttack(), line: { mood: 'grin', text: 'Come closer,\nfriend...' } },
      { create: () => rainAttack(), line: { mood: 'nice', text: "It's raining\nfriendliness!" } },
      { create: () => sweepAttack() },
    ],

    // First time a blow would kill him he buries himself, comes back at full health
    // and taunts you. `phase2` then overrides his stats: more HP and DEF, faster
    // and meaner attacks, creepier lines.
    revive: {
      lines: [
        { mood: 'grin', text: 'Ohh...\nDid you REALLY\nthink it would\nbe THAT easy??' },
        { mood: 'evil', text: 'Well...\nyou were\nmistaken.' },
      ],
    },

    phase2: {
      maxHp: 80,
      def: 2,
      idleMood: 'grin',
      attackMood: 'evil',

      flavor: [
        '* The air has gone cold.',
        '* His smile no longer wavers.',
        '* Something is very wrong here.',
      ],

      acts: [
        {
          name: 'Check',
          text: ['* FLOWEY - ATK 9  DEF 2\n* His smile looks painted on.'],
        },
        {
          name: 'Talk',
          text: ['* You tried to talk.\n* Only laughter answers.'],
        },
      ],

      dialogue: [
        { mood: 'evil', text: "I've waited\nfor this,\nFrisk." },
        { mood: 'grin', text: 'Hee hee hee...\nCan you feel\nit?' },
        { mood: 'evil', text: 'Why run?\nYou can\'t\nescape me.' },
        { mood: 'pissed', text: 'STOP\nSTRUGGLING!!' },
        { mood: 'grin', text: 'Look at you.\nSo small.\nSo weak.' },
        { mood: 'evil', text: 'No more\nmercy for\nyou.' },
      ],

      attacks: [
        { create: () => crossfireAttack(), line: { mood: 'evil', text: 'Which way\nwill you run?' } },
        { create: () => surroundAttack(), line: { mood: 'grin', text: 'Nowhere\nto hide!' } },
        { create: () => spiralAttack(), line: { mood: 'grin', text: 'Dizzy yet?' } },
        { create: () => ringAttack({ count: 18, closeSpeed: 65, rings: 3, interval: 2.1, damage: 3 }) },
        { create: () => spreadAttack({ speed: 225, interval: 0.75, half: 2, step: 0.22, duration: 6.5, damage: 3 }) },
        { create: () => sweepAttack({ speed: 195, interval: 0.09, streams: 2, frequency: 2.0, duration: 6, damage: 3 }) },
      ],
    },

    // His last words, once the fight is really over.
    defeat: {
      lines: [
        { mood: 'hurt', text: 'No...' },
        { mood: 'hurt', text: 'NO!!', shake: true },
        { mood: 'hurt', text: "I'm not\nsupposed\nto lose..." },
      ],
    },

    reward: 50, // gold for winning
    winText: ['* YOU WON!\n* You earned 0 EXP and {gold} G.'],
  };
})(window.SS = window.SS || {});
