import { describe, expect, it } from 'vitest';
import { Room, type Card, type Connect, type RoomStatus, type WireEvents } from '../src/net/room';
import type { Message } from '../src/net/session';

/** A room everyone is in at once, with messages delivered in order when `flush` is called. */
const place = () => {
  const inside = new Map<string, WireEvents>();
  const post: (() => void)[] = [];
  let count = 0;
  const connect: Connect = async (_, events) => {
    const id = `peer${++count}`;
    for (const [other, theirs] of inside) {
      post.push(() => theirs.joined(id), () => events.joined(other));
    }
    inside.set(id, events);
    return {
      send: (message, to) => void post.push(() => inside.get(to)?.message(JSON.parse(JSON.stringify(message)), id)),
      leave: () => {
        if (!inside.delete(id)) return;
        for (const other of inside.values()) post.push(() => other.left(id));
      },
    };
  };
  const flush = async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      while (post.length) post.shift()!();
    }
  };
  return { connect, flush, inside };
};
let now = 0;
const enter = (at: ReturnType<typeof place>, key: string, made = false, version = '1') => {
  const card: Card = { version, key, made };
  const seen = { status: 'looking' as RoomStatus, pairs: [] as [boolean, boolean][], messages: [] as Message[] };
  const room = new Room('code', card, at.connect, {
    status: (s) => (seen.status = s),
    paired: (host, returning) => seen.pairs.push([host, returning]),
    message: (m) => seen.messages.push(m),
  }, () => now);
  void room.open();
  return { room, seen };
};

describe('rooms', () => {
  it.each([
    ['the maker first', true, false],
    ['the friend first', false, true],
    ['two makers', true, true],
    ['nobody who made it', false, false],
  ])('give both players opposite sides: %s', async (_, a, b) => {
    const at = place();
    const one = enter(at, 'aaa', a);
    await at.flush();
    const two = enter(at, 'bbb', b);
    await at.flush();
    expect([one.seen.status, two.seen.status]).toEqual(['connected', 'connected']);
    expect(one.seen.pairs).toHaveLength(1);
    expect(two.seen.pairs).toHaveLength(1);
    expect(one.seen.pairs[0][0]).toBe(!two.seen.pairs[0][0]);
    if (a !== b) expect(one.seen.pairs[0][0]).toBe(a);
    one.room.send({ t: 'x' });
    await at.flush();
    expect(two.seen.messages).toEqual([{ t: 'x' }]);
  });

  it('wait for as long as it takes, with the maker gone or not', async () => {
    const at = place();
    const maker = enter(at, 'maker', true);
    await at.flush();
    // Closes the browser to send the link.
    maker.room.close();
    now += 3 * 24 * 3600 * 1000;
    const friend = enter(at, 'friend');
    await at.flush();
    expect(friend.seen.status).toBe('looking');
    now += 60000;
    const again = enter(at, 'maker2', true);
    await at.flush();
    expect(again.seen.pairs).toEqual([[true, false]]);
    expect(friend.seen.pairs).toEqual([[false, false]]);
  });

  it('take a player back after a reload, before the old connection is given up', async () => {
    const at = place();
    const maker = enter(at, 'maker', true);
    enter(at, 'friend');
    await at.flush();
    const back = enter(at, 'friend');
    await at.flush();
    expect(maker.seen.pairs).toEqual([[true, false], [true, true]]);
    expect(back.seen.status).toBe('connected');
  });

  it('turn a third person away until a place opens up', async () => {
    const at = place();
    const maker = enter(at, 'maker', true);
    const friend = enter(at, 'friend');
    await at.flush();
    const third = enter(at, 'third');
    await at.flush();
    expect(third.seen.status).toBe('full');
    expect(maker.seen.pairs).toHaveLength(1);
    friend.room.close();
    await at.flush();
    now += 5000;
    third.room.tick();
    await at.flush();
    expect(third.seen.status).toBe('connected');
    expect(maker.seen.pairs).toHaveLength(2);
  });

  it('tell both when their versions differ', async () => {
    const at = place();
    const one = enter(at, 'a', true, '1');
    const two = enter(at, 'b', false, '2');
    await at.flush();
    expect([one.seen.status, two.seen.status]).toEqual(['outdated', 'outdated']);
  });

  it('say so when there is no way online', async () => {
    const seen: RoomStatus[] = [];
    const room = new Room('x', { version: '1', key: 'k', made: true }, () => Promise.reject(new Error('offline')), { status: (s) => seen.push(s), paired() {}, message() {} });
    await room.open();
    expect(seen).toEqual(['offline']);
  });
});
