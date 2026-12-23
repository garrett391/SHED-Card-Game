/**
 * Online play without the internet, for tests: players on the end of a line,
 * tables to sit them at, and stand-ins for PeerJS and the browser's storage.
 */
import { decideBotAction } from '../ai/bot';
import { getPlaySource } from '../engine/engine';
import { HostedTable, newTable, TableSnapshot } from '../online/hostedTable';
import { Link, linkPair } from '../online/link';
import {
  ByeReason,
  ClientMessage,
  GameMessage,
  Move,
  ONLINE_VERSION,
  readTableMessage,
  Room,
  TableChange,
  TableMessage,
} from '../online/protocol';
import { Transport } from '../online/transport';

export const BOT_DELAY = 1000;

export class TestPlayer {
  room: Room | null = null;
  last: GameMessage | null = null;
  bye: ByeReason | null = null;
  hungUp = false;
  /** Everything the table has sent, word for word. */
  readonly raw: string[] = [];
  readonly messages: TableMessage[] = [];
  private put: (text: string) => void;
  /** The line drops: the table isn't told why. */
  readonly drop: () => void;

  constructor(readonly table: HostedTable, readonly name: string, readonly token = `token-${name}`) {
    const [mine, theirs] = linkPair();
    mine.onMessage = (text) => {
      this.raw.push(text);
      const m = readTableMessage(text)!;
      this.messages.push(m);
      if (m.t === 'room') this.room = m.room;
      if (m.t === 'game') this.last = m;
      if (m.t === 'bye') this.bye = m.reason;
    };
    mine.onClose = () => {
      this.hungUp = true;
    };
    this.put = mine.send;
    this.drop = mine.close;
    table.connect(theirs);
  }

  send(m: ClientMessage | string): void {
    this.put(typeof m === 'string' ? m : JSON.stringify(m));
  }

  hello(version = ONLINE_VERSION): this {
    this.send({ t: 'hello', version, token: this.token, name: this.name });
    return this;
  }

  say(text: string): void {
    this.send({ t: 'say', text });
  }

  /** Every line this player has heard, as "who: what". */
  get heard(): string[] {
    return this.messages.flatMap((m) =>
      m.t === 'said' ? [`${this.game.players[m.player].name}: ${m.text}`] : [],
    );
  }

  change(change: TableChange): void {
    this.send({ t: 'change', change });
  }

  move(move: Move, at: { deal?: number; turn?: number } = {}): void {
    this.send({ t: 'move', deal: this.last!.deal, turn: this.last!.game.log.length, move, ...at });
  }

  get game() {
    return this.last!.game;
  }

  /** This player's cards, as they see them. */
  get me() {
    return this.game.players[this.last!.seat];
  }

  get myTurn(): boolean {
    return this.game.phase === 'playing' && this.game.currentPlayerIndex === this.last!.seat;
  }

  /** Whatever a sensible player would do, working only from what they see. */
  takeTurn(): void {
    if (getPlaySource(this.me) === 'faceDown') return this.move({ type: 'flip', index: 0 });
    const action = decideBotAction(this.game, this.last!.seat);
    this.move(
      action.type === 'pickup'
        ? { type: 'pickup' }
        : { type: 'play', cardIds: action.cardIds, swapTargetId: action.swapTargetId },
    );
  }
}

export interface TestTable {
  table: HostedTable;
  host: TestPlayer;
  guests: TestPlayer[];
  /** How many times the table asked to be saved. */
  saves: () => number;
}

/** A table with a host, the guests named and `bots` bots, not yet dealt. */
export function openTable(guests: string[] = [], bots = 0, tableId = 'jake-classic'): TestTable {
  return reopen(newTable({ name: 'Hana', token: 'token-Hana' }, tableId), guests, bots);
}

export function reopen(saved: TableSnapshot, guests: string[] = [], bots = 0): TestTable {
  let saves = 0;
  const table = new HostedTable(saved, {
    botDelayMs: () => BOT_DELAY,
    onChange: () => {
      saves += 1;
    },
  });
  const host = new TestPlayer(table, 'Hana').hello();
  const others = guests.map((name) => new TestPlayer(table, name).hello());
  for (let i = 0; i < bots; i++) host.change({ type: 'addBot' });
  return { table, host, guests: others, saves: () => saves };
}

/** Deal, and have every person say they're done swapping. */
export function dealAndStart({ host, guests }: TestTable): void {
  host.change({ type: 'deal' });
  for (const p of [host, ...guests]) p.move({ type: 'swapDone' });
}

/** Play the game out: people move as soon as it's their turn, bots in their
 *  own time. Returns false if it's still going after `limit` steps. */
export function playOut(players: TestPlayer[], limit = 3000): boolean {
  for (let i = 0; i < limit; i++) {
    if (players[0].game.phase === 'gameOver') return true;
    const up = players.find((p) => p.myTurn);
    if (up) up.takeTurn();
    else jest.advanceTimersByTime(BOT_DELAY);
  }
  return false;
}

/** Stands in for the internet: who has a table open under which code. */
export function memoryTransport() {
  const doors = new Map<string, { secret: string; guest: (line: Link) => void }>();
  /** Every line a guest has got through on, as the guest's end of it. */
  const lines: Link[] = [];
  const later = (fn: () => void) => {
    const timer = setTimeout(fn, 1);
    return () => clearTimeout(timer);
  };
  const transport: Transport = {
    listen(code, secret, on) {
      const theirs = doors.get(code);
      if (theirs && theirs.secret !== secret) {
        later(on.taken);
        return { close: () => {} };
      }
      const door = { secret, guest: on.guest };
      doors.set(code, door);
      later(on.ready);
      return {
        close: () => {
          if (doors.get(code) === door) doors.delete(code);
        },
      };
    },
    dial(code, on) {
      return later(() => {
        const door = doors.get(code);
        if (!door) return on.failed('notFound');
        const [ours, theirs] = linkPair();
        lines.push(ours);
        door.guest(theirs);
        on.open(ours);
      });
    },
  };
  return { transport, doors, lines };
}

/** sessionStorage or localStorage, in memory. */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
    clear: () => items.clear(),
  };
}
