import {
  cleanName,
  CODE_LENGTH,
  newCode,
  newToken,
  parseCode,
  readClientMessage,
  readTableMessage,
} from '../protocol';

describe('table codes', () => {
  test('a new code reads back as itself', () => {
    for (let i = 0; i < 200; i++) {
      const code = newCode();
      expect(code).toHaveLength(CODE_LENGTH);
      expect(parseCode(code)).toBe(code);
    }
  });

  test('takes whatever people type or paste', () => {
    expect(parseCode('bktr')).toBe('BKTR');
    expect(parseCode(' b k-t r ')).toBe('BKTR');
    expect(parseCode('“BKTR”.')).toBe('BKTR');
    expect(parseCode('https://example.com/app/online?code=BKTR')).toBe('BKTR');
    expect(parseCode('Come and play! https://example.com/online?x=1&code=bktr#top')).toBe('BKTR');
  });

  test('says no to anything that is not a code', () => {
    for (const text of ['', 'BKT', 'BKTRS', 'BAKE', 'BK1R', 'https://example.com/online']) {
      expect(parseCode(text)).toBeNull();
    }
  });
});

test('every token is different, and long enough not to guess', () => {
  const tokens = Array.from({ length: 50 }, newToken);
  expect(new Set(tokens).size).toBe(50);
  for (const t of tokens) expect(t).toMatch(/^[0-9a-f]{32}$/);
});

test('names are trimmed to one short, visible line', () => {
  expect(cleanName('  Cousin   Jake ')).toBe('Cousin Jake');
  expect(cleanName('a\nb\tc')).toBe('a b c');
  expect(cleanName('\u202eevil\u200f')).toBe('evil');
  expect(cleanName('x'.repeat(40))).toHaveLength(16);
  expect(cleanName('🃏'.repeat(20))).toBe('🃏'.repeat(16)); // never half a character
  expect(cleanName('   ')).toBe('');
});

describe('reading a player', () => {
  const read = (m: unknown) => readClientMessage(JSON.stringify(m));

  test('takes the messages it knows', () => {
    const good = [
      { t: 'hello', version: 1, token: 'abc', name: 'Ann' },
      { t: 'move', deal: 1, turn: 4, move: { type: 'play', cardIds: ['a', 'b'] } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'play', cardIds: ['a'], swapTargetId: 2 } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'flip', index: 0 } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'pickup' } },
      { t: 'move', deal: 1, turn: 1, move: { type: 'swap', handCardId: 'a', faceUpCardId: 'b' } },
      { t: 'move', deal: 1, turn: 1, move: { type: 'swapDone' } },
      { t: 'name', name: 'Bo' },
      { t: 'say', text: 'Be there!' },
      { t: 'back' },
      { t: 'leave' },
      { t: 'change', change: { type: 'rules', tableId: 'super-tens' } },
      { t: 'change', change: { type: 'renameBot', seat: 2, name: 'Rusty' } },
      { t: 'change', change: { type: 'standIn', seat: 1 } },
      { t: 'change', change: { type: 'deal' } },
    ];
    for (const m of good) expect(read(m)).toEqual(m);
  });

  test('drops everything else', () => {
    const bad = [
      null, 7, 'hello', [], {},
      { t: 'hello', version: 1, token: '', name: 'Ann' },
      { t: 'hello', version: '1', token: 'abc', name: 'Ann' },
      { t: 'move', deal: 1, turn: 4 },
      { t: 'move', turn: 4, move: { type: 'pickup' } },
      { t: 'move', deal: 1, turn: -1, move: { type: 'pickup' } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'play', cardIds: 'a' } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'play', cardIds: [1] } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'play', cardIds: ['a'], swapTargetId: 'x' } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'flip', index: 1.5 } },
      { t: 'move', deal: 1, turn: 4, move: { type: 'win' } },
      { t: 'change', change: { type: 'remove' } },
      { t: 'change', change: { type: 'burn it down' } },
      { t: 'name' },
      { t: 'say' },
      { t: 'say', text: 7 },
      { t: 'what' },
    ];
    for (const m of bad) expect(read(m)).toBeNull();
    expect(readClientMessage('{not json')).toBeNull();
    expect(readClientMessage(undefined)).toBeNull();
    expect(readClientMessage(new Uint8Array(4))).toBeNull();
    expect(read({ t: 'name', name: 'x'.repeat(10_000) })).toBeNull();
  });
});

describe('reading the table', () => {
  test('a view it could not draw is dropped rather than shown', () => {
    const read = (m: unknown) => readTableMessage(JSON.stringify(m));
    const room = { tableId: 'jake-classic', seats: [{}, {}], you: 1, playing: false };
    expect(read({ t: 'room', room })).toEqual({ t: 'room', room });
    expect(read({ t: 'room', room: { ...room, you: 2 } })).toBeNull();
    expect(read({ t: 'bye', reason: 'closed' })).toEqual({ t: 'bye', reason: 'closed' });
    expect(read({ t: 'bye' })).toBeNull();
    const game = { t: 'game', deal: 1, seat: 0, game: { players: [{}], log: [] }, events: [], stats: {}, talk: null };
    expect(read(game)).toEqual(game);
    expect(read({ ...game, seat: 1 })).toBeNull();
    expect(read({ ...game, game: {} })).toBeNull();
const said = { t: 'said', player: 1, text: 'Go fish' };
    expect(read(said)).toEqual(said);
    expect(read({ ...said, player: -1 })).toBeNull();
    expect(read({ t: 'said', player: 1 })).toBeNull();
    expect(readTableMessage('')).toBeNull();
  });
});
