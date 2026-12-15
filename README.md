# Soulstale

An Undertale AU fan game set after the Pacifist ending: explore the surface, talk to old friends and fight Flowey and Sans (bones, Gaster Blasters, blue soul, KR).

Sans' speech bubbles use `assets/fonts/PCS-Font.ttf` when he is relaxed (falls back to a Comic Sans style font if the file is missing) and DTM-Mono when he is serious.

## Run
Open `index.html` in a browser, or serve the folder:

    python3 -m http.server 8000

## Controls
- Arrows / WASD: move
- Z / Enter: confirm
- X / Shift: cancel / skip text
- Esc: leave the battle and go back to the menu
- Gamepad: d-pad / left stick to move, A confirm, B cancel, Start = Esc

## Sans fight story
Constants live in `story` (`src/enemies/sans.js`):
- from turn 1 Sans can strike you in the menus (a red `!` column, then bones; blue ones only hurt if you move)
- turn 10 (`fakeSpareTurn`): Spare is the fake one, bones close in on you; refuse and the fight goes on
- turn 20 (`tiredTurn`): he slams you into every wall of the box, slower and slower, then gets tired
- your turn: whatever you do he "special attacks" (nothing) and naps; FIGHT wakes him, he dodges, walks off
- trapped forever: only the menus are left, Esc shows a red warning for 3s
- Megalovania (`assets/music/megalovania.webm`) plays during the fight

## Desktop app (Electron) and saving
```
npm install
npm start        # run the game in an Electron window
npm run icons    # assets/Soulstale-mini.svg -> build/icon.png
npm run dist     # make the icon, then build an installer (electron-builder)
```
The save (gold, inventory, "Sans left you here" flag) is `save.json` in the app's user data folder.
In a plain browser it falls back to localStorage, so `index.html` still works on its own.
F11 toggles fullscreen.

Save check: next to `save.json` the app writes a hidden `.something_you_cannot_understand.json` with an
HMAC of the save (`electron/savefile.js`). If the save was edited by hand (or the signature file was
removed or changed), Sans closes the shop on you, and the game remembers it (`tampered` in the save).
Flowey punishes hackers too: three lines, his long laugh, then a ring of pellets with no gap in a tiny box.
In the Sans fight a hacker gets no intro and no music: the same three lines, then the walls close in and there is no way out.
Deleting the whole save is fine: that is just a fresh start. Saves from v0.1.0 are accepted once.
The key lives inside the app, so this stops casual editing, not someone reading the source code.

## Sans' shop
Sans' stand is in the trail room (the ice cream cart): talk to it or to Sans. You start with an empty inventory and 0 G. Winning against Flowey pays 50 G
(`reward` in `src/enemies/flowey.js`). Items and jokes live in `src/items.js` (prices are in tenths
of a gold piece, so 18.9 G is 189). After Sans leaves you in the fight, the shop greets you with his
"beautiful view" line every time. The inventory holds 8 items (`MAX_ITEMS` in `src/save.js`).

## Mods (Customs)
Play > Customs lists fights made by other people, read from the `mods` folder in the app's data folder
(Play > Customs > Open mods folder). Desktop app only. See `MODDING.md`; `examples/mods/dummy` is a
minimal mod to copy. With an edited save every mod opens `* But nobody came.` and cannot be won.
Files: `electron/mods.js` (reads the folder safely), `src/mods.js` (loads a mod into the game).

## Overworld
Play opens the overworld (`src/overworld.js`): Frisk walks around a room, reads signs, picks up gold and
talks to Flowey (say goodbye, or choose Battle to start the fight; Esc in the fight brings her back). Rooms are plain data in
`src/rooms.js`: a background, the rectangles Frisk can walk on, and the things in the room. Gold found
is remembered by the save. A room can set `music` (the cliff plays `reunited.webm`). Talking uses
`src/dialogue.js`: lines with an optional face, and choices after the last line. The first time the game
opens, `src/intro.js` plays Chara's scene, then the screen turns white and the menu appears.
Rooms can be tile maps (`tiles` + `decor` in `src/rooms.js`, built from `assets/ow/tileset.png`, the
Surface tileset) or a single background image, and `exits` link them. The trail room has Sans' stand
(the shop) and a save point that sets `Save.checkpoint`.
In a fight Esc does nothing: Mercy > Flee makes the soul grow legs and run, and dying (GAME OVER)
returns to the last save (`Save.checkpoint`, the start of the first room until she saves at a save point).

## Menu
Play, Customs, Options (Credits) and Exit. The title logo is `assets/Soulstale.svg`
(a plain text title is shown until that file exists). Mods go in `mods/` (Customs is TBA for now).

## Structure
- `src/menu.js` - title menu
- `src/enemies/flowey.js` - enemy data (HP, dialogue, ACTs) and attack patterns
- `src/battle.js` - battle state machine and rendering
- `src/soul.js`, `src/pellet.js` - player soul and bullets
- `src/shop.js`, `src/items.js`, `src/save.js` - Sans' stand, item data, save file
- `electron/` - desktop wrapper (main process and preload)
- `assets/` - sprites copied from the sprite archive

Font: DTM-Mono (`assets/fonts/DTM-Mono.otf`).

# Post-scriptum (by Knyaz')

HERE WILL BE UT ADAPT SOON, STAY TUNED!
