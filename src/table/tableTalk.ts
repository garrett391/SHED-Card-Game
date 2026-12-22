/**
 * What the characters at the table say, and when.
 *
 * Pure apart from the dice the character helpers roll: the table screen
 * hands in engine events and gets back the lines to show.
 */
import { cardLabel } from '../engine/cards';
import { GameEvent, GameState, RuleConfig } from '../engine/types';
import {
  characterByName,
  maybeQuip,
  maybeReaction,
  powerReaction,
  robLine,
} from '../campaign/characters';
import { ActionDisplay, captionText, describeAction } from './describeEvents';
import { SeatedStickUp, stickUpFrom } from './stickUp';

export interface BotTurn {
  display: ActionDisplay;
  /** The caption above the pile (see turnCaption). */
  caption: string;
  /** The bot's in-character line, shown as table talk once its turn clears. */
  quip?: string;
  /** A stick-up that involves a human, with the robber's line in it. */
  robbery: SeatedStickUp | null;
}

/**
 * Everything the table shows after a bot's turn.
 * `game` is the state after the turn; `cfg` the rules it was played under.
 */
export function describeBotTurn(
  botName: string,
  events: readonly GameEvent[],
  game: GameState | null,
  cfg: RuleConfig,
): BotTurn {
  const display = describeAction(events, cfg, game?.players ?? []);
  const caption = turnCaption({ name: botName, isBot: true }, display);
  const line = botLine(botName, events, game, cfg);
  // A stick-up on a human opens the panel, and the robber's line goes in it
  // rather than out as table talk.
  const robbery = stickUpFrom(events, game);
  if (robbery) {
    if (line) robbery.quote = line;
    return { display, caption, robbery };
  }
  return { display, caption, quip: line ?? undefined, robbery };
}

/** The caption above the pile: who, with a character's emoji, and what they did. */
export function turnCaption(
  player: { name: string; isBot: boolean },
  display: Pick<ActionDisplay, 'headline' | 'detail'>,
): string {
  const character = player.isBot ? characterByName(player.name) : null;
  return captionText(character ? `${character.emoji} ${player.name}` : player.name, display);
}

/**
 * What a character says about the turn they just took, if anything.
 * `game` is the state after the turn; `cfg` the rules it was played under.
 */
export function botLine(
  botName: string,
  events: readonly GameEvent[],
  game: GameState | null,
  cfg: RuleConfig,
): string | null {
  const character = characterByName(botName);
  if (!character) return null;

  const robbery = stickUpFrom(events, game);
  if (robbery) {
    if (robbery.kind === 'robberEmpty') return null;
    return robbery.kind === 'trade'
      ? robLine(character, 'selfRob', cardLabel(robbery.took))
      : robLine(character, 'selfRobPassed');
  }

  // Situational line beats generic: their burn > their pickup > their
  // power card > table talk.
  if (events.some((e) => e.type === 'pileBurned')) return maybeReaction(character, 'selfBurn');
  if (events.some((e) => e.type === 'pileTakenUp')) return maybeReaction(character, 'selfPickup');
  const played = events.find((e) => e.type === 'cardsPlayed');
  const power = played && played.type === 'cardsPlayed'
    ? powerReaction(played.cards[0].rank, cfg)
    : null;
  return power ? maybeReaction(character, power) : maybeQuip(character);
}

/**
 * A HUMAN picking up or burning the pile invites commentary: a random
 * character still in the game reacts. Bot pickups and burns are excluded,
 * since those characters already speak after their own turn. Burns only
 * draw lines from characters written to react to them; everyone else
 * stays quiet.
 */
export function heckle(
  game: GameState,
  events: readonly GameEvent[],
): { playerId: number; text: string } | null {
  const isHuman = (id: number) => (game.players[id] ? !game.players[id].isBot : false);
  const pickup = events.find((e) => e.type === 'pileTakenUp');
  const played = events.find((e) => e.type === 'cardsPlayed');
  let kind: 'humanPickup' | 'humanBurn' | null = null;
  if (pickup && pickup.type === 'pileTakenUp' && isHuman(pickup.playerId)) {
    kind = 'humanPickup';
  } else if (
    events.some((e) => e.type === 'pileBurned') &&
    played && played.type === 'cardsPlayed' &&
    isHuman(played.playerId)
  ) {
    kind = 'humanBurn';
  }
  if (!kind) return null;
  const hecklers = game.players.filter((p) => {
    if (!p.isBot || p.isFinished) return false;
    const c = characterByName(p.name);
    if (!c) return false;
    return kind === 'humanPickup' || (c.reactions.humanBurn?.length ?? 0) > 0;
  });
  if (hecklers.length === 0) return null;
  const h = hecklers[Math.floor(Math.random() * hecklers.length)];
  const text = maybeReaction(characterByName(h.name)!, kind);
  return text ? { playerId: h.id, text } : null;
}
