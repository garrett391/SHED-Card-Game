/**
 * The line between a player's device and the table. Text goes in at one end
 * and comes out at the other, in order. Neither side cares what carries it:
 * a PeerJS connection for guests (peer.ts), plain function calls for the
 * host's own seat, and for tests (linkPair, below).
 */
export interface Link {
  send(text: string): void;
  /** Hang up. What was sent before this still arrives. */
  close(): void;
  /** Set by whoever is using the line. */
  onMessage: (text: string) => void;
  /** The other end hung up, or the line dropped. Not called for a close()
   *  from this end. */
  onClose: () => void;
}

/** Both ends of a line that never leaves this device. */
export function linkPair(): [Link, Link] {
  let open = true;
  const end = (): Link => ({ send: () => {}, close: () => {}, onMessage: () => {}, onClose: () => {} });
  const connect = (from: Link, to: Link) => {
    from.send = (text) => {
      if (open) to.onMessage(text);
    };
    from.close = () => {
      if (!open) return;
      open = false;
      to.onClose();
    };
  };
  const a = end();
  const b = end();
  connect(a, b);
  connect(b, a);
  return [a, b];
}
