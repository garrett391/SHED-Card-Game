/**
 * PeerJS needs a browser's WebRTC, so iOS and Android builds leave it out.
 * Home doesn't offer online play there; this answers anyone who gets to it
 * some other way.
 */
import { Transport } from './transport';

export const peerTransport: Transport = {
  listen(_code, _secret, on) {
    setTimeout(on.unsupported, 0);
    return { close: () => {} };
  },
  dial(_code, on) {
    const timer = setTimeout(() => on.failed('unsupported'), 0);
    return () => clearTimeout(timer);
  },
};
