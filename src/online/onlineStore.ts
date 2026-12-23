/**
 * This device's place at an online table: getting there, what's on it, and
 * what you do at it. The screens under /online read this the way the local
 * table's screens read gameStore.
 *
 * The difference is where the game is. It lives on the host's device
 * (hostedTable.ts), so what you do here is send a message, and the game
 * changes when the table says it has. The host's own screen works the same
 * way, through a line that never leaves the device. The local game in
 * gameStore isn't touched, and is still there to resume afterwards.
 */
import { create } from 'zustand';
import { AchievementId, GameStats, trackAction } from '../achievements/achievements';
import { playCards } from '../engine/engine';
import { GameEvent, GameState } from '../engine/types';
import { useAchievementStore } from '../store/achievementStore';
import { finishGame } from '../store/finishGame';
import { useProfileStore } from '../store/profileStore';
import { pacingFor } from '../table/pacing';
import { toggleCard, toggleRank } from '../table/selection';
import { Connection } from './connection';
import { HostedTable, newTable } from './hostedTable';
import { linkPair } from './link';
import {
  ByeReason, cleanLine, GameMessage, Move, newCode, newToken, Room, TableChange, Talk,
} from './protocol';
import { dropSeat, findSeat, letGo, SavedSeat, saveSeat, takeSeat } from './savedSeat';
import { DialProblem, Transport } from './transport';

export type OnlineStatus =
  /** Not at a table. */
  | 'off'
  /** Opening one, or trying to get to one for the first time. */
  | 'connecting'
  | 'on'
  /** The line to it is down, and we're trying to get back. */
  | 'lost';

/** Why we aren't at the table we asked for, or aren't any more. */
export type OnlineProblem = Exclude<DialProblem, 'notFound'> | ByeReason;

interface Table {
  status: OnlineStatus;
  /** Null until a new table has its code. */
  code: string | null;
  hosting: boolean;
  /** For the host: whether friends can get through to the table right now. */
  reachable: boolean;
  room: Room | null;

  /** The game as this seat sees it. Null until we've been dealt in. */
  game: GameState | null;
  /** Which player in it is us. */
  me: number;
  /** Which of the table's games it is. */
  deal: number;
  stats: GameStats | null;
  /** What just happened. A new object every time something does, even if
   *  it's the same thing twice. */
  latest: { events: GameEvent[]; talk: Talk | null };
  /** What players have just said, by player. Each line goes when its
   *  bubble has; a new `nonce` is a new line, even with the same words. */
  said: Record<number, { text: string; nonce: number }>;
  earnedThisGame: AchievementId[];
  selectedCardIds: string[];
  /** We've made a move and the table hasn't answered yet. */
  waiting: boolean;
}

interface OnlineStore extends Table {
  problem: OnlineProblem | null;

  // getting there
  host: (name: string, tableId: string) => Promise<void>;
  join: (code: string, name: string) => Promise<void>;
  /** Back to a seat from before (see savedSeat.ts). */
  resume: (seat: SavedSeat) => Promise<void>;
  /** Get up. For the host, that closes the table. */
  leave: () => void;

  // around the table
  rename: (name: string) => void;
  /** Host only. */
  change: (change: TableChange) => void;
  /** Take your cards back from the bot that's been playing them. */
  takeBack: () => void;
  /** Say something to the table. */
  say: (text: string) => void;

  // the game
  swap: (handCardId: string, faceUpCardId: string) => void;
  finishSwap: () => void;
  toggleSelect: (cardId: string) => void;
  selectRank: (cardId: string) => void;
  playSelected: (swapTargetId?: number) => void;
  playFaceDown: (cardId: string) => void;
  pickup: () => void;
}

const NOWHERE: Table = {
  status: 'off',
  code: null,
  hosting: false,
  reachable: true,
  room: null,
  game: null,
  me: 0,
  deal: 0,
  stats: null,
  latest: { events: [], talk: null },
  said: {},
  earnedThisGame: [],
  selectedCardIds: [],
  waiting: false,
};

/** Everything behind one stay at one table. */
interface Visit {
  saved: SavedSeat;
  /** The seat has been ours, now or before, so it's what is saved. Until
   *  then that may be a seat at some other table. */
  known: boolean;
  connection?: Connection;
  /** The host's: the table itself, and the door friends come in by. */
  table?: HostedTable;
  door?: { close: () => void };
}

let visit: Visit | null = null;

/** A little longer than a speech bubble takes to come and go. */
const SAID_MS = 5000;
let lines = 0;

let transport: Transport | null = null;
/** Tests bring their own. */
export function setTransport(t: Transport | null): void {
  transport = t;
}
/** PeerJS is only downloaded once somebody plays online. */
async function getTransport(): Promise<Transport> {
  return transport ?? (await import('./peer')).peerTransport;
}

export const useOnlineStore = create<OnlineStore>()((set, get) => {
  // ─── Coming and going ──────────────────────────────────────────────────────

  /** Clear the table away, and say why if the player needs to know. */
  const end = (problem: OnlineProblem | null) => {
    const v = visit;
    visit = null;
    // The table first, so its guests hear that it's closed and not that the
    // host has wandered off.
    v?.table?.close();
    v?.connection?.close();
    v?.door?.close();
    letGo();
    set({ ...NOWHERE, problem });
  };

  /** Set out for a table. Null if that's as far as we got: it was called
   *  off, or the page couldn't load what it needs. */
  const begin = async (
    saved: SavedSeat,
    known: boolean,
  ): Promise<{ v: Visit; via: Transport } | null> => {
    end(null);
    // From here on there's something to call off, whatever we're waiting for.
    const v: Visit = { saved, known };
    visit = v;
    set({ status: 'connecting', hosting: !!saved.hosting, code: saved.hosting ? null : saved.code });
    if (!saved.hosting) {
      // Someone who got up mid-game and thought better of it gets their own
      // seat back.
      const had = await findSeat();
      if (had && !had.hosting && had.code === saved.code) {
        saved.token = had.token;
        saved.recorded = had.recorded;
      }
      if (visit !== v) return null;
    }
    await takeSeat(saved.token);
    const via = await getTransport().catch(() => null);
    if (visit !== v) return null;
    if (!via) end('offline');
    return via && { v, via };
  };

  /** Take our seat, over whatever line `call` gets us. */
  const sit = (v: Visit, call: ConstructorParameters<typeof Connection>[0]) => {
    const over = (why: OnlineProblem) => {
      if (visit !== v) return;
      if (v.known) dropSeat();
      end(why);
    };
    v.connection = new Connection(call, v.saved, {
      message: (m) => {
        if (visit !== v) return;
        v.known = true;
        if (m.t === 'room') set({ status: 'on', room: m.room });
        else if (m.t === 'said') onSaid(m.player, m.text);
        else onGame(v, m);
        if (!v.saved.hosting) saveSeat(v.saved);
      },
      lost: () => {
        if (visit === v) set({ status: 'lost', waiting: false });
      },
      failed: over,
      bye: over,
    }, v.known);
  };

  /** Open a table on this device, and sit at it. */
  const open = (v: Visit, via: Transport, reopening: boolean) => {
    const { saved } = v;
    const hosting = saved.hosting!;
    const table = new HostedTable(hosting.table, {
      botDelayMs: () => {
        const { thinkMs, displayMs } = pacingFor(useProfileStore.getState().gameSpeed);
        return displayMs + thinkMs;
      },
      onChange: () => {
        if (visit === v) saveSeat(saved);
      },
    });
    v.table = table;
    const sitDown = () => {
      if (v.connection) return;
      sit(v, (on) => {
        const [ours, theirs] = linkPair();
        table.connect(theirs);
        on.open(ours);
        return () => {};
      });
    };
    const listen = () => {
      v.door = via.listen(saved.code, hosting.secret, {
        ready: () => {
          if (visit !== v) return;
          set({ code: saved.code, reachable: true });
          sitDown();
        },
        unreachable: () => {
          if (visit !== v) return;
          if (v.connection) set({ reachable: false });
          else end('offline');
        },
        taken: () => {
          if (visit !== v) return;
          saved.code = newCode();
          listen();
        },
        unsupported: () => {
          if (visit === v) end('unsupported');
        },
        guest: (line) => table.connect(line),
      }, reopening);
    };
    if (reopening) {
      set({ code: saved.code });
      sitDown();
    }
    listen();
  };

  // ─── The game ──────────────────────────────────────────────────────────────

  const onGame = (v: Visit, m: GameMessage) => {
    const s = get();
    const before = s.deal === m.deal ? s.game : null;
    const earned: AchievementId[] = [];
    if (before?.phase === 'playing' && s.stats && m.events.length > 0) {
      earned.push(...trackAction(before, m.events, m.game, s.stats, m.seat).earned);
    }
    // Remembered with the seat, so coming back to the results after a
    // refresh doesn't put the game in the book twice.
    if (m.game.phase === 'gameOver' && v.saved.recorded !== m.deal) {
      v.saved.recorded = m.deal;
      saveSeat(v.saved);
      earned.push(...finishGame(m.game, m.stats, { campaignId: null, me: m.seat }));
    }
    const fresh = useAchievementStore.getState().unlock(earned);
    // Keep what's picked out if our turn is still the same one: a refused
    // play can be put right without choosing every card again.
    const sameTurn = before?.log.length === m.game.log.length;
    set({
      status: 'on',
      game: m.game,
      me: m.seat,
      deal: m.deal,
      stats: m.stats,
      // A message that only catches us up has no news in it.
      latest:
        m.events.length > 0 ? { events: m.events, talk: m.talk }
        : before ? s.latest
        : NOWHERE.latest,
      earnedThisGame: before ? [...s.earnedThisGame, ...fresh] : fresh,
      selectedCardIds: sameTurn ? s.selectedCardIds : [],
      waiting: false,
    });
  };

  const onSaid = (player: number, text: string) => {
    const line = { text: cleanLine(text), nonce: ++lines };
    if (!line.text) return;
    set((s) => ({ said: { ...s.said, [player]: line } }));
    setTimeout(() => {
      set((s) => {
        if (s.said[player] !== line) return s;
        const { [player]: _gone, ...said } = s.said;
        return { said };
      });
    }, SAID_MS);
  };

  const move = (m: Move) => {
    const { status, game, deal, waiting } = get();
    if (status !== 'on' || !game) return;
    // One go per turn. Swaps can follow each other as fast as you like.
    if (waiting && game.phase === 'playing') return;
    // Before sending, since the host's own table answers straight away.
    set({ waiting: true });
    const sent = visit?.connection?.send({ t: 'move', deal, turn: game.log.length, move: m });
    if (!sent) set({ waiting: false });
  };

  return {
    ...NOWHERE,
    problem: null,

    host: async (name, tableId) => {
      const token = newToken();
      const go = await begin({
        code: newCode(),
        token,
        name,
        recorded: 0,
        hosting: { secret: newToken(), table: newTable({ name, token }, tableId) },
      }, false);
      if (go) open(go.v, go.via, false);
    },

    join: async (code, name) => {
      const go = await begin({ code, token: newToken(), name, recorded: 0 }, false);
      if (go) sit(go.v, (on) => go.via.dial(code, on));
    },

    resume: async (seat) => {
      const go = await begin(seat, true);
      if (!go) return;
      if (seat.hosting) open(go.v, go.via, true);
      else sit(go.v, (on) => go.via.dial(seat.code, on));
    },

    leave: () => {
      if (!visit) return;
      const { saved, known, connection } = visit;
      if (!saved.hosting) connection?.send({ t: 'leave' });
      if (known && saved.hosting) dropSeat();
      else if (known) saveSeat({ ...saved, left: true });
      end(null);
    },

    rename: (name) => {
      if (visit) visit.saved.name = name;
      visit?.connection?.send({ t: 'name', name });
    },
    change: (change) => {
      visit?.connection?.send({ t: 'change', change });
    },
    takeBack: () => {
      visit?.connection?.send({ t: 'back' });
    },

    say: (text) => {
      const line = cleanLine(text);
      if (line && get().game) visit?.connection?.send({ t: 'say', text: line });
    },

    swap: (handCardId, faceUpCardId) => move({ type: 'swap', handCardId, faceUpCardId }),
    finishSwap: () => move({ type: 'swapDone' }),

    toggleSelect: (id) =>
      set((s) =>
        s.game ? { selectedCardIds: toggleCard(s.game.players[s.me], s.selectedCardIds, id) } : s,
      ),
    selectRank: (id) =>
      set((s) =>
        s.game ? { selectedCardIds: toggleRank(s.game.players[s.me], s.selectedCardIds, id) } : s,
      ),

    playSelected: (swapTargetId) => {
      const { game, me, selectedCardIds } = get();
      if (!game || selectedCardIds.length === 0) return;
      // Tried on our own copy first, so a play the rules don't allow gets
      // its reason at once instead of asking the table.
      const r = playCards(game, me, selectedCardIds, { swapTargetId });
      if (r.state === game) set({ latest: { events: r.events, talk: null } });
      else move({ type: 'play', cardIds: selectedCardIds, swapTargetId });
    },
    playFaceDown: (id) => {
      const { game, me } = get();
      const index = game?.players[me].faceDown.findIndex((c) => c.id === id) ?? -1;
      if (index >= 0) move({ type: 'flip', index });
    },
    pickup: () => move({ type: 'pickup' }),
  };
});

/** A sign that we might get through now: the page is back on screen, or the
 *  device back on the internet. No need to wait for the next try. */
if (typeof document !== 'undefined' && typeof window !== 'undefined' && window.addEventListener) {
  const nudge = () => visit?.connection?.nudge();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) nudge();
  });
  window.addEventListener('online', nudge);
}
