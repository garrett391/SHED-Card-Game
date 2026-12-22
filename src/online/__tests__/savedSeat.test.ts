import { memoryStorage } from '../../testing/onlineTable';
import type * as SavedSeatModule from '../savedSeat';
import type { SavedSeat } from '../savedSeat';

const seat = (over: Partial<SavedSeat> = {}): SavedSeat => ({
  code: 'BKTR', token: 't1', name: 'Ann', recorded: 0, ...over,
});

/** One browser: the device's storage, and the locks its tabs hold. */
let device: Storage;
let held: Map<string, () => void>;

function defineGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

const locks = {
  query: async () => ({ held: [...held.keys()].map((name) => ({ name })), pending: [] }),
  request: async (name: string, _options: unknown, run: (lock: unknown) => unknown) => {
    if (held.has(name)) return run(null);
    held.set(name, () => {});
    await run({ name });
    held.delete(name);
  },
};

/** Open a tab: its own storage, and its own copy of the code. */
function openTab(storage = memoryStorage()) {
  let tab!: typeof SavedSeatModule;
  jest.isolateModules(() => {
    tab = require('../savedSeat');
  });
  const inTab = async <T>(fn: (m: typeof SavedSeatModule) => T | Promise<T>): Promise<T> => {
    defineGlobal('sessionStorage', storage);
    return fn(tab);
  };
  return Object.assign(inTab, { storage });
}

const before = ['sessionStorage', 'localStorage', 'navigator'].map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);
beforeEach(() => {
  device = memoryStorage();
  held = new Map();
  defineGlobal('localStorage', device);
  defineGlobal('navigator', { locks });
});
afterAll(() => {
  for (const [name, d] of before) {
    if (d) Object.defineProperty(globalThis, name, d);
    else delete (globalThis as Record<string, unknown>)[name];
  }
});

test('a refresh finds the seat again', async () => {
  const tab = openTab();
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat({ recorded: 2 })));
  held.clear(); // the page is gone, and its locks with it
  const again = openTab(tab.storage);
  expect(await again((m) => m.findSeat())).toEqual(seat({ recorded: 2 }));
});

test('even if the page it replaces takes a while to go', async () => {
  const tab = openTab();
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat()));
  setTimeout(() => held.clear(), 700);
  expect(await openTab(tab.storage)((m) => m.findSeat())).toEqual(seat());
});

test('so does a new tab, once the old one is closed', async () => {
  const tab = openTab();
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat()));
  held.clear();
  expect(await openTab()((m) => m.findSeat())).toEqual(seat());
});

test('a second tab on the same table is somebody else, and leaves the first one be', async () => {
  const first = openTab();
  await first((m) => m.takeSeat('t1'));
  await first((m) => m.saveSeat(seat()));

  const second = openTab();
  expect(await second((m) => m.findSeat())).toBeNull();
  await second((m) => m.takeSeat('t2'));
  await second((m) => m.saveSeat(seat({ token: 't2', name: 'Ann 2' })));
  expect(JSON.parse(device.getItem('shed-online-v1')!).token).toBe('t1');
  expect(JSON.parse(second.storage.getItem('shed-online-v1')!).token).toBe('t2');

  // Both refresh. Each finds its own.
  held.clear();
  expect((await openTab(first.storage)((m) => m.findSeat()))?.token).toBe('t1');
  expect((await openTab(second.storage)((m) => m.findSeat()))?.token).toBe('t2');

  // The second forgetting its seat doesn't forget the first one's.
  await second((m) => m.dropSeat());
  expect(device.getItem('shed-online-v1')).not.toBeNull();
});

test('a copied tab does not share the seat', async () => {
  const tab = openTab();
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat()));
  const copy = memoryStorage();
  copy.setItem('shed-online-v1', tab.storage.getItem('shed-online-v1')!);
  expect(await openTab(copy)((m) => m.findSeat())).toBeNull();
});

test('getting up is remembered; dropping the seat is not', async () => {
  const tab = openTab();
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat({ left: true })));
  await tab((m) => m.letGo());
  expect(await tab((m) => m.findSeat())).toEqual(seat({ left: true }));
  await tab((m) => m.dropSeat());
  expect(await tab((m) => m.findSeat())).toBeNull();
});

test('yesterday’s table and other versions are ignored', async () => {
  const tab = openTab();
  await tab((m) => m.saveSeat(seat()));
  const kept = JSON.parse(device.getItem('shed-online-v1')!);
  for (const stale of [
    { ...kept, at: Date.now() - 13 * 60 * 60 * 1000 },
    { ...kept, version: kept.version + 1 },
    'nonsense',
  ]) {
    const text = typeof stale === 'string' ? stale : JSON.stringify(stale);
    device.setItem('shed-online-v1', text);
    expect(await openTab()((m) => m.findSeat())).toBeNull();
  }
});

test('no storage and no locks: nothing is remembered, and nothing breaks', async () => {
  const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } };
  defineGlobal('localStorage', broken);
  defineGlobal('navigator', {});
  const tab = openTab(broken as unknown as Storage);
  await tab((m) => m.takeSeat('t1'));
  await tab((m) => m.saveSeat(seat()));
  await tab((m) => m.dropSeat());
  expect(await tab((m) => m.findSeat())).toBeNull();
});
