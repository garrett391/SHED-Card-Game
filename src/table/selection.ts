/**
 * Choosing the cards to play: one rank at a time, since that's all a play
 * can be. Both tables use it, the one on this device and online ones.
 */
import { getPlayableCardIds, getPlaySource, swapTargets } from '../engine/engine';
import { Card, GameState, Player } from '../engine/types';

/** Tap a card: add it, or put it back. A different rank starts over. */
export function toggleCard(player: Player, selected: readonly string[], id: string): string[] {
  const find = (x: string): Card | undefined =>
    player.hand.find((c) => c.id === x) ?? player.faceUp.find((c) => c.id === x);
  const card = find(id);
  if (!card) return [...selected];
  if (selected.includes(id)) return selected.filter((x) => x !== id);
  const first = selected.length > 0 ? find(selected[0]) : undefined;
  if (first && first.rank !== card.rank) return [id];
  return [...selected, id];
}

/** Hold a card: every card of its rank from where they're playing, or none
 *  if they're all chosen already. */
export function toggleRank(player: Player, selected: readonly string[], id: string): string[] {
  const source = getPlaySource(player);
  // Face-down cards are flipped blind, one at a time: no sets there.
  if (source !== 'hand' && source !== 'faceUp') return [...selected];
  const cards = source === 'hand' ? player.hand : player.faceUp;
  const card = cards.find((c) => c.id === id);
  if (!card) return [...selected];
  const ids = cards.filter((c) => c.rank === card.rank).map((c) => c.id);
  const all = selected.length === ids.length && ids.every((x) => selected.includes(x));
  return all ? [] : ids;
}

/** Playing the black joker takes somebody's whole hand, so it has to be
 *  asked whose, unless there's only one it could be. */
export function needsSwapTarget(game: GameState, selected: readonly string[]): boolean {
  const player = game.players[game.currentPlayerIndex];
  const cards = [...player.hand, ...player.faceUp].filter((c) => selected.includes(c.id));
  if (!cards.some((c) => c.joker === 'swap')) return false;
  const playable = getPlayableCardIds(game, player.id);
  return cards.every((c) => playable.includes(c.id)) && swapTargets(game, player.id).length > 1;
}
