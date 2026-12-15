# Making Soulstale mods ("Customs")

A mod is a fight. Mods only work in the desktop app, because they live in a folder on your computer.

## Where mods go

The `mods` folder inside the app's data folder. **Play > Customs > Open mods folder** opens it.
(Linux: `~/.config/Soulstale/mods`, Windows: `%APPDATA%\Soulstale\mods`, macOS: `~/Library/Application Support/Soulstale/mods`.)

One folder per mod:

```
mods/
  my-mod/
    mod.json      the manifest
    src/          scripts (.js)
    assets/       images (.png), assets/sfx (sound effects), assets/music (music)
```

Copy `examples/mods/dummy` to start. Only `.js`, `.png`, `.wav`, `.ogg`, `.mp3` and `.webm` files are read.

## mod.json

```json
{
  "id": "my-mod",
  "name": "My Mod",
  "author": "you",
  "version": "1.0.0",
  "scripts": ["src/main.js"],
  "encounters": [{ "id": "boss", "label": "My Boss" }]
}
```

- `id`: 1-32 characters, `a-z`, `0-9`, `_` or `-`. Used to name your assets.
- `scripts`: files in `src/`, run in this order.
- `encounters`: the fights shown in Customs. A mod with one fight starts it directly; with several it
  shows a list.

A mod that cannot load is still listed, in red, with what is wrong.

## Scripts

A script runs once, when the fight is picked. It receives:

- `SS`: the game (`SS.Pellet`, `SS.Bone`, `SS.GasterBlaster`, `SS.bulletBox`, `SS.Assets`, `SS.Audio`, ...).
- `mod`: `mod.enemy(def)` fills an enemy definition with defaults; `mod.addEncounter(id, encounter)`
  registers a fight listed in `mod.json`; `mod.id`, `mod.name`, `mod.author`, `mod.version`.

The data format is the same the game uses for its own enemies, so `src/enemies/flowey.js` and
`src/enemies/sans.js` are the best reference (attacks, speech, acts, phases). The example mod shows the
minimum: a sprite, an attack, two acts.

```js
const boss = mod.enemy({ name: 'BOSS', maxHp: 40, render: drawBoss, attacks: [{ create: myAttack }] });
mod.addEncounter('boss', { enemies: [{ def: boss }] });
```

## Assets

The path inside `assets/`, without the extension, with your mod id in front:

| File | Use it as |
| --- | --- |
| `assets/body.png` | `SS.Assets.get('my-mod/body')` |
| `assets/sfx/boing.wav` | `SS.Audio.play('my-mod/boing')`, or `sound: 'my-mod/boing'` on an act |
| `assets/music/theme.webm` | `music: 'my-mod/theme'` on the enemy or the encounter |

## Rules

- Mods are plain JavaScript and run with the game, so **only install mods you trust**.
- Fights from mods never pay gold, and never touch the shop or the save.
- If the save file was edited by hand, every mod opens an empty fight: `* But nobody came.`
  There is nothing to win, so mods are unplayable until the save is clean (a fresh start works).
