/**
 * What the devices at an online table say to each other.
 *
 * One device, the host's, runs the table (hostedTable.ts). The others send
 * it moves, and it sends each of them the game as their seat may see it
 * (view.ts). Everything crosses as JSON text, and what arrives is checked
 * here before anything acts on it: it comes from somebody else's device.
 */
import type { GameStats } from '../achievements/achievements';
import type { GameEvent, GameState } from '../engine/types';

/**
 * Bump when these messages, or the GameState, RuleConfig or GameStats they
 * carry, change shape. Players on different versions are told to refresh
 * instead of being dealt into a game one of them can't read.
 */
export const ONLINE_VERSION = 1;

// ─── Table codes and names ───────────────────────────────────────────────────

/** No vowels, so no accidental words, and no letter that reads as a digit. */
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;

export function newCode(): string {
  return Array.from({ length: CODE_LENGTH }, () =>
    CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)],
  ).join('');
}

/** The code in what somebody typed or pasted, spaces and full stops and all
 *  (the whole link works too), or null if there isn't one. */
export function parseCode(text: string): string | null {
  const linked = /[?&]code=([^&#\s]*)/i.exec(text)?.[1];
  const letters = (linked ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.length === CODE_LENGTH && [...letters].every((l) => CODE_LETTERS.includes(l))
    ? letters
    : null;
}

/** A secret only this device knows: it proves who a seat belongs to. */
export function newToken(): string {
  const bytes = new Uint8Array(16);
  // The iOS and Android apps have no crypto, and no online play to need it.
  globalThis.crypto?.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const NAME_LIMIT = 16;
/** What fits in a speech bubble. */
export const LINE_LIMIT = 60;

/** Text fit to show everyone: one line, no invisible control characters
 *  (some flip the text around them), and no longer than `limit`. */
function clean(text: string, limit: number): string {
  const visible = text.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ');
  return [...visible.replace(/\s+/g, ' ').trim()].slice(0, limit).join('').trim();
}

/** A name, no longer than setup allows. */
export const cleanName = (name: string): string => clean(name, NAME_LIMIT);
/** Something a player says across the table. */
export const cleanLine = (text: string): string => clean(text, LINE_LIMIT);

// ─── From a player's device to the table ─────────────────────────────────────

export type Move =
  | { type: 'swap'; handCardId: string; faceUpCardId: string }
  | { type: 'swapDone' }
  | { type: 'play'; cardIds: string[]; swapTargetId?: number }
  /** A face-down card, by position: nobody knows what theirs are. */
  | { type: 'flip'; index: number }
  | { type: 'pickup' };

/** What only the host may do. */
export type TableChange =
  | { type: 'rules'; tableId: string }
  | { type: 'addBot' }
  | { type: 'renameBot'; seat: number; name: string }
  | { type: 'remove'; seat: number }
  | { type: 'deal' }
  /** Have a bot play somebody's cards, so the table isn't stuck waiting. */
  | { type: 'standIn'; seat: number };

export type ClientMessage =
  /** Sit down, or sit back down: a token the table knows gets its seat back. */
  | { t: 'hello'; version: number; token: string; name: string }
  /** Which game it's for (`deal`) and how long the log was when the player
   *  made it (`turn`), so a move made on a table that has since moved on is
   *  never mistaken for one on the table as it is now. */
  | { t: 'move'; deal: number; turn: number; move: Move }
  | { t: 'name'; name: string }
  /** Say something across the table. */
  | { t: 'say'; text: string }
  /** Take your cards back from the bot playing them. */
  | { t: 'back' }
  | { t: 'leave' }
  | { t: 'change'; change: TableChange };

// ─── From the table to a player's device ─────────────────────────────────────

export interface RoomSeat {
  name: string;
  kind: 'host' | 'guest' | 'bot';
  /** 'away': the connection dropped. 'left': they got up mid-game. */
  status: 'here' | 'away' | 'left';
  /** A bot is playing their cards for now. */
  standIn: boolean;
  /** Their place in the game on the table, or null if they weren't dealt in. */
  player: number | null;
}

/** Who's at the table, in turn order. */
export interface Room {
  tableId: string;
  seats: RoomSeat[];
  /** Which of `seats` is this device's. */
  you: number;
  /** A game is going on (false in the lobby and once it's over). */
  playing: boolean;
}

/** A line of table talk, the same one for everybody. */
export interface Talk {
  playerId: number;
  text: string;
}

export type ByeReason =
  | 'full'
  | 'version'
  /** The host took them off the table. */
  | 'removed'
  /** The host closed the table. */
  | 'closed'
  /** Their seat was opened again somewhere else, and that one has it now. */
  | 'elsewhere';

export interface GameMessage {
  t: 'game';
  /** Counts the games dealt at this table, from 1. */
  deal: number;
  /** The player this device is, in `game.players`. */
  seat: number;
  game: GameState;
  /** What just happened; empty when only catching up. */
  events: GameEvent[];
  stats: GameStats;
  talk: Talk | null;
}

/** A player said something: the player in the game, and their line. */
export interface SaidMessage {
  t: 'said';
  player: number;
  text: string;
}

export type TableMessage =
  | { t: 'room'; room: Room }
  | GameMessage
  | SaidMessage
  | { t: 'bye'; reason: ByeReason };

// ─── Reading what arrives ────────────────────────────────────────────────────

/** Far more than any real message from a player's device needs. */
const CLIENT_MESSAGE_LIMIT = 4000;

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isIndex = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;
const isText = (x: unknown): x is string => typeof x === 'string';

function readJson(raw: unknown): Record<string, unknown> | null {
  if (!isText(raw)) return null;
  try {
    const m: unknown = JSON.parse(raw);
    return isObject(m) ? m : null;
  } catch {
    return null;
  }
}

function isMove(m: unknown): m is Move {
  if (!isObject(m)) return false;
  switch (m.type) {
    case 'swap':
      return isText(m.handCardId) && isText(m.faceUpCardId);
    case 'play':
      return (
        Array.isArray(m.cardIds) && m.cardIds.every(isText) &&
        (m.swapTargetId === undefined || isIndex(m.swapTargetId))
      );
    case 'flip':
      return isIndex(m.index);
    case 'swapDone':
    case 'pickup':
      return true;
    default:
      return false;
  }
}

function isChange(c: unknown): c is TableChange {
  if (!isObject(c)) return false;
  switch (c.type) {
    case 'rules':
      return isText(c.tableId);
    case 'renameBot':
      return isIndex(c.seat) && isText(c.name);
    case 'remove':
    case 'standIn':
      return isIndex(c.seat);
    case 'addBot':
    case 'deal':
      return true;
    default:
      return false;
  }
}

/** A message from a player's device, or null if it isn't a proper one. */
export function readClientMessage(raw: unknown): ClientMessage | null {
  if (isText(raw) && raw.length > CLIENT_MESSAGE_LIMIT) return null;
  const m = readJson(raw);
  if (!m) return null;
  const ok =
    m.t === 'hello' ? typeof m.version === 'number' && isText(m.token) && m.token !== '' && isText(m.name)
    : m.t === 'move' ? isIndex(m.deal) && isIndex(m.turn) && isMove(m.move)
    : m.t === 'name' ? isText(m.name)
    : m.t === 'say' ? isText(m.text)
    : m.t === 'change' ? isChange(m.change)
    : m.t === 'back' || m.t === 'leave';
  return ok ? (m as unknown as ClientMessage) : null;
}

/** A message from the table, or null if it isn't a proper one. */
export function readTableMessage(raw: unknown): TableMessage | null {
  const m = readJson(raw);
  if (!m) return null;
  if (m.t === 'bye') return isText(m.reason) ? (m as unknown as TableMessage) : null;
  if (m.t === 'said') {
    return isIndex(m.player) && isText(m.text) ? (m as unknown as TableMessage) : null;
  }
  if (m.t === 'room') {
    const r = m.room;
    const ok = isObject(r) && Array.isArray(r.seats) && isIndex(r.you) && r.you < r.seats.length;
    return ok ? (m as unknown as TableMessage) : null;
  }
  if (m.t === 'game') {
    const g = m.game;
    const ok =
      isObject(g) && Array.isArray(g.players) && Array.isArray(g.log) &&
      isIndex(m.seat) && m.seat < g.players.length &&
      isIndex(m.deal) && Array.isArray(m.events) && isObject(m.stats);
    return ok ? (m as unknown as TableMessage) : null;
  }
  return null;
}
