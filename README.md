# Soulstale - Battle Simulator

First prototype: Flowey fight with friendliness pellets.

## Run
Open `index.html` in a browser, or serve the folder:

    python3 -m http.server 8000

## Controls
- Arrows / WASD: move
- Z / Enter: confirm
- X / Shift: cancel / skip text
- Esc: leave the battle and go back to the menu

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

# Post-scriptum (by Knyaz')

HERE WILL BE UT ADAPT SOON, STAY TUNED!
