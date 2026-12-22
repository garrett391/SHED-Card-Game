/**
 * The seat this device has at an online table, kept so that a refresh, a tab
 * the phone threw away or a closed browser can go back to it. A host's has
 * the whole table in it.
 *
 * It's kept twice: with the tab (sessionStorage), and on the device
 * (localStorage) for when the tab itself is gone. A seat belongs to one tab
 * at a time, which holds a lock on it: opening the same table in a second
 * tab makes a second player, not a double of the first.
 *
 * Browsers only, like the rest of online play.
 */
import { TableSnapshot } from './hostedTable';
import { ONLINE_VERSION } from './protocol';

export interface SavedSeat {
  code: string;
  /** Proves to the table that the seat is ours. */
  token: string;
  name: string;
  /** The last game from this table that's in the record book. */
  recorded: number;
  /** We got up. Nothing to go back to, but it's still our seat if we change
   *  our mind before the game is over. */
  left?: boolean;
  /** For the host: the table, and what proves to the server that the code
   *  is ours. */
  hosting?: { secret: string; table: TableSnapshot };
}

const KEY = 'shed-online-v1';
/** Long enough to come back from dinner, not to find last week's table. */
const KEEP_MS = 12 * 60 * 60 * 1000;

type Kept = SavedSeat & { version: number; at: number };

/** Where it's kept. Either can be missing or refuse (private windows, a full
 *  disk). Playing goes on without it. */
const STORES = {
  tab: () => globalThis.sessionStorage,
  device: () => globalThis.localStorage,
};
type Store = keyof typeof STORES;

/** The copies this tab writes: not the device's, while the seat that's in it
 *  is some other tab's. */
let ours: Store[] = ['tab', 'device'];

function read(store: Store): SavedSeat | null {
  try {
    const kept = JSON.parse(STORES[store]().getItem(KEY) ?? 'null') as Kept | null;
    if (!kept || kept.version !== ONLINE_VERSION || Date.now() - kept.at > KEEP_MS) return null;
    const { version, at, ...seat } = kept;
    return seat;
  } catch {
    return null;
  }
}

// ─── One tab per seat ────────────────────────────────────────────────────────

const lockName = (token: string) => `shed-seat-${token}`;
let release: (() => void) | null = null;

/** The browser's locks. Without them (old browsers) every seat is ours. */
function locks(): LockManager | undefined {
  return globalThis.navigator?.locks;
}

async function inAnotherTab(token: string): Promise<boolean> {
  const { held } = (await locks()?.query()) ?? {};
  return !!held?.some((l) => l.name === lockName(token));
}

/** Has whoever holds this seat let go of it within `ms`? */
async function freeWithin(token: string, ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  while (await inAnotherTab(token)) {
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
  return true;
}

/** Hold this seat for as long as this tab is open, or until it's let go. */
export async function takeSeat(token: string): Promise<void> {
  letGo();
  const kept = read('device');
  const theirs = !!kept && kept.token !== token && (await inAnotherTab(kept.token));
  ours = theirs ? ['tab'] : ['tab', 'device'];
  const manager = locks();
  if (!manager) return;
  await new Promise<void>((taken) => {
    manager
      .request(lockName(token), { ifAvailable: true }, () => {
        taken();
        return new Promise<void>((done) => {
          release = done;
        });
      })
      .catch(() => taken());
  });
}

/** Done with the seat we were holding: another tab may have it. */
export function letGo(): void {
  release?.();
  release = null;
}

// ─── Keeping it ──────────────────────────────────────────────────────────────

/**
 * The seat this tab can go back to, if any: its own, else one left on the
 * device by a tab that's gone.
 */
export async function findSeat(): Promise<SavedSeat | null> {
  // If the tab's own is held, that's nearly always the page this one is
  // replacing, which can take a moment to go. (Else it's a copied tab.)
  const own = read('tab');
  if (own && (await freeWithin(own.token, 1500))) return own;
  const left = read('device');
  if (left && left.token !== own?.token && (await freeWithin(left.token, 300))) return left;
  return null;
}

export function saveSeat(seat: SavedSeat): void {
  const kept: Kept = { ...seat, version: ONLINE_VERSION, at: Date.now() };
  const text = JSON.stringify(kept);
  for (const store of ours) {
    try {
      STORES[store]().setItem(KEY, text);
    } catch {
      // Full, or not allowed.
    }
  }
}

/** Forget the seat: there's no going back to it. */
export function dropSeat(): void {
  for (const store of ours) {
    try {
      STORES[store]().removeItem(KEY);
    } catch {
      // Nothing to forget.
    }
  }
}
