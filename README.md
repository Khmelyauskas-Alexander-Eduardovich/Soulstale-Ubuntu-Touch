# Soulstale - Battle Simulator

Undertale AU battle simulator. Fights: Flowey (friendliness pellets) and Sans (bones, Gaster Blasters, blue soul, KR).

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

## Menu
Play (Officials, Customs), Options (Credits) and Exit. The title logo is `assets/Soulstale.svg`
(a plain text title is shown until that file exists). Mods go in `mods/` (Customs is TBA for now).

## Structure
- `src/menu.js` - title menu
- `src/enemies/flowey.js` - enemy data (HP, dialogue, ACTs) and attack patterns
- `src/battle.js` - battle state machine and rendering
- `src/soul.js`, `src/pellet.js` - player soul and bullets
- `assets/` - sprites copied from the sprite archive

Font: DTM-Mono (`assets/fonts/DTM-Mono.otf`).
