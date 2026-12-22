/**
 * How devices find each other. The rest of the online code only knows this
 * much, so tests can play over plain function calls (memoryTransport in
 * src/testing) and the real thing, PeerJS, stays in peer.ts.
 */
import { Link } from './link';

export type DialProblem =
  /** Nobody has a table open under that code, or they aren't answering. */
  | 'notFound'
  /** This device can't reach the internet, or the server that introduces us. */
  | 'offline'
  /** The table is there, but no way through to it could be found. */
  | 'blocked'
  /** This browser can't do it at all. */
  | 'unsupported';

export interface Transport {
  /**
   * Hold a table open under `code` until closed. `secret` proves the code is
   * ours if we have to come back for it, after a refresh say.
   */
  listen(
    code: string,
    secret: string,
    on: {
      /** Friends can get through (again). */
      ready: () => void;
      /** They can't right now, or it's taking too long. It keeps trying. */
      unreachable: () => void;
      /** Somebody else has this code. The end of it. */
      taken: () => void;
      unsupported: () => void;
      guest: (line: Link) => void;
    },
    /** This table was open before, so don't wait to be told it's ours. */
    reopening?: boolean,
  ): { close: () => void };

  /** Call a table, once. Returns a way to give up on it. */
  dial(
    code: string,
    on: { open: (line: Link) => void; failed: (why: DialProblem) => void },
  ): () => void;
}
