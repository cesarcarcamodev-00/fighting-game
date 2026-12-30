import { beforeEach, describe, expect, it } from 'vitest';
import { MOVES, RESOURCES, RUSH } from '../src/config/tuning';
import { emptyIntent } from '../src/helpers/intent';
import { flatDistance, isFacing } from '../src/helpers/spatial';
import { Ai } from '../src/sim/ai';
import type { Intent, SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

let world: World;
let log: SimEvent[];

const run = (frames: number, a: (i: number) => Partial<Intent> = () => ({}), b: (i: number) => Partial<Intent> = () => ({})) => {
  for (let i = 0; i < frames; i++) {
    world.step([{ ...emptyIntent(), ...a(i) }, { ...emptyIntent(), ...b(i) }]);
    log.push(...world.events.splice(0));
  }
};
const saw = (type: SimEvent['type']) => log.some((e) => e.type === type);
const place = (gap: number, height = 0) => {
  world.reset();
  log = [];
  world.fighters.forEach((f, i) => {
    f.pos.set(0, height, i === 0 ? 0 : gap);
    f.prevPos.copy(f.pos);
    f.grounded = height === 0;
    f.flying = height > 0;
  });
};
/** Dash on the first frame holding `held`, then attack out of it. */
const rush = (held: Partial<Intent>, attack: Partial<Intent> = { lightPressed: true }) => (i: number) =>
  i > 30 ? {} : { ...held, dashPressed: i === 0, ...(i === 5 ? attack : {}) };

beforeEach(() => {
  world = new World();
  log = [];
});

describe('rush attacks', () => {
  it.each([
    ['straight in', { moveZ: 1 }],
    ['from the left', { moveX: 1 }],
    ['from the right', { moveX: -1 }],
    ['from above', { rise: true }],
    ['with nothing held', {}],
  ])('lands %s', (_, held) => {
    for (const gap of [3, 6, 10]) {
      place(gap);
      run(45, rush(held));
      expect(log.filter((e) => e.type === 'hit'), `gap ${gap}`).toHaveLength(1);
      expect(log.find((e) => e.type === 'hit')?.rush).toBe(true);
    }
  });

  it('arrives on the side being held', () => {
    const [me, foe] = world.fighters;
    for (const side of [-1, 1]) {
      place(8);
      let at = 0;
      run(45, (i) => {
        if (!saw('hit')) at = me.pos.x - foe.pos.x;
        return rush({ moveX: side })(i);
      });
      expect(Math.sign(at)).toBe(side);
      expect(Math.abs(at)).toBeGreaterThan(0.7);
    }
  });

  it('comes down from above and up from below in the air', () => {
    const [me, foe] = world.fighters;
    for (const [held, sign] of [[{ rise: true }, 1], [{ descend: true }, -1]] as const) {
      place(8, 15);
      let at = 0;
      run(45, (i) => {
        if (me.rushing) at = me.pos.y - foe.pos.y;
        return rush(held)(i);
      });
      expect(saw('hit')).toBe(true);
      expect(Math.sign(at)).toBe(sign);
      expect(Math.abs(at)).toBeGreaterThan(0.6);
    }
  });

  it('travels the whole way, without teleporting', () => {
    const [me] = world.fighters;
    for (const held of [{ moveX: 1 }, { moveZ: 1 }, { rise: true }, { moveZ: -1 }]) {
      for (const attack of [{ lightPressed: true }, { heavyPressed: true }]) {
        place(9);
        let fastest = 0;
        run(45, (i) => {
          fastest = Math.max(fastest, me.pos.distanceTo(me.prevPos) * 60);
          return rush(held, attack)(i);
        });
        expect(fastest).toBeLessThan(110);
      }
    }
  });

  it('gets round a guard already up, but not one raised late or met head on', () => {
    const [me, foe] = world.fighters;
    const attack = (held: Partial<Intent>, from: number) => {
      place(8);
      let up = false;
      run(45, rush(held), (i) => {
        up ||= from < 0 ? me.rushing && me.frame >= MOVES.dashStrike.startup + from : i >= from;
        return { guardHeld: up };
      });
      return { hit: saw('hit'), block: saw('block'), flanked: log.some((e) => e.flanked), hp: foe.hp };
    };
    for (const side of [-1, 1]) {
      expect(attack({ moveX: side }, 0)).toMatchObject({ hit: true, block: false, flanked: true });
      expect(attack({ moveX: side }, -3)).toMatchObject({ hit: false, block: true });
    }
    expect(attack({ moveZ: 1 }, 0)).toMatchObject({ hit: false, block: true });
  });

  it('keeps the heavy timing, so a flanking heavy can still be slipped', () => {
    const [me] = world.fighters;
    place(8);
    run(60, rush({ moveX: 1 }, { heavyPressed: true }), () => ({ guardPressed: me.rushing && me.frame === MOVES.heavy.startup - 4 }));
    expect(saw('telegraph')).toBe(true);
    expect(saw('parry')).toBe(true);
    expect(world.fighters[1].hp).toBe(RESOURCES.maxHp);
  });

  it('can be dashed away from', () => {
    const [me] = world.fighters;
    place(8);
    run(60, rush({ moveZ: 1 }), () => ({ moveX: 1, dashPressed: me.rushing && me.frame === 7 }));
    expect(saw('hit')).toBe(false);
  });

  it('turns a light rush into another dash, but never a heavy', () => {
    const feint = (attack: Partial<Intent>) => {
      const [me] = world.fighters;
      place(10);
      let redirected = false;
      run(40, (i) => {
        redirected ||= saw('rush') && me.state === 'dash';
        return { ...rush({ moveX: 1 }, attack)(i), ...(me.rushing && me.frame === 4 ? { dashPressed: true, moveX: -1 } : {}) };
      });
      return redirected;
    };
    expect(feint({ lightPressed: true })).toBe(true);
    expect(feint({ heavyPressed: true })).toBe(false);
  });

  it('clashes when two rushes meet', () => {
    place(10);
    run(45, rush({ moveZ: 1 }), rush({ moveZ: -1 }));
    expect(log.find((e) => e.type === 'clash')?.rush).toBe(true);
    expect(saw('hit')).toBe(false);
    expect(flatDistance(world.fighters[0].pos, world.fighters[1].pos)).toBeGreaterThan(3);
  });

  it('opens a string', () => {
    const [me] = world.fighters;
    place(7);
    run(80, (i) => (i <= 5 ? rush({ moveX: 1 })(i) : me.connected && log.filter((e) => e.type === 'hit').length < 3 ? { lightPressed: true } : {}));
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(3);
    expect(me.combo === 3 || me.combo === 0).toBe(true);
  });

  it('is out of reach from far away', () => {
    place(RUSH.reach + 12);
    run(45, rush({ moveZ: 1 }));
    expect(saw('rush')).toBe(false);
  });

  it('never locks a victim in with dash after dash', () => {
    const [me] = world.fighters;
    place(1.6);
    let longest = 0;
    run(900, (i) => {
      longest = Math.max(longest, me.combo);
      return { lightPressed: true, dashPressed: me.connected, moveX: i % 60 < 30 ? 1 : -1 };
    });
    expect(longest).toBeLessThanOrEqual(6);
  });
});

describe('dash steering', () => {
  it('bends toward the held direction', () => {
    const [me] = world.fighters;
    place(40);
    run(14, (i) => (i === 0 ? { dashPressed: true, moveZ: 1 } : { moveX: 1 }));
    expect(me.pos.x).toBeGreaterThan(1.5);
    expect(me.pos.z).toBeGreaterThan(1.5);
  });
});

describe('the opponent', () => {
  it('rushes from more than one side', () => {
    const [me, foe] = world.fighters;
    const ai = new Ai();
    ai.mode = 'fight';
    const sides = new Set<string>();
    for (let n = 0; n < 150 && sides.size < 3; n++) {
      place(7);
      for (let i = 0; i < 200; i++) {
        world.step([emptyIntent(), ai.think(foe, me)]);
        world.events.length = 0;
        if (!foe.approach || foe.state !== 'attack') continue;
        sides.add(Math.abs(foe.approach.swing) < 0.5 ? 'front' : foe.approach.swing > 0 ? 'left' : 'right');
        break;
      }
    }
    expect([...sides].sort()).toEqual(['front', 'left', 'right']);
    expect(isFacing(foe.pos, foe.yaw, me.pos, Math.PI)).toBe(true);
  });
});
