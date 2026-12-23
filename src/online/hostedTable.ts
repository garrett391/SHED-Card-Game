/**
 * An online table, run by the host's device.
 *
 * It holds the real game: every hand, the deck, who sits where. Players'
 * devices send it moves; it checks each one, plays it through the engine,
 * and sends everybody the game as their own seat may see it (view.ts). The
 * host's screen is one more player on the end of a line, so there is one way
 * to play online, not two. The bots are played from here too, and so are the
 * cards of anyone who's had to step away.
 *
 * No React, no stores, no network: tests play whole games on it, and it
 * could move to a server as it is.
 */
import { GameStats, newGameStats, trackAction } from '../achievements/achievements';
import { decideBotAction, decideBotSwaps } from '../ai/bot';
import { MAX_PLAYERS, MIN_PLAYERS } from '../campaign/lastTable';
import { castFor, nextBotName, withSeatRules } from '../campaign/lineup';
import { RULE_PRESETS } from '../campaign/presets';
import * as engine from '../engine/engine';
import { BotStyle, GameEvent, GameState, PlayResult } from '../engine/types';
import { botLine, heckle } from '../table/tableTalk';
import { Link } from './link';
import {
  ByeReason,
  cleanLine,
  cleanName,
  ClientMessage,
  Move,
  NAME_LIMIT,
  ONLINE_VERSION,
  readClientMessage,
  Room,
  RoomSeat,
  TableChange,
  TableMessage,
  Talk,
} from './protocol';
import { eventsFor, viewFor } from './view';

interface Seat {
  name: string;
  kind: RoomSeat['kind'];
  /** How a bot plays, when it's one of a table's own hosts. */
  botStyle?: BotStyle;
  /** Proves whose seat it is. Bots have none. */
  token: string | null;
  /** They got up mid-game. The seat is kept until the game is over, in case
   *  they come back to it. */
  left: boolean;
  /** A bot is playing their cards for now. */
  standIn: boolean;
  /** Their place in the game on the table, or null if they weren't dealt in. */
  player: number | null;
}

/** All there is to a table, in a form that can be saved and opened again. */
export interface TableSnapshot {
  tableId: string;
  /** In turn order. The host sits first. */
  seats: Seat[];
  /** How many games have been dealt here. */
  deal: number;
  game: GameState | null;
  stats: GameStats | null;
}

const newSeat = (name: string, kind: Seat['kind'], token: string | null): Seat => ({
  name, kind, token, left: false, standIn: false, player: null,
});

/** A table with only its host sitting at it, and any cast its rules bring. */
export function newTable(host: { name: string; token: string }, tableId: string): TableSnapshot {
  const table: TableSnapshot = {
    tableId: 'jake-classic',
    seats: [newSeat(freeName(host.name, []), 'host', host.token)],
    deal: 0,
    game: null,
    stats: null,
  };
  pickRules(table, tableId);
  return table;
}

/** The least time between two lines from one player. */
const SAY_GAP_MS = 800;

export class HostedTable {
  /** Everyone who's connected. */
  private readonly lines = new Map<Seat, Link>();
  /** When each player last said something. */
  private readonly spoke = new WeakMap<Seat, number>();
  private botTimer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;

  constructor(
    /** newTable(), or one saved earlier. */
    private readonly table: TableSnapshot,
    private readonly options: {
      /** How long before a bot plays: long enough to read the play before it. */
      botDelayMs: () => number;
      /** Something about the table changed; save it. */
      onChange: () => void;
    },
  ) {
    this.playBots();
  }

  snapshot(): TableSnapshot {
    return this.table;
  }

  /** A device has reached the table. It's nobody until it says hello. */
  connect(line: Link): void {
    let seat: Seat | null = null;
    line.onMessage = (raw) => {
      const m = readClientMessage(raw);
      if (!m || this.closed) return;
      if (m.t === 'hello') {
        if (!seat) seat = this.sitDown(line, m);
      } else if (seat && this.lines.get(seat) === line) {
        this.receive(seat, m);
      }
    };
    line.onClose = () => {
      if (!seat || this.lines.get(seat) !== line) return;
      this.lines.delete(seat);
      this.sendRoom();
    };
  }

  /** The host is done: tell everyone, and stop. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.botTimer);
    for (const line of this.lines.values()) sayBye(line, 'closed');
    this.lines.clear();
  }

  // ─── Coming and going ──────────────────────────────────────────────────────

  private sitDown(line: Link, hello: Extract<ClientMessage, { t: 'hello' }>): Seat | null {
    if (hello.version !== ONLINE_VERSION) {
      sayBye(line, 'version');
      return null;
    }
    let seat = this.table.seats.find((s) => s.token === hello.token) ?? null;
    if (seat) {
      // Back in their own seat, after a refresh or a dropped connection. The
      // old line may not have noticed it's dead yet; this one replaces it.
      const old = this.lines.get(seat);
      if (old) sayBye(old, 'elsewhere');
      seat.left = false;
      seat.standIn = false;
    } else {
      seat = this.seatGuest(hello.name, hello.token);
      if (!seat) {
        sayBye(line, 'full');
        return null;
      }
    }
    this.lines.set(seat, line);
    this.playBots(); // one may have been about to play for them
    this.sendRoom();
    this.sendGame(seat);
    this.options.onChange();
    return seat;
  }

  /** A seat for somebody new. A full table makes room by sending a bot home
   *  (one in the middle of a game plays on, and just isn't in the next one).
   *  Null if there are no bots to send. */
  private seatGuest(name: string, token: string): Seat | null {
    const { seats } = this.table;
    let place = seats.length;
    if (place >= MAX_PLAYERS) {
      place = seats.map((s) => s.kind).lastIndexOf('bot');
      if (place < 0) return null;
    }
    const others = seats.filter((_, i) => i !== place);
    const seat = newSeat(freeName(name, others), 'guest', token);
    seats[place] = seat;
    return seat;
  }

  private receive(seat: Seat, m: ClientMessage): void {
    switch (m.t) {
      case 'move':
        return this.move(seat, m);
      case 'leave':
        return this.getUp(seat);
      case 'back':
        if (!seat.standIn) return;
        seat.standIn = false;
        return this.roomChanged();
      case 'name':
        // The names in a game are fixed when it's dealt.
        if (this.playing) return;
        seat.name = freeName(m.name, this.table.seats.filter((s) => s !== seat));
        return this.roomChanged();
      case 'say':
        return this.say(seat, m.text);
      case 'change':
        if (seat.kind === 'host') this.change(m.change);
    }
  }

  /** A player's line, passed on to everyone in the game with them. Nothing
   *  is kept: it's gone when its bubble is. */
  private say(seat: Seat, said: string): void {
    const text = cleanLine(said);
    const { player } = seat;
    if (!text || player === null || !this.table.game) return;
    const now = Date.now();
    if (now - (this.spoke.get(seat) ?? -SAY_GAP_MS) < SAY_GAP_MS) return;
    this.spoke.set(seat, now);
    for (const s of this.table.seats) {
      if (s.player !== null) this.send(s, { t: 'said', player, text });
    }
  }

  /** Somebody got up from the table, on purpose. */
  private getUp(seat: Seat): void {
    if (seat.kind === 'host') return this.close();
    const line = this.lines.get(seat);
    this.lines.delete(seat);
    line?.close();
    if (this.playing && seat.player !== null) seat.left = true;
    else this.removeSeat(seat);
    this.roomChanged();
  }

  private removeSeat(seat: Seat): void {
    this.table.seats = this.table.seats.filter((s) => s !== seat);
  }

  // ─── What only the host may do ─────────────────────────────────────────────

  private change(c: TableChange): void {
    const { table } = this;
    const seat = 'seat' in c ? table.seats[c.seat] : undefined;
    if (c.type === 'standIn') {
      if (!this.playing || seat?.kind !== 'guest' || seat.player === null) return;
      seat.standIn = true;
      return this.roomChanged();
    }
    // The rest is for between games.
    if (this.playing) return;
    switch (c.type) {
      case 'rules':
        pickRules(table, c.tableId);
        break;
      case 'addBot':
        if (table.seats.length < MAX_PLAYERS) {
          table.seats.push(newSeat(nextBotName(table.seats), 'bot', null));
        }
        break;
      case 'renameBot':
        if (seat?.kind === 'bot') {
          seat.name = freeName(c.name || nextBotName(table.seats), table.seats.filter((s) => s !== seat));
        }
        break;
      case 'remove': {
        if (!seat || seat.kind === 'host') return;
        const line = this.lines.get(seat);
        this.lines.delete(seat);
        if (line) sayBye(line, 'removed');
        this.removeSeat(seat);
        break;
      }
      case 'deal':
        return this.deal();
    }
    this.roomChanged();
  }

  private deal(): void {
    const { table } = this;
    if (table.seats.length < MIN_PLAYERS) return;
    const rules = RULE_PRESETS[table.tableId];
    const lineup = table.seats.map(({ name, kind, botStyle }) => ({ name, isBot: kind === 'bot', botStyle }));
    table.game = engine.createGame(withSeatRules(lineup, rules), rules);
    table.stats = newGameStats(table.seats.length);
    table.deal += 1;
    table.seats.forEach((s, i) => {
      s.player = i;
    });
    this.playBots();
    this.sendRoom();
    this.table.seats.forEach((s) => this.sendGame(s));
    this.options.onChange();
  }

  // ─── The game ──────────────────────────────────────────────────────────────

  /** Cards are on the table. */
  private get playing(): boolean {
    return this.table.game !== null && this.table.game.phase !== 'gameOver';
  }

  private move(seat: Seat, m: Extract<ClientMessage, { t: 'move' }>): void {
    const { game, deal } = this.table;
    if (!game || seat.player === null) return;
    // Made on a table that has since moved on: a double tap, or a bot that
    // got there first.
    const late = m.deal !== deal || m.turn !== game.log.length || seat.standIn;
    const result = late ? { state: game, events: [] } : play(game, seat.player, m.move);
    // Every move gets an answer, since their controls are waiting for one: if
    // nothing came of it, the table as it is, and why.
    if (result.state === game) this.sendGame(seat, result.events);
    else this.moveOn(result);
  }

  /** An action went through: show everyone, and on to the next. */
  private moveOn({ state, events }: PlayResult): void {
    const { table } = this;
    const before = table.game!;
    let talk: Talk | null = null;
    if (before.phase === 'playing') {
      table.stats = trackAction(before, events, state, table.stats!).stats;
      talk = talkAfter(before, events, state);
    }
    table.game = state;
    for (const seat of table.seats) this.sendGame(seat, events, talk);
    if (!this.playing) {
      // Whoever got up during the game isn't at the table for the next one.
      table.seats = table.seats.filter((s) => !s.left);
      for (const seat of table.seats) seat.standIn = false;
      this.sendRoom();
    }
    this.playBots();
    this.options.onChange();
  }

  /** Is a bot playing this player's cards: a bot of its own, or one standing
   *  in for somebody who isn't here to? */
  private playedByBot(player: number): boolean {
    if (this.table.game!.players[player].isBot) return true;
    const seat = this.table.seats.find((s) => s.player === player);
    return !seat || seat.left || seat.standIn;
  }

  /** Let the bots get on with it: their swaps at once, a turn after a pause. */
  private playBots(): void {
    clearTimeout(this.botTimer);
    const { table } = this;
    if (table.game?.phase === 'swap') {
      let game: GameState = table.game;
      table.game.players.forEach((_, i) => {
        if (game.swapsComplete[i] || !this.playedByBot(i)) return;
        for (const { handCardId, faceUpCardId } of decideBotSwaps(game, i)) {
          game = engine.swapCards(game, i, handCardId, faceUpCardId);
        }
        game = engine.finishSwap(game, i);
      });
      table.game = game;
    }
    if (table.game?.phase === 'playing' && this.playedByBot(table.game.currentPlayerIndex)) {
      this.botTimer = setTimeout(() => this.botTurn(), this.options.botDelayMs());
    }
  }

  private botTurn(): void {
    const game = this.table.game!;
    const me = game.currentPlayerIndex;
    const action = decideBotAction(game, me);
    this.moveOn(
      action.type === 'pickup'
        ? engine.pickupPile(game, me)
        : engine.playCards(game, me, action.cardIds, { swapTargetId: action.swapTargetId }),
    );
  }

  // ─── Telling everyone ──────────────────────────────────────────────────────

  /** Who's at the table changed, and with it perhaps who a bot plays for. */
  private roomChanged(): void {
    const before = this.table.game;
    this.playBots();
    this.sendRoom();
    // A bot finished somebody's swap for them.
    if (this.table.game !== before) this.table.seats.forEach((s) => this.sendGame(s));
    this.options.onChange();
  }

  private sendRoom(): void {
    const { tableId, seats } = this.table;
    const room: Omit<Room, 'you'> = {
      tableId,
      playing: this.playing,
      seats: seats.map((s) => ({
        name: s.name,
        kind: s.kind,
        status: s.left ? 'left' : s.kind === 'bot' || this.lines.has(s) ? 'here' : 'away',
        standIn: s.standIn,
        player: s.player,
      })),
    };
    seats.forEach((s, you) => this.send(s, { t: 'room', room: { ...room, you } }));
  }

  /** The game as this seat may see it, and what just happened. */
  private sendGame(seat: Seat, events: readonly GameEvent[] = [], talk: Talk | null = null): void {
    const { game, stats, deal } = this.table;
    if (!game || !stats || seat.player === null) return;
    this.send(seat, {
      t: 'game',
      deal,
      seat: seat.player,
      game: viewFor(game, seat.player),
      events: eventsFor(events, seat.player),
      stats,
      talk,
    });
  }

  private send(seat: Seat, message: TableMessage): void {
    this.lines.get(seat)?.send(JSON.stringify(message));
  }
}

// ─── Rules of the house ──────────────────────────────────────────────────────

/**
 * A player's move, played on the real game. Comes back with the state it was
 * given if nothing came of it. The engine checks the move is legal; what's
 * checked here is only what it has no reason to when everyone shares a device.
 */
function play(game: GameState, me: number, move: Move): PlayResult {
  const nothing: PlayResult = { state: game, events: [] };
  const player = game.players[me];
  const blind = engine.getPlaySource(player) === 'faceDown';
  switch (move.type) {
    case 'swap':
      // Done is done, even while others are still swapping.
      if (game.swapsComplete[me]) return nothing;
      return { state: engine.swapCards(game, me, move.handCardId, move.faceUpCardId), events: [] };
    case 'swapDone':
      if (game.swapsComplete[me]) return nothing;
      return { state: engine.finishSwap(game, me), events: [] };
    case 'play':
      // Playing a face-down card by name would mean having guessed it.
      if (blind) return nothing;
      return engine.playCards(game, me, move.cardIds, { swapTargetId: move.swapTargetId });
    case 'flip': {
      const card = blind ? player.faceDown[move.index] : undefined;
      return card ? engine.playCards(game, me, [card.id]) : nothing;
    }
    case 'pickup':
      return engine.pickupPile(game, me);
  }
}

/** Switch the table's rules. At a seat-rules table (the Outlaw Pass, the
 *  Council) the rules ride on its cast, so they take the bots' places, as
 *  many as there's room for beside the people already sitting. */
function pickRules(table: TableSnapshot, tableId: string): void {
  if (!Object.prototype.hasOwnProperty.call(RULE_PRESETS, tableId)) return;
  table.tableId = tableId;
  if (!RULE_PRESETS[tableId].seatRules) return;
  const people = table.seats.filter((s) => s.kind !== 'bot');
  const cast = castFor(tableId).slice(0, MAX_PLAYERS - people.length)
    .map(({ name, botStyle }) => ({ ...newSeat(name, 'bot', null), botStyle }));
  // The characters are known by name, so somebody sharing one gives way.
  for (const p of people) {
    p.name = freeName(p.name, [...cast, ...people.filter((o) => o !== p)]);
  }
  table.seats = [...people, ...cast];
}

/** What a character says after a turn: the bot that took it, or one of them
 *  reacting to a person's. Decided here so that everybody hears the same line. */
function talkAfter(before: GameState, events: readonly GameEvent[], after: GameState): Talk | null {
  const actor = before.players[before.currentPlayerIndex];
  if (!actor.isBot) return heckle(after, events);
  const text = botLine(actor.name, events, after, before.ruleConfig);
  return text ? { playerId: actor.id, text } : null;
}

/** `name`, or the nearest thing to it that nobody else at the table has:
 *  a second Erich is "Erich 2", a second "Player 1" is "Player 2". */
function freeName(name: string, others: readonly { name: string }[]): string {
  const wanted = cleanName(name) || 'Player 1';
  const taken = (n: string) => others.some((o) => o.name === n);
  if (!taken(wanted)) return wanted;
  const stem = wanted.replace(/ \d$/, '').slice(0, NAME_LIMIT - 2).trim();
  let n = 2;
  while (taken(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

function sayBye(line: Link, reason: ByeReason): void {
  line.send(JSON.stringify({ t: 'bye', reason } satisfies TableMessage));
  line.close();
}
