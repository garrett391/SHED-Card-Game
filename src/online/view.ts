/**
 * The game as one seat may see it.
 *
 * The full GameState holds every hand, the deck in order and what each
 * face-down card is, and a card's id spells out the card. None of that may
 * leave the host's device, or anyone could read it out of their browser.
 * So each player is sent this instead: their own hand and everything lying
 * face up, with a blank standing in for every card they can't see. It's
 * still a GameState, so the table screen draws it like any other.
 */
import { Card, GameEvent, GameState } from '../engine/types';

/** A card this seat can't see. The rank and suit mean nothing; the id only
 *  has to be the same from one view to the next. */
function blank(place: string, i: number): Card {
  return { id: `hidden-${place}-${i}`, rank: 2, suit: '♠' };
}

export function viewFor(game: GameState, seat: number): GameState {
  return {
    ...game,
    drawPile: game.drawPile.map((_, i) => blank('draw', i)),
    players: game.players.map((p) => ({
      ...p,
      hand: p.id === seat ? p.hand : p.hand.map((_, i) => blank(`hand${p.id}`, i)),
      // Not even your own: they're a surprise until they're flipped.
      faceDown: p.faceDown.map((_, i) => blank(`down${p.id}`, i)),
    })),
  };
}

/**
 * What just happened, less anything this seat shouldn't learn from it.
 * Nearly all of it is public (played cards, flips, and a stick-up's trade,
 * which the log spells out for the whole table). The exceptions are a
 * stick-up that came to nothing, where only the two players involved get
 * to see the cards that were compared, and a refused play.
 */
export function eventsFor(events: readonly GameEvent[], seat: number): GameEvent[] {
  return events
    .filter((e) => e.type !== 'playRejected' || e.playerId === seat)
    .map((e) => {
      if (e.type !== 'stickUpPassed' || e.playerId === seat || e.targetId === seat) return e;
      const { best, worst, ...rest } = e;
      return rest;
    });
}
