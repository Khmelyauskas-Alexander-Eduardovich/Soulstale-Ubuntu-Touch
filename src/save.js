(function (SS) {
  'use strict';

  const STORAGE_KEY = 'soulstale.save';
  const MAX_ITEMS = 8;

  // Gold is kept in tenths of a gold piece, so prices like 18.9 G or 0.1 G never need floats.
  // Version 1 saves (v0.1.0) had no signature and are accepted once.
  const DEFAULTS = () => ({ version: 2, gold: 0, inventory: [], sansDone: false, tampered: false, found: [], introSeen: false, checkpoint: null });

  // The save is signed so the game notices hand edits. The Electron app does it in the main
  // process (electron/savefile.js: HMAC in a hidden file next to save.json). A plain browser uses
  // this small stand-in with localStorage.
  const SIGNATURE_KEY = 'soulstale.save.sig';
  const BROWSER_SECRET = 'soulstale-browser';

  // cyrb53: a small, fast string hash.
  function hash(text) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 2654435761);
      h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  const browserStore = {
    load() {
      const text = window.localStorage.getItem(STORAGE_KEY);
      if (text === null) return { text: null, status: 'new' };
      const sig = window.localStorage.getItem(SIGNATURE_KEY);
      if (sig === null) {
        let version = 0;
        try { version = JSON.parse(text).version; } catch (e) { /* unreadable */ }
        return { text, status: version === 1 ? 'legacy' : 'tampered' };
      }
      return { text, status: sig === hash(BROWSER_SECRET + text) ? 'ok' : 'tampered' };
    },
    save(text) {
      window.localStorage.setItem(STORAGE_KEY, text);
      window.localStorage.setItem(SIGNATURE_KEY, hash(BROWSER_SECRET + text));
    },
  };

  const native = window.soulstaleNative || null;
  const store = native || browserStore;

  // Reads the save and says how it was found: 'new', 'ok', 'legacy' or 'tampered'.
  function read() {
    let result;
    try {
      result = store.load();
    } catch (e) {
      return { data: DEFAULTS(), status: 'new' };
    }

    let data = DEFAULTS();
    try {
      data = { ...data, ...JSON.parse(result.text) };
    } catch (e) {
      if (result.text) result.status = 'tampered'; // not even valid JSON
    }
    data.gold = Math.max(0, Math.round(Number(data.gold) || 0));
    data.inventory = Array.isArray(data.inventory) ? data.inventory.filter((id) => SS.Items.byId(id)) : [];
    data.found = Array.isArray(data.found) ? data.found.filter((id) => typeof id === 'string') : [];
    data.introSeen = data.introSeen === true;
    const spot = data.checkpoint;
    const validSpot = spot && typeof spot.room === 'string' && Number.isFinite(spot.x) && Number.isFinite(spot.y);
    data.checkpoint = validSpot ? { room: spot.room, x: spot.x, y: spot.y, facing: String(spot.facing || 'down') } : null;
    data.version = 2;
    // Once caught, always caught: the mark is saved (and signed) like everything else.
    if (result.status === 'tampered') data.tampered = true;
    return { data, status: result.status };
  }

  SS.Save = {
    MAX_ITEMS,
    data: null,

    persist() {
      const text = JSON.stringify(this.data);
      try {
        store.save(text);
      } catch (e) { /* saving is best effort */ }
    },

    // ---- gold (tenths)
    get gold() { return this.data.gold; },

    addGold(tenths) {
      this.data.gold += tenths;
      this.persist();
    },

    spendGold(tenths) {
      if (tenths > this.data.gold) return false;
      this.data.gold -= tenths;
      this.persist();
      return true;
    },

    // ---- inventory (item ids)
    get inventory() { return this.data.inventory; },

    get inventoryFull() { return this.data.inventory.length >= MAX_ITEMS; },

    addItem(id) {
      if (this.inventoryFull) return false;
      this.data.inventory.push(id);
      this.persist();
      return true;
    },

    removeItemAt(index) {
      this.data.inventory.splice(index, 1);
      this.persist();
    },

    // ---- things picked up in the overworld (by id), so they stay gone
    hasFound(id) { return this.data.found.includes(id); },

    markFound(id) {
      if (!this.hasFound(id)) this.data.found.push(id);
      this.persist();
    },

    // ---- story flags
    get sansDone() { return this.data.sansDone; },

    // True when the save file was edited by hand: Sans closes his shop.
    get tampered() { return this.data.tampered; },

    // Where the player comes back after a GAME OVER: the last place she saved ({ room, x, y, facing }),
    // or null when she never did (the game then uses the start of the first room).
    get checkpoint() { return this.data.checkpoint; },

    setCheckpoint(spot) {
      this.data.checkpoint = { room: spot.room, x: spot.x, y: spot.y, facing: spot.facing };
      this.persist();
    },

    // The Chara intro plays only the first time the game is opened.
    get introSeen() { return this.data.introSeen; },

    markIntroSeen() {
      this.data.introSeen = true;
      this.persist();
    },

    finishSans() {
      this.data.sansDone = true;
      this.persist();
    },

    reset() {
      this.data = DEFAULTS();
      this.persist();
    },
  };

  // Load the save now; sign it again if it came from an old version or was caught being edited.
  {
    const { data, status } = read();
    SS.Save.data = data;
    if (status === 'legacy' || status === 'tampered') SS.Save.persist();
  }

  // "18.9", "100": a gold amount for the screen.
  SS.formatGold = (tenths) => (tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1));
})(window.SS = window.SS || {});
