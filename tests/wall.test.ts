import { beforeEach, describe, expect, it } from 'vitest';
import { CITY } from '../src/config/tuning';
import { emptyIntent } from '../src/helpers/intent';
import type { Intent, SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

let world: World;
let log: SimEvent[];
// A building and the face of it that looks toward -x.
const wall = CITY[0];
const face = wall.x - wall.width / 2;

const step = (intent: Partial<Intent> = {}) => {
  world.step([{ ...emptyIntent(), ...intent }, emptyIntent()]);
  log.push(...world.events);
  world.events.length = 0;
};
/** Steps until `done`, giving up after `limit` frames. */
const until = (done: () => boolean, intent: Partial<Intent> = {}, limit = 90) => {
  for (let i = 0; i < limit && !done(); i++) step(intent);
  return done();
};

/** Jumps beside the wall while holding into it. */
const climb = (moveX = 1, moveZ = 0) => {
  const me = world.fighters[0];
  step({ jumpPressed: true, rise: true, moveX, moveZ });
  return until(() => me.state === 'wallrun', { rise: true, moveX, moveZ });
};

beforeEach(() => {
  world = new World();
  log = [];
  world.fighters[0].pos.set(face - 1, 0, wall.z);
  world.fighters[1].pos.set(face - 7, 0, wall.z);
});

describe('wall running', () => {
  it('runs up a building jumped into', () => {
    const me = world.fighters[0];
    expect(climb()).toBe(true);
    const from = me.pos.y;
    for (let i = 0; i < 20; i++) step({ moveX: 1 });
    expect(me.state).toBe('wallrun');
    expect(me.pos.y).toBeGreaterThan(from + 2);
    expect(me.pos.x).toBeLessThan(face);
  });

  it('runs along the face when the stick leans that way', () => {
    const me = world.fighters[0];
    world.fighters[0].pos.set(face - 0.6, 0, wall.z - wall.depth / 2 + 0.5);
    expect(climb(0.75, 0.66)).toBe(true);
    const from = me.pos.z;
    for (let i = 0; i < 10; i++) step({ moveX: 0.75, moveZ: 0.66 });
    expect(me.pos.z).toBeGreaterThan(from + 1.5);
  });

  it('leaves a grounded walker alone', () => {
    for (let i = 0; i < 60; i++) step({ moveX: 1 });
    expect(world.fighters[0].state).toBe('idle');
    expect(world.fighters[0].pos.y).toBe(0);
  });

  it('kicks off the face on jump', () => {
    const me = world.fighters[0];
    climb();
    step({ jumpPressed: true, moveX: 1 });
    for (let i = 0; i < 8; i++) step({ moveX: 1 });
    expect(me.state).toBe('idle');
    expect(me.pos.x).toBeLessThan(face - 1.5);
  });

  it('dashes farther off the wall, at the opponent with no steering', () => {
    const [me, foe] = world.fighters;
    climb();
    step({ jumpPressed: true });
    for (let i = 0; i < 6; i++) step();
    step({ dashPressed: true, moveX: 1 });
    expect(me.state).toBe('dash');
    expect(me.pounce).toBe(true);
    expect(until(() => me.pos.distanceTo(foe.pos) < 2.5)).toBe(true);
  });

  it('goes where it is steered and does not follow the opponent', () => {
    const [me, foe] = world.fighters;
    climb();
    step({ jumpPressed: true });
    for (let i = 0; i < 6; i++) step();
    step({ dashPressed: true, moveZ: 1 });
    const { x, z } = me.pos;
    foe.pos.x -= 4;
    for (let i = 0; i < 12; i++) step({ moveZ: 1 });
    expect(me.pos.z - z).toBeGreaterThan(5);
    expect(Math.abs(me.pos.x - x)).toBeLessThan(2.5);
  });

  it('can strike out of that dash', () => {
    const [me, foe] = world.fighters;
    climb();
    step({ jumpPressed: true });
    for (let i = 0; i < 6; i++) step();
    step({ dashPressed: true });
    for (let i = 0; i < 8; i++) step();
    step({ lightPressed: true });
    expect(until(() => foe.hp < 1000 && log.some((e) => e.type === 'hit'))).toBe(true);
    expect(me.pos.distanceTo(foe.pos)).toBeLessThan(4);
  });

  it('gets onto the roof of a building it can reach the top of', () => {
    const me = world.fighters[0];
    me.pos.set(face - 1, wall.height - 5, wall.z);
    me.grounded = false;
    expect(until(() => me.state === 'wallrun', { moveX: 1 })).toBe(true);
    expect(until(() => me.grounded && me.pos.y > wall.height - 0.1, { moveX: 1 }, 120)).toBe(true);
  });
});
