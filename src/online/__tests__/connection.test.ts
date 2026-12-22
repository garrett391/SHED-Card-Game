import { HostedTable, newTable } from '../hostedTable';
import { Connection } from '../connection';
import { TableMessage } from '../protocol';
import { memoryTransport } from '../../testing/onlineTable';

const CODE = 'BKTR';

function openDoor() {
  const net = memoryTransport();
  const table = new HostedTable(newTable({ name: 'Hana', token: 'h' }, 'jake-classic'), {
    botDelayMs: () => 1000, onChange: () => {},
  });
  const open = () =>
    net.transport.listen(CODE, 'secret', {
      ready: () => {}, unreachable: () => {}, taken: () => {}, unsupported: () => {},
      guest: (line) => table.connect(line),
    });
  return { ...net, table, open };
}

function guest(net: ReturnType<typeof openDoor>, known = false, code = CODE) {
  const heard: string[] = [];
  const messages: TableMessage[] = [];
  const connection = new Connection((on) => net.transport.dial(code, on), { token: 'ann', name: 'Ann' }, {
    message: (m) => {
      messages.push(m);
      heard.push(m.t);
    },
    bye: (why) => heard.push(`bye ${why}`),
    lost: () => heard.push('lost'),
    failed: (why) => heard.push(`failed ${why}`),
  }, known);
  return { connection, heard, messages };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('says hello and is shown to a seat', () => {
  const net = openDoor();
  net.open();
  const { connection, heard } = guest(net);
  expect(connection.send({ t: 'back' })).toBe(false); // not there yet
  jest.advanceTimersByTime(10);
  expect(heard).toEqual(['room']);
  expect(connection.send({ t: 'back' })).toBe(true);
  expect(net.table.snapshot().seats.map((s) => s.name)).toEqual(['Hana', 'Ann']);
});

test('a table that is not there yet gets called until it is', () => {
  const net = openDoor();
  const { heard } = guest(net);
  jest.advanceTimersByTime(60_000);
  expect(heard).toEqual([]);
  // The host is back from sending the link.
  net.open();
  jest.advanceTimersByTime(3_100);
  jest.advanceTimersByTime(60_000);
  expect(heard).toEqual(['room']);
});

test('no way of getting there is the end of it, the first time', () => {
  const net = openDoor();
  net.transport.dial = (_code, on) => {
    const timer = setTimeout(() => on.failed('offline'), 1);
    return () => clearTimeout(timer);
  };
  const { heard } = guest(net);
  jest.advanceTimersByTime(60_000);
  expect(heard).toEqual(['failed offline']);
});

test('a table that hangs up before showing us to a seat gets called again', () => {
  const net = openDoor();
  const door = net.transport.listen(CODE, 'secret', {
    ready: () => {}, unreachable: () => {}, taken: () => {}, unsupported: () => {},
    guest: (line) => void setTimeout(() => line.close(), 1),
  });
  const { heard } = guest(net);
  jest.advanceTimersByTime(10);
  expect(net.lines).toHaveLength(1);
  door.close();
  net.open();
  jest.advanceTimersByTime(3_100);
  expect(heard).toEqual(['room']);
});

test('a dropped line is called back until it works, and the seat is still ours', () => {
  const net = openDoor();
  const door = net.open();
  const { connection, heard } = guest(net);
  jest.advanceTimersByTime(10);

  // The host refreshes: every line drops, and for a while nobody answers.
  door.close();
  net.lines[0].onClose();
  expect(heard).toEqual(['room', 'lost']);
  expect(connection.send({ t: 'back' })).toBe(false);
  jest.advanceTimersByTime(20_000);
  expect(new Set(heard.slice(1))).toEqual(new Set(['lost']));
  net.open();
  jest.advanceTimersByTime(3_100);
  expect(heard.at(-1)).toBe('room');
  expect(net.table.snapshot().seats).toHaveLength(2);
});

test('going back to a seat we had keeps trying from the start', () => {
  const net = openDoor();
  const { heard } = guest(net, true);
  jest.advanceTimersByTime(10_000);
  expect(new Set(heard)).toEqual(new Set(['lost']));
  net.open();
  jest.advanceTimersByTime(3_100);
  expect(heard.at(-1)).toBe('room');
});

test('a nudge skips the wait', () => {
  const net = openDoor();
  const { connection, heard } = guest(net, true);
  jest.advanceTimersByTime(20_000); // by now it's seconds between tries
  net.open();
  connection.nudge();
  connection.nudge(); // once is enough
  jest.advanceTimersByTime(5);
  expect(heard.at(-1)).toBe('room');
  expect(net.lines).toHaveLength(1);
});

test('being told goodbye is final', () => {
  const net = openDoor();
  net.open();
  const { connection, heard } = guest(net);
  jest.advanceTimersByTime(10);
  net.table.close();
  jest.advanceTimersByTime(60_000);
  expect(heard).toEqual(['room', 'bye closed']);
  expect(connection.send({ t: 'back' })).toBe(false);
});

test('hanging up stops everything, whatever it was doing', () => {
  const net = openDoor();
  const calling = guest(net);
  calling.connection.close();
  const waiting = guest(net, true);
  jest.advanceTimersByTime(700);
  waiting.connection.close();
  net.open();
  const seated = guest(net);
  jest.advanceTimersByTime(10);
  seated.connection.close();
  jest.advanceTimersByTime(60_000);
  expect(calling.heard).toEqual([]);
  expect(waiting.heard.every((h) => h === 'lost')).toBe(true);
  expect(seated.heard).toEqual(['room']);
});
