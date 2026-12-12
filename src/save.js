(function (SS) {
  'use strict';

  const STORAGE_KEY = 'soulstale.save';
  const MAX_ITEMS = 8;

  // Gold is kept in tenths of a gold piece, so prices like 18.9 G or 0.1 G never need floats.
  const DEFAULTS = () => ({ version: 1, gold: 0, inventory: [], sansDone: false });

  // The Electron app (electron/preload.js) saves to a file in the user's data folder; a plain
  // browser falls back to localStorage.
  const native = window.soulstaleNative || null;

  function read() {
    try {
      const raw = native ? native.load() : window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULTS();
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const data = { ...DEFAULTS(), ...parsed };
      data.gold = Math.max(0, Math.round(Number(data.gold) || 0));
      data.inventory = Array.isArray(data.inventory) ? data.inventory.filter((id) => SS.Items.byId(id)) : [];
      return data;
    } catch (e) {
      return DEFAULTS();
    }
  }

  SS.Save = {
    MAX_ITEMS,
    data: read(),

    persist() {
      const text = JSON.stringify(this.data);
      try {
        if (native) native.save(text);
        else window.localStorage.setItem(STORAGE_KEY, text);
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

    // ---- story flags
    get sansDone() { return this.data.sansDone; },

    finishSans() {
      this.data.sansDone = true;
      this.persist();
    },

    reset() {
      this.data = DEFAULTS();
      this.persist();
    },
  };

  // "18.9", "100": a gold amount for the screen.
  SS.formatGold = (tenths) => (tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1));
})(window.SS = window.SS || {});
