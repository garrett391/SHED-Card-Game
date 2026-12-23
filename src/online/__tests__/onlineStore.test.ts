import { EMPTY_RECORDS } from '../../records/records';
import { useAchievementStore } from '../../store/achievementStore';
import { useGameStore } from '../../store/gameStore';
import { useRecordStore } from '../../store/recordStore';
import { memoryStorage, memoryTransport, TestPlayer } from '../../testing/onlineTable';
import { seedRandom } from '../../testing/seededRandom';
import { decideBotAction } from '../../ai/bot';
import { getPlaySource } from '../../engine/engine';
import { HostedTable, newTable } from '../hostedTable';
import { setTransport, useOnlineStore } from '../onlineStore';
import { findSeat } from '../savedSeat';

const CODE = 'BKTR';
const BOT_MS = 2500; // think + show, at normal speed
const online = () => useOnlineStore.getState();

let net: ReturnType<typeof memoryTransport>;
let unseed: () => void;

function defineGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

beforeEach(() => {
  jest.useFakeTimers();
  unseed = seedRandom(11);
  defineGlobal('localStorage', memoryStorage());
  defineGlobal('sessionStorage', memoryStorage());
  // No locks on seats, though newer versions of Node have them: those are
  // tested with savedSeat.
  defineGlobal('navigator', {});
  net = memoryTransport();
  setTransport(net.transport);
  useRecordStore.setState({ records: EMPTY_RECORDS });
  useAchievementStore.setState({ unlocked: {}, streak: 0, campaignLosses: 0 });
  useGameStore.getState().reset();
});
afterEach(() => {
  online().leave();
  setTransport(null);
  unseed();
  jest.useRealTimers();
});

/** Let promises and short timers run. */
const settle = () => jest.advanceTimersByTimeAsync(20);

/** Take a turn through the store, the way the table screen does. */
function takeTurn(): void {
  const { game, me } = online();
  const mine = game!.players[me];
  if (getPlaySource(mine) === 'faceDown') return online().playFaceDown(mine.faceDown[0].id);
  const action = decideBotAction(game!, me);
  if (action.type === 'pickup') return online().pickup();
  for (const id of action.cardIds) online().toggleSelect(id);
  online().playSelected(action.swapTargetId);
}
const myTurn = () => {
  const { game, me } = online();
  return game?.phase === 'playing' && game.currentPlayerIndex === me;
};

// ─── Hosting ─────────────────────────────────────────────────────────────────

describe('hosting', () => {
  async function hostWith(friend?: string) {
    await online().host('Hana', 'jake-classic');
    await settle();
    const { code } = online();
    let guest: TestPlayer | null = null;
    if (friend) {
      // A TestPlayer brings its own line; the door gives it to the table.
      const door = net.doors.get(code!)!;
      guest = new TestPlayer({ connect: door.guest } as HostedTable, friend).hello();
    }
    return { code: code!, guest: guest! };
  }

  test('opens a table under a code friends can call', async () => {
    const { code, guest } = await hostWith('Ann');
    expect(code).toMatch(/^[A-Z]{4}$/);
    expect(online()).toMatchObject({ status: 'on', hosting: true, reachable: true, problem: null });
    expect(online().room!.seats.map((s) => s.name)).toEqual(['Hana', 'Ann']);
    expect(guest.room!.you).toBe(1);
  });

  test('takes another code if somebody has that one', async () => {
    let first: string | null = null;
    const listen = net.transport.listen;
    setTransport({
      ...net.transport,
      listen: (code, secret, on, again) => {
        first ??= (net.doors.set(code, { secret: 'theirs', guest: () => {} }), code);
        return listen(code, secret, on, again);
      },
    });
    await online().host('Hana', 'jake-classic');
    await settle();
    expect(online().status).toBe('on');
    expect(online().code).not.toBe(first);
  });

  test('plays a game to the end, and the book gets the host’s result alone', async () => {
    const { guest } = await hostWith('Ann');
    online().change({ type: 'addBot' });
    online().change({ type: 'deal' });
    expect(online().game!.phase).toBe('swap');
    const [hand, up] = [online().game!.players[0].hand[0].id, online().game!.players[0].faceUp[0].id];
    online().swap(hand, up);
    expect(online().game!.players[0].hand[0].id).toBe(up);
    online().finishSwap();
    guest.move({ type: 'swapDone' });

    for (let i = 0; i < 2000 && online().game!.phase !== 'gameOver'; i++) {
      if (myTurn()) takeTurn();
      else if (guest.myTurn) guest.takeTurn();
      else jest.advanceTimersByTime(BOT_MS);
      expect(online().waiting).toBe(false); // the table is right here, so it answers at once
    }
    const { game } = online();
    expect(game!.phase).toBe('gameOver');
    expect(guest.game.winnerId).toBe(game!.winnerId);

    const { records } = useRecordStore.getState();
    const won = game!.winnerId === 0;
    expect(records.games).toBe(1);
    expect(records.wins).toBe(won ? 1 : 0);
    expect(records.recent[0].players.filter((p) => p.you).map((p) => p.name)).toEqual(['Hana']);
    expect(useAchievementStore.getState().streak).toBe(won ? 1 : 0);
    // Nothing to do with the game on this device.
    expect(useGameStore.getState().game).toBeNull();
  });

  test('closing the table tells the guests and forgets it', async () => {
    const { guest, code } = await hostWith('Ann');
    online().leave();
    expect(guest.bye).toBe('closed');
    expect(net.doors.has(code)).toBe(false);
    expect(online()).toMatchObject({ status: 'off', problem: null, room: null });
    const seat = findSeat();
    await settle();
    expect(await seat).toBeNull();
  });

  test('a refresh reopens the same table under the same code, mid-game', async () => {
    const { guest, code } = await hostWith('Ann');
    online().change({ type: 'deal' });
    online().finishSwap();
    guest.move({ type: 'swapDone' });
    if (myTurn()) takeTurn();
    const { log } = online().game!;
    const looking = findSeat();
    await settle();
    const seat = JSON.parse(JSON.stringify(await looking));
    expect(seat).toMatchObject({ code, hosting: { table: { deal: 1 } } });

    // The page goes, without a goodbye. A new one starts with what was saved.
    online().leave();
    await online().resume(seat);
    expect(online()).toMatchObject({ status: 'on', code, hosting: true, deal: 1 });
    expect(online().game!.log).toEqual(log);
    await settle();
    expect(net.doors.has(code)).toBe(true);
    const again = new TestPlayer({ connect: net.doors.get(code)!.guest } as HostedTable, 'Ann', guest.token).hello();
    expect(again.me.hand).toEqual(guest.me.hand);
  });

  test('no internet: says so, and is ready to try again', async () => {
    setTransport({
      ...net.transport,
      listen: (_code, _secret, on) => {
        setTimeout(on.unreachable, 1);
        return { close: () => {} };
      },
    });
    await online().host('Hana', 'jake-classic');
    await settle();
    expect(online()).toMatchObject({ status: 'off', problem: 'offline' });
  });

  test('being cut off from new players does not stop the game', async () => {
    let on!: Parameters<typeof net.transport.listen>[2];
    const listen = net.transport.listen;
    setTransport({
      ...net.transport,
      listen: (code, secret, handlers, again) => {
        on = handlers;
        return listen(code, secret, handlers, again);
      },
    });
    await hostWith();
    on.unreachable();
    expect(online()).toMatchObject({ status: 'on', reachable: false });
    on.ready();
    expect(online().reachable).toBe(true);
  });
});

// ─── Joining ─────────────────────────────────────────────────────────────────

describe('joining', () => {
  /** A table somebody else is hosting, with `bots` bots. */
  function theirTable(bots = 0) {
    const table = new HostedTable(newTable({ name: 'Hana', token: 'token-Hana' }, 'jake-classic'), {
      botDelayMs: () => 1000, onChange: () => {},
    });
    const open = () =>
      net.transport.listen(CODE, 'secret', {
        ready: () => {}, unreachable: () => {}, taken: () => {}, unsupported: () => {},
        guest: (line) => table.connect(line),
      });
    const door = open();
    const host = new TestPlayer(table, 'Hana').hello();
    for (let i = 0; i < bots; i++) host.change({ type: 'addBot' });
    return { table, host, door, open };
  }

  async function joinAndDeal(bots = 0) {
    const t = theirTable(bots);
    await online().join(CODE, 'Ann');
    await settle();
    t.host.change({ type: 'deal' });
    t.host.move({ type: 'swapDone' });
    online().finishSwap();
    return t;
  }

  test('what the players say shows for a moment, then goes', async () => {
    const { host } = await joinAndDeal();
    online().say('  Be there!  ');
    expect(online().said).toEqual({ 1: { text: 'Be there!', nonce: expect.any(Number) } });
    expect(host.heard).toEqual(['Ann: Be there!']);
    host.say('Sit dog');
    expect(online().said[0].text).toBe('Sit dog');
    // The same words again are a new line, with a new life.
    jest.advanceTimersByTime(3000);
    const first = online().said[0];
    host.say('Sit dog');
    expect(online().said[0]).not.toBe(first);
    jest.advanceTimersByTime(3000);
    expect(Object.keys(online().said)).toEqual(['0']);
    jest.advanceTimersByTime(3000);
    expect(online().said).toEqual({});
  });

  test('sits down at the table with that code', async () => {
    const { host } = theirTable();
    await online().join(CODE, 'Ann');
    expect(online().status).toBe('connecting');
    await settle();
    expect(online()).toMatchObject({ status: 'on', hosting: false, code: CODE });
    expect(host.room!.seats[1]).toMatchObject({ name: 'Ann', kind: 'guest', status: 'here' });
    online().rename('Annie');
    expect(host.room!.seats[1].name).toBe('Annie');
  });

  test('waits for a table that is not open yet', async () => {
    const { open, door, host } = theirTable();
    door.close();
    await online().join(CODE, 'Ann');
    await jest.advanceTimersByTimeAsync(20_000);
    expect(online()).toMatchObject({ status: 'connecting', code: CODE, problem: null });
    open();
    await jest.advanceTimersByTimeAsync(3000);
    expect(online().status).toBe('on');
    expect(host.room!.seats).toHaveLength(2);
  });

  test('says so when there is no getting online at all', async () => {
    setTransport({
      ...net.transport,
      dial: (_code, on) => {
        const timer = setTimeout(() => on.failed('offline'), 1);
        return () => clearTimeout(timer);
      },
    });
    await online().join(CODE, 'Ann');
    await settle();
    expect(online()).toMatchObject({ status: 'off', problem: 'offline' });
  });

  test('a table we never got into does not cost us the seat we had elsewhere', async () => {
    theirTable();
    await online().join(CODE, 'Ann');
    await settle();
    const savedSeat = () => JSON.parse(localStorage.getItem('shed-online-v1')!);
    expect(savedSeat()).toMatchObject({ code: CODE, name: 'Ann' });
    const { token } = savedSeat();
    // Wandering off to another table, and thinking better of it on the way.
    for (const go of [() => online().join('ZZZZ', 'Ann'), () => online().host('Ann', 'jake-classic')]) {
      const going = go();
      online().leave();
      await going;
      await settle();
      expect(savedSeat()).toMatchObject({ code: CODE, token });
      expect(savedSeat().left).toBeUndefined();
    }
  });

  test('changing your mind on the way calls it off', async () => {
    const { host } = theirTable();
    const going = online().join(CODE, 'Ann');
    online().leave();
    await going;
    await settle();
    expect(online().status).toBe('off');
    expect(host.room!.seats).toHaveLength(1);
  });

  test('wins count when they are yours, and not when they are somebody else’s', async () => {
    const results: boolean[] = [];
    const t = await joinAndDeal();
    for (let round = 0; round < 6; round++) {
      if (round > 0) {
        t.host.change({ type: 'deal' });
        t.host.move({ type: 'swapDone' });
        online().finishSwap();
      }
      for (let i = 0; i < 2000 && online().game!.phase !== 'gameOver'; i++) {
        if (myTurn()) takeTurn();
        else t.host.takeTurn();
      }
      results.push(online().game!.winnerId === online().me);
      const { records } = useRecordStore.getState();
      expect(records.games).toBe(round + 1);
      expect(records.wins).toBe(results.filter(Boolean).length);
    }
    // Both kinds came up, so both were checked.
    expect(new Set(results).size).toBe(2);
    const streak = results.length - 1 - results.lastIndexOf(false);
    expect(useAchievementStore.getState().streak).toBe(streak);
  });

  test('feats are earned by the player who did them', async () => {
    const t = await joinAndDeal();
    const real = t.table.snapshot().game!;
    // Whoever's turn it is plays two 10s: a Big Bomb.
    const bomb = (who: number) => {
      const g = t.table.snapshot().game!;
      g.currentPlayerIndex = who;
      g.players[who].hand = [
        { id: 'd0-r10-s♠', rank: 10, suit: '♠' },
        { id: 'd0-r10-s♥', rank: 10, suit: '♥' },
        { id: 'd0-r3-s♥', rank: 3, suit: '♥' },
      ];
      g.playPile = [];
    };
    expect(real.players).toHaveLength(2);
    bomb(0);
    t.host.move({ type: 'play', cardIds: ['d0-r10-s♠', 'd0-r10-s♥'] });
    expect(online().earnedThisGame).toEqual([]);
    expect(useAchievementStore.getState().unlocked).toEqual({});
    bomb(1);
    // A look at the table as it now is, then the same play.
    online().pickup();
    online().toggleSelect('d0-r10-s♠');
    online().toggleSelect('d0-r10-s♥');
    online().playSelected();
    expect(online().earnedThisGame).toEqual(['big-bomb']);
  });

  test('a play the rules forbid is explained without asking the table', async () => {
    const t = await joinAndDeal();
    while (!myTurn()) t.host.takeTurn();
    const { game, me } = online();
    // A king is showing, and we try a 3.
    const low = { id: 'low', rank: 3 as const, suit: '♠' as const };
    useOnlineStore.setState({
      game: {
        ...game!,
        playPile: [{ id: 'king', rank: 13, suit: '♠' }],
        players: game!.players.map((p, i) => (i === me ? { ...p, hand: [low] } : p)),
      },
    });
    const heard = t.host.messages.length;
    online().toggleSelect('low');
    online().playSelected();
    expect(online().latest.events).toEqual([expect.objectContaining({ type: 'playRejected' })]);
    expect(online()).toMatchObject({ waiting: false, selectedCardIds: ['low'] });
    expect(t.host.messages).toHaveLength(heard);
  });

  test('one move at a time: the controls wait for the table’s answer', async () => {
    const t = await joinAndDeal();
    while (!myTurn()) t.host.takeTurn();
    // A slow line: hold what we send until later.
    const line = net.lines[0];
    const { send } = line;
    const held: string[] = [];
    line.send = (text) => void held.push(text);
    takeTurn();
    expect(online().waiting).toBe(true);
    takeTurn();
    online().pickup();
    expect(held).toHaveLength(1);
    line.send = send;
    held.forEach(send);
    expect(online().waiting).toBe(false);
  });

  test('a dropped line comes back to the same seat and the same cards', async () => {
    const t = await joinAndDeal();
    if (t.host.myTurn) t.host.takeTurn();
    else takeTurn();
    const { latest } = online();
    expect(latest.events.length).toBeGreaterThan(0);
    const { hand } = online().game!.players[1];
    net.lines[0].close(); // the table's end
    net.lines[0].onClose(); // and ours
    expect(online().status).toBe('lost');
    expect(t.host.room!.seats[1].status).toBe('away');
    await jest.advanceTimersByTimeAsync(1000);
    expect(online().status).toBe('on');
    expect(online().game!.players[1].hand).toEqual(hand);
    expect(t.host.room!.seats[1].status).toBe('here');
    // Nothing new happened, so what did is still the latest.
    expect(online().latest).toBe(latest);
  });

  test('a game is only put in the book once, however often its results are reopened', async () => {
    const t = await joinAndDeal(1);
    for (let i = 0; i < 2000 && online().game!.phase !== 'gameOver'; i++) {
      if (myTurn()) takeTurn();
      else if (t.host.myTurn) t.host.takeTurn();
      else jest.advanceTimersByTime(1000);
    }
    const looking = findSeat();
    await settle();
    const seat = (await looking)!;
    await online().resume(seat);
    await settle();
    expect(online().game!.phase).toBe('gameOver');
    expect(useRecordStore.getState().records.games).toBe(1);
  });

  test('getting up and coming back finds the seat still there', async () => {
    const t = await joinAndDeal(1);
    const { me } = online();
    const { hand } = online().game!.players[me];
    const seat = () => t.host.room!.seats.find((s) => s.player === me)!;
    expect(seat()).toMatchObject({ name: 'Ann', status: 'here' });
    online().leave();
    expect(online().status).toBe('off');
    expect(seat()).toMatchObject({ name: 'Ann', status: 'left' });
    const going = online().join(CODE, 'Ann');
    await settle();
    await going;
    await settle();
    expect(seat()).toMatchObject({ name: 'Ann', status: 'here' });
    expect(online().me).toBe(me);
    expect(online().game!.players[me].hand).toEqual(hand);
  });

  test('the host closing the table is not the same as losing it', async () => {
    const { table } = await joinAndDeal();
    table.close();
    expect(online()).toMatchObject({ status: 'off', problem: 'closed', game: null });
    await jest.advanceTimersByTimeAsync(60_000);
    expect(online().status).toBe('off');
  });

  test('a bot can hold your cards, and you can have them back', async () => {
    const t = await joinAndDeal();
    t.host.change({ type: 'standIn', seat: 1 });
    expect(online().room!.seats[1].standIn).toBe(true);
    online().takeBack();
    expect(online().room!.seats[1].standIn).toBe(false);
  });
});

test('a local game in progress is still there afterwards', async () => {
  useGameStore.getState().startGame([{ name: 'Me', isBot: false }, { name: 'Bot 1', isBot: true }]);
  const local = useGameStore.getState().game;
  await online().host('Hana', 'jake-classic');
  await settle();
  online().change({ type: 'addBot' });
  online().change({ type: 'deal' });
  expect(useGameStore.getState().game).toBe(local);
  online().leave();
  expect(useGameStore.getState().game).toBe(local);
});
