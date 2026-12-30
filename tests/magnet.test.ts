import { describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import type { Intent } from '../src/sim/types';
import { World } from '../src/sim/world';

type Held = Partial<Intent>;
/** Tosses, chases, then follows up `wait` frames after catching them, holding `held` all along. */
const follow = (wait: number, held: Held, end: 'light' | 'heavy', aim: Held = {}, early = -1) => {
  const world = new World();
  const [me, foe] = world.fighters;
  me.pos.set(0, 0, -1.2);
  foe.pos.set(0, 0, 1.2);
  let caught = -1;
  const landed: string[] = [];
  for (let i = 0; i < 320; i++) {
    let act: Held = {};
    if (caught >= 0) {
      const press = end === 'light' ? { lightPressed: true } : { heavyPressed: true };
      const second = me.state === 'attack' && me.move === 'airKnee' && me.connected;
      act = { ...held, ...(early < 0 && (i === caught + wait || second) ? press : {}), ...(early >= 0 && second ? press : {}) };
    } else if (me.state === 'chase') act = early >= 0 && me.frame === early ? { ...held, lightPressed: true } : held;
    else if (me.chaseReady) act = { dashPressed: foe.frame > 6 };
    else if (!foe.tossed) act = me.combo >= 2 ? { ...aim, heavyPressed: true } : { lightPressed: true };
    world.step([{ ...emptyIntent(), ...act }, emptyIntent()]);
    for (const e of world.events.splice(0)) {
      if (e.type === 'catch') caught = i;
      if (e.type === 'hit' && caught >= 0) landed.push(me.move);
    }
  }
  return landed;
};
const WAITS = [1, 6, 12, 18, 24, 28];
const STICKS: [string, Held][] = [
  ['at rest', {}],
  ['toward them', { moveZ: 1 }],
  ['away', { moveZ: -1 }],
  ['sideways', { moveX: 1 }],
];
const AIMS: [string, Held][] = [
  ['plain', {}],
  ['up', { moveZ: 1 }],
  ['up by jump', { rise: true }],
  ['left', { moveX: 1 }],
  ['right', { moveX: -1 }],
];

describe('chase follow-ups stick to their target', () => {
  it.each(STICKS)('with the stick %s', (_, held) => {
    const missed: string[] = [];
    for (const [name, aim] of AIMS) {
      for (const wait of WAITS) {
        // An upward toss is juggled: two more knees before the kick.
        const string = name.startsWith('up') ? 'airKnee,airKnee,airKnee,airKick' : 'airKnee,airKick';
        if (follow(wait, held, 'light', aim).join() !== string) missed.push(`${name} light ${wait}`);
        if (follow(wait, held, 'heavy', aim)[0] !== 'spike') missed.push(`${name} heavy ${wait}`);
      }
    }
    expect(missed).toEqual([]);
  });
  it('remembers a press made during the chase', () => {
    for (const early of [1, 4, 8]) expect(follow(0, {}, 'light', {}, early).join(), `frame ${early}`).toBe('airKnee,airKick');
  });
});
