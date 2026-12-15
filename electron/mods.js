const fs = require('fs');
const path = require('path');

// Mods live in a `mods/` folder in the app's user data folder (outside the app itself, so it is
// writable and survives updates). One mod = one folder:
//
//   mods/<folder>/mod.json   the manifest (see MODDING.md)
//   mods/<folder>/src/       scripts, run in the order listed in the manifest
//   mods/<folder>/assets/    images (.png), sound effects (assets/sfx) and music (assets/music)

const MANIFEST = 'mod.json';
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const ALLOWED_EXTENSIONS = new Set(['.js', '.png', '.wav', '.ogg', '.mp3', '.webm']);
const MAX_FILE_BYTES = 50 * 1024 * 1024;

function createMods(rootDir) {
  const isInside = (parent, child) => {
    const relative = path.relative(parent, child);
    return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  };

  // Every allowed file under src/ and assets/, as forward-slash paths relative to the mod.
  function listFiles(modDir) {
    const found = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && ALLOWED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
          found.push(path.relative(modDir, full).split(path.sep).join('/'));
        }
      }
    };
    for (const top of ['src', 'assets']) {
      const dir = path.join(modDir, top);
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) walk(dir);
    }
    return found;
  }

  // Checks a parsed manifest; returns the problem as text, or null when it is fine.
  function validate(manifest, files) {
    if (typeof manifest !== 'object' || manifest === null) return 'mod.json is not an object';
    if (!ID_PATTERN.test(String(manifest.id))) return 'id must be 1-32 characters: a-z, 0-9, _ or -';
    for (const key of ['name', 'author', 'version']) {
      if (typeof manifest[key] !== 'string' || manifest[key] === '') return `missing "${key}"`;
    }
    if (!Array.isArray(manifest.scripts) || manifest.scripts.length === 0) return 'missing "scripts"';
    for (const script of manifest.scripts) {
      if (!files.includes(script) || !script.startsWith('src/')) return `script not found in src/: ${script}`;
    }
    if (!Array.isArray(manifest.encounters) || manifest.encounters.length === 0) return 'missing "encounters"';
    for (const encounter of manifest.encounters) {
      if (!encounter || !ID_PATTERN.test(String(encounter.id)) || typeof encounter.label !== 'string') {
        return 'each encounter needs an "id" and a "label"';
      }
    }
    return null;
  }

  return {
    rootDir,

    // -> [{ folder, manifest, files, error }]; a broken mod is listed with its `error` so the
    // game can say what is wrong instead of silently hiding it.
    list() {
      fs.mkdirSync(rootDir, { recursive: true });
      const mods = [];
      for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        const modDir = path.join(rootDir, entry.name);
        const result = { folder: entry.name, manifest: null, files: [], error: null };
        try {
          result.files = listFiles(modDir);
          result.manifest = JSON.parse(fs.readFileSync(path.join(modDir, MANIFEST), 'utf8'));
          result.error = validate(result.manifest, result.files);
        } catch (e) {
          result.error = e.code === 'ENOENT' ? `no ${MANIFEST}` : `could not read ${MANIFEST}`;
        }
        mods.push(result);
      }
      return mods;
    },

    // Bytes of one file of a mod. Only listed folders, allowed extensions and paths that stay
    // inside the mod are served.
    read(folder, relativePath) {
      if (typeof folder !== 'string' || typeof relativePath !== 'string') throw new Error('bad request');
      const modDir = path.resolve(rootDir, folder);
      if (!isInside(rootDir, modDir)) throw new Error('bad mod folder');
      const file = path.resolve(modDir, relativePath);
      if (!isInside(modDir, file)) throw new Error('path leaves the mod folder');
      if (!ALLOWED_EXTENSIONS.has(path.extname(file).toLowerCase())) throw new Error('file type not allowed');
      const top = path.relative(modDir, file).split(path.sep)[0];
      if (top !== 'src' && top !== 'assets') throw new Error('only src/ and assets/ can be read');
      if (fs.statSync(file).size > MAX_FILE_BYTES) throw new Error('file too large');
      return fs.readFileSync(file);
    },
  };
}

module.exports = { createMods, MANIFEST };
