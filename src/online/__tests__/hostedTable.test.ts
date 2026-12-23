import { RULE_PRESETS } from '../../campaign/presets';
import { Card, GameState } from '../../engine/types';
import { seedRandom } from '../../testing/seededRandom';
import { TableSnapshot } from '../hostedTable';
import { GameMessage, ONLINE_VERSION } from '../protocol';
import { BOT_DELAY, dealAndStart, openTable, playOut, reopen, TestPlayer } from '../../testing/onlineTable';

let unseed: () => void;
beforeEach(() => {
  jest.useFakeTimers();
  unseed = seedRandom(7);
});
afterEach(() => {
  unseed();
  jest.useRealTimers();
});

const names = (p: TestPlayer) => p.room!.seats.map((s) => s.name);

describe('sitting down', () => {
  test('everyone sees who is at the table, and which seat is theirs', () => {
    const { host, guests: [ann, bo] } = openTable(['Ann', 'Bo'], 1);
    for (const p of [host, ann, bo]) expect(names(p)).toEqual(['Hana', 'Ann', 'Bo', 'Bot 1']);
    expect([host, ann, bo].map((p) => p.room!.you)).toEqual([0, 1, 2]);
    expect(host.room!.seats.map((s) => s.kind)).toEqual(['host', 'guest', 'guest', 'bot']);
  });

  test('a second person with the same name gets a number', () => {
    const { table, host } = openTable(['Erich', 'Player 1']);
    new TestPlayer(table, 'Erich', 'another-erich').hello();
    new TestPlayer(table, 'Player 1', 'another-player').hello();
    new TestPlayer(table, '', 'no-name').hello();
    expect(names(host)).toEqual(['Hana', 'Erich', 'Player 1', 'Erich 2', 'Player 2', 'Player 3']);
  });

  test('a full table sends a bot home for a friend, and turns them away once there are none', () => {
    const { table, host } = openTable(['A', 'B', 'C', 'D'], 1);
    expect(host.room!.seats).toHaveLength(6);
    new TestPlayer(table, 'E').hello();
    expect(names(host)).toEqual(['Hana', 'A', 'B', 'C', 'D', 'E']);
    const late = new TestPlayer(table, 'F').hello();
    expect(late.bye).toBe('full');
    expect(late.hungUp).toBe(true);
    expect(names(host)).toHaveLength(6);
  });

  test('a player on another version is told so instead of being seated', () => {
    const { table, host } = openTable();
    const old = new TestPlayer(table, 'Old').hello(ONLINE_VERSION + 1);
    expect(old.bye).toBe('version');
    expect(names(host)).toEqual(['Hana']);
  });

  test('nothing from a line counts until it has said hello', () => {
    const { table, host } = openTable([], 1);
    const stranger = new TestPlayer(table, 'Stranger');
    stranger.change({ type: 'deal' });
    stranger.send('nonsense');
    stranger.send({ t: 'leave' });
    expect(host.last).toBeNull();
    expect(names(host)).toEqual(['Hana', 'Bot 1']);
  });
});

describe('setting the table', () => {
  test('only the host can change it', () => {
    const { host, guests: [ann] } = openTable(['Ann'], 1);
    ann.change({ type: 'addBot' });
    ann.change({ type: 'rules', tableId: 'super-tens' });
    ann.change({ type: 'remove', seat: 0 });
    ann.change({ type: 'deal' });
    expect(names(host)).toEqual(['Hana', 'Ann', 'Bot 1']);
    expect(host.room!.tableId).toBe('jake-classic');
    expect(host.last).toBeNull();
  });

  test('rules that ride on a cast bring the cast, beside the people already there', () => {
    const { host, guests: [ann, gio] } = openTable(['Ann', 'Gio'], 3);
    host.change({ type: 'rules', tableId: 'the-council' });
    // Six chairs, three people, so three of the four hosts. Theirs is the
    // name everything goes by, so the other Gio gives way.
    expect(names(gio)).toEqual(['Hana', 'Ann', 'Gio 2', 'Justin', 'Greg the Computer Lord', 'Gio']);
    host.change({ type: 'deal' });
    expect(ann.game.players[3].rules?.id).toBe('justins-schism');
    expect(ann.game.players[1].rules).toBeUndefined();
  });

  test('bots can be renamed and sent home; the host cannot be', () => {
    const { host } = openTable(['Ann'], 2);
    host.change({ type: 'renameBot', seat: 2, name: '  Rusty  ' });
    host.change({ type: 'renameBot', seat: 1, name: 'Not a bot' });
    host.change({ type: 'remove', seat: 3 });
    host.change({ type: 'remove', seat: 0 });
    host.change({ type: 'remove', seat: 9 });
    expect(names(host)).toEqual(['Hana', 'Ann', 'Rusty']);
  });

  test('a guest the host removes is told', () => {
    const { host, guests: [ann] } = openTable(['Ann']);
    host.change({ type: 'remove', seat: 1 });
    expect(ann.bye).toBe('removed');
    expect(names(host)).toEqual(['Hana']);
  });

  test('a table for one cannot deal', () => {
    const { host } = openTable();
    host.change({ type: 'deal' });
    expect(host.last).toBeNull();
  });

  test('the table stays as it is while a game is on', () => {
    const t = openTable(['Ann'], 1);
    dealAndStart(t);
    t.host.change({ type: 'addBot' });
    t.host.change({ type: 'rules', tableId: 'super-tens' });
    t.host.change({ type: 'remove', seat: 1 });
    t.host.change({ type: 'deal' });
    t.guests[0].send({ t: 'name', name: 'Annie' });
    expect(names(t.host)).toEqual(['Hana', 'Ann', 'Bot 1']);
    expect(t.host.room!.tableId).toBe('jake-classic');
    expect(t.host.last!.deal).toBe(1);
  });
});

// ─── Hidden cards ────────────────────────────────────────────────────────────

const ids = (cards: Card[]) => cards.map((c) => c.id);
/** A card's own id, which spells it out: d0-r14-s♠, d1-joker-swap. */
const REAL_ID = /"(d\d-(?:r\d+-s.|joker-[a-z]+))"/g;

/** Every card in `message` that its player has no business knowing. */
function leaks(message: GameMessage, raw: string, real: GameState): string[] {
  const { seat } = message;
  const known = new Set([
    ...ids(real.players[seat].hand),
    ...real.players.flatMap((p) => ids(p.faceUp)),
    ...ids(real.playPile),
    ...ids(real.burnedPile),
  ]);
  for (const e of message.events) {
    if (e.type === 'cardsPlayed') e.cards.forEach((c) => known.add(c.id));
    if (e.type === 'faceDownFlipFailed') known.add(e.card.id);
    if (e.type === 'cardStolen') [e.took, e.gave].forEach((c) => known.add(c.id));
    if (e.type === 'stickUpPassed' && (e.playerId === seat || e.targetId === seat)) {
      [e.best, e.worst].forEach((c) => c && known.add(c.id));
    }
  }
  return [...raw.matchAll(REAL_ID)].map((m) => m[1]).filter((id) => !known.has(id));
}

describe('a whole game', () => {
  const tables = Object.keys(RULE_PRESETS);

  test.each(tables)('%s: plays out, everyone sees the same game, and nobody sees too much', (tableId) => {
    const t = openTable(['Ann', 'Bo'], 0, tableId);
    if (t.host.room!.seats.length < 4) t.host.change({ type: 'addBot' });
    const people = [t.host, ...t.guests];

    // Look over each message as it goes out, against the real game then.
    const found: string[] = [];
    let checked = 0;
    for (const p of people) {
      const push = p.raw.push.bind(p.raw);
      p.raw.push = (raw: string) => {
        const m = JSON.parse(raw);
        if (m.t === 'game') {
          checked += 1;
          found.push(...leaks(m, raw, t.table.snapshot().game!));
        }
        return push(raw);
      };
    }

    dealAndStart(t);
    expect(playOut(people)).toBe(true);
    expect(checked).toBeGreaterThan(20);
    expect(found).toEqual([]);

    const real = t.table.snapshot().game!;
    expect(real.winnerId).not.toBeNull();
    for (const p of people) {
      expect(p.game.log).toEqual(real.log);
      expect(p.game.winnerId).toBe(real.winnerId);
      expect(p.last!.stats).toEqual(t.table.snapshot().stats);
      expect(p.room!.playing).toBe(false);
    }
  });

  test('everyone swaps at once, and play starts when the last one is done', () => {
    const t = openTable(['Ann', 'Bo'], 1);
    t.host.change({ type: 'deal' });
    const [ann, bo] = t.guests;
    expect(ann.game.swapsComplete).toEqual([false, false, false, true]);
    bo.move({ type: 'swapDone' });
    const [inHand, onTable] = [ann.me.hand[0].id, ann.me.faceUp[0].id];
    ann.move({ type: 'swap', handCardId: inHand, faceUpCardId: onTable });
    expect(ann.me.hand[0].id).toBe(onTable);
    expect(bo.game.players[1].faceUp[0].id).toBe(inHand);
    ann.move({ type: 'swapDone' });
    expect(ann.game.phase).toBe('swap');
    t.host.move({ type: 'swapDone' });
    expect([t.host, ann, bo].map((p) => p.game.phase)).toEqual(['playing', 'playing', 'playing']);
    // Swapping isn't a turn.
    expect(t.host.last!.stats.turns).toBe(0);
  });

  test('bots wait long enough for the play before theirs to be read', () => {
    const t = openTable([], 1);
    dealAndStart(t);
    if (t.host.myTurn) t.host.takeTurn();
    const before = t.host.game.log.length;
    jest.advanceTimersByTime(BOT_DELAY - 1);
    expect(t.host.game.log).toHaveLength(before);
    jest.advanceTimersByTime(1);
    expect(t.host.game.log.length).toBeGreaterThan(before);
  });

  test('the next one can be dealt when it is over, and not before', () => {
    const t = openTable(['Ann'], 1);
    dealAndStart(t);
    expect(playOut([t.host, ...t.guests])).toBe(true);
    dealAndStart(t);
    expect(t.host.last!.deal).toBe(2);
    expect(t.guests[0].game.phase).toBe('playing');
    expect(t.guests[0].last!.stats.turns).toBe(0);
  });

  test('every change to the table is saved', () => {
    const t = openTable(['Ann']);
    const before = t.saves();
    dealAndStart(t);
    const started = t.saves();
    expect(started).toBeGreaterThan(before);
    [t.host, ...t.guests].find((p) => p.myTurn)!.takeTurn();
    expect(t.saves()).toBe(started + 1);
  });
});

// ─── Moves that aren't allowed ───────────────────────────────────────────────

describe('moves the table refuses', () => {
  /** Two people, mid-game, `up` to play and `other` waiting. */
  function midGame() {
    const t = openTable(['Ann']);
    dealAndStart(t);
    const [up, other] = t.host.myTurn ? [t.host, t.guests[0]] : [t.guests[0], t.host];
    return { ...t, up, other };
  }
  /** Nothing changed, and only `p` heard about it. */
  function refused(p: TestPlayer, table: { snapshot(): TableSnapshot }, act: () => void) {
    const before = table.snapshot().game!;
    const heard = p.messages.length;
    act();
    expect(table.snapshot().game).toBe(before);
    expect(p.messages).toHaveLength(heard + 1); // their controls are waiting for an answer
    return p.last!;
  }

  test('out of turn', () => {
    const { table, other } = midGame();
    refused(other, table, () => other.move({ type: 'play', cardIds: [other.me.hand[0].id] }));
    refused(other, table, () => other.move({ type: 'pickup' }));
  });

  test('the same move twice', () => {
    const { table, up } = midGame();
    const turn = up.game.log.length;
    up.takeTurn();
    // The second tap was made on the table as it was before the first.
    refused(up, table, () => up.move({ type: 'pickup' }, { turn }));
    refused(up, table, () => up.move({ type: 'pickup' }, { deal: 0 }));
  });

  test("somebody else's cards, or cards that don't exist", () => {
    const { table, up, other } = midGame();
    const real = table.snapshot().game!;
    const theirs = real.players[other.last!.seat].hand[0].id;
    refused(up, table, () => up.move({ type: 'play', cardIds: [theirs] }));
    refused(up, table, () => up.move({ type: 'play', cardIds: ['nope'] }));
    refused(up, table, () => up.move({ type: 'flip', index: 0 })); // not while they hold cards
  });

  test('a play the rules forbid comes back with the reason, to that player only', () => {
    const { table, up, other } = midGame();
    // Give them a 3 to play on a king.
    const game = table.snapshot().game!;
    const low: Card = { id: 'test-low', rank: 3, suit: '♠' };
    game.playPile = [{ id: 'test-king', rank: 13, suit: '♠' }];
    game.players[up.last!.seat].hand[0] = low;
    const heard = other.messages.length;
    const answer = refused(up, table, () => up.move({ type: 'play', cardIds: ['test-low'] }));
    expect(answer.events).toEqual([
      expect.objectContaining({ type: 'playRejected', reason: expect.any(String) }),
    ]);
    expect(other.messages).toHaveLength(heard);
  });

  test('swapping after saying done', () => {
    const t = openTable(['Ann']);
    t.host.change({ type: 'deal' });
    const [ann] = t.guests;
    ann.move({ type: 'swapDone' });
    refused(ann, t.table, () =>
      ann.move({ type: 'swap', handCardId: ann.me.hand[0].id, faceUpCardId: ann.me.faceUp[0].id }));
    refused(ann, t.table, () => ann.move({ type: 'swapDone' }));
  });

  test('a face-down card can be flipped by its place, not named', () => {
    const { table, up } = midGame();
    const seat = up.last!.seat;
    const game = table.snapshot().game!;
    game.players[seat] = { ...game.players[seat], hand: [], faceUp: [] };
    const guess = game.players[seat].faceDown[1].id;
    refused(up, table, () => up.move({ type: 'play', cardIds: [guess] }));
    refused(up, table, () => up.move({ type: 'flip', index: 3 }));
    up.move({ type: 'flip', index: 1 });
    const flipped = up.last!.events.flatMap((e) =>
      e.type === 'cardsPlayed' ? ids(e.cards) : e.type === 'faceDownFlipFailed' ? [e.card.id] : []);
    expect(flipped).toEqual([guess]);
  });
});

// ─── Coming and going ────────────────────────────────────────────────────────

describe('when somebody drops out', () => {
  test('they show as away, and get their own seat and cards back', () => {
    const t = openTable(['Ann', 'Bo']);
    dealAndStart(t);
    const [ann, bo] = t.guests;
    const hand = ids(ann.me.hand);
    ann.drop();
    expect(bo.room!.seats[1].status).toBe('away');
    const again = new TestPlayer(t.table, 'Whatever', ann.token).hello();
    expect(bo.room!.seats[1]).toMatchObject({ name: 'Ann', status: 'here' });
    expect(again.room!.you).toBe(1);
    expect(ids(again.me.hand)).toEqual(hand);
    expect(again.last!.events).toEqual([]);
  });

  test('a seat opened somewhere else moves there', () => {
    const t = openTable(['Ann']);
    dealAndStart(t);
    const [ann] = t.guests;
    const again = new TestPlayer(t.table, 'Ann', ann.token).hello();
    expect(ann.bye).toBe('elsewhere');
    // The old line hanging up afterwards doesn't take the new one with it.
    ann.drop();
    expect(t.host.room!.seats[1].status).toBe('here');
    expect(names(again)).toEqual(['Hana', 'Ann']);
  });

  test('the table waits for them, until the host has a bot play their cards', () => {
    const t = openTable(['Ann']);
    dealAndStart(t);
    const [ann] = t.guests;
    if (t.host.myTurn) t.host.takeTurn();
    while (t.host.myTurn) t.host.takeTurn(); // a burn goes again
    ann.drop();
    const waiting = t.host.game.log.length;
    jest.advanceTimersByTime(BOT_DELAY * 20);
    expect(t.host.game.log).toHaveLength(waiting);

    t.host.change({ type: 'standIn', seat: 1 });
    expect(t.host.room!.seats[1]).toMatchObject({ status: 'away', standIn: true });
    jest.advanceTimersByTime(BOT_DELAY);
    expect(t.host.game.log.length).toBeGreaterThan(waiting);
    expect(t.host.game.players[1].isBot).toBe(false);

    // Coming back takes the cards out of the bot's hands.
    const again = new TestPlayer(t.table, 'Ann', ann.token).hello();
    expect(again.room!.seats[1]).toMatchObject({ status: 'here', standIn: false });
    expect(playOut([t.host, again])).toBe(true);
  });

  test('someone here but not answering can be stood in for, and take over again', () => {
    const t = openTable(['Ann', 'Bo']);
    t.host.change({ type: 'deal' });
    const [ann, bo] = t.guests;
    t.host.move({ type: 'swapDone' });
    bo.move({ type: 'swapDone' });
    ann.change({ type: 'standIn', seat: 2 }); // not theirs to say
    t.host.change({ type: 'standIn', seat: 0 }); // nor for the host
    expect(bo.room!.seats.some((s) => s.standIn)).toBe(false);

    // The bot finishes Ann's swap for them, which starts the game.
    t.host.change({ type: 'standIn', seat: 1 });
    expect(ann.game.phase).toBe('playing');
    expect(ann.room!.seats[1].standIn).toBe(true);
    ann.move({ type: 'pickup' }); // not while the bot has their cards
    ann.send({ t: 'back' });
    expect(ann.room!.seats[1].standIn).toBe(false);
    expect(playOut([t.host, ann, bo])).toBe(true);
    expect(ann.game.log.some((l) => l.playerId === 1)).toBe(true);
  });

  test('leaving mid-game hands the cards to a bot, and the seat goes when the game ends', () => {
    const t = openTable(['Ann', 'Bo']);
    dealAndStart(t);
    const [ann, bo] = t.guests;
    ann.send({ t: 'leave' });
    expect(ann.hungUp).toBe(true);
    expect(bo.room!.seats[1]).toMatchObject({ name: 'Ann', status: 'left' });
    expect(playOut([t.host, bo])).toBe(true);
    expect(names(bo)).toEqual(['Hana', 'Bo']);
    // The finished game still has them in it.
    expect(bo.game.players.map((p) => p.name)).toEqual(['Hana', 'Ann', 'Bo']);
    dealAndStart({ ...t, guests: [bo] });
    expect(bo.game.players.map((p) => p.name)).toEqual(['Hana', 'Bo']);
    expect(bo.last!.seat).toBe(1);
  });

  test('having second thoughts about leaving gets the seat back', () => {
    const t = openTable(['Ann', 'Bo']);
    dealAndStart(t);
    t.guests[0].send({ t: 'leave' });
    const again = new TestPlayer(t.table, 'Ann', t.guests[0].token).hello();
    expect(again.room!.seats[1]).toMatchObject({ name: 'Ann', status: 'here' });
    expect(playOut([t.host, again, t.guests[1]])).toBe(true);
  });

  test('leaving between games just frees the seat', () => {
    const { host, guests: [ann] } = openTable(['Ann'], 1);
    ann.send({ t: 'leave' });
    expect(names(host)).toEqual(['Hana', 'Bot 1']);
  });

  test('somebody who arrives mid-game waits for the next one', () => {
    const t = openTable(['Ann'], 4);
    dealAndStart(t);
    // Every chair is taken, so they take a bot's; that bot plays on.
    const late = new TestPlayer(t.table, 'Lou').hello();
    expect(late.bye).toBeNull();
    expect(late.last).toBeNull();
    expect(late.room!.playing).toBe(true);
    expect(late.room!.seats[late.room!.you].player).toBeNull();
    expect(names(late)).toEqual(['Hana', 'Ann', 'Bot 1', 'Bot 2', 'Bot 3', 'Lou']);
    expect(playOut([t.host, ...t.guests])).toBe(true);
    dealAndStart({ ...t, guests: [...t.guests, late] });
    expect(late.game.players.map((p) => p.name)).toContain('Lou');
    expect(late.last!.deal).toBe(2);
  });
});

describe('the host', () => {
  test('closing the table tells everyone, and the bots stop', () => {
    const t = openTable(['Ann'], 2);
    dealAndStart(t);
    t.table.close();
    expect(t.guests[0].bye).toBe('closed');
    const log = t.table.snapshot().game!.log.length;
    jest.advanceTimersByTime(BOT_DELAY * 10);
    expect(t.table.snapshot().game!.log).toHaveLength(log);
  });

  test('refreshing the page reopens the table where it was', () => {
    const t = openTable(['Ann'], 1);
    dealAndStart(t);
    for (let i = 0; i < 6; i++) {
      const up = [t.host, ...t.guests].find((p) => p.myTurn);
      if (up) up.takeTurn();
      else jest.advanceTimersByTime(BOT_DELAY);
    }
    const saved = JSON.stringify(t.table.snapshot());
    t.table.close();

    const back = reopen(JSON.parse(saved));
    expect(back.host.last!.game.log).toEqual(JSON.parse(saved).game.log);
    expect(back.host.room!.seats[1]).toMatchObject({ name: 'Ann', status: 'away' });
    const ann = new TestPlayer(back.table, 'Ann', t.guests[0].token).hello();
    expect(ids(ann.me.hand)).toEqual(ids(t.guests[0].me.hand));
    expect(playOut([back.host, ann])).toBe(true);
  });
});

describe('table talk between players', () => {
  test('a line reaches everyone in the game, the one who said it too', () => {
    const t = openTable(['Ann', 'Bo'], 1);
    dealAndStart(t);
    const { host, guests: [ann, bo] } = t;
    ann.say('Be there!');
    for (const p of [host, ann, bo]) expect(p.heard).toEqual(['Ann: Be there!']);
  });

  test('it is tidied up and cut to fit a bubble', () => {
    const t = openTable(['Ann']);
    dealAndStart(t);
    t.guests[0].say(`  nice\n\u202echeats  ${'!'.repeat(200)}`);
    const [line] = t.host.heard;
    expect(line.startsWith('Ann: nice cheats !!!')).toBe(true);
    expect(line.length).toBe('Ann: '.length + 60);
    t.host.say('   ');
    expect(t.host.heard).toHaveLength(1);
  });

  test('nobody can flood the table', () => {
    const t = openTable(['Ann']);
    dealAndStart(t);
    const { host, guests: [ann] } = t;
    ann.say('one');
    ann.say('two');
    host.say('three');
    expect(host.heard).toEqual(['Ann: one', 'Hana: three']);
    jest.advanceTimersByTime(1000);
    ann.say('four');
    expect(host.heard).toEqual(['Ann: one', 'Hana: three', 'Ann: four']);
  });

  test('there is nothing to say before the cards are dealt, or from outside the game', () => {
    const t = openTable(['Ann']);
    t.guests[0].say('early');
    expect(t.host.messages.some((m) => m.t === 'said')).toBe(false);
    dealAndStart(t);
    const late = new TestPlayer(t.table, 'Late').hello();
    late.say('hello?');
    expect(t.host.heard).toEqual([]);
    expect(late.messages.some((m) => m.t === 'said')).toBe(false);
  });
});
