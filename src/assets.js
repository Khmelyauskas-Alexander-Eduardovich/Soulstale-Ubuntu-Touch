(function (SS) {
  'use strict';

  // Number of animation frames per Flowey face.
  const FLOWEY_FACES = {
    plain: 2, nice: 2, wink: 1, evil: 2, pissed: 2, grin: 2, laugh: 2, sassy: 2, hurt: 1,
  };

  function buildFileList() {
    const files = [
      'bullets/pellet_0', 'bullets/pellet_1',
      'soul/heart', 'soul/break', 'soul/shard_0', 'soul/shard_1', 'soul/shard_2', 'soul/shard_3',
      'ui/hpname', 'ui/target', 'ui/targetchoice_0', 'ui/targetchoice_1',
      'ui/exclamation_0', 'ui/exclamation_1',
      'damage/miss',
    ];

    for (const button of ['fight', 'act', 'item', 'mercy']) {
      files.push(`ui/btn_${button}_0`, `ui/btn_${button}_1`);
    }
    for (let i = 0; i <= 9; i++) files.push(`damage/${i}`);
    for (let i = 0; i <= 5; i++) files.push(`strike/${i}`);
    for (let i = 0; i <= 8; i++) files.push(`rise/${i}`);
    for (let i = 0; i <= 6; i++) files.push(`sans/face_${i}`);
    for (let i = 0; i <= 5; i++) files.push(`blaster/${i}`);
    for (let i = 1; i <= 3; i++) files.push(`sans/torso_${i}`);
    for (let i = 0; i <= 5; i++) files.push(`sans/handup_${i}`, `sans/rightstrike_${i}`);
    for (let i = 0; i <= 4; i++) files.push(`sans/handdown_${i}`);
    // Overworld: Frisk walking (4 frames up/down, 2 sideways), Flowey, the sign and the cliff room.
    for (let i = 0; i <= 3; i++) files.push(`ow/frisk_d_${i}`, `ow/frisk_u_${i}`);
    for (let i = 0; i <= 1; i++) files.push(`ow/frisk_l_${i}`, `ow/frisk_r_${i}`, `ow/flowey_${i}`);
    files.push('ow/sign', 'ow/cliff', 'ow/chara', 'ow/chara_weird');
    // The trail room: the Surface tileset, its backdrop, lamp posts, Sans' stand and a save point.
    files.push('face/sans', 'face/sans_blink', 'face/sans_chuckle', 'face/sans_noeyes', 'face/sans_wink'); // dialogue portraits
    files.push('ow/tileset', 'ow/clouds', 'ow/skyline', 'ow/lamp', 'ow/stand', 'ow/sans_d_0', 'ow/savepoint_0', 'ow/savepoint_1');
    files.push('sans/legs', 'sans/torso', 'bones/cap_top', 'bones/cap_bottom', 'soul/heart_blue', 'soul/flee_0', 'soul/flee_1');
    for (const [face, frames] of Object.entries(FLOWEY_FACES)) {
      for (let i = 0; i < frames; i++) files.push(`flowey/${face}_${i}`);
    }
    return files;
  }

  const images = {};
  const tintCache = {};

  function loadImage(key) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { images[key] = img; resolve(); };
      img.onerror = () => reject(new Error(`Could not load assets/${key}.png`));
      img.src = `assets/${key}.png`;
    });
  }

  SS.Assets = {
    FLOWEY_FACES,

    load() {
      return Promise.all(buildFileList().map(loadImage));
    },

    // Loads an image that is allowed to be missing (resolves quietly if it fails).
    loadOptional(key, url) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { images[key] = img; resolve(img); };
        img.onerror = () => resolve(null);
        img.src = url;
      });
    },

    // Returns the image if it was loaded, otherwise null.
    find(key) {
      return images[key] || null;
    },

    get(key) {
      const img = images[key];
      if (!img) throw new Error(`Missing asset: ${key}`);
      return img;
    },

    // Returns a copy of a (white) sprite recolored with `color`, cached.
    tinted(key, color) {
      const cacheKey = `${key}|${color}`;
      if (tintCache[cacheKey]) return tintCache[cacheKey];

      const src = this.get(key);
      const canvas = document.createElement('canvas');
      canvas.width = src.width;
      canvas.height = src.height;
      const c = canvas.getContext('2d');
      c.drawImage(src, 0, 0);
      // Multiply recolors the white pixels but keeps black outlines black.
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = color;
      c.fillRect(0, 0, canvas.width, canvas.height);
      // Restore the original transparency.
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(src, 0, 0);

      tintCache[cacheKey] = canvas;
      return canvas;
    },
  };
})(window.SS = window.SS || {});
