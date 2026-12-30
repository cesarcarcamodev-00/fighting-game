import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ARENA, CITY, CRASH, LAKE, RESOURCES, STALE, STREETS } from '../src/config/tuning';
import { emptyIntent } from '../src/helpers/intent';
import { loadMatch, saveMatch } from '../src/net/snapshot';
import { Match } from '../src/sim/match';
import type { SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

const run = (world: World, frames: number) => {
  const log: SimEvent[] = [];
  for (let i = 0; i < frames; i++) {
    world.step([emptyIntent(), emptyIntent()]);
    log.push(...world.events.splice(0));
  }
  return log;
};
/** Throws the second fighter east at the first building, level with its lower floors. */
const thrown = (speed: number) => {
  const world = new World();
  const [, foe] = world.fighters;
  const b = CITY[0];
  foe.pos.set(b.x - b.width / 2 - 2, 3, b.z);
  foe.launch(new Vector3(speed, 2, 0), 60, 0);
  return { world, foe, b };
};

describe('city', () => {
  it('keeps buildings off the streets, the lake and each other, inside the barrier', () => {
    const clear = (middle: number, size: number) => [-STREETS.at, STREETS.at].every((s) => Math.abs(middle - s) >= (size + STREETS.width) / 2);
    CITY.forEach((a, i) => {
      expect([clear(a.x, a.width), clear(a.z, a.depth)]).toEqual([true, true]);
      expect(Math.hypot(Math.abs(a.x) + a.width / 2, Math.abs(a.z) + a.depth / 2)).toBeLessThan(ARENA.radius);
      const dx = Math.max(0, Math.abs(a.x - LAKE.x) - a.width / 2);
      const dz = Math.max(0, Math.abs(a.z - LAKE.z) - a.depth / 2);
      expect(Math.hypot(dx, dz)).toBeGreaterThan(LAKE.radius);
      for (const b of CITY.slice(i + 1)) {
        // Room for a body between any two.
        expect(Math.abs(a.x - b.x) > (a.width + b.width) / 2 + 0.9 || Math.abs(a.z - b.z) > (a.depth + b.depth) / 2 + 0.9).toBe(true);
      }
    });
  });
  it('stops a walk at the wall', () => {
    const world = new World();
    const [me] = world.fighters;
    const b = CITY[0];
    me.pos.set(b.x - b.width / 2 - 3, 0, b.z);
    for (let i = 0; i < 90; i++) world.step([{ ...emptyIntent(), moveX: 1 }, emptyIntent()]);
    expect(me.pos.x).toBeLessThan(b.x - b.width / 2);
  });
  it('bounces and hurts a thrown body, wearing the building down', () => {
    const { world, foe, b } = thrown(26);
    const log = run(world, 20);
    expect(log.some((e) => e.type === 'crash')).toBe(true);
    expect(foe.hp).toBe(RESOURCES.maxHp - CRASH.damage);
    expect(world.city[0]).toBeLessThan(CRASH.buildingHp);
    expect(foe.pos.x).toBeLessThan(b.x - b.width / 2);
  });
  it('comes down when hit hard enough, and is rebuilt for the next round', () => {
    const { world, foe, b } = thrown(45);
    expect(run(world, 20).some((e) => e.type === 'collapse')).toBe(true);
    expect(world.city[0]).toBe(0);
    expect(foe.pos.x).toBeGreaterThan(b.x - b.width / 2);
    world.reset();
    expect(world.city[0]).toBe(CRASH.buildingHp);
  });
  it('holds up someone on its roof until it falls', () => {
    const world = new World();
    const [me] = world.fighters;
    const b = CITY[0];
    me.pos.set(b.x, b.height + 2, b.z);
    run(world, 90);
    expect([me.pos.y, me.grounded]).toEqual([b.height, true]);
    world.city[0] = 0;
    run(world, 90);
    expect(me.pos.y).toBe(0);
  });
  it('keeps everyone inside the edge', () => {
    const world = new World();
    const [me] = world.fighters;
    me.pos.set(0, 0, ARENA.radius + 5);
    run(world, 1);
    expect(me.pos.z).toBeCloseTo(ARENA.radius);
  });
  it('travels with the rest of an online match', () => {
    const a = new Match();
    const b = new Match();
    a.world.city[3] = 40;
    loadMatch(b, JSON.parse(JSON.stringify(saveMatch(a))));
    expect(b.world.city).toEqual(a.world.city);
  });
});

describe('stale endings', () => {
  it('does less each time the same finisher is repeated, and recovers after mixing', () => {
    const world = new World();
    const [me] = world.fighters;
    const use = (ender: string) => (world as unknown as { use(f: typeof me, e: string): number }).use(me, ender);
    expect([use('p'), use('p'), use('p')]).toEqual(STALE.scale);
    use('u');
    use('s');
    use('g');
    expect(use('p')).toBe(1);
  });
});
