import { createGame } from '../../engine/engine';
import { Card, GameEvent } from '../../engine/types';
import { eventsFor, viewFor } from '../view';

const game = createGame(
  ['Hana', 'Ann', 'Bo'].map((name) => ({ name, isBot: false })),
);
const ids = (cards: Card[]) => cards.map((c) => c.id);
const card = (id: string, rank: Card['rank']): Card => ({ id, rank, suit: '♠' });

describe('viewFor', () => {
  const view = viewFor(game, 1);

  test('shows your own hand and everything face up', () => {
    expect(view.players[1].hand).toEqual(game.players[1].hand);
    expect(view.players.map((p) => p.faceUp)).toEqual(game.players.map((p) => p.faceUp));
    expect(view.log).toEqual(game.log);
  });

  test('blanks the deck, other hands and every face-down card, your own too', () => {
    const covered = [
      ...view.drawPile,
      ...view.players[0].hand,
      ...view.players[2].hand,
      ...view.players.flatMap((p) => p.faceDown),
    ];
    for (const c of covered) expect(c).toMatchObject({ id: expect.stringMatching(/^hidden-/), rank: 2, suit: '♠' });
    // Told apart, since the screens key cards by id.
    expect(new Set(ids(covered)).size).toBe(covered.length);
  });

  test('leaves the counts as they are, and the real game alone', () => {
    expect(view.drawPile).toHaveLength(game.drawPile.length);
    expect(view.players.map((p) => p.hand.length)).toEqual([3, 3, 3]);
    expect(view.players.map((p) => p.faceDown.length)).toEqual([3, 3, 3]);
    expect(ids(game.drawPile).some((id) => id.startsWith('hidden'))).toBe(false);
  });
});

describe('eventsFor', () => {
  const passed: GameEvent = {
    type: 'stickUpPassed', playerId: 0, targetId: 1, reason: 'nothingBetter',
    best: card('best', 5), worst: card('worst', 6),
  };

  test('only the two in a stick-up see the cards that were compared', () => {
    expect(eventsFor([passed], 0)).toEqual([passed]);
    expect(eventsFor([passed], 1)).toEqual([passed]);
    expect(eventsFor([passed], 2)).toEqual([
      { type: 'stickUpPassed', playerId: 0, targetId: 1, reason: 'nothingBetter' },
    ]);
  });

  test('a refused play is between the player and the table', () => {
    const rejected: GameEvent = { type: 'playRejected', playerId: 2, reason: 'Too low' };
    expect(eventsFor([rejected], 2)).toEqual([rejected]);
    expect(eventsFor([rejected], 0)).toEqual([]);
  });

  test('what happens in the open goes to everyone as it is', () => {
    const open: GameEvent[] = [
      { type: 'cardsPlayed', playerId: 0, cards: [card('a', 7)], source: 'hand' },
      { type: 'cardStolen', playerId: 0, targetId: 1, took: card('b', 14), gave: card('c', 3) },
      { type: 'cardsDrawn', playerId: 0, count: 1 },
    ];
    expect(eventsFor(open, 2)).toEqual(open);
  });
});
