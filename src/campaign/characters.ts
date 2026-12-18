/**
 * The campaign cast — one or more named opponents per variant.
 *
 * PORTRAITS: `portrait` is null until PNG art exists. To wire art in, drop a
 * transparent-background PNG (512x512 recommended, consistent style across
 * the cast) into assets/characters/ and set e.g.
 *     portrait: require('../../assets/characters/greg.png'),
 * Everything that renders a character falls back to `emoji` when portrait is
 * null, so art can land one character at a time.
 *
 * QUIPS & REACTIONS: short in-character lines shown as table-talk speech
 * bubbles on the character's strip. `quips` fire after unremarkable turns;
 * `reactions` fire situationally (their pickup, their burn, their power
 * cards, the human's pickup or burn). Keep them one-liners — bubbles clamp
 * to two lines.
 *
 * END LINES: spoken on the campaign results screen, one pool for when the
 * player beats this character and one for when the character wins. A
 * character who hosts more than one table (Justin, Greg) can give a table
 * its own pools in `tableEndLines`, keyed by preset id; `endLines` covers
 * every other table. At a shared table one host with lines, picked at
 * random, speaks.
 *
 * PLAY STYLE: `botStyle` sets how the character plays their cards (see
 * BotStyle in engine/types.ts). Leave it off for the default strategic bot.
 * Unlike portraits and quips it does NOT follow the name: setup hands it to
 * the bot only when seeding a campaign table, so a free-play bot renamed
 * "The Farmhand" gets the face and the lines but plays like any other bot.
 */
import { ImageSourcePropType } from 'react-native';
import { BotStyle, Rank, RuleConfig } from '../engine/types';

export type ReactionKind =
  | 'selfPickup'
  | 'selfBurn'
  | 'selfReset'
  | 'selfLowerThan'
  | 'selfTransparent'
  | 'humanPickup'
  | 'humanBurn'
  // The stick-up (bandits): spoken inside the stick-up panel, not as table
  // talk. `{card}` in a selfRob line is the card they took.
  | 'selfRob'
  | 'selfRobPassed';

export interface Character {
  id: string;
  /** Display name — used as the bot's player name in games. */
  name: string;
  /** Flavor subtitle, e.g. shown in dialogue or rosters. */
  title: string;
  emoji: string;
  portrait: ImageSourcePropType | null;
  /** How they play. Omitted = strategic. */
  botStyle?: BotStyle;
  /** The preset whose rules they play by at a seat-rules table (the
   *  Council): their own schism. */
  homeTable?: string;
  /** Generic table talk after their own unremarkable turns. */
  quips: string[];
  /** Situational lines. Empty pools fall back to generic quips, except
   *  humanBurn, which only fires for characters that have lines for it. */
  reactions: Partial<Record<ReactionKind, string[]>>;
  endLines?: EndLines;
  /** Per-table end lines, keyed by preset id. Win over `endLines`. */
  tableEndLines?: Record<string, EndLines>;
}

export interface EndLines {
  playerWon: string[];
  playerLost: string[];
}

export const CHARACTERS: Record<string, Character> = {
  jake: {
    id: 'jake',
    name: 'Jake the Elder',
    title: 'Keeper of the holy teachings',
    emoji: '🧙',
    portrait: require('../../assets/characters/jake.png'),
    quips: [
      'As it was spake, so it is played.',
      'The pile provides.',
      'Meets or beats. It was always meets or beats.',
      'Shed your low cards while the pile still allows it.',
      'Save your 10 for a pile worth burning.',
      'Never waste a 2 on a 3.',
      'Mind your face-up cards. The whole table can see them.',
      'I count your cards. You should be counting mine.',
      'Hmm. I would not have played that. Continue.',
      'In my day, we played by lantern light.',
      'Every Shithead thinks they are one card from winning.',
      'I have been the Shithead. It builds character.',
    ],
    reactions: {
      selfPickup: [
        'The pile is also a teacher.',
        'The pile humbles us all.',
        'Even the Elder must carry the pile.',
        'Well played. Do not let it go to your head.',
        'I meant to do that. It was a lesson.',
      ],
      selfBurn: [
        'The pile provides. The pile removes.',
        'As foretold.',
        'Burned, and I go again. Remember that.',
        'To ash. My turn again.',
      ],
      selfReset: [
        'A 2. The pile starts over. Play what you like.',
        'Two. Back to the beginning.',
        'The 2 wipes the slate clean.',
      ],
      selfLowerThan: [
        'A 7. Seven or lower, student.',
        'Stay low. Seven or under.',
        'The 7 keeps it low. Have you anything small?',
      ],
      selfTransparent: [
        'An 8. Look through it, and beat what lies beneath.',
        'You see the 8. The pile does not.',
        'The 8 is invisible. Play on what is under it.',
      ],
      humanPickup: [
        'Even I once carried the whole pile.',
        'Heavy, is it not? Carry it anyway.',
        'Pick it up. We have all been there.',
        'You will tell a better story for this.',
      ],
      humanBurn: [
        'Good. You are learning.',
        'Now play again. The burner always does.',
        "The student burns the master's pile. Good.",
      ],
    },
    endLines: {
      playerWon: [
        'Well played. Now go, and teach it exactly as I taught you. Word for word.',
        'The student has beaten the master. Go. Carry Shed to every table in the land.',
      ],
      playerLost: [
        'You are the Shithead. For now. Deal again.',
        'Every master was once a Shithead. Deal again.',
        'No one beats the Elder on their first night. Again.',
      ],
    },
  },
  farmhand: {
    id: 'farmhand',
    name: 'The Farmhand',
    title: 'Your first pupil',
    emoji: '🌾',
    portrait: null,
    botStyle: 'novice',
    quips: [
      'Wait — the 8 goes on ANYTHING?',
      'So the 10 burns the whole pile? The WHOLE pile?',
      'Back home we mostly play snap.',
      'Is it my turn? It feels like my turn.',
      'The noble says this game will never catch on.',
      'Do the cows count as players? Asking for later.',
      'Sevens mean small ones next. Sevens mean small ones next...',
      'Which one was the burny one again?',
      'I sorted my hand by how much I like them.',
      "Don't tell the noble, but I think I'm getting good.",
    ],
    reactions: {
      selfPickup: [
        'The pile is... also mine now?',
        'A lesson, like you said. A big heavy lesson.',
        "I'll treasure every one of them.",
      ],
      selfBurn: ['I did the fire one! Did you see?', 'Just like you taught me!'],
      humanPickup: [
        'Even the teacher carries the pile?',
        'Should... should I not have played that?',
      ],
    },
    endLines: {
      playerWon: [
        "You won, and I think I understood about half of why. That's twice what I understood yesterday!",
        "Wait till the cows hear about this. Teach me the burny one again tomorrow?",
      ],
      playerLost: [
        "I WON? Is that allowed? You're a very good teacher. Or I'm a natural. Probably both.",
        "Don't feel bad. I had the cows to practise on.",
      ],
    },
  },
  noble: {
    id: 'noble',
    name: 'The Noble',
    title: 'Second pupil — insists on going first',
    emoji: '⚜️',
    portrait: null,
    botStyle: 'novice',
    quips: [
      'I was assured peasant games were simple. Explain the 8 again.',
      'In MY house, the highest card goes first.',
      'The farmhand is NOT allowed to win.',
      'I shall learn this game, then commission a better one.',
      'Are the cards aware of who I am?',
    ],
    reactions: {
      selfPickup: [
        'I am CHOOSING to take these.',
        'Consider it a tax on the table.',
        'Outrageous. Whose rule was that?',
      ],
      selfBurn: ['Naturally. Nobility burns brightest.', 'I meant to do that. Obviously.'],
      humanPickup: ['Even teachers pay taxes.', 'How wonderfully common.'],
    },
    endLines: {
      playerWon: [
        "Beaten by the teacher. Acceptable. The farmhand did not win, which is what matters.",
        "I shall commission a portrait of this game. You may stand somewhere in the background.",
      ],
      playerLost: [
        "Victory suits me. I expected nothing less of a game played on my good table.",
        "A noble lesson for the teacher. You may keep the pile, as a gift.",
      ],
    },
  },
  barkeep: {
    id: 'barkeep',
    name: 'The Barkeep',
    title: 'Learning between pours',
    emoji: '🍺',
    portrait: null,
    botStyle: 'novice',
    quips: [
      'One hand on the cards, one on the taps.',
      'So a 2 starts us fresh? Like closing time.',
      "If this catches on, I'm charging table fees.",
      'Hold on — someone ordered. Where were we?',
      'The regulars will never believe this game.',
    ],
    reactions: {
      selfPickup: ['Put it on my tab.', "I've spilled worse."],
      selfBurn: ["That round's on the house!", 'Cleanest table in the county.'],
      humanPickup: ['Rough night, teacher?', "I'll pour you one after this."],
    },
    endLines: {
      playerWon: [
        "Good game. First round's on the house, second round you teach the regulars.",
        "Every table in here will be playing this by closing time. Mark my words.",
      ],
      playerLost: [
        "Beat the teacher on my first night! Drinks for everyone. Not you.",
        "Don't take it hard. Nobody wins against the house.",
      ],
    },
  },
  acolyte: {
    id: 'acolyte',
    name: 'The Acolyte',
    title: "Justin's newest follower",
    emoji: '🕯️',
    portrait: null,
    // Copies Justin: always the smallest card.
    botStyle: 'coward',
    quips: [
      'Brother Justin says the 8 must kneel.',
      'I used to play the soft way. I am ashamed.',
      'Every card under the law. Every card.',
    ],
    reactions: {
      selfPickup: ['A test of faith.', 'I deserved that.'],
      selfBurn: ['For the new law!'],
      humanPickup: ['The law is the law.', 'Repent, and pick up.'],
    },
    endLines: {
      playerWon: [
        "Brother Justin will know what to do. He always knows.",
        "Maybe the soft way wasn't... no. No. I won't think it.",
      ],
      playerLost: [
        "The law provides. I will light a candle for your soft rules.",
        "You see? Without 8s, there is nowhere to hide.",
      ],
    },
  },
  zealot: {
    id: 'zealot',
    name: 'The Zealot',
    title: "Justin's most devoted follower",
    emoji: '🔥',
    portrait: null,
    // All fire: the biggest card going.
    botStyle: 'reckless',
    quips: [
      'Soft rules make soft players.',
      'Every 8 we found, we burned.',
      'Justin wrote it. I believe it.',
    ],
    reactions: {
      selfPickup: ['The law tests the faithful.', 'Hmph.'],
      selfBurn: ['Burn the heresy!', 'Cleansed.'],
      humanPickup: ['Heretic.', 'Your soft rules cannot save you here.'],
    },
    endLines: {
      playerWon: [
        "Burn the cards, burn the chapel. The law outlives us both.",
        "This changes nothing. We will find more 8s, and we will burn them too.",
      ],
      playerLost: [
        "The heresy is ash. Go home and tell Jake.",
        "No 8s, no mercy. Next time, bring better faith.",
      ],
    },
  },
  justin: {
    id: 'justin',
    name: 'Justin',
    title: 'First heretic of the Schism',
    emoji: '⛪',
    // His first schism: the Second Schism removes 8s from the deck, which
    // one seat can't do at a shared table.
    homeTable: 'justins-schism',
    portrait: require('../../assets/characters/justin.png'),
    // Plays it safe: always the smallest card he can.
    botStyle: 'coward',
    quips: [
      'The old rules were too soft.',
      'An 8 is not above the law.',
      'Jake got it wrong. Only cowards would play an 8 on a 7.',
    ],
    reactions: {
      selfPickup: ['Cowards.', 'A flaw in the rules. Not in me.', 'Noted. For the revision.'],
      selfBurn: ['Even heretics get to burn.', 'Purifying.'],
      humanPickup: ['The old rules would have saved you. Mine will not.', 'Harsh? Correct.'],
    },
    tableEndLines: {
      'justins-schism': {
        playerWon: [
          'This proves nothing. The old rules are still too soft, and I will be back to say so.',
          'A soft win, for soft rules. Enjoy it. Heresies do not stay buried.',
        ],
        playerLost: [
          'You felt that, did you not? The 8 kneels now. Tell Jake.',
          'Under my law, nothing escapes a 7. Not even you.',
        ],
      },
      'second-schism': {
        playerWon: [
          'Twice. Twice you have beaten me, and still the 8 is wrong.',
          'Burn my chapel, then. Someone has already written the next chapter.',
        ],
        playerLost: [
          'No 8s. No argument. No mercy. That is the true teaching.',
          'You came back to a chapel without 8s, and you lost in it. Fitting.',
        ],
      },
      'the-council': {
        playerWon: [
          'Fine. You have beaten all of us at once. But we were not the ones who set the empty chair.',
          'Every schism at one table, and every schism falls. Then whose rules are left?',
        ],
        playerLost: [
          'The Council has spoken. Every table, every rule, and none of them Jake\'s.',
          'Four schisms against one teaching. You were never going to win.',
        ],
      },
    },
  },
  greg: {
    id: 'greg',
    name: 'Greg the Computer Lord',
    title: 'Retired programmer. Active cheater.',
    emoji: '🖥️',
    homeTable: 'super-tens',
    portrait: require('../../assets/characters/greg.png'),
    // The machine thinks ahead: he plays every option out before he moves.
    botStyle: 'sharp',
    quips: [
      'That move is legal. Trust me, I used to program.',
      "In MY version of the rules, I'm always right.",
      'I once wrote a compiler. This is nothing.',
      'Is anyone watching my hand? No? Good.',
      "101 - Switching Protocols", 
      "I'm just saying...",
    ],
    reactions: {
      selfPickup: ['You guys are cheating.', 'This deck is rigged. I would know.', 'I demand a recount.', '403 - Forbidden', '404 - Not Found', '406 - Not Acceptable'],
      selfBurn: ['Ziggy zoggy ziggy zoggy oy oy oy!', 'Computer Lord wins again.'],
      humanPickup: ['Awh, poor baby.', "Try drinking Malibu. It'll help you.", 'I could beat you in my sleep.'],
    },
    endLines: {
      playerWon: [
        "Rollback. Rollback! Who pushed this to production?",
        "500 - Internal Server Error. That one is on me. Do not tell anyone.",
      ],
      playerLost: [
        "Computer Lord wins again. The code was always on my side.",
        "Ziggy zoggy! Have you tried turning your strategy off and on again?",
      ],
    },
    tableEndLines: {
      'the-council': {
        playerWon: [
          'Merge conflict. Four rulebooks, one table, and you broke all of them.',
        ],
        playerLost: [
          'See? Once everyone runs my patch, the bugs are all yours.',
        ],
      },
    },
  },
  'bandit-chief': {
    id: 'bandit-chief',
    name: 'The Bandit Chief',
    title: 'Holds the pass. Sells the rules.',
    emoji: '🤠',
    portrait: null,
    // Loots small piles with 2s and 10s in them, then burns.
    botStyle: 'schemer',
    homeTable: 'bandit',
    quips: [
      'Rulebooks! Fresh copies! Every rule you need and a few you don\'t.',
      'Easy now. Keep your hands where I can see \'em.',
      'This canyon ain\'t free, partner.',
      'I\'ve robbed stagecoaches with worse hands than this.',
      'Nobody leaves the pass richer than they came.',
      'No sudden moves. Or plays.',
      'Somebody check that one for a derringer.',
    ],
    reactions: {
      selfPickup: ['Put it on my tab.', 'That ain\'t how the job was planned.', 'Nobody saw that.'],
      selfBurn: ['Burn the evidence!', 'Light \'em up, boys!'],
      selfLowerThan: ['Stick \'em up.', 'Seven says hand it over.'],
      selfRob: [
        'This is a hold up!',
        'Now just pass over that {card} and no one gets hurt.',
        'Stick \'em up. The {card}, nice and slow.',
      ],
      selfRobPassed: [
        'I couldn\'t possibly steal from the needy.',
        'You should be the one robbing!',
      ],
      humanPickup: ['Pleasure doing business.', 'Pay the toll, partner.'],
    },
    endLines: {
      playerWon: [
        "Fine. The pass is yours. But every rule you'll meet past here, someone sold first.",
        "Ride on, then. Ain't nobody ever beat the Chief twice.",
      ],
      playerLost: [
        "Pleasure doing business. Same toll tomorrow.",
        "Empty your pockets on the way out, partner.",
      ],
    },
  },
  'bandit-lookout': {
    id: 'bandit-lookout',
    name: 'The Lookout',
    title: 'Saw you coming a mile off',
    emoji: '🌵',
    portrait: null,
    // Jumpy: always the smallest card going.
    botStyle: 'coward',
    homeTable: 'bandit',
    quips: [
      'Saw your dust three valleys back.',
      'Nice King you got there. Shame if it wandered off.',
      'Boss, this one\'s got shifty eyes.',
      'I call dibs on whatever they\'re holding.',
      'Quiet. I\'m watching the ridge. And your cards.',
      'Riders on the ridge! ...No, just tumbleweed.',
      'Boss says the book is always right.',
    ],
    reactions: {
      selfPickup: ['Ugh. Sand in my cards.', 'That\'s fine. That\'s fine.'],
      selfBurn: ['Whoo! Fireworks!'],
      selfLowerThan: ['Toll\'s due.', 'Yoink.'],
      selfRob: [
        'GIMME WHAT YOU GOT!',
        'Yoink. Thanks for the {card}.',
      ],
      selfRobPassed: [
        'Get along, lil brokie.',
        'You should be the one robbing!',
      ],
      humanPickup: ['Long way home with all those.', 'Should\'ve paid the toll.'],
    },
    endLines: {
      playerWon: [
        "Boss said you'd never get through. Boss says a lot of things.",
        "Go on, then. Past the pass it's all sand and laughter. Hate the laughter.",
      ],
      playerLost: [
        "Told you I saw you coming. Saw you losing, too.",
        "Nice King you had there. Had.",
      ],
    },
  },
  gio: {
    id: 'gio',
    name: 'Gio',
    title: 'The laughing half of the Chaos Twins',
    emoji: '🤡',
    homeTable: 'chaos-shed',
    portrait: require('../../assets/characters/gio.png'),
    // Big cards first, and a joker the moment one turns up.
    botStyle: 'reckless',
    quips: [
      'Ha! Ha ha. Sorry. I just pictured your face two turns from now.',
      'Rules are jokes nobody laughs at anymore. I laugh at all of them.',
      'Every card is wild if you squint hard enough!',
      "Don't look at the pile. The pile is looking at you.",
      'Tati, tell them the joke. No, the OTHER joke.',
    ],
    reactions: {
      selfPickup: ['Oh, I WANTED those. Every last one.', 'Delicious. More! MORE!'],
      selfBurn: ['Fire! Everybody loves a little fire!', 'Poof! Gone! Just like your plan.'],
      selfReset: ['Back to the start! My favorite part of any story.'],
      humanPickup: ['Hold them close. They are all you have now.', 'Ohhh, that is a HEAVY one. Hahaha!'],
      humanBurn: ['Burn it! Burn it ALL! ...Wait, that was ours.'],
    },
    endLines: {
      playerWon: [
        'You beat us? HA! That is the funniest thing that has happened all night!',
        'Fine. Go. But the deck remembers, and the deck has a sense of humor.',
      ],
      playerLost: [
        'Again! Again! Deal it again and let us see you squirm!',
        'Do not cry. Laugh. It hurts less. Hahaha!',
      ],
    },
  },
  tati: {
    id: 'tati',
    name: 'Tati',
    title: 'The giggling half of the Chaos Twins',
    emoji: '🎭',
    homeTable: 'chaos-shed',
    portrait: require('../../assets/characters/tati.png'),
    // Hoards the power cards while the deck lasts, then burns.
    botStyle: 'schemer',
    quips: [
      'Shh. Do you hear that? The deck is giggling.',
      'Order is just chaos that has not heard the punchline yet.',
      'Pick a card. Any card. No, not that one. Hehehe.',
      'Have you read the book? Everyone has read the book.',
      'I swapped hands with my reflection once. She cheats.',
      'Gio, they think there are rules. Isn\'t that ADORABLE?',
    ],
    reactions: {
      selfPickup: ['My pile! My lovely, terrible pile!', 'Gio! They took my dignity! Get it back!'],
      selfBurn: ['Kaboom. Say it with me. KA-BOOM.', 'Burn it all and dance in the ash!'],
      selfTransparent: ['Now you see it. Now you never did.'],
      humanPickup: ['Aww, it is yours now. Name it. Feed it.', 'Hehehe. Hahaha. HAHAHAHA!'],
    },
    endLines: {
      playerWon: [
        'You won. Now everything is backwards. Isn\'t it wonderful?',
        'We let you win. Or did we? We did not. Or did we?',
      ],
      playerLost: [
        'Shuffle up! Nobody leaves the party until it stops being fun!',
        'Oh, do not look so serious. It is only your whole journey.',
      ],
    },
  },
};

/**
 * Which characters host each variant's table. Order matters: these seed the
 * bot slots on setup when arriving from the campaign map. Most tables are a
 * duel; the exceptions are The Spreading (you teach three pupils at once),
 * the Outlaw Pass (two bandits),
 * the Chaos Twins (you face them together), the Second Schism (Justin
 * brings followers) and the Council (every dissenter at once).
 */
// ── The other worlds ─────────────────────────────────────────────────────────
// Hosts of the secret tables down the map's side paths. None of them has
// heard of Jake, the schisms or the Scribe, and none of it is canon.
Object.assign(CHARACTERS, {
  inspector: {
    id: 'inspector',
    name: 'Inspector Malone',
    title: "Hasn't closed a case since the 2s went missing",
    emoji: '🕵️',
    portrait: null,
    quips: [
      'It was raining. It is always raining.',
      'Fifty-two cards walked into this room. Forty-eight are accounted for.',
      'Everybody at this table is a suspect. Especially me.',
      'I have seen that card before. It did not end well for the last fella.',
      'In this town you play what you are dealt, and you are dealt dirt.',
      'No 2s. No second chances. I checked.',
    ],
    reactions: {
      selfPickup: ['The pile always finds you in the end.', 'I have carried heavier.'],
      selfBurn: ['Case closed.', 'Up in smoke. Like every lead I ever had.'],
      selfLowerThan: ['Keep it low. Keep it quiet.'],
      selfTransparent: ['You never saw this card. Understand?'],
      humanPickup: ['Take it downtown.', 'That is evidence now.'],
      humanBurn: ['Arson. I will add it to the file.'],
    },
    endLines: {
      playerWon: ['You are free to go. Do not leave town.', 'Clean getaway. I almost respect it.'],
      playerLost: ['Book \'em.', 'It is always the quiet ones. And you were not even quiet.'],
    },
  },
  vivian: {
    id: 'vivian',
    name: 'Vivian Vale',
    title: 'Knows exactly where the 2s went',
    emoji: '💃',
    portrait: null,
    botStyle: 'schemer',
    quips: [
      'Of all the back rooms under all the windmills, you walked into mine.',
      'A 2? Never heard of one, darling.',
      'The Inspector thinks I took them. The Inspector thinks a lot of things.',
      'I only play with people who can afford to lose.',
      'Careful. I bite, and so does the pile.',
    ],
    reactions: {
      selfPickup: ['A lady always picks up after herself.', 'How dreadfully inconvenient.'],
      selfBurn: ['I do love a clean slate. Pity about the 2s.', 'Poof.'],
      humanPickup: ['Oh, you poor thing.', 'It suits you.'],
      humanBurn: ['My, my. Somebody plays rough.'],
    },
    endLines: {
      playerWon: ['Well. You are full of surprises.', 'Go on, then. Before I change my mind.'],
      playerLost: ['Nothing personal, darling.', 'You never stood a chance. But you stood beautifully.'],
    },
  },
  zero: {
    id: 'zero',
    name: 'Zero',
    title: 'Running forty hands at once',
    emoji: '🦾',
    portrait: null,
    botStyle: 'sharp',
    quips: [
      'I have simulated this hand nine thousand times. You lose most of them.',
      'Buffering. No, that was a joke.',
      'Your tell is that you are made of meat.',
      'Down here the deck shuffles you.',
      'Latency on your side of the table, not mine.',
    ],
    reactions: {
      selfPickup: ['Garbage collection.', 'A minor memory leak.'],
      selfBurn: ['Stack overflow.', 'Wiped. Clean install.'],
      selfTransparent: ['Null card. Nothing to see.'],
      humanPickup: ['Download complete.', 'You have exceeded your storage.'],
      humanBurn: ['Unexpected input.', 'That was not in the nine thousand.'],
    },
    endLines: {
      playerWon: ['Recalculating.', 'An outlier. I will patch it.'],
      playerLost: ['As simulated.', 'Thank you for the training data.'],
    },
  },
  voltage: {
    id: 'voltage',
    name: 'Miss Voltage',
    title: 'Overclocked since birth',
    emoji: '⚡',
    portrait: null,
    botStyle: 'reckless',
    quips: [
      'Faster! Faster! Why is everyone so slow up top?',
      'Three 8s and the whole grid goes dark. I love it.',
      'I run on spite and neon.',
      'You blink too much. Have you tried not blinking?',
      'Zero counts cards. I count sparks.',
    ],
    reactions: {
      selfPickup: ['Power surge. It happens.', 'Ow. Static.'],
      selfBurn: ['BZZT!', 'Lights out!', 'Blew the fuse!'],
      humanPickup: ['Shocking.', 'Grounded!'],
      humanBurn: ['Ooh, sparks! Do it again!'],
    },
    endLines: {
      playerWon: ['You are fast, for a surface type.', 'Rematch. Now. Now now now.'],
      playerLost: ['Too slow!', 'Zap. That is the game.'],
    },
  },
  marina: {
    id: 'marina',
    name: 'Queen Marina',
    title: 'Ruler of the Drowned Table',
    emoji: '🧜‍♀️',
    portrait: null,
    quips: [
      'The tide gives. The tide takes. Mostly it takes.',
      'We have played this hand since before your wood was a wood.',
      'Mind the 9s. The current turns on them.',
      'You are dripping on my table. No, wait. Everything is.',
      'On land you shuffle. Down here the sea does it.',
    ],
    reactions: {
      selfPickup: ['The tide comes in.', 'It all washes up eventually.'],
      selfBurn: ['Boiled away.', 'To steam.'],
      selfReset: ['Slack water. Play what you will.'],
      humanPickup: ['Swept under.', 'The sea is generous today.'],
      humanBurn: ['Fire? Down here? How novel.'],
    },
    endLines: {
      playerWon: ['The surface breeds sharper minds than I recalled.', 'Go, air-breather, before the tide turns.'],
      playerLost: ['All things sink in time.', 'Stay. We have room, and eternity.'],
    },
  },
  barnacle: {
    id: 'barnacle',
    name: 'Old Barnacle',
    title: 'Dealt in since the flood',
    emoji: '🦀',
    portrait: null,
    botStyle: 'coward',
    quips: [
      'Sideways. Everything worth doing is done sideways.',
      'I had a King once. A fish ate it.',
      'Click click. That means your turn.',
      'Is it still the same game? I have lost count of the centuries.',
      'Her Majesty cheats. Do not tell her I said so.',
    ],
    reactions: {
      selfPickup: ['More for the hoard.', 'Mine now. All mine. Oh dear.'],
      selfBurn: ['Hot! Hot! Who boiled the pot?'],
      humanPickup: ['Heh heh. Click.', 'Heavy, is it?'],
    },
    endLines: {
      playerWon: ['Well scuttled.', 'Beaten by a thing with only two legs.'],
      playerLost: ['Click click. That means I win.', 'Slow and sideways takes the table.'],
    },
  },
  zorp: {
    id: 'zorp',
    name: 'Zorp',
    title: 'Came forty light years for this',
    emoji: '👽',
    portrait: null,
    quips: [
      'We received your rules in the year of the long static.',
      'On my world the 2 burns. It has always burned. Your version is strange.',
      'Take us to your dealer.',
      'We have studied your species. You hoard the wrong cards.',
      'The 7 is invisible. Do not look at it. You are looking at it.',
      'Forty light years. No snacks. Deal.',
    ],
    reactions: {
      selfPickup: ['This was not in the transmission.', 'I will carry it to the mothership.'],
      selfBurn: ['The 2 burns! As the signal foretold!', 'Disintegrated.'],
      selfReset: ['The 10 resets. Obviously. Why do you stare?'],
      selfTransparent: ['The invisible 7. A classic.'],
      humanPickup: ['Specimen collected.', 'Fascinating. It takes them all.'],
      humanBurn: ['Primitive, but effective.'],
    },
    endLines: {
      playerWon: ['We will report that your world is defended.', 'The invasion is postponed. Well played.'],
      playerLost: ['Your planet is ours. Best of three?', 'As the signal foretold.'],
    },
  },
  blip: {
    id: 'blip',
    name: 'Blip',
    title: 'Read the rules upside down',
    emoji: '🛸',
    portrait: null,
    botStyle: 'novice',
    quips: [
      'Bleep. That means good luck. Or goodbye. Context matters.',
      'I hold my cards with a different hand each turn. I have several.',
      'Is this the one where you shed, or the one where you molt?',
      'Zorp says I am not to touch the tractor beam during the game.',
      'What is a "club"? We have brought one. It is large.',
    ],
    reactions: {
      selfPickup: ['Many cards! I am winning!', 'Is this good? Zorp, is this good?'],
      selfBurn: ['I did a burn! Did you see?'],
      humanPickup: ['Now you are winning also!'],
    },
    endLines: {
      playerWon: ['You have no cards. I am sorry for your loss.', 'Bleep! That one means well done.'],
      playerLost: ['I won? Zorp! ZORP! I won!', 'Bleep. That one means sorry.'],
    },
  },
  bessie: {
    id: 'bessie',
    name: 'Bessie',
    title: 'Abducted. Has adapted.',
    emoji: '🐄',
    portrait: null,
    botStyle: 'strategic',
    quips: ['Moo.', 'Moo?', 'Mooo.', '...', 'Moo. (She seems confident.)', '*chews*'],
    reactions: {
      selfPickup: ['Moo...', '*sighs through her nose*'],
      selfBurn: ['MOO!', 'Moo. (Smugly.)'],
      humanPickup: ['Moo hoo hoo.'],
      humanBurn: ['Moo?!'],
    },
    endLines: {
      playerWon: ['Moo. (Graciously.)', '*turns back to the grass*'],
      playerLost: ['Moo. (Devastatingly.)', 'You have been beaten by a cow.'],
    },
  },
} satisfies Record<string, Character>);

export const VARIANT_OPPONENTS: Record<string, string[]> = {
  'jake-classic': ['jake'],
  'the-spreading': ['farmhand', 'noble', 'barkeep'],
  'justins-schism': ['justin'],
  'super-tens': ['greg'],
  'the-pass': ['bandit-chief', 'bandit-lookout'],
  'chaos-shed': ['gio', 'tati'],
  'second-schism': ['justin', 'acolyte', 'zealot'],
  'the-council': ['justin', 'greg', 'gio', 'tati'],
  // the other worlds (SIDE_TABLES)
  'back-room': ['inspector', 'vivian'],
  'neon-deep': ['zero', 'voltage'],
  'drowned-table': ['marina', 'barnacle'],
  'the-visitors': ['zorp', 'blip', 'bessie'],
};

/** Characters for a variant (empty array if none assigned). */
export function opponentsFor(presetId: string): Character[] {
  return (VARIANT_OPPONENTS[presetId] ?? [])
    .map((id) => CHARACTERS[id])
    .filter((c): c is Character => Boolean(c));
}

/** Reverse lookup: match an in-game player name back to a character, for
 *  portraits/quips in the opponent strip and interstitials. */
export function characterByName(name: string): Character | null {
  for (const c of Object.values(CHARACTERS)) {
    if (c.name === name) return c;
  }
  return null;
}

/** A random quip, or null about three times in four so lines don't spam every turn. */
export function maybeQuip(c: Character, chance = 0.25): string | null {
  if (c.quips.length === 0 || Math.random() > chance) return null;
  return c.quips[Math.floor(Math.random() * c.quips.length)];
}

/** Chance a line fires, per situation. Burns are the payoff — nearly always. */
const REACTION_CHANCE: Record<ReactionKind, number> = {
  selfBurn: 0.7,
  selfPickup: 0.6,
  selfReset: 0.4,
  selfLowerThan: 0.4,
  selfTransparent: 0.4,
  humanPickup: 0.4,
  humanBurn: 0.6,
  selfRob: 0.85,
  selfRobPassed: 0.85,
};

/**
 * A situational line for `kind`, or null (per-kind probability). Falls back
 * to the generic quip pool if the character has no lines for that situation.
 */
export function maybeReaction(c: Character, kind: ReactionKind): string | null {
  const pool = c.reactions[kind];
  if (!pool || pool.length === 0) return maybeQuip(c);
  if (Math.random() > REACTION_CHANCE[kind]) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** A bandit's line for the stick-up panel, or null. Unlike maybeReaction
 *  there's no fallback to generic quips: the panel stays quiet instead. */
export function robLine(c: Character, kind: 'selfRob' | 'selfRobPassed', card?: string): string | null {
  const pool = c.reactions[kind];
  if (!pool || pool.length === 0 || Math.random() > REACTION_CHANCE[kind]) return null;
  const line = pool[Math.floor(Math.random() * pool.length)];
  return card ? line.replace('{card}', card) : line.replace(' {card}', '').replace('{card}', 'that');
}

/** The reaction for a character playing `rank`, if it's a power card with
 *  its own lines (burns are handled separately via selfBurn). */
export function powerReaction(rank: Rank, cfg: RuleConfig): ReactionKind | null {
  if (rank === cfg.resetRank) return 'selfReset';
  if (rank === cfg.lowerThanRank) return 'selfLowerThan';
  if (rank === cfg.transparentRank) return 'selfTransparent';
  return null;
}

/** The end lines a character speaks at a table: that table's own, else
 *  their general lines. */
export function endLinesFor(c: Character, presetId?: string): EndLines | undefined {
  return (presetId && c.tableEndLines?.[presetId]) || c.endLines;
}

/** A random end-of-game line, or null if the character has none. */
export function endLine(c: Character, playerWon: boolean, presetId?: string): string | null {
  const lines = endLinesFor(c, presetId);
  const pool = playerWon ? lines?.playerWon : lines?.playerLost;
  if (!pool || pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}
