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
    hurt: { files: ['hurt'], volume: 0.7 },
    enemyHurt: { files: ['enemy_hurt'], volume: 0.7 },
    heal: { files: ['heal'], volume: 0.7 },
    heartBreak: { files: ['heart_break'], volume: 0.8 },
    shatter: { files: ['shatter'], volume: 0.8 },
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
    const template = variants[Math.floor(Math.random() * variants.length)];
    const instance = template.cloneNode();
    instance.volume = SOUNDS[name].volume;
    instance.play().catch(() => { /* autoplay blocked until the first key press */ });
  }

  SS.Audio = {
    // Kept so input.js can call it on the first key press.
    unlock() {},

    move: () => play('move'),
    select: () => play('select'),
    textBlip: () => play('text'),
    // Flowey's normal voice, or the creepy one while he wears a sinister face.
    floweyBlip: (mood) => play(CREEPY_MOODS.includes(mood) ? 'floweyTalkCreepy' : 'floweyTalk'),
    floweyLaugh: () => play('floweyLaugh'),
    slash: () => play('slash'),
    hit: () => play('hurt'),
    enemyHurt: () => play('enemyHurt'),
    heal: () => play('heal'),
    heartBreak: () => play('heartBreak'),
    shatter: () => play('shatter'),
  };
})(window.SS = window.SS || {});
