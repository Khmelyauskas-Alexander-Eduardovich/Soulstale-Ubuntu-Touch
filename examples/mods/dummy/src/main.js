// A mod script runs once, when the fight is picked in Customs. It gets two things:
//   SS   the game (SS.Pellet, SS.Bone, SS.bulletBox, SS.Assets, SS.Audio, ...)
//   mod  this mod's own helpers (mod.enemy, mod.addEncounter, mod.id, ...)

const { Pellet } = SS;

// Images in assets/ are found as '<mod id>/<path without .png>'.
function drawDummy(ctx, enemy, x) {
  const image = SS.Assets.get('dummy/body');
  const w = image.width * SS.CFG.ENEMY_SCALE;
  const h = image.height * SS.CFG.ENEMY_SCALE;
  ctx.drawImage(image, Math.round(x - w / 2), Math.round(enemy.pos.y - h), w, h);
}

// An attack: where the fight box is, how long it lasts, and what happens each frame.
function pelletRain() {
  let timer = 0.4;
  return {
    box: SS.bulletBox(200, 140),
    duration: 5,
    update(dt, api) {
      timer -= dt;
      if (timer > 0) return;
      timer = 0.18;
      api.spawn(new Pellet({
        x: SS.rand(api.box.x, api.box.x + api.box.w),
        y: -10,
        vy: 150,
        damage: 3,
      }));
    },
  };
}

const dummy = mod.enemy({
  name: 'DUMMY',
  label: 'Dummy',
  maxHp: 20,
  height: 72,
  render: drawDummy,
  intro: ['* You encountered a Training Dummy.'],
  flavor: ['* The dummy stands there.', '* It is not even looking at you.'],
  acts: [
    {
      name: 'Check',
      text: ['* DUMMY - ATK 1  DEF 0\n* Made of cotton. Wants to help.'],
    },
    {
      name: 'Boing',
      text: ['* You made a silly noise.'],
      // `sound` plays a sound from assets/sfx (mod id + name).
      sound: 'dummy/boing',
    },
  ],
  dialogue: [{ mood: 'normal', text: '...' }, { mood: 'normal', text: 'Hit me.' }],
  attacks: [{ create: pelletRain, line: { mood: 'normal', text: 'Dodge this!' } }],
});

mod.addEncounter('dummy', { enemies: [{ def: dummy }] });
