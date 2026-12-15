(function (SS) {
  'use strict';

  // Runs several attacks at once. `parts` is a list of { attack, enemy? }: the box fits the biggest
  // one, the soul mode is the first non-red one, and each part is fed its own enemy's origin.
  // Hazards an enemy spawns get that enemy's `damageScale`.
  SS.mergeAttacks = function (parts) {
    const timed = parts.map((part) => ({ ...part, time: 0 }));
    const w = Math.max(...timed.map((p) => p.attack.box.w));
    const h = Math.max(...timed.map((p) => p.attack.box.h));
    const modes = timed.map((p) => p.attack.soulMode).filter(Boolean);

    return {
      box: SS.bulletBox(w, h),
      duration: Math.max(...timed.map((p) => p.attack.duration)),
      soulMode: modes[0] || 'red',
      poses: timed.map((p) => ({ enemy: p.enemy, pose: p.attack.pose })).filter((p) => p.enemy && p.pose),
      update(dt, api) {
        for (const part of timed) {
          if (part.time > part.attack.duration) continue;
          const scale = part.enemy ? part.enemy.def.damageScale || 1 : 1;
          const partApi = {
            ...api,
            time: part.time,
            spawn: (hazard) => {
              hazard.damage *= scale;
              api.spawn(hazard);
            },
          };
          if (part.enemy) partApi.origin = part.enemy.origin();
          part.attack.update(dt, partApi);
          part.time += dt;
        }
      },
      draw(ctx, api) {
        for (const part of timed) if (part.attack.draw) part.attack.draw(ctx, api);
      },
    };
  };
})(window.SS = window.SS || {});
