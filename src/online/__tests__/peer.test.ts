/**
 * The PeerJS side of things, against a stand-in for PeerJS that does what
 * the real one was seen to do, its odd habits included.
 */
import { Link } from '../link';
import { peerTransport } from '../peer';
import { DialProblem } from '../transport';

type Listener = (...args: never[]) => void;

class Emitter {
  private readonly listeners: { event: string; run: Listener; once: boolean }[] = [];
  on(event: string, run: Listener) {
    this.listeners.push({ event, run, once: false });
    return this;
  }
  once(event: string, run: Listener) {
    this.listeners.push({ event, run, once: true });
    return this;
  }
  emit(event: string, ...args: unknown[]) {
    for (const l of [...this.listeners]) {
      if (l.event !== event) continue;
      if (l.once) this.listeners.splice(this.listeners.indexOf(l), 1);
      (l.run as (...a: unknown[]) => void)(...args);
    }
  }
}

class FakeConnection extends Emitter {
  peerConnection: { remoteDescription: unknown } | null = { remoteDescription: null };
  sent: string[] = [];
  closed = false;
  send(data: string) {
    this.sent.push(data);
  }
  close(how?: { flush?: boolean }) {
    // With `flush` it only asks the other end to hang up.
    if (how?.flush || this.closed) return;
    this.closed = true;
    this.emit('close');
  }
}

class FakePeer extends Emitter {
  static all: FakePeer[] = [];
  disconnected = false;
  destroyed = false;
  registrations = 1;
  calls: FakeConnection[] = [];
  /** Whether the server has ever let it in. */
  private known = false;
  constructor(readonly id: string, readonly options: { token?: string }) {
    super();
    FakePeer.all.push(this);
  }
  connect() {
    const conn = new FakeConnection();
    this.calls.push(conn);
    return conn;
  }
  disconnect() {
    if (this.disconnected) return;
    this.disconnected = true;
    this.known = true;
    this.emit('disconnected');
  }
  reconnect() {
    if (this.destroyed) throw new Error('destroyed');
    this.disconnected = false;
    this.registrations += 1;
  }
  destroy() {
    this.disconnect();
    this.destroyed = true;
  }

  // What the server does.
  letIn() {
    this.known = true;
    this.emit('open', this.id);
  }
  fail(type: string) {
    this.emit('error', { type });
    // The real one is scrapped if it has never been let in.
    if (this.known) this.disconnect();
    else this.destroy();
  }
  arrive() {
    const conn = new FakeConnection();
    this.emit('connection', conn);
    return conn;
  }
}

jest.mock('peerjs', () => ({
  Peer: class {
    constructor(id: string, options: { token?: string }) {
      return new FakePeer(id, options);
    }
  },
}));

/** The page: enough of document and window to go out of sight and come back. */
let page: EventTarget & { hidden: boolean };
const show = (visible: boolean) => {
  page.hidden = !visible;
  page.dispatchEvent(new Event('visibilitychange'));
};

const latest = () => FakePeer.all[FakePeer.all.length - 1];

beforeEach(() => {
  jest.useFakeTimers();
  FakePeer.all = [];
  page = Object.assign(new EventTarget(), { hidden: false });
  Object.assign(globalThis, { document: page, window: new EventTarget() });
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  delete (globalThis as Record<string, unknown>).document;
  delete (globalThis as Record<string, unknown>).window;
});

describe('holding a table open', () => {
  function listen(reopening = false) {
    const heard: string[] = [];
    const guests: Link[] = [];
    const door = peerTransport.listen('BKTR', 'secret', {
      ready: () => heard.push('ready'),
      unreachable: () => heard.push('unreachable'),
      taken: () => heard.push('taken'),
      unsupported: () => heard.push('unsupported'),
      guest: (line) => guests.push(line),
    }, reopening);
    return { heard, guests, door };
  }

  test('is ready once the server says so, and not before', () => {
    const { heard } = listen();
    jest.advanceTimersByTime(10_000);
    expect(heard).toEqual([]);
    latest().letIn();
    expect(heard).toEqual(['ready']);
    expect(latest().id).toMatch(/BKTR$/);
    expect(latest().options.token).toBe('secret');
  });

  test('a server that never answers counts as out of reach', () => {
    const { heard } = listen();
    jest.advanceTimersByTime(15_000);
    expect(heard).toEqual(['unreachable']);
  });

  test('reopening one the server still has in our name: hang up, and ask again', () => {
    const { heard } = listen(true);
    const peer = latest(); // handed over, without a word
    jest.advanceTimersByTime(3_001);
    expect(peer.registrations).toBe(2);
    peer.letIn();
    jest.advanceTimersByTime(60_000);
    expect(heard).toEqual(['ready']);
    expect(peer.registrations).toBe(2);
  });

  test('a connection that hangs is not taken for one that works', () => {
    const { heard } = listen(true);
    jest.advanceTimersByTime(60_000);
    expect(new Set(heard)).toEqual(new Set(['unreachable']));
    latest().letIn();
    expect(heard.at(-1)).toBe('ready');
  });

  test('somebody else’s code', () => {
    const { heard } = listen();
    latest().fail('unavailable-id');
    jest.advanceTimersByTime(60_000);
    expect(heard).toEqual(['taken']);
    expect(FakePeer.all).toHaveLength(1);
  });

  test('a guest arrives once, even if the browser says so twice', () => {
    const { guests } = listen();
    latest().letIn();
    const conn = latest().arrive();
    conn.emit('open');
    conn.emit('open');
    expect(guests).toHaveLength(1);
    const heard: string[] = [];
    guests[0].onMessage = (text) => heard.push(text);
    conn.emit('data', 'hello');
    conn.emit('data', ''); // still there, that's all
    expect(heard).toEqual(['hello']);
  });

  test('losing the server: back at once, and only a wait after that is worth a word', () => {
    const { heard, guests } = listen();
    const peer = latest();
    peer.letIn();
    const conn = peer.arrive();
    conn.emit('open');
    peer.fail('network');
    jest.advanceTimersByTime(0);
    expect(peer.registrations).toBe(2);
    expect(heard).toEqual(['ready']);
    peer.fail('network');
    expect(heard).toEqual(['ready', 'unreachable']);
    jest.advanceTimersByTime(1_000);
    expect(peer.registrations).toBe(3);
    peer.letIn();
    expect(heard).toEqual(['ready', 'unreachable', 'ready']);
    // Whoever was at the table never noticed.
    expect(conn.closed).toBe(false);
    expect(guests).toHaveLength(1);
  });

  test('refreshed with no internet, it keeps trying until there is some', () => {
    const { heard } = listen(true);
    for (const wait of [0, 1_000, 2_000, 4_000, 8_000, 8_000]) {
      const scrapped = latest();
      scrapped.fail('network');
      expect(scrapped.destroyed).toBe(true);
      jest.advanceTimersByTime(wait);
      expect(latest()).not.toBe(scrapped);
    }
    expect(new Set(heard)).toEqual(new Set(['unreachable']));
    latest().letIn();
    expect(heard.at(-1)).toBe('ready');
  });

  test('back from another app or onto another network, it signs in afresh', () => {
    listen();
    const peer = latest();
    peer.letIn();
    show(false);
    jest.advanceTimersByTime(2_000);
    show(true);
    jest.advanceTimersByTime(0);
    expect(peer.registrations).toBe(1); // only a glance away
    show(false);
    jest.advanceTimersByTime(10_000);
    show(true);
    jest.advanceTimersByTime(0);
    expect(peer.registrations).toBe(2);
    window.dispatchEvent(new Event('online'));
    jest.advanceTimersByTime(0);
    expect(peer.registrations).toBe(3);
  });

  test('closed is closed', () => {
    const { heard, guests, door } = listen();
    const peer = latest();
    peer.letIn();
    door.close();
    const late = peer.arrive();
    late.emit('open');
    expect(late.closed).toBe(true);
    jest.advanceTimersByTime(60_000);
    show(true);
    window.dispatchEvent(new Event('online'));
    jest.advanceTimersByTime(60_000);
    expect(peer.destroyed).toBe(true);
    expect(guests).toEqual([]);
    expect(heard).toEqual(['ready']);
    expect(FakePeer.all).toHaveLength(1);
  });
});

describe('calling a table', () => {
  function dial() {
    const lines: Link[] = [];
    const failed: DialProblem[] = [];
    const stop = peerTransport.dial('BKTR', {
      open: (line) => lines.push(line),
      failed: (why) => failed.push(why),
    });
    return { lines, failed, stop, peer: latest() };
  }

  test('gets through', () => {
    const { lines, failed, peer } = dial();
    peer.letIn();
    peer.calls[0].emit('open');
    peer.calls[0].emit('open');
    jest.advanceTimersByTime(5_000);
    expect(lines).toHaveLength(1);
    expect(failed).toEqual([]);
    expect(peer.calls).toHaveLength(1);
    lines[0].send('hi');
    expect(peer.calls[0].sent.filter((s) => s !== '')).toEqual(['hi']);
  });

  test('a call that got lost is made again, and the first to be answered wins', () => {
    const { lines, peer } = dial();
    peer.letIn();
    jest.advanceTimersByTime(6_000);
    expect(peer.calls).toHaveLength(2);
    peer.calls[1].emit('open');
    expect(lines).toHaveLength(1);
    expect(peer.calls.map((c) => c.closed)).toEqual([true, false]);
    peer.calls[0].emit('open'); // too late
    jest.advanceTimersByTime(10_000);
    expect(lines).toHaveLength(1);
    expect(peer.calls).toHaveLength(2);
  });

  test('one that has been answered is given time to connect', () => {
    const { failed, peer } = dial();
    peer.letIn();
    peer.calls[0].peerConnection!.remoteDescription = {};
    jest.advanceTimersByTime(14_000);
    expect(peer.calls).toHaveLength(1);
    expect(failed).toEqual([]);
    jest.advanceTimersByTime(1_000);
    expect(failed).toEqual(['blocked']);
  });

  test.each<[string, (peer: FakePeer) => void, DialProblem]>([
    ['nobody has that code', (p) => { p.letIn(); p.emit('error', { type: 'peer-unavailable' }); }, 'notFound'],
    ['nobody answers', (p) => p.letIn(), 'notFound'],
    ['the server never answers', () => {}, 'offline'],
    ['the server is out of reach', (p) => p.fail('network'), 'offline'],
    ['there is no way through', (p) => { p.letIn(); p.calls[0].emit('error', { type: 'negotiation-failed' }); }, 'blocked'],
    ['the browser is too old', (p) => p.fail('browser-incompatible'), 'unsupported'],
  ])('%s', (_what, happen, why) => {
    const { failed, lines, peer } = dial();
    happen(peer);
    jest.advanceTimersByTime(60_000);
    expect(failed).toEqual([why]);
    expect(lines).toEqual([]);
    expect(peer.destroyed).toBe(true);
  });

  test('one step going wrong is not the end of the call', () => {
    const { failed, lines, peer } = dial();
    peer.letIn();
    peer.emit('error', { type: 'webrtc' });
    peer.calls[0].emit('open');
    expect(failed).toEqual([]);
    expect(lines).toHaveLength(1);
  });

  test('giving up is quiet', () => {
    const { failed, lines, stop, peer } = dial();
    peer.letIn();
    stop();
    expect(peer.destroyed).toBe(true);
    peer.calls[0].emit('open');
    jest.advanceTimersByTime(60_000);
    expect(failed).toEqual([]);
    expect(lines).toEqual([]);
  });
});

describe('an open line', () => {
  function connected() {
    let line!: Link;
    peerTransport.dial('BKTR', { open: (l) => (line = l), failed: () => {} });
    const peer = latest();
    peer.letIn();
    const conn = peer.calls[0];
    conn.emit('open');
    let closes = 0;
    line.onClose = () => (closes += 1);
    return { line, conn, peer, closes: () => closes };
  }

  test('says "still here", and gives up on a silent other end', () => {
    const { conn, peer, closes } = connected();
    for (let i = 0; i < 10; i++) {
      jest.advanceTimersByTime(4_000);
      conn.emit('data', '');
    }
    expect(conn.sent).toEqual(Array(10).fill(''));
    expect(closes()).toBe(0);
    jest.advanceTimersByTime(20_000);
    expect(closes()).toBe(1);
    expect(conn.closed).toBe(true);
    expect(peer.destroyed).toBe(true);
  });

  // A sleeping phone's timers don't run, but its clock does.
  const sleep = (ms: number) => jest.setSystemTime(Date.now() + ms);

  test('waking up from a long sleep, it notices straight away', () => {
    const { closes } = connected();
    sleep(60_000);
    show(true);
    expect(closes()).toBe(1);
  });

  test('…and is not fooled by what was waiting to be read', () => {
    const { line, conn, closes } = connected();
    const heard: string[] = [];
    line.onMessage = (text) => heard.push(text);
    sleep(60_000);
    conn.emit('data', '');
    conn.emit('data', 'old news');
    expect(closes()).toBe(1);
    expect(heard).toEqual([]);
  });

  test('a page whose timers have been slowed down still answers', () => {
    const { conn, closes } = connected();
    for (let i = 0; i < 10; i++) {
      sleep(5_000);
      conn.emit('data', '');
    }
    expect(conn.sent).toHaveLength(10);
    expect(closes()).toBe(0);
    // Not every time it's spoken to, though, or the two would never stop.
    conn.emit('data', '');
    expect(conn.sent).toHaveLength(10);
  });

  test('hangs up as the page goes', () => {
    const { conn, closes } = connected();
    window.dispatchEvent(new Event('pagehide'));
    expect(conn.closed).toBe(true);
    expect(closes()).toBe(1);
  });

  test('closing it lets what was said arrive first, and is not news to us', () => {
    const { line, conn, peer, closes } = connected();
    line.send('bye');
    line.close();
    expect(conn.closed).toBe(false);
    line.send('more');
    jest.advanceTimersByTime(1_500);
    expect(conn.closed).toBe(true);
    expect(conn.sent).toEqual(['bye']);
    expect(peer.destroyed).toBe(true);
    expect(closes()).toBe(0);
  });
});
