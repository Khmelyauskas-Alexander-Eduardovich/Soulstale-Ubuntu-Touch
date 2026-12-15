(function (SS) {
  'use strict';

  // The rooms of the overworld. Coordinates are in room pixels (the screen is 320x240 of them,
  // drawn at 2x). Things are anchored at their feet (bottom center).
  //
  //   walkable: rectangles [x1, y1, x2, y2] where Frisk's feet may be
  //   spawn:    where Frisk starts
  //   things:   signs, people and pickups:
  //     sign / npc / save  { id, sprite, talkSprite?, x, y, body: [w, h], text: [pages or { text, face }],
  //                   (text, and a choice's lines, may be functions returning the lines)
  //                   choices?: [{ label, lines?, fight?: encounter id, action?: 'shop', save?: true }],
  //                   afterWin?: lines said when she comes back from winning that fight }
  //   music:    track played while Frisk is in the room
  //     gold        { id, x, y, amount }   (found once: the save remembers it)
  // A hand-edited save: Sans and Flowey only say "..." (see Save.tampered). Fights and the shop
  // have their own punishments.
  const caught = () => SS.Save.tampered;
  const silent = (face, voice) => [{ text: '...', face, voice }];

  SS.Rooms = {
    cliff: {
      id: 'cliff',
      background: 'ow/cliff',
      music: 'reunited',
      size: { w: 320, h: 240 },
      // Walking into one of these rectangles (feet position) goes to another room.
      exits: [{ rect: [306, 120, 320, 146], to: 'trail', x: 14, y: 162, facing: 'right' }],
      walkable: [
        [44, 120, 320, 146], // the ledge along the top
        [44, 146, 156, 238], // the path down on the left
      ],
      spawn: { x: 74, y: 214, facing: 'up' },
      things: [
        {
          id: 'cliff-sign',
          kind: 'sign',
          sprite: 'ow/sign',
          x: 112,
          y: 178,
          body: [16, 8],
          text: [
            '* A sign.',
            '* "WARNING: STEEP DROP.\nDO NOT PUSH ANYONE.\n- the management"',
            '* Someone scribbled under it:\n"i would never. - s"',
          ],
        },
        {
          id: 'cliff-flowey',
          kind: 'npc',
          sprite: 'ow/flowey_0',
          talkSprite: 'ow/flowey_1', // mouth open, only while he is talking
          x: 238,
          y: 136,
          body: [14, 8],
          text: () => (caught() ? silent('pissed') : [
            { text: 'What a beautiful day, huh?', face: 'nice' },
            { text: "I'm glad everything worked out.", face: 'nice' },
          ]),
          afterWin: [{ text: 'Oh... you won.', face: 'plain' }], // said when she comes back from beating him
          choices: [
            { label: 'Say goodbye', lines: () => (caught() ? silent('pissed') : [{ text: 'Alright then... goodbye.', face: 'nice' }]) },
            {
              label: 'Battle',
              lines: [{ text: 'So you want to "fight"? Okay, but know that you asked for it.', face: 'wink' }],
              fight: 'flowey',
            },
          ],
        },
        { id: 'cliff-gold', kind: 'gold', x: 62, y: 134, amount: 10 },
      ],
    },

    // The path after the cliff: grass, hedges and lamp posts under a city skyline, with Sans'
    // stand and a save point. Built from the Surface tileset (20x20 tiles, see `tiles`).
    trail: {
      id: 'trail',
      music: 'reunited',
      size: { w: 560, h: 240 },
      tiles: {
        image: 'ow/tileset',
        size: 20,
        // letter -> [column, row] in the tileset
        legend: {
          S: [2, 0], // sky
          h: [5, 7], j: [6, 7], H: [5, 8], K: [6, 8], B: [5, 9], C: [6, 9], // the hedge wall
          g: [5, 5], t: [6, 4], // grass, grass with a tuft
          p: [2, 1], q: [1, 1], // sand path, speckled sand
        },
        map: [
          'SSSSSSSSSSSSSSSSSSSSSSSSSSSS',
          'SSSSSSSSSSSSSSSSSSSSSSSSSSSS',
          'SSSSSSSSSSSSSSSSSSSSSSSSSSSS',
          'hjhjhjhjhjhjhjhjhjhjhjhjhjhj',
          'HKHKHKHKHKHKHKHKHKHKHKHKHKHK',
          'BCBCBCBCBCBCBCBCBCBCBCBCBCBC',
          'ggtgggggtggggtgggggtggggtggg',
          'pqpppqppppqppqpppqpppppqpppp',
          'ppppqpppqppppppqpppqppppqppp',
          'pqpppppqpppqpppppqppppqppppq',
          'gggtggggtgggggtggggtggggtggg',
          'gtgggggggtggggggggtgggggggtg',
        ],
      },
      decor: [
        { image: 'ow/clouds', x: 0, y: -20 },
        { image: 'ow/clouds', x: 380, y: -20 },
        { image: 'ow/skyline', x: 0, y: 15 },
        { image: 'ow/skyline', x: 380, y: 15 },
      ],
      walkable: [[0, 118, 560, 236]],
      exits: [{ rect: [0, 118, 6, 236], to: 'cliff', x: 300, y: 136, facing: 'left' }],
      spawn: { x: 14, y: 162, facing: 'right' },
      things: [
        {
          id: 'trail-sign',
          kind: 'sign',
          sprite: 'ow/sign',
          x: 64,
          y: 214,
          body: [16, 8],
          text: [
            '* "THE VIEW  ->"',
            '* Underneath, in a lazy scrawl:\n"back in 5 min. - s"',
          ],
        },
        { id: 'trail-lamp-1', kind: 'prop', sprite: 'ow/lamp', x: 110, y: 136, body: [8, 5] },
        // Sans stands behind the counter of his stand: he is drawn first, the stand covers his legs.
        { id: 'trail-sans', kind: 'prop', sprite: 'ow/sans_d_0', x: 230, y: 186 },
        {
          id: 'trail-stand',
          kind: 'npc',
          sprite: 'ow/stand',
          x: 230,
          y: 190,
          body: [52, 30],
          // Sans greets you (a different line each time), then Shop / Battle / Say goodbye.
          text: () => {
            if (caught()) return silent('sans_blink', 'sans');
            const pool = SS.Save.sansDone ? SS.Items.helloAfter : SS.Items.hellos;
            return pool[Math.floor(Math.random() * pool.length)];
          },
          choices: [
            { label: 'Shop', action: 'shop' },
            { label: 'Battle', lines: SS.Items.battleIntro, fight: 'sans' },
            { label: 'Say goodbye', lines: () => (caught() ? silent('sans_blink', 'sans') : SS.Items.goodbyeWalk) },
          ],
        },
        { id: 'trail-lamp-2', kind: 'prop', sprite: 'ow/lamp', x: 310, y: 136, body: [8, 5] },
        {
          id: 'trail-save',
          kind: 'save',
          sprite: ['ow/savepoint_0', 'ow/savepoint_1'],
          frameTime: 0.5,
          x: 392,
          y: 174,
          body: [14, 8],
          text: [
            { text: 'The sun is warm and everyone is free.' },
            { text: 'You are filled with DETERMINATION.' },
          ],
          choices: [
            { label: 'Save', save: true, lines: [{ text: 'File saved.' }] },
            { label: 'Return' },
          ],
        },
        { id: 'trail-lamp-3', kind: 'prop', sprite: 'ow/lamp', x: 470, y: 136, body: [8, 5] },
        { id: 'trail-gold', kind: 'gold', x: 520, y: 226, amount: 15 },
        {
          id: 'trail-end',
          kind: 'sign',
          sprite: 'ow/sign',
          x: 536,
          y: 168,
          body: [16, 8],
          text: [
            '* A sign hangs from a rope\nacross the path.',
            '* "THE VIEW IS CLOSED.\ncome back later. - s"',
          ],
        },
      ],
    },
  };
})(window.SS = window.SS || {});
