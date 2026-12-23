import { RuleConfig } from '../engine/types';
import { DEFAULT_RULES } from '../engine/rules';

/**
 * All rule presets. Each one is a complete, self-contained RuleConfig
 * that can be passed to createGame().
 *
 * Jake's Classic is the default — all others are variants, expressed as a
 * spread of DEFAULT_RULES plus only the fields that differ. This keeps each
 * preset readable as its actual diff from classic, and means adding a new
 * field to RuleConfig requires touching exactly one object (DEFAULT_RULES)
 * instead of every preset.
 */

export const RULE_PRESETS: Record<string, RuleConfig> = {
  'jake-classic': {
    ...DEFAULT_RULES,
    // id/name/description/flavorText already match DEFAULT_RULES; restated
    // here so the canonical preset reads complete at a glance.
    id: 'jake-classic',
    name: "Jake's Classic",
    description: '2 resets, 7 or lower, 8 is invisible, 10 burns.',
    flavorText: 'The rules passed from Jake the Elder to his disciples.',
  },

  // Act II — the disciples carry the PURE teaching to a new town, so the
  // rules are identical to Jake's Classic; only the framing changes (you're
  // the teacher now). Sits between the origin and the first schism.
  'the-spreading': {
    ...DEFAULT_RULES,
    id: 'the-spreading',
    name: 'The Spreading',
    description: 'Classic rules, unchanged. You are the teacher now — show a new town how the game is played.',
    flavorText: 'Jake the Elder instructed his disciples to spread the teachings throughout the land.',
  },

  'justins-schism': {
    ...DEFAULT_RULES,
    id: 'justins-schism',
    name: "Justin's Schism",
    description: "8s can't be played on a 7. The transparent card must obey the lower-than rule like everyone else.",
    flavorText: 'The followers of this sect believe the holy teachings are wrong.',
    hardEights: true,
  },

  'super-tens': {
    ...DEFAULT_RULES,
    id: 'super-tens',
    name: 'Super Tens',
    description: '10s can be played on a 7, overriding the lower-than rule. Nothing stops the burn.',
    flavorText: 'Some men just want to watch the pile burn.',
    burnRankOverridesLowerThan: true,
  },

  'chaos-shed': {
    ...DEFAULT_RULES,
    id: 'chaos-shed',
    name: 'Chaos Shed',
    description: 'Two jokers join the deck. The red joker reverses the direction of play; the black joker swaps your hand with another player\'s.',
    flavorText: 'Gio and Tati say the rules are the setup. They are the punchline.',
    jokers: true,
  },

  // Justin returns: the schism comes back harder (see campaign-lore.md).
  'second-schism': {
    ...DEFAULT_RULES,
    id: 'second-schism',
    name: 'The Second Schism',
    description: 'Justin has burned every 8. The deck is dealt without them, so nothing escapes a 7. He brings two followers.',
    flavorText: 'No 8s, no argument.',
    removedRanks: [8],
  },

  // The semi-finale: every dissenter at one table, each by their own rules.
  'the-council': {
    ...DEFAULT_RULES,
    id: 'the-council',
    name: 'The Council of Schisms',
    description: "Justin, Greg, Gio and Tati at one table. Each plays by their own rules on their turn; you play by Jake's.",
    flavorText: 'Every schism, one table.',
    jokers: true,
    seatRules: true,
    seatRulesSummary:
      "Every dissenter plays by the rules of their own table on their turn: Justin's hard 8s, Greg's 10s that burn through 7s, the twins' jokers. You play by Jake's Classic.",
  },

  // The bandits' canyon. Everyone robs here: the table has stick-up, so
  // the player's 7 robs too, and the bandits bring their own seat rules
  // ('bandit' below), which keep them from robbing each other.
  'the-pass': {
    ...DEFAULT_RULES,
    id: 'the-pass',
    name: 'The Outlaw Pass',
    description: 'Bandits hold the canyon, and every 7 is a stick-up. Whoever plays one swaps their worst card for the next player\'s best, if it\'s better.',
    flavorText: 'Your money or your King.',
    seatRules: true,
    stickUp: true,
    seatRulesSummary:
      "Stick-up: whoever plays a 7 swaps their worst card for the next player's best, if it's better. Power cards (10, 2, 8) count as the best, then Ace down to 3. 7s are never taken. Bandits never rob each other, but you can rob them.",
  },

  // ── Other worlds ──────────────────────────────────────────────────────────
  // Secret tables down the map's side paths (SIDE_TABLES below). Not part
  // of the ladder: nothing waits on them and the story never mentions them.
  // Each is one of the campaign's rules knocked sideways.

  // Under the windmill: a smoky room where it is always raining outside.
  'back-room': {
    ...DEFAULT_RULES,
    id: 'back-room',
    name: 'The Back Room',
    description: 'Somebody lifted every 2 from the deck. No resets: what goes on the pile stays on the pile.',
    flavorText: 'Nobody gets a fresh start in this town.',
    removedRanks: [2],
  },

  // Down the mine, past where Greg stopped digging: a city of light.
  'neon-deep': {
    ...DEFAULT_RULES,
    id: 'neon-deep',
    name: 'The Neon Deep',
    description: 'Overclocked. Three 8s in a row crash the pile like a 10, and a 10 burns straight through a 7.',
    flavorText: 'Down here the pile has a refresh rate.',
    tripleTransparentBurns: true,
    burnRankOverridesLowerThan: true,
  },

  // Behind the waterfall: a table under the water, where the tide decides.
  'drowned-table': {
    ...DEFAULT_RULES,
    id: 'drowned-table',
    name: 'The Drowned Table',
    description: 'The tide turns on every 9: play one and the direction of play reverses.',
    flavorText: 'Everything comes back round, down here.',
    reverseRank: 9,
  },

  // At the marsh ruin: visitors who learned the game from a bad signal.
  'the-visitors': {
    ...DEFAULT_RULES,
    id: 'the-visitors',
    name: 'The Visitors',
    description: 'They picked the rules up by radio, and it came through scrambled: the 10 resets, the 2 burns, the 7 is invisible and the 8 means play lower.',
    flavorText: 'We come in peace. Deal.',
    resetRank: 10,
    burnRank: 2,
    transparentRank: 7,
    lowerThanRank: 8,
  },

  // Seat rules for the bandits. Not a campaign node: absent from
  // PRESET_ORDER, so it never appears on the map or in free play.
  bandit: {
    ...DEFAULT_RULES,
    id: 'bandit',
    name: 'Stick-up',
    description: "A 7 robs the next player: the bandit's worst card for their best.",
    flavorText: 'Hand it over.',
    stickUp: true,
  },
};

/**
 * The other worlds: secret tables at the ends of the map's side paths.
 * Each shows up on the map once the table its path leaves from (`after`)
 * is beaten, as a "?" until it is beaten itself. They sit outside the
 * ladder: beating one unlocks nothing but itself (in free play, the rules
 * screen and as a Home scene).
 */
export const SIDE_TABLES: Record<string, { after: string }> = {
  'back-room': { after: 'the-spreading' },
  'neon-deep': { after: 'super-tens' },
  'the-visitors': { after: 'second-schism' },
  'drowned-table': { after: 'the-council' },
};
export const SIDE_ORDER: string[] = Object.keys(SIDE_TABLES);

/** Get a preset by ID, falling back to Jake's Classic. */
export function getPreset(id: string): RuleConfig {
  return RULE_PRESETS[id] ?? RULE_PRESETS['jake-classic'];
}

/**
 * All preset IDs in display order. This is also the campaign ladder: each
 * one is a node on the map, unlocked by beating the one before it, and free
 * play offers a variant once its node is beaten. To add a node, add its
 * preset here plus an entry in MAP_SCENES (mapMeta.ts), VARIANT_OPPONENTS
 * (characters.ts) and, optionally, CINEMATICS (story.ts).
 */
export const PRESET_ORDER: string[] = [
  'jake-classic',
  'the-spreading',
  'justins-schism',
  'super-tens',
  'the-pass',
  'chaos-shed',
  'second-schism',
  'the-council',
];

/**
 * The ladder's tables as free play and online tables offer them. The
 * Spreading is left out: its rules are Jake's Classic, and only the
 * campaign's story tells them apart.
 */
export const FREE_PLAY_ORDER: string[] = PRESET_ORDER.filter((id) => id !== 'the-spreading');
