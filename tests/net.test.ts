import { describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import { GuestSession, HostSession, type Message } from '../src/net/session';
import { loadIntent, loadMatch, rulesVersion, saveIntent, saveMatch } from '../src/net/snapshot';
import { Match } from '../src/sim/match';
import type { Intent, SimEvent } from '../src/sim/types';

/** Same "random" numbers every run. */
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const STEP = 1000 / 60;

/** Presses a bit of everything, holding directions for a while. */
const player = (seed: number) => {
  const roll = dice(seed);
  let held: Partial<Intent> = {};
  return (i: number): Intent => {
    if (i % 24 === 0) held = { moveX: roll() * 2 - 1, moveZ: roll() * 2 - 1, guardHeld: roll() < 0.1, dashHeld: roll() < 0.2, rise: roll() < 0.1 };
    return { ...emptyIntent(), ...held, lightPressed: roll() < 0.12, heavyPressed: roll() < 0.04, dashPressed: roll() < 0.04, jumpPressed: roll() < 0.02, guardPressed: roll() < 0.03 };
  };
};

/** Two sides joined by a wire that delays messages, unevenly, but keeps their order. */
const online = (lag: number, jitter = 0, seed = 7) => {
  const roll = dice(seed);
  const wires: { at: number; json: string }[][] = [[], []];
  let now = 0;
  let cut = false;
  const post = (to: 0 | 1) => (message: Message) => {
    if (cut) return;
    const at = Math.max(wires[to].at(-1)?.at ?? 0, now + lag + roll() * jitter);
    wires[to].push({ at, json: JSON.stringify(message) });
  };
  const matches = [new Match(), new Match()] as const;
  const host = new HostSession(matches[0], post(1), 0);
  const guest = new GuestSession(matches[1], post(0), 0);
  const seen: [SimEvent[], SimEvent[]] = [[], []];
  const sides = [host, guest] as const;
  const step = (inputs: [Intent, Intent], skip: number[] = []) => {
    now += STEP;
    sides.forEach((side, i) => {
      while (wires[i][0]?.at <= now) side.receive(JSON.parse(wires[i].shift()!.json), now);
    });
    const moved = sides.map((side, i) => !skip.includes(i) && side.tick(inputs[i], now));
    sides.forEach((side, i) => seen[i].push(...side.takeEvents()));
    return moved;
  };
  return { matches, host, guest, step, seen, setCut: (v: boolean) => (cut = v), now: () => now };
};
const idle = (): [Intent, Intent] => [emptyIntent(), emptyIntent()];

describe('snapshots', () => {
  it('carry on exactly where the original was', () => {
    const [a, b] = [new Match(), new Match()];
    const [p, q] = [player(1), player(2)];
    for (let i = 0; i < 1200; i++) {
      a.step([p(i), q(i)]);
      if (i % 50 !== 0) continue;
      loadMatch(a, JSON.parse(JSON.stringify(saveMatch(a))));
      loadMatch(b, JSON.parse(JSON.stringify(saveMatch(a))));
      const [r, s] = [player(i), player(i + 1)];
      const copy = new Match();
      loadMatch(copy, JSON.parse(JSON.stringify(saveMatch(a))));
      for (let k = 0; k < 30; k++) {
        const [x, y] = [r(k), s(k)];
        b.step([x, y]);
        copy.step([x, y]);
      }
      expect(saveMatch(copy)).toEqual(saveMatch(b));
    }
  });
  it('keep every button of an intent', () => {
    const p = player(5);
    for (let i = 0; i < 200; i++) {
      const intent = { ...p(i), hop: i % 3 === 0, divePressed: i % 5 === 0 };
      const back = loadIntent(JSON.parse(JSON.stringify(saveIntent(intent))));
      expect(back.moveX).toBeCloseTo(intent.moveX, 3);
      expect({ ...back, moveX: 0, moveY: 0, moveZ: 0 }).toEqual({ ...intent, moveX: 0, moveY: 0, moveZ: 0 });
    }
  });
  it('have a version that stays put', () => {
    expect(rulesVersion(new Match().world.fighters[0])).toBe(rulesVersion(new Match().world.fighters[1]));
  });
});

describe('an online match', () => {
  it.each([
    [10, 0],
    [40, 20],
    [90, 60],
  ])('ends up the same on both sides with %i ms of lag and %i ms of jitter', (lag, jitter) => {
    const net = online(lag, jitter);
    const [p, q] = [player(11), player(12)];
    for (let i = 0; i < 2400; i++) net.step([p(i), q(i)]);
    // Long enough for everything in flight to land, and for both to come to rest.
    for (let i = 0; i < 300; i++) net.step(idle());
    const [a, b] = net.matches;
    expect(a.wins).toEqual(b.wins);
    a.world.fighters.forEach((f, i) => {
      const other = b.world.fighters[i];
      expect(other.pos.distanceTo(f.pos)).toBeLessThan(0.3);
      expect(other.hp).toBeCloseTo(f.hp, 1);
    });
    expect(net.seen[0].filter((e) => e.type === 'hit').length).toBeGreaterThan(5);
  });

  it('shows every hit once on both sides', () => {
    const net = online(50, 30);
    const [p, q] = [player(21), player(22)];
    for (let i = 0; i < 1800; i++) net.step([p(i), q(i)]);
    for (let i = 0; i < 60; i++) net.step(idle());
    const count = (side: 0 | 1, type: string) => net.seen[side].filter((e) => e.type === type).length;
    for (const type of ['hit', 'block', 'parry', 'vanish', 'clash', 'ko']) expect(count(1, type), type).toBe(count(0, type));
  });

  it('moves the guest at once, not a round trip later', () => {
    const net = online(100);
    for (let i = 0; i < 260; i++) net.step(idle());
    const guest = net.matches[1].world.fighters[1];
    const before = guest.pos.x;
    for (let i = 0; i < 4; i++) net.step([emptyIntent(), { ...emptyIntent(), moveX: 1 }]);
    expect(Math.abs(guest.pos.x - before)).toBeGreaterThan(0.05);
  });

  it('never loses a press, even when messages bunch up', () => {
    const net = online(30, 200, 3);
    for (let i = 0; i < 260; i++) net.step(idle());
    let jumps = 0;
    for (let i = 0; i < 1500; i++) {
      const press = i % 100 === 0;
      if (press) jumps++;
      net.step([emptyIntent(), { ...emptyIntent(), jumpPressed: press }]);
    }
    for (let i = 0; i < 60; i++) net.step(idle());
    expect(net.seen[0].filter((e) => e.type === 'jump' && e.who === 1).length).toBe(jumps);
  });

  it('keeps corrections small while both run about', () => {
    const net = online(50, 20);
    for (let i = 0; i < 260; i++) net.step(idle());
    let worst = 0;
    for (let i = 0; i < 600; i++) {
      const [x, z] = [Math.sin(i / 40), Math.cos(i / 40)];
      net.step([{ ...emptyIntent(), moveX: x, moveZ: z }, { ...emptyIntent(), moveX: -z, moveZ: x }]);
      worst = Math.max(worst, net.guest.offsets[1].length());
      net.guest.settle(STEP / 1000);
    }
    expect(worst).toBeLessThan(0.25);
  });

  it('stops for a player who has gone, and picks up again', () => {
    const net = online(40);
    for (let i = 0; i < 300; i++) net.step(idle());
    // The guest switches to another app.
    for (let i = 0; i < 300; i++) net.step(idle(), [1]);
    const frame = net.matches[0].frame;
    for (let i = 0; i < 60; i++) expect(net.step(idle(), [1])[0]).toBe(false);
    expect(net.matches[0].frame).toBe(frame);
    expect(net.host.waiting(net.now())).toBe(true);
    for (let i = 0; i < 60; i++) net.step(idle());
    expect(net.step(idle())).toEqual([true, true]);
    // The connection drops both ways, then returns.
    net.setCut(true);
    for (let i = 0; i < 300; i++) net.step(idle());
    expect(net.step(idle())).toEqual([false, false]);
    net.setCut(false);
    for (let i = 0; i < 60; i++) net.step(idle());
    expect(net.step(idle())).toEqual([true, true]);
  });

  it('lets either player ask for a rematch, but only once it is over', () => {
    const net = online(40);
    for (let i = 0; i < 260; i++) net.step(idle());
    net.guest.rematch();
    for (let i = 0; i < 20; i++) net.step(idle());
    expect(net.matches[0].phase).toBe('fight');
    net.matches[0].wins = [1, 0];
    net.matches[0].world.fighters[1].hp = 0;
    net.matches[0].world.fighters[1].setState('ko');
    for (let i = 0; i < 200; i++) net.step(idle());
    expect(net.matches[1].phase).toBe('won');
    net.guest.rematch();
    for (let i = 0; i < 20; i++) net.step(idle());
    expect(net.matches[1]).toMatchObject({ phase: 'intro', wins: [0, 0] });
  });
});
