/**
 * Online tables over PeerJS. Players' browsers talk straight to each other
 * (WebRTC); PeerJS's free public server only introduces them, so there's
 * nothing of our own to run. When no direct route exists between two
 * networks, PeerJS's relays carry the messages, if they can.
 *
 * Web only: phones' native builds get peer.native.ts instead.
 */
import { DataConnection, Peer, PeerOptions } from 'peerjs';
import { Link } from './link';
import { newToken } from './protocol';
import { DialProblem, Transport } from './transport';

/** Every app on the public server shares one set of names, so ours start
 *  with something nobody else is likely to use. */
const PREFIX = 'q7rk2vx4-';

/** Give up on a table, or on the server, that hasn't answered by now. PeerJS
 *  itself reports a code nobody has within about 5 seconds, and never a
 *  blocked network. */
const DIAL_MS = 15_000;
/** No answer after this long: ring again, in case the call got lost. */
const AGAIN_MS = 6_000;
/** Each end says "still here" this often… */
const BEAT_MS = 4_000;
/** …and takes a line this quiet to be dead. Browsers can take half a minute
 *  to notice one on their own. */
const SILENCE_MS = 14_000;
/** Time for a last message to get out before the connection is torn down. */
const FLUSH_MS = 1_500;
/** Waits between tries at getting back to the server. */
const RETRY_MS = [0, 1_000, 2_000, 4_000, 8_000];
/** How long the server gets to say that a code is ours (more each time we
 *  have to ask, for slow connections). */
const NO_NEWS_MS = 3_000;
/** Out of sight this long, a phone may have cut us off without a word. */
const HIDDEN_MS = 5_000;

function options(token?: string): PeerOptions {
  // Set EXPO_PUBLIC_PEER_SERVER to use a PeerJS server of your own.
  const own = process.env.EXPO_PUBLIC_PEER_SERVER;
  const o: PeerOptions = { debug: 0 };
  if (token) o.token = token;
  if (own) {
    const url = new URL(own);
    o.secure = url.protocol === 'https:';
    o.host = url.hostname;
    o.port = Number(url.port) || (o.secure ? 443 : 80);
    o.path = url.pathname;
  }
  return o;
}

/** A line over an open connection. `done`: it's finished with, tidy up. */
function lineOver(conn: DataConnection, done: () => void = () => {}): Link {
  let open = true;
  let heard = Date.now();
  let said = Date.now();
  const say = (text: string) => {
    said = Date.now();
    conn.send(text);
  };
  const silent = () => Date.now() - heard > SILENCE_MS;
  const check = () => {
    if (silent()) dropped();
    else say(''); // nothing but "still here"
  };
  const beat = setInterval(check, BEAT_MS);
  // Nothing runs on a phone that's asleep, so look as soon as it wakes up.
  document.addEventListener('visibilitychange', check);
  const line: Link = {
    send: (text) => {
      if (open) say(text);
    },
    close: () => {
      if (!open) return;
      end();
      // Asks the other end to hang up once it has everything sent so far.
      conn.close({ flush: true });
      setTimeout(() => {
        conn.close();
        done();
      }, FLUSH_MS);
    },
    onMessage: () => {},
    onClose: () => {},
  };
  const end = () => {
    open = false;
    clearInterval(beat);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('pagehide', dropped);
  };
  const dropped = () => {
    if (!open) return;
    end();
    conn.close();
    done();
    line.onClose();
  };
  // Hang up on the way out, or the other end only finds out from the silence.
  window.addEventListener('pagehide', dropped);
  conn.on('data', (data) => {
    if (!open) return;
    // We've been asleep. This was sent before the other end gave up on us.
    if (silent()) return dropped();
    heard = Date.now();
    // A page out of sight has slow timers, but it can still answer.
    if (heard - said > BEAT_MS) say('');
    if (typeof data === 'string' && data !== '') line.onMessage(data);
  });
  conn.on('close', dropped);
  return line;
}

export const peerTransport: Transport = {
  listen(code, secret, on, reopening = false) {
    let closed = false;
    /** The code has been ours before, so losing the server is only a wait. */
    let ours = reopening;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;
    let peer: Peer;

    const ready = () => {
      clearTimeout(timer);
      ours = true;
      tries = 0;
      on.ready();
    };
    // A code that's still in our name on the server (it hasn't noticed the
    // last connection die) is handed over without a word, which sounds the
    // same as not getting through. Hanging up gives the code back, so when we
    // ask for it again there's an answer.
    const awaitNews = () => {
      clearTimeout(timer);
      timer = ours
        ? setTimeout(() => peer.disconnect(), Math.min(NO_NEWS_MS * (tries + 1), DIAL_MS))
        : setTimeout(on.unreachable, DIAL_MS);
    };

    const register = () => {
      peer = new Peer(PREFIX + code, options(secret));
      peer.on('open', ready);
      peer.on('connection', (conn) => {
        // Once: a busy browser can say it twice, which would look like the
        // same player arriving on two lines.
        conn.once('open', () => {
          if (closed) conn.close();
          else on.guest(lineOver(conn));
        });
      });
      peer.on('error', (e) => {
        if (closed) return;
        if (e.type === 'unavailable-id') {
          close();
          on.taken();
        } else if (e.type === 'browser-incompatible') {
          close();
          on.unsupported();
        }
        // Anything else that matters ends in 'disconnected', below.
      });
      // Off the server: nobody new can get in, but the people already at the
      // table aren't affected.
      peer.on('disconnected', () => {
        if (closed) return;
        clearTimeout(timer);
        if (!ours || tries > 0) on.unreachable();
        timer = setTimeout(reconnect, RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]);
        tries += 1;
      });
      awaitNews();
    };
    const reconnect = () => {
      if (closed) return;
      // PeerJS scraps one that has never got through to the server.
      if (peer.destroyed) return register();
      if (!peer.disconnected) return;
      peer.reconnect();
      awaitNews();
    };

    // The server may have lost us without either end noticing: a phone cuts
    // off what's out of sight, and changing networks leaves the old line
    // dead. A table nobody new can find looks fine from here, so make sure.
    const renew = () => {
      if (!ours) return;
      tries = 0;
      if (!peer.disconnected) return peer.disconnect(); // and back, by way of 'disconnected'
      clearTimeout(timer);
      reconnect();
    };
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (Date.now() - hiddenAt > HIDDEN_MS) renew();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', renew);

    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', renew);
      setTimeout(() => peer.destroy(), FLUSH_MS);
    };
    register();
    return { close };
  },

  dial(code, on) {
    let settled = false;
    const calls: DataConnection[] = [];
    let again: ReturnType<typeof setTimeout> | undefined;
    const peer = new Peer(newToken(), options());

    const settle = () => {
      settled = true;
      clearTimeout(timer);
      clearTimeout(again);
    };
    const fail = (why: DialProblem) => {
      if (settled) return;
      settle();
      peer.destroy();
      on.failed(why);
    };
    const answered = () => calls.some((c) => c.peerConnection?.remoteDescription);
    const timer = setTimeout(() => {
      // If they answered, it's the network between us that's in the way.
      fail(calls.length === 0 ? 'offline' : answered() ? 'blocked' : 'notFound');
    }, DIAL_MS);

    const ring = () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      calls.push(conn);
      conn.on('open', () => {
        if (settled) return;
        settle();
        for (const c of calls) if (c !== conn) c.close();
        on.open(lineOver(conn, () => peer.destroy()));
      });
      conn.on('error', () => fail('blocked'));
      again = setTimeout(() => {
        if (!answered()) ring();
      }, AGAIN_MS);
    };
    peer.once('open', ring);
    peer.on('error', (e) => {
      // One step of a call went wrong. If it matters, nobody will answer.
      if (e.type === 'webrtc') return;
      fail(
        e.type === 'peer-unavailable' ? 'notFound'
        : e.type === 'browser-incompatible' ? 'unsupported'
        : 'offline',
      );
    });

    return () => {
      if (settled) return;
      settle();
      peer.destroy();
    };
  },
};
