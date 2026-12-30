import { beforeEach, describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import type { Intent } from '../src/sim/types';
import { World } from '../src/sim/world';

let world: World;

const step = (intent: Partial<Intent> = {}) => {
  world.step([{ ...emptyIntent(), ...intent }, emptyIntent()]);
  world.events.length = 0;
};
/** Two presses a few frames apart, steering sideways, after which the opponent moves. */
const doubleTap = (gap: number) => {
  step({ dashPressed: true, moveX: 1 });
  for (let i = 0; i < gap; i++) step({ moveX: 1 });
  step({ dashPressed: true, moveX: 1 });
};

beforeEach(() => {
  world = new World();
  world.fighters[0].pos.set(0, 0, -4);
  world.fighters[1].pos.set(0, 0, 4);
});

describe('dash tapped twice', () => {
  it('follows a near opponent, even one who moves', () => {
    const [me, foe] = world.fighters;
    doubleTap(3);
    expect(me.tracking).toBe(true);
    foe.pos.x -= 3;
    for (let i = 0; i < 30; i++) step();
    expect(me.pos.distanceTo(foe.pos)).toBeLessThan(2.5);
  });

  it('is an ordinary dash when the opponent is far', () => {
    const [me, foe] = world.fighters;
    foe.pos.z = 20;
    doubleTap(9);
    expect(me.tracking).toBe(false);
    expect(me.dashDir.x).toBeGreaterThan(0.9);
  });

  it('is not one when the presses are far apart', () => {
    const me = world.fighters[0];
    doubleTap(30);
    expect(me.tracking).toBe(false);
  });
});
