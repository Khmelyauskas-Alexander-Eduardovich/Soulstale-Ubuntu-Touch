(function (SS) {
  'use strict';

  // Sound effects from the Undertale sound archive (assets/sfx/*.wav).
  const SOUNDS = {
    move: { files: ['move'], volume: 0.5 },
    select: { files: ['select'], volume: 0.6 },
    text: { files: ['text'], volume: 0.5 },
    floweyTalk: { files: ['flowey_talk_1'], volume: 0.6 },
    floweyTalkCreepy: { files: ['flowey_talk_2'], volume: 0.6 },
    floweyLaugh: { files: ['flowey_laugh'], volume: 0.8 },
    slash: { files: ['slash'], volume: 0.7 },
    sansTalk: { files: ['sans_talk'], volume: 0.5 },
    impact: { files: ['impact'], volume: 0.7 },
    blasterCharge: { files: ['blaster_charge'], volume: 0.6 },
    blasterFire: { files: ['blaster_fire'], volume: 0.7 },
    boneWarn: { files: ['bone_warn'], volume: 0.5 },
    hurt: { files: ['hurt'], volume: 0.7 },
    enemyHurt: { files: ['enemy_hurt'], volume: 0.7 },
    heal: { files: ['heal'], volume: 0.7 },
    heartBreak: { files: ['heart_break'], volume: 0.8 },
    shatter: { files: ['shatter'], volume: 0.8 },
    trombone: { files: ['trombone'], volume: 0.8 },
    battleFall: { files: ['battle_fall'], volume: 0.7 },
    battleBlink: { files: ['battle_blink'], volume: 0.7 },
    escaped: { files: ['escaped'], volume: 0.7 },
    save: { files: ['save'], volume: 0.7 },
  };

  const CREEPY_MOODS = ['evil', 'grin'];

  // Preloaded <audio> templates. Playing a clone lets the same sound overlap itself,
  // and works even when the page is opened straight from disk (file://).
  const templates = {};
  for (const [name, sound] of Object.entries(SOUNDS)) {
    templates[name] = sound.files.map((file) => {
      const audio = new Audio(`assets/sfx/${file}.wav`);
      audio.preload = 'auto';
      return audio;
    });
  }

  function play(name) {
    const variants = templates[name];
    if (!variants) return;
    const template = variants[Math.floor(Math.random() * variants.length)];
    const instance = template.cloneNode();
    instance.volume = SOUNDS[name].volume;
    instance.play().catch(() => { /* autoplay blocked until the first key press */ });
  }

  // Background music: one looping track at a time (assets/music/<name>.webm).
  let musicTrack = null;
  let musicName = null;
  const customMusic = {}; // name -> url, added by mods

  function startTrack() {
    if (musicTrack) musicTrack.play().catch(() => { /* blocked until the first key press */ });
  }

  SS.Audio = {
    // Called by input.js on every key press: starts music the browser blocked until now.
    unlock() {
      if (musicTrack && musicTrack.paused) startTrack();
    },

    // Starts a track unless it is already the one playing (rooms share their music).
    ensureMusic(name, volume = 0.5) {
      if (musicTrack && musicName === name) return;
      this.playMusic(name, volume);
    },

    playMusic(name, volume = 0.5) {
      this.stopMusic();
      musicName = name;
      musicTrack = new Audio(customMusic[name] || `assets/music/${name}.webm`);
      musicTrack.loop = true;
      musicTrack.volume = volume;
      startTrack();
    },

    stopMusic() {
      if (!musicTrack) return;
      musicTrack.pause();
      musicTrack = null;
      musicName = null;
    },

    // Sound effects and music from mods: `name` is whatever the mod uses to play them later.
    registerSound(name, url, volume = 0.7) {
      const audio = new Audio(url);
      audio.preload = 'auto';
      templates[name] = [audio];
      SOUNDS[name] = { files: [name], volume };
    },

    registerMusic(name, url) {
      customMusic[name] = url;
    },

    // Plays any registered sound effect by name.
    play: (name) => play(name),

    move: () => play('move'),
    select: () => play('select'),
    textBlip: () => play('text'),
    // Flowey's normal voice, or the creepy one while he wears a sinister face.
    floweyBlip: (mood) => play(CREEPY_MOODS.includes(mood) ? 'floweyTalkCreepy' : 'floweyTalk'),
    floweyLaugh: () => play('floweyLaugh'),
    slash: () => play('slash'),
    sansBlip: () => play('sansTalk'),
    impact: () => play('impact'),
    blasterCharge: () => play('blasterCharge'),
    blasterFire: () => play('blasterFire'),
    boneWarn: () => play('boneWarn'),
    hit: () => play('hurt'),
    enemyHurt: () => play('enemyHurt'),
    heal: () => play('heal'),
    heartBreak: () => play('heartBreak'),
    shatter: () => play('shatter'),
    trombone: () => play('trombone'),
    battleFall: () => play('battleFall'),
    battleBlink: () => play('battleBlink'),
    escaped: () => play('escaped'),
    save: () => play('save'),
  };
})(window.SS = window.SS || {});
