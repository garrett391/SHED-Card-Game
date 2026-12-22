/**
 * A player's end of the line to the table. It says who we are, passes on
 * what the table sends, and when the line drops keeps calling until we're
 * back in the same seat: a phone changing networks, a host refreshing the
 * page or a locked screen all look the same from here.
 */
import { Link } from './link';
import {
  ByeReason,
  ClientMessage,
  ONLINE_VERSION,
  readTableMessage,
  TableMessage,
} from './protocol';
import { DialProblem, Transport } from './transport';

/** Waits before each try at getting back; the last one repeats. */
const RETRY_MS = [500, 1_000, 2_000, 3_000];

export class Connection {
  private line: Link | null = null;
  /** The table has shown us to our seat over the line we have now. */
  private seated = false;
  private over = false;
  private tries = 0;
  private stopCalling: (() => void) | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly call: (on: Parameters<Transport['dial']>[1]) => () => void,
    private readonly who: { token: string; name: string },
    private readonly on: {
      message: (m: Exclude<TableMessage, { t: 'bye' }>) => void;
      /** The table is finished with us. */
      bye: (reason: ByeReason) => void;
      /** The line is down, and we're trying to get back. */
      lost: () => void;
      /** Never got in, and not trying again. */
      failed: (why: Exclude<DialProblem, 'notFound'>) => void;
    },
    /** We have a seat there already, so don't take no for an answer. */
    private known: boolean,
  ) {
    this.dial();
  }

  /** False if there's no table on the line to hear it. */
  send(m: ClientMessage): boolean {
    if (!this.line || !this.seated) return false;
    this.line.send(JSON.stringify(m));
    return true;
  }

  /** Hang up for good. */
  close(): void {
    this.over = true;
    clearTimeout(this.retry);
    this.stopCalling?.();
    const { line } = this;
    this.line = null;
    line?.close();
  }

  /** Something suggests it's worth trying again right now. */
  nudge(): void {
    if (this.over || this.line || this.stopCalling) return;
    clearTimeout(this.retry);
    this.dial();
  }

  private dial(): void {
    // Set before calling: a line inside this device answers at once.
    let answered = false;
    const stop = this.call({
      open: (line) => {
        answered = true;
        this.stopCalling = null;
        this.opened(line);
      },
      failed: (why) => {
        answered = true;
        this.stopCalling = null;
        // A table that isn't there may just not be there yet: a friend who's
        // quick with the link beats the host back from sending it.
        if (this.known || why === 'notFound') this.down();
        else this.finish(() => this.on.failed(why));
      },
    });
    if (!answered) this.stopCalling = stop;
  }

  private opened(line: Link): void {
    this.line = line;
    this.seated = false;
    // Only ever listen to the line in use. We can give one up for dead that
    // the table still thinks is alive, until it hears from us on the next.
    line.onMessage = (raw) => {
      const m = this.line === line ? readTableMessage(raw) : null;
      if (!m) return;
      if (m.t === 'bye') return this.finish(() => this.on.bye(m.reason));
      this.seated = true;
      this.known = true;
      this.tries = 0;
      this.on.message(m);
    };
    line.onClose = () => {
      if (this.line !== line) return;
      this.line = null;
      this.down();
    };
    line.send(JSON.stringify({
      t: 'hello', version: ONLINE_VERSION, token: this.who.token, name: this.who.name,
    } satisfies ClientMessage));
  }

  private down(): void {
    this.retry = setTimeout(() => this.dial(), RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)]);
    this.tries += 1;
    if (this.known) this.on.lost();
  }

  private finish(tell: () => void): void {
    this.close();
    tell();
  }
}
