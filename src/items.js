(function (SS) {
  'use strict';

  // Things Sans sells. Prices are in tenths of a gold piece (see save.js).
  //   hover:  what he says while you look at it
  //   bought: what he says when you buy it
  // A line is { mood, text }, where `text` is one page or a list of pages.
  const line = (mood, ...pages) => ({ mood, text: pages });

  const LIST = [
    {
      id: 'ketchup',
      name: 'Ketchup',
      price: 1000,
      heal: 45,
      hover: line('wink', "it's ketchup.\nbest thing\nsince sliced\nbone.", "it's the only\nthing i'll\nrelish."),
      bought: line('grin', 'enjoy it.\ni put it on\neverything.', "even my\nbad jokes.\nthey need\nsome spice."),
    },
    {
      id: 'snow',
      name: 'Snow',
      price: 9990,
      heal: 1,
      hover: line('grin', "it's snow.\n999 G.\nit's no\njoke.", "...well.\nit's a snow\njoke."),
      bought: line('wink', 'thanks.\nit really\nmelts in\nyour hand.', 'snow way\nyou bought\nthat.'),
    },
    {
      id: 'apple',
      name: 'Apple',
      price: 180,
      heal: 23,
      hover: line('normal', "an apple.\nkeeps the\ndoctor\naway.", "i'd tell you\nan apple joke,\nbut it's\ntoo corny.\n...wrong\nfood."),
      bought: line('wink', 'enjoy.\nit really is\nthe core of\nmy business.'),
    },
    {
      id: 'banana',
      name: 'Banana',
      price: 189,
      heal: 24,
      hover: line('normal', 'a banana.\nfresh.\nmostly.', "i'd tell you\na joke, but\nyou'd just\nsplit."),
      bought: line('grin', 'good choice.\nyou must be\ngoing\nbananas.'),
    },
    {
      id: 'trumpet',
      name: 'Do not buy this btw',
      price: 1,
      heal: 0,
      // Nothing to eat: it only plays Sans' trombone.
      joke: true,
      hover: line('serious', "...yeah.\ndon't buy\nthat one.", "it's called\n'do not buy\nthis'.\nthere's a\nclue in\nthere."),
      bought: line('serious', '...', 'you really\nbought that?', "i literally\nwrote 'do\nnot buy'.\nwhat a\nbone-head.", "...kidding.\nit's on\nme. heh."),
    },
    {
      id: 'candy',
      name: 'Monster Candy',
      price: 150,
      heal: 20,
      hover: line('normal', 'monster\ncandy.\nsweet.', "i've got a\nsweet tooth.\nwell.\nall of\nthem."),
      bought: line('wink', 'enjoy.\nit may not\nbe the best,\nbut it is a\nreal treat.'),
    },
  ];

  const tooPoor = [
    line('normal', "hey, you're\na little\nshort on\ncash.", 'come back\nwith some\nbones...\nbucks, i\nmean.'),
    line('wink', "that's a\nlot of G.\nyou've got\nless G.\nmath, huh?"),
    line('serious', "sorry, kid.\ni don't\ndo credit.", "i don't\nhave the\nbones for\nthat."),
  ];

  const inventoryFull = [
    line('normal', "your pockets\nare full.\nyou're\nheavier\nthan my\nribcage."),
    line('wink', "can't carry\nanymore.\nyou're a real\npack rat.\n...bone."),
  ];

  const greeting = line('normal', "welcome to my\nstand.", 'i sell food.\nand bad\npuns. free\nof charge.');

  // Said every time you enter after Sans left you behind.
  const afterSans = line('closed', "you look like\nsomeone who's\nseen a\nbeautiful\nview.", "heh.\ntold you to\nenjoy it.");

  // Said when the save file was edited by hand. Then he shuts the stand, with nothing more to say.
  // `moods` sets his face page by page ("empty" is the face with no pupils).
  const tampered = {
    mood: 'closed',
    moods: ['closed', 'closed', 'empty'],
    text: ['...', "your save doesn't\nlook right to\nme...", 'dirty hacker.'],
  };

  // What he says when you walk up to his stand in the overworld, before the choices
  // (Shop / Battle / Say goodbye). Lines for the dialogue box: { text, face, voice }.
  const say = (face, text) => ({ text, face, voice: 'sans' });
  const hellos = [
    [say('sans', 'heya, kid.'), say('sans_chuckle', "nice day, huh?\nperfect for doing nothing.")],
    [say('sans_wink', "sup. got a minute?"), say('sans', "i've got a stand,\nand a lot of free time.")],
    [say('sans', 'hey.'), say('sans_chuckle', "you look like someone\nwho could use a snack.")],
    [say('sans_blink', '...oh. hi.'), say('sans', "sorry. resting my eyes.\nbone tired, you know?")],
  ];
  // After the fight he left you behind in, he remembers.
  const helloAfter = [
    [say('sans_chuckle', 'heya.'), say('sans', "no hard feelings about\nthe trapped thing, right?")],
  ];
  const battleIntro = [
    say('sans', 'oh? you wanna fight?'),
    say('sans_noeyes', "alright.\nbut you're gonna have\na bad time."),
  ];
  const goodbyeWalk = [say('sans_wink', 'see ya, kid.\ni will be right here.')];

  const goodbye = line('wink', 'see ya.\ni will be\nright here.\nlazy as\nalways.');

  SS.Items = {
    list: LIST,
    tooPoor,
    inventoryFull,
    greeting,
    afterSans,
    tampered,
    goodbye,
    hellos,
    helloAfter,
    battleIntro,
    goodbyeWalk,
    byId: (id) => LIST.find((item) => item.id === id) || null,
  };
})(window.SS = window.SS || {});
