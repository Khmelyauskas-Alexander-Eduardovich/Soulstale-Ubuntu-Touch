const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Where the proof that the game wrote the save lives. It sits next to the save, hidden.
const SAVE_NAME = 'save.json';
const SIGNATURE_NAME = '.something_you_cannot_understand.json';

// The save file and its signature, in `dir`. The signature is an HMAC of the exact save text, so
// any edit (even adding a space) no longer matches. The key is inside the app, so this stops
// casual editing, not someone who reads the source code.
function createSaveFile(dir, secret) {
  const savePath = path.join(dir, SAVE_NAME);
  const sigPath = path.join(dir, SIGNATURE_NAME);

  const sign = (text) => crypto.createHmac('sha256', secret).update(text).digest('hex');

  function readIfExists(file) {
    try {
      return fs.readFileSync(file, 'utf8');
    } catch (e) {
      return null;
    }
  }

  // Write to a temp file first so a crash cannot leave a half-written file.
  function writeAtomic(file, text) {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, file);
  }

  function readSignature() {
    try {
      return JSON.parse(readIfExists(sigPath)).sig || null;
    } catch (e) {
      return null;
    }
  }

  return {
    // -> { text, status }: status is 'new' (no save yet), 'ok', 'legacy' (a v0.1.0 save that had
    // no signature yet) or 'tampered'.
    load() {
      const text = readIfExists(savePath);
      if (text === null) return { text: null, status: 'new' }; // deleting the save is just a fresh start

      const sig = readSignature();
      if (sig === null) {
        let version = 0;
        try { version = JSON.parse(text).version; } catch (e) { /* unreadable */ }
        return { text, status: version === 1 ? 'legacy' : 'tampered' };
      }

      const expected = Buffer.from(sign(text));
      const given = Buffer.from(String(sig));
      const same = expected.length === given.length && crypto.timingSafeEqual(expected, given);
      return { text, status: same ? 'ok' : 'tampered' };
    },

    write(text) {
      fs.mkdirSync(dir, { recursive: true });
      writeAtomic(savePath, text);
      writeAtomic(sigPath, JSON.stringify({ sig: sign(text) }));
    },
  };
}

module.exports = { createSaveFile, SAVE_NAME, SIGNATURE_NAME };
