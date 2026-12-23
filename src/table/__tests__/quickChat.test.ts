import { LINE_LIMIT } from '../../online/protocol';
import { OWN_LINES, QUICK_LINES, tidyLines } from '../quickChat';

test('every ready-made line fits in a bubble as it is', () => {
  for (const line of QUICK_LINES) expect(tidyLines([line])).toEqual([line]);
  expect(new Set(QUICK_LINES).size).toBe(QUICK_LINES.length);
});

test("a player's own lines are kept tidy: no blanks, no repeats, none too long", () => {
  expect(tidyLines(['  Read em\nand weep ', '', '   ', 'Read em and weep', 'x'.repeat(200)])).toEqual([
    'Read em and weep',
    'x'.repeat(LINE_LIMIT),
  ]);
  expect(tidyLines(['a', 'b', 'c', 'd', 'e', 'f'])).toHaveLength(OWN_LINES);
});
