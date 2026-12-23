/**
 * Quick chat: the lines a player can say across an online table with a tap.
 * Typing would hold the game up, so there's a set to choose from, and room
 * for a few of your own (kept in profileStore).
 */
import { cleanLine } from '../online/protocol';

/** There for everyone. */
export const QUICK_LINES: readonly string[] = [
  'Be there!',
  'All that for what?',
  "Didn't think that one through did ya?",
  'Sit dog',
  'Next time lil bro',
  'Nice cheats',
  'Go fish',
  "Winner's burden",
  'Nice play. Not what I would have done but still decent.',
  'glhf',
  'gg',
];

/** How many lines of their own a player can keep. */
export const OWN_LINES = 4;

/** A player's own lines as they're kept: cleaned up, no blanks, no repeats. */
export function tidyLines(lines: readonly string[]): string[] {
  const tidy = lines.map(cleanLine).filter((l) => l !== '');
  return [...new Set(tidy)].slice(0, OWN_LINES);
}
