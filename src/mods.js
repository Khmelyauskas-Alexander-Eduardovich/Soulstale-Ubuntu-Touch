(function (SS) {
  'use strict';

  // Fights made by other people ("Customs"). The desktop app reads them from the mods folder (see
  // electron/mods.js and MODDING.md); a plain browser has no such folder, so there are none.
  const native = window.soulstaleNative || null;
  const api = native && native.mods ? native.mods : null;

  const MIME = { '.png': 'image/png', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.webm': 'audio/webm' };

  // What an enemy of a mod gets for everything it does not define itself.
  const ENEMY_DEFAULTS = () => ({
    def: 0,
    maxHp: 30,
    pos: { x: 320, y: 215 },
    height: 88,
    origin: { x: 0, y: -40 },
    bubble: { side: 'right', dx: 72, dy: 4 },
    dodgeDistance: 34,
    damageScale: 1,
    blip: () => SS.Audio.textBlip(),
    render: () => {},
    idleMood: 'normal',
    attackMood: 'normal',
    hurtMood: 'normal',
    intro: ['* Something blocks your path.'],
    flavor: ['* ...'],
    acts: [{ name: 'Check', text: ['* Nothing is known about it.'] }],
    // His last words when beaten: a list of { mood, text } (one speech bubble each).
    defeat: { lines: [{ mood: 'normal', text: '...' }] },
    mercy: { spare: ['* You tried to spare it.\n* It does not work.'], flee: ['* There is no way out.'] },
    dialogue: [{ mood: 'normal', text: '...' }],
    attacks: [],
  });

  const extensionOf = (file) => file.slice(file.lastIndexOf('.')).toLowerCase();

  // The fight you get for opening any mod with an edited save: there is nobody in it, so it can
  // never be won. Whoever cheated cannot play mods at all.
  const NOBODY = {
    id: 'nobody',
    label: 'Nobody',
    empty: true,
    intro: ['* But nobody came.'],
    flavor: ['* But nobody came.'],
    enemies: [{ def: { ...ENEMY_DEFAULTS(), id: 'nobody', name: '', label: 'Nobody', killable: false } }],
  };

  const loaded = {}; // folder -> { encounterId: encounter }

  async function readBytes(folder, file) {
    return new Uint8Array(await api.read(folder, file));
  }

  // Images become `Assets.get('<mod id>/<path>')`, sounds (assets/sfx) `Audio.play('<mod id>/<name>')`
  // and music (assets/music) `music: '<mod id>/<name>'`: the path is relative to the folder and
  // has no extension.
  async function loadAssets(mod) {
    const id = mod.manifest.id;
    for (const file of mod.files.filter((f) => f.startsWith('assets/'))) {
      const extension = extensionOf(file);
      const url = URL.createObjectURL(new Blob([await readBytes(mod.folder, file)], { type: MIME[extension] }));
      const name = file.slice('assets/'.length, -extension.length);

      if (extension === '.png') await SS.Assets.loadOptional(`${id}/${name}`, url);
      else if (name.startsWith('sfx/')) SS.Audio.registerSound(`${id}/${name.slice(4)}`, url);
      else if (name.startsWith('music/')) SS.Audio.registerMusic(`${id}/${name.slice(6)}`, url);
    }
  }

  async function runScripts(mod) {
    const { manifest } = mod;
    const encounters = {};
    const modApi = {
      id: manifest.id,
      name: manifest.name,
      author: manifest.author,
      version: manifest.version,
      // An enemy definition with defaults for everything left out.
      enemy: (def) => ({ ...ENEMY_DEFAULTS(), id: `${manifest.id}-enemy`, ...def }),
      addEncounter(id, encounter) {
        const entry = manifest.encounters.find((e) => e.id === id);
        if (!entry) throw new Error(`"${id}" is not listed in mod.json`);
        // Gold only comes from the official fights: `reward: 0` wins over anything the mod says.
        encounters[id] = { id: `${manifest.id}:${id}`, label: entry.label, winText: ['* YOU WON!\n* You earned 0 EXP and 0 G.'], ...encounter, reward: 0 };
      },
    };

    for (const script of manifest.scripts) {
      const source = new TextDecoder().decode(await readBytes(mod.folder, script));
      try {
        new Function('SS', 'mod', source)(SS, modApi); // eslint-disable-line no-new-func
      } catch (error) {
        throw new Error(`${script}: ${error.message}`);
      }
    }

    for (const { id } of manifest.encounters) {
      if (!encounters[id]) throw new Error(`mod.addEncounter('${id}', ...) was never called`);
    }
    return encounters;
  }

  SS.Mods = {
    available: Boolean(api),
    list: [], // [{ folder, manifest, files, error }] from the last refresh
    nobody: NOBODY,

    async refresh() {
      this.list = api ? await api.list() : [];
    },

    openFolder() {
      if (api) api.openFolder();
    },

    // The encounter to start for `encounterId` of `mod`. Rejects with a readable message when the
    // mod is broken. An edited save never gets to run a mod.
    async start(mod, encounterId) {
      if (SS.Save.tampered) return NOBODY;
      if (!loaded[mod.folder]) {
        await loadAssets(mod);
        loaded[mod.folder] = await runScripts(mod);
      }
      return loaded[mod.folder][encounterId];
    },
  };
})(window.SS = window.SS || {});
