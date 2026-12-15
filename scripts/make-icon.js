// Turns assets/Soulstale-mini.svg into build/icon.png (512x512).
// electron-builder converts that PNG to .ico (Windows) and .icns (macOS) by itself.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const source = path.join(__dirname, '..', 'assets', 'Soulstale-mini.svg');
const target = path.join(__dirname, '..', 'build', 'icon.png');

if (!fs.existsSync(source)) {
  console.error(`Missing ${source}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(target), { recursive: true });
sharp(source, { density: 384 })
  .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(target)
  .then(() => console.log(`Wrote ${target}`))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
