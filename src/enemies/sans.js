(function (SS) {
  'use strict';

  const { Bone, GasterBlaster, Assets, CFG } = SS;

  // Attack factories take `{ combo }`: true when the attack runs together with another enemy's,
  // so it can be made a bit gentler. Each returns { box, duration, update, draw?, soulMode? }.
  // `api` provides: soul, box, inner (the playable area), origin, spawn(hazard), shake(amount, time).

  const BONE_EXTRA = 12; // bones stick out past the box walls; the clipping hides the ends

  function innerLimit(inner) {
    return { x1: inner.x - 30, x2: inner.x + inner.w + 30 };
  }

  // ---------------------------------------------------------------- attacks

  // Every Sans hazard does 1 damage and poisons with KR; invincibility after a hit is short, so
  // taking several hits in a row stacks the poison.
  const BONE = { damage: 1, karma: 5, iframes: 0.5 };
  const BEAM = { damage: 2, karma: 12, iframes: 0.5 };

  // Walls of bones sweep across the box, each with a gap to slip through.
  function boneWallAttack({ combo = false } = {}) {
    const speed = combo ? 170 : 235;
    const interval = combo ? 1.0 : 0.62;
    const gap = combo ? 60 : 44;
    const walls = 10;
    let timer = 0.5;
    let spawned = 0;
    let center = null;

    return {
      box: SS.bulletBox(300, 140),
      pose: 'rightstrike',
      duration: 0.5 + (walls - 1) * interval + 2 * 0.9 + 290 / speed + 0.4,
      update(dt, api) {
        timer -= dt;
        if (timer > 0 || spawned >= walls) return;
        timer += spawned % 4 === 3 ? interval + 0.9 : interval; // a breather when the side switches

        const inner = api.inner;
        const low = inner.y + gap / 2 + 8;
        const high = inner.y + inner.h - gap / 2 - 8;
        center = center === null ? SS.rand(low, high) : SS.clamp(center + SS.rand(-62, 62), low, high);

        const fromRight = Math.floor(spawned / 4) % 2 === 0;
        const x = fromRight ? inner.x + inner.w + 14 : inner.x - 14;
        const vx = fromRight ? -speed : speed;
        const top = inner.y - BONE_EXTRA;
        const bottom = inner.y + inner.h + BONE_EXTRA;
        const limit = innerLimit(inner);

        api.spawn(new Bone({ x, y: top, h: center - gap / 2 - top, vx, limit, ...BONE }));
        api.spawn(new Bone({ x, y: center + gap / 2, h: bottom - (center + gap / 2), vx, limit, ...BONE }));
        spawned++;
      },
    };
  }

  // Blue soul: gravity pulls it down. Jump (up) over the floor bones; some come with a bone
  // hanging from the ceiling, so those need a short hop instead of a full jump.
  function boneFloorAttack({ combo = false } = {}) {
    const speed = combo ? 175 : 210;
    const duration = 8;
    let timer = 1.0;
    let side = 1;
    let count = 0;

    return {
      box: SS.bulletBox(300, 140),
      pose: 'handdown',
      duration,
      soulMode: 'blue',
      update(dt, api) {
        timer -= dt;
        if (timer > 0 || api.time > duration - 2.2) return;
        timer = SS.rand(0.55, 0.9) * (combo ? 1.3 : 1);
        count++;

        const inner = api.inner;
        const floor = inner.y + inner.h;
        const limit = innerLimit(inner);
        const x = side > 0 ? inner.x + inner.w + 14 : inner.x - 14;
        const vx = -speed * side;
        const floorBone = (dx, h) => new Bone({
          x: x + dx * side, y: floor - h, h: h + BONE_EXTRA, vx, limit, ...BONE,
        });

        const roll = Math.random();
        if (count > 2 && roll < 0.25) {
          // Gate: a low bone on the floor and one hanging above it, leaving room for a short hop.
          const top = inner.y - BONE_EXTRA;
          api.spawn(floorBone(0, 18));
          api.spawn(new Bone({ x, y: top, h: floor - 48 - top, vx, limit, ...BONE }));
        } else if (roll < 0.55) {
          api.spawn(floorBone(0, SS.randInt(22, 42)));
        } else if (roll < 0.9) {
          api.spawn(floorBone(0, SS.randInt(22, 38)));
          api.spawn(floorBone(22, SS.randInt(22, 38)));
        } else {
          for (let i = 0; i < 3; i++) api.spawn(floorBone(i * 20, SS.randInt(22, 36)));
        }
        if (Math.random() < 0.3) side = -side;
      },
    };
  }

  // Bones stab up from the floor. Columns flash with a [!] first.
  function boneStabAttack({ combo = false } = {}) {
    const SLOTS = 8;
    const SLOT_W = 32;
    const STABBED = combo ? 4 : 5;
    const rounds = combo ? 5 : 7;
    const interval = combo ? 1.6 : 1.0;
    const WARN = combo ? 0.75 : 0.5;
    const RISE = 0.08;
    const HOLD = 0.3;
    const SINK = 0.18;
    const PEAK = 92;

    let timer = 0.4;
    let round = 0;
    let warning = null; // { slots, time }

    function pickSlots(soulSlot) {
      for (;;) {
        const picked = new Set();
        while (picked.size < STABBED) picked.add(SS.randInt(0, SLOTS - 1));
        // Always leave a free slot the soul can reach in time.
        let free = false;
        for (let s = Math.max(0, soulSlot - 2); s <= Math.min(SLOTS - 1, soulSlot + 2); s++) {
          if (!picked.has(s)) free = true;
        }
        if (free) return picked;
      }
    }

    function stab(api, slot, left, floor) {
      const centerX = left + slot * SLOT_W + SLOT_W / 2;
      for (const dx of [-10, 0, 10]) {
        api.spawn(new Bone({
          x: centerX + dx, y: floor, h: BONE_EXTRA, ...BONE,
          onUpdate(bone) {
            const t = bone.age;
            let h = 0;
            if (t < RISE) h = PEAK * (t / RISE);
            else if (t < RISE + HOLD) h = PEAK;
            else if (t < RISE + HOLD + SINK) h = PEAK * (1 - (t - RISE - HOLD) / SINK);
            else bone.dead = true;
            bone.y = floor - h;
            bone.h = h + BONE_EXTRA;
          },
        }));
      }
    }

    function layout(inner) {
      return { left: inner.x + (inner.w - SLOTS * SLOT_W) / 2, floor: inner.y + inner.h };
    }

    return {
      box: SS.bulletBox(SLOTS * SLOT_W + 10, 140),
      pose: 'handup',
      duration: 0.4 + rounds * interval + 0.8,
      update(dt, api) {
        const { left, floor } = layout(api.inner);

        if (warning) {
          warning.time += dt;
          if (warning.time >= WARN) {
            for (const slot of warning.slots) stab(api, slot, left, floor);
            warning = null;
            api.shake(2, 0.15);
            SS.Audio.impact();
          }
        }

        timer -= dt;
        if (timer > 0 || round >= rounds) return;
        timer += interval;
        round++;

        const soulSlot = SS.clamp(Math.floor((api.soul.x - left) / SLOT_W), 0, SLOTS - 1);
        warning = { slots: pickSlots(soulSlot), time: 0 };
        SS.Audio.boneWarn();
      },
      draw(ctx, api) {
        if (!warning) return;
        const { left, floor } = layout(api.inner);
        const flash = Math.floor(warning.time / 0.08) % 2;
        for (const slot of warning.slots) {
          const x = left + slot * SLOT_W;
          ctx.fillStyle = flash ? 'rgba(255,60,60,0.35)' : 'rgba(255,60,60,0.12)';
          ctx.fillRect(x, floor - PEAK, SLOT_W, PEAK);
          const mark = Assets.get(`ui/exclamation_${flash}`);
          const w = mark.width * 0.5;
          const h = mark.height * 0.5;
          ctx.drawImage(mark, Math.round(x + SLOT_W / 2 - w / 2), Math.round(floor - PEAK / 2 - h / 2), w, h);
        }
      },
    };
  }

  // Gaster Blasters aim where the soul was standing and fire after a short charge.
  function blasterAttack({ combo = false } = {}) {
    const count = combo ? 5 : 8;
    const interval = combo ? 1.1 : 0.72;
    const charge = combo ? 0.7 : 0.6;
    const sides = ['left', 'right', 'top'];
    let timer = 0.5;
    let spawned = 0;
    let last = null;

    return {
      box: SS.bulletBox(240, 140),
      pose: 'handup',
      duration: 0.5 + (count - 1) * interval + 0.3 + charge + 0.55 + 0.4,
      update(dt, api) {
        timer -= dt;
        if (timer > 0 || spawned >= count) return;
        timer += interval;
        spawned++;

        const options = sides.filter((s) => s !== last);
        const side = options[SS.randInt(0, options.length - 1)];
        last = side;

        const b = api.box;
        const gap = 85; // distance from the box wall to the center of the blaster
        const soul = api.soul;
        const spot = {
          left: { x: b.x - gap, y: soul.y, angle: 0 },
          right: { x: b.x + b.w + gap, y: soul.y, angle: Math.PI },
          top: { x: soul.x, y: b.y - gap, angle: Math.PI / 2 },
        }[side];

        SS.Audio.blasterCharge();
        api.spawn(new GasterBlaster({
          ...spot,
          charge,
          width: 60,
          ...BEAM,
          onFire() {
            SS.Audio.blasterFire();
            api.shake(5, 0.35);
          },
        }));
      },
    };
  }

  // Bones fall from the ceiling, a few of them aimed straight at the soul.
  function boneRainAttack() {
    const duration = 6.5;
    let timer = 0.5;

    return {
      box: SS.bulletBox(280, 140),
      pose: 'handup',
      duration,
      update(dt, api) {
        timer -= dt;
        if (timer > 0 || api.time > duration - 1.4) return;
        timer += 0.17;

        const inner = api.inner;
        const aimed = Math.random() < 0.35;
        const x = aimed ? api.soul.x : SS.rand(inner.x + 8, inner.x + inner.w - 8);
        const h = SS.randInt(38, 78);
        api.spawn(new Bone({
          x, y: inner.y - h, h, vy: aimed ? 250 : SS.rand(190, 240),
          limit: { x1: -100, x2: 800, y2: inner.y + inner.h + 20 }, ...BONE,
        }));
      },
    };
  }

  // Stabbing bones and Gaster Blasters at the same time.
  function gauntletAttack() {
    const merged = SS.mergeAttacks([
      { attack: boneStabAttack({ combo: true }) },
      { attack: blasterAttack({ combo: true }) },
    ]);
    merged.pose = 'handup';
    return merged;
  }

  // ----------------------------------------------------------------- sprite

  const FACES = { normal: 0, sleepy: 1, serious: 2, wink: 3, closed: 4, grin: 5 };

  // The sprites are stacked like in the game: legs, then the torso right on top of them
  // (only the top 25 rows of the torso sprite have drawing in them), then the head.
  const S = CFG.ENEMY_SCALE;
  const LEGS_W = 44;
  const LEGS_H = 23;
  const TORSO_ROWS = 25;
  const TORSO_LEGS_X = 15; // where the legs start inside the torso sprite
  const HEAD_RISE = 25; // the head sits this far above the top of the torso

  // Full-body animation frames: legs position inside each sprite, frame count, speed.
  const POSES = {
    handdown: { frames: 5, legs: { x: 9, y: 47 }, fps: 14, loop: false },
    handup: { frames: 6, legs: { x: 9, y: 47 }, fps: 14, loop: false },
    rightstrike: { frames: 6, legs: { x: 12, y: 25 }, fps: 10, loop: false },
  };

  // Idle: the legs stand still while the torso and the head sway slowly from side to side,
  // the head a little behind the torso. His mouth never moves while he talks.
  function drawSans(ctx, e, x) {
    const t = e.animTime;
    const rate = e.tired ? 0.8 : 1.4;
    const px = (v) => Math.round(v) * S;

    const legsLeft = Math.round(x - (LEGS_W * S) / 2);
    const legsTop = e.pos.y - LEGS_H * S;
    const torsoTop = legsTop - TORSO_ROWS * S;

    const bodyDx = px(Math.sin(t * rate) * 1.4);
    const headDx = px(Math.sin(t * rate - 0.6) * 1.4);
    const headDy = px(Math.sin(t * rate * 2 - 1.2) * 0.6) + (e.tired ? 2 * S : 0);

    const legs = Assets.get('sans/legs');
    const pose = e.pose && POSES[e.pose.name];

    if (pose) {
      const f = Math.min(pose.frames - 1, Math.floor(e.pose.time * pose.fps));
      const body = Assets.get(`sans/${e.pose.name}_${f}`);
      ctx.drawImage(body, legsLeft - pose.legs.x * S, legsTop - pose.legs.y * S, body.width * S, body.height * S);
    } else {
      const torso = Assets.get('sans/torso');
      ctx.drawImage(legs, legsLeft, legsTop, legs.width * S, legs.height * S);
      ctx.drawImage(torso, legsLeft - TORSO_LEGS_X * S + bodyDx, torsoTop, torso.width * S, torso.height * S);
    }

    // He grins as he sidesteps a hit.
    const face = e.dodge ? FACES.wink : (FACES[e.mood] || 0);
    const head = Assets.get(`sans/face_${face}`);
    ctx.drawImage(
      head, Math.round(x - (head.width * S) / 2) + headDx, torsoTop - HEAD_RISE * S + headDy,
      head.width * S, head.height * S,
    );
  }

  // The serious voice uses the game's UI font, the relaxed one Sans' own.
  const SANS_FONT = '"PCS-Font", "Comic Sans MS", "Comic Neue", "Chalkboard SE", sans-serif';
  const bubbleFont = (mood) => (mood === 'serious' ? CFG.FONT_FAMILY : SANS_FONT);

  // ------------------------------------------------------------------- data

  // A line is one page of speech, or a joke: [setup, punchline] pages, the punchline said
  // with `punchMood`.
  const joke = (mood, setup, punch, punchMood = 'wink') => ({ mood, text: [setup, punch], punchMood });

  SS.Enemies = SS.Enemies || {};
  SS.Enemies.sans = {
    id: 'sans',
    name: 'SANS',
    label: 'Sans',
    maxHp: 1,
    def: 1,
    // He never gets hit: every attack on him is a MISS. The fight ends when he gets tired
    // (after `tiredAfter` turns) and you spare him.
    killable: false,
    dodgesAll: true,
    tiredAfter: 10,

    music: 'megalovania',
    pos: { x: 320, y: 236 },
    height: 146,
    origin: { x: 0, y: -70 },
    bubble: { side: 'right', dx: 84, dy: 0, font: bubbleFont },
    dodgeDistance: 70,
    blip: () => SS.Audio.sansBlip(),
    render: drawSans,

    idleMood: 'normal',
    attackMood: 'normal',

    intro: ['* Sans is grinning at you.\n* He has a joke ready.'],
    flavor: [
      '* Sans is making jokes. They are all bad.',
      '* You can hear a rimshot from somewhere.',
      '* Sans is staring right through you.',
      '* Sans winks. You feel judged.',
      '* The air smells like ketchup.',
    ],
    tiredFlavor: [
      '* Sans is yawning. He is out of jokes.',
      '* Sans is running out of steam.\n* Maybe now is a good time to spare.',
      '* Sans looks exhausted. His smile is weak.',
    ],

    acts: [
      {
        name: 'Check',
        text: ['* SANS - ATK 1  DEF 1\n* He never gets hit. He is a real\n  bone of contention.'],
      },
      {
        name: 'Talk',
        text: ['* You tried to talk.\n* Sans said he would rather\n  tell you a joke.'],
      },
      {
        name: 'Joke',
        text: ['* You told Sans a joke.\n* He laughed. Then he told you\n  a better one.'],
      },
    ],

    mercy: {
      spare: ['* You tried to spare Sans.\n* He is not tired yet.\n* He is having too much fun.'],
      flee: ['* There is no way out.\n* You would have to be a real\n  runaway... skeleton.'],
    },

    spare: {
      lines: [
        { mood: 'sleepy', text: '...' },
        { mood: 'normal', text: "heh.\nyou know,\ni'm all out\nof jokes." },
        joke('normal', "guess you\nreally had\nme beat.", "that's a\nreal bone-\nafide win."),
        { mood: 'closed', text: "see ya,\nkid." },
      ],
    },

    dialogue: [
      joke('normal', 'what do you\ncall a skeleton\nwho will not\nwork?', 'lazy bones.'),
      joke('normal', "i'd tell you a\njoke about my\nspine...", "but it'd\nsplit your\nsides."),
      joke('normal', "what's a\nskeleton's\nfavorite\ninstrument?", 'the trom-\nbone.'),
      joke('normal', "i'm so good at\ndodging...", "it's not even\na bone of\ncontention."),
      joke('normal', 'got a funny\nfeeling about\nthis fight.', "it's in my\nfunny bone."),
      joke('normal', "i can't stay\nlong. i've got\na date with\nmy bed.", "it's a real\nrest in\npieces."),
      joke('normal', 'why did the\nskeleton skip\nthe party?', 'he had no\nbody to go\nwith.'),
      joke('normal', 'knock knock.', "who's there?\nnot you, for\nmuch longer."),
      joke('serious', "i'm not\njoking\nanymore.", "...ok, i am.\ni've got a\nskele-ton of\nthem."),
      joke('serious', 'kid.\nthis is the\npart where\nyou give up.', 'or not.\nfun either\nway.'),
      joke('normal', 'you must be\ntired of my\npuns.', "tough.\nyou're\nstuck with\nthem."),
      joke('normal', 'hey, i know\nyou are\nhaving a rough\ntime...', "i'd say it's\na real\nrib-tickler."),
      joke('grin', 'you look like\nyou could use\na laugh.', "too bad i'm\nthe only one\nhere who\ncan."),
    ],

    attacks: [
      {
        create: boneWallAttack,
        line: joke('normal', 'this next one\nis a wall\nof sound.', '...ok,\nit is just\nbones.'),
      },
      {
        create: boneFloorAttack,
        line: joke('wink', 'feel\nheavy?', "gravity's\na real\ndowner."),
        exclusive: true,
      },
      {
        create: boneStabAttack,
        line: joke('serious', 'watch\nyour step.', "bones on the\nfloor. what a\ntrip.", 'wink'),
      },
      {
        create: blasterAttack,
        line: joke('grin', 'say hello\nto my little\nfriends.', "they're a\nblast.", 'wink'),
      },
      {
        create: boneRainAttack,
        line: joke('normal', "it's raining\nbones.", 'hope you\nbrought a\nbone-brella.'),
      },
      {
        create: gauntletAttack,
        line: joke('serious', 'double\nfeature.', 'buy one bone,\nget one free.', 'wink'),
      },
    ],
  };
})(window.SS = window.SS || {});
