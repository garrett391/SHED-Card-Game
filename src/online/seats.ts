/** Matching the people at an online table to the players in its game. */
import { GameState } from '../engine/types';
import { Room, RoomSeat } from './protocol';

/** The seat a player in the game is sitting in, and its place in the room. */
export function seatOf(room: Room, player: number): { seat: RoomSeat; index: number } | null {
  const index = room.seats.findIndex((s) => s.player === player);
  return index < 0 ? null : { seat: room.seats[index], index };
}

/** A word on whoever's in a seat, when they aren't simply there. */
export function absence(seat: RoomSeat): string | undefined {
  if (seat.status === 'left') return 'left';
  if (seat.standIn) return 'bot playing';
  if (seat.status === 'away') return 'away';
  return undefined;
}

/** Is a bot playing this person's cards? */
export function botPlaysFor(seat: RoomSeat): boolean {
  return seat.kind !== 'bot' && (seat.status === 'left' || seat.standIn);
}

/** The guests everybody is waiting on: whoever's turn it is, or during the
 *  swap everyone who hasn't finished. `index` is their place in the room. */
export function waitingOn(room: Room, game: GameState): { seat: RoomSeat; index: number }[] {
  const players =
    game.phase === 'swap' ? game.players.filter((p) => !game.swapsComplete[p.id]).map((p) => p.id)
    : game.phase === 'playing' ? [game.currentPlayerIndex]
    : [];
  return players
    .map((id) => seatOf(room, id))
    .filter((s): s is NonNullable<typeof s> => s?.seat.kind === 'guest' && !botPlaysFor(s.seat));
}

/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
export function listNames(names: readonly string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
