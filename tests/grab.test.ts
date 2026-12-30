import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../src/config/tuning';
import { GRABS } from '../src/helpers/grab';
import { emptyIntent } from '../src/helpers/intent';
import type { Intent, SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

type Press = (i: number) => Partial<Intent>;
const play = (a: Press, b: Press = () => ({}), hp = RESOURCES.maxHp, height = 0) => {
  const world = new World();
  const [me, foe] = world.fighters;
  me.pos.set(0, height, -0.8);
  foe.pos.set(0, height, 0.8);
  foe.hp = hp;
  // Open ground: what a throw runs into is covered in city.test.ts.
  world.city.fill(0);
  const log: SimEvent[] = [];
  for (let i = 0; i < 300; i++) {
    world.step([{ ...emptyIntent(), ...a(i) }, { ...emptyIntent(), ...b(i) }]);
    log.push(...world.events.splice(0));
  }
  return { me, foe, log };
};
const grabAt = (frame: number): Press => (i) => ({ grabPressed: i === frame });

describe('grab', () => {
  it('beats a guard, does its damage and lets both act again', () => {
    const { me, foe, log } = play(grabAt(20), () => ({ guardHeld: true }));
    expect(log.some((e) => e.type === 'grab')).toBe(true);
    expect(foe.hp).toBe(RESOURCES.maxHp - 18);
    expect([me.state, foe.floored, me.grounded, foe.grounded]).toEqual(['idle', false, true, true]);
  });
  it('also comes from light while guarding', () => {
    const { log } = play((i) => ({ guardHeld: i >= 5 && i < 40, lightPressed: i === 20 }));
    expect(log.some((e) => e.type === 'grab')).toBe(true);
  });
  it('misses a dash', () => {
    const { log } = play(grabAt(0), (i) => ({ dashPressed: i === 8, moveZ: 1 }));
    expect(log.some((e) => e.type === 'grab')).toBe(false);
  });
  it('loses to a jab started at the same time', () => {
    const { me, log } = play(grabAt(0), (i) => ({ lightPressed: i === 0 }));
    expect(log.some((e) => e.type === 'grab')).toBe(false);
    expect(me.hp).toBeLessThan(RESOURCES.maxHp);
  });
  it('puts both fighters in the same finisher', () => {
    const seen = new Set<number>();
    for (let hp = 200; hp > 190; hp--) {
      const { me, foe } = play(grabAt(0), () => ({}), hp);
      expect(foe.grabKind).toBe(me.grabKind);
      seen.add(me.grabKind);
    }
    expect(seen.size).toBe(GRABS.length);
  });
  it('can knock out', () => {
    const { foe, log } = play(grabAt(0), () => ({}), 2);
    expect(foe.state).toBe('ko');
    expect(log.some((e) => e.type === 'ko')).toBe(true);
  });
  it('plays every finisher to the end, on the ground and in the air', () => {
    for (const height of [0, 1.2]) {
      const seen = new Set<number>();
      for (let hp = 200; hp > 194; hp--) {
        const { me, foe } = play(grabAt(0), () => ({}), hp, height);
        seen.add(me.grabKind);
        expect([hp - foe.hp, me.state === 'grab', foe.state === 'grabbed']).toEqual([18, false, false]);
      }
      expect(seen.size).toBe(GRABS.length);
    }
  });
});
