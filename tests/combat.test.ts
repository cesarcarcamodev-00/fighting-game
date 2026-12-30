import { beforeEach, describe, expect, it } from 'vitest';
import { LINK, MOVES, RESOURCES, STANCE } from '../src/config/tuning';
import { emptyIntent } from '../src/helpers/intent';
import type { Intent, SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

let world: World;
let log: SimEvent[];

/** Advances the world, with per-frame intents for both fighters. */
const run = (frames: number, a: (i: number) => Partial<Intent> = () => ({}), b: (i: number) => Partial<Intent> = () => ({})) => {
  for (let i = 0; i < frames; i++) {
    world.step([{ ...emptyIntent(), ...a(i) }, { ...emptyIntent(), ...b(i) }]);
    log.push(...world.events);
    world.events.length = 0;
  }
};
const once = (frame: number, intent: Partial<Intent>) => (i: number) => (i === frame ? intent : {});
const saw = (type: SimEvent['type']) => log.some((e) => e.type === type);

const begin = () => {
  world.reset();
  world.fighters[0].pos.set(0, 0, -0.8);
  world.fighters[1].pos.set(0, 0, 0.8);
  log = [];
};

beforeEach(() => {
  world = new World();
  log = [];
  world.fighters[0].pos.set(0, 0, -0.8);
  world.fighters[1].pos.set(0, 0, 0.8);
});

describe('strikes and counters', () => {
  it('lands a jab and damages the target', () => {
    run(30, once(0, { lightPressed: true }));
    expect(saw('hit')).toBe(true);
    expect(world.fighters[1].hp).toBe(RESOURCES.maxHp - MOVES.jab.damage);
  });

  it('knocks the target down with a full light string and takes stance', () => {
    const [me, target] = world.fighters;
    let floored = false;
    run(110, () => {
      floored ||= target.floored && target.invulnerable;
      return me.move === 'heelKick' ? {} : { lightPressed: true };
    });
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(5);
    expect(floored).toBe(true);
    expect(me.chaseReady).toBe(false);
    expect(me.stance).toBeGreaterThan(target.stance);
    run(150);
    expect(target.state).toBe('idle');
    expect(target.floored).toBe(false);
  });

  it.each([2, 3, 4])('tosses the target with a heavy after %i lights', (lights) => {
    const [me, target] = world.fighters;
    const start = target.pos.z;
    run(200, () => (me.combo >= lights ? { heavyPressed: true } : log.some((e) => e.finisher) ? {} : { lightPressed: true }));
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(lights + 1);
    expect(log.filter((e) => e.type === 'hit').at(-1)?.finisher).toBe(true);
    expect(saw('slam')).toBe(true);
    expect(target.pos.z - start).toBeGreaterThan(8);
  });

  it('does not knock away with a heavy after a single light', () => {
    const [me, target] = world.fighters;
    run(120, (i) => (i === 0 ? { lightPressed: true } : me.combo === 1 && me.move === 'jab' ? { heavyPressed: true } : {}));
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(2);
    expect(log.some((e) => e.finisher)).toBe(false);
    expect(target.grounded).toBe(true);
  });

  it('always lets the target act again, even against dash cancels', () => {
    const [me, target] = world.fighters;
    let longest = 0;
    run(900, () => {
      longest = Math.max(longest, me.combo);
      const cancel = me.state === 'attack' && me.connected && me.move === 'heelKick';
      return { lightPressed: true, dashPressed: cancel };
    });
    expect(target.hp).toBeLessThan(RESOURCES.maxHp);
    expect(longest).toBeLessThanOrEqual(6);
  });

  it('staggers an airborne target in place', () => {
    const [me, target] = world.fighters;
    for (const f of [me, target]) {
      f.pos.y = 10;
      f.grounded = false;
      f.flying = true;
    }
    run(14, once(0, { lightPressed: true }));
    expect(target.state).toBe('hit');
    expect(Math.abs(target.pos.y - 10)).toBeLessThan(0.5);
  });

  it.each([-1, 1])('slips to the attacker\'s side on a timed guard against a heavy (direction %i)', (held) => {
    const [att, def] = world.fighters;
    run(56, once(0, { heavyPressed: true }), (i) => ({ guardPressed: i === 18, moveX: i >= 18 && i < 32 ? held : 0 }));
    expect(saw('parry')).toBe(true);
    expect(att.state).toBe('stagger');
    expect(def.hp).toBe(RESOURCES.maxHp);
    expect(def.state).toBe('idle');
    // Beside the attacker, on the held side, and in punching range.
    expect(Math.sign(def.pos.x - att.pos.x)).toBe(held);
    expect(Math.abs(def.pos.x - att.pos.x)).toBeGreaterThan(1.1);
    expect(def.pos.distanceTo(att.pos)).toBeLessThan(2);
  });

  it('blocks but never slips a light, however well timed', () => {
    for (let press = 0; press < 9; press++) {
      world.reset();
      world.fighters[0].pos.set(0, 0, -0.8);
      world.fighters[1].pos.set(0, 0, 0.8);
      run(20, once(0, { lightPressed: true }), (i) => ({ guardPressed: i === press, guardHeld: i >= press }));
    }
    expect(saw('parry')).toBe(false);
    expect(saw('block')).toBe(true);
  });

  it('only slips a heavy inside a small window', () => {
    const slips = (press: number) => {
      world.reset();
      world.fighters[0].pos.set(0, 0, -0.8);
      world.fighters[1].pos.set(0, 0, 0.8);
      log = [];
      run(32, once(0, { heavyPressed: true }), (i) => ({ guardPressed: i === press, guardHeld: i >= press }));
      return saw('parry');
    };
    const good = Array.from({ length: 30 }, (_, i) => i).filter(slips);
    expect(good.length).toBeGreaterThanOrEqual(11);
    expect(good.length).toBeLessThanOrEqual(13);
    // One unbroken window that ends as the blow lands.
    expect(good.at(-1)! - good[0]).toBe(good.length - 1);
  });

  /** Plays up to a heavy, then taps guard on frame `tap` of its wind-up. */
  const slipDuring = (lights: number, wait: number, chase: boolean, tap: number) => {
    begin();
    const [me, foe] = world.fighters;
    const move = chase ? 'spike' : lights >= 2 && wait === 0 ? 'finisher' : 'heavy';
    let waited = 0;
    const winding = () => me.state === 'attack' && me.move === move;
    run(
      260,
      () => {
        if (winding() || saw('parry')) return {};
        if (me.chaseReady) return { dashPressed: chase };
        if (me.pursuit > 0) return { heavyPressed: true };
        if (log.filter((e) => e.type === 'hit').length < lights) return { lightPressed: true };
        return { heavyPressed: !log.some((e) => e.finisher) && waited++ >= wait };
      },
      () => ({ guardPressed: winding() && me.frame === tap }),
    );
    return { slipped: saw('parry'), warned: saw('telegraph'), broken: foe.broken };
  };

  it.each([
    ['on its own', 0, 0, false],
    ['after one light', 1, 0, false],
    ['ending a combo', 2, 0, false],
    ['ending a long combo', 4, 0, false],
    ['after a chase', 2, 0, true],
  ])('gives every heavy the same warning and the same slip timing: %s', (_, lights, wait, chase) => {
    const { startup } = MOVES.heavy;
    expect([MOVES.finisher.startup, MOVES.spike.startup]).toEqual([startup, startup]);
    expect(slipDuring(lights, wait, chase, startup - 4)).toMatchObject({ slipped: true, warned: true });
    expect(slipDuring(lights, wait, chase, startup - 14).slipped).toBe(false);
  });

  it('takes the slip away while stance is broken', () => {
    const [me, foe] = world.fighters;
    foe.drainStance(100);
    foe.setState('hit', 60);
    run(40, once(0, { heavyPressed: true }), () => ({ guardPressed: me.state === 'attack' && me.frame === 18 }));
    expect(saw('parry')).toBe(false);
    expect(saw('hit')).toBe(true);
  });

  it('can attack straight out of the slip', () => {
    const [att, def] = world.fighters;
    run(75, once(0, { heavyPressed: true }), (i) => ({ guardPressed: i === 18, lightPressed: i > 36 && i < 46 }));
    expect(def.hp).toBe(RESOURCES.maxHp);
    expect(att.hp).toBeLessThan(RESOURCES.maxHp);
  });

  it('gives no parry window to mashed guard', () => {
    run(40, once(8, { heavyPressed: true }), (i) => ({ guardPressed: i % 5 === 0, guardHeld: true }));
    expect(saw('parry')).toBe(false);
    expect(saw('hit')).toBe(true);
  });

  it('vanishes behind the attacker on a late dash', () => {
    run(12, once(0, { lightPressed: true }), once(4, { dashPressed: true, moveZ: 1 }));
    expect(saw('vanish')).toBe(true);
    expect(world.fighters[1].hp).toBe(RESOURCES.maxHp);
  });

  it('flags a counter-hit during the opponent\'s wind-up', () => {
    run(30, once(2, { lightPressed: true }), once(0, { heavyPressed: true }));
    expect(log.find((e) => e.type === 'hit')?.counter).toBe(true);
  });

  it('clashes when both strike on the same frame', () => {
    run(20, once(0, { lightPressed: true }), once(0, { lightPressed: true }));
    expect(saw('clash')).toBe(true);
  });
});

describe('movement', () => {
  it('jumps and lands without flying, higher when held', () => {
    const me = world.fighters[0];
    const peak = (hold: number) => {
      world.reset();
      let top = 0;
      run(70, (i) => {
        top = Math.max(top, me.pos.y);
        return { jumpPressed: i === 0, rise: i < hold };
      });
      expect(me.flying).toBe(false);
      expect(me.grounded).toBe(true);
      return top;
    };
    const tap = peak(2);
    const held = peak(40);
    expect(tap).toBeGreaterThan(1);
    expect(held).toBeGreaterThan(tap + 0.8);
  });

  it('takes flight on a second press and lands again', () => {
    const me = world.fighters[0];
    run(60, (i) => ({ jumpPressed: i === 0 || i === 15, rise: true }));
    expect(me.flying).toBe(true);
    expect(me.pos.y).toBeGreaterThan(5);
    run(150, () => ({ descend: true }));
    expect(me.grounded).toBe(true);
    expect(me.flying).toBe(false);
  });

  it('keeps a jump pressed during a dash and turns it into a leap', () => {
    const me = world.fighters[0];
    world.reset();
    run(12, (i) => ({ dashPressed: i === 0, moveX: 1, jumpPressed: i === 2, rise: i >= 2 }));
    expect(saw('jump')).toBe(true);
    expect(me.grounded).toBe(false);
    expect(me.vel.x).toBeGreaterThan(12);
  });

  it('boosts along a climbing course in the air', () => {
    const me = world.fighters[0];
    world.reset();
    // Open sky: the town would be in the way of the climb.
    world.city.fill(0);
    run(70, (i) => ({ jumpPressed: i === 0 || i === 10, rise: i < 12, dashPressed: i === 14, dashHeld: true, moveX: 1, moveY: 0.5, lockOn: false }));
    expect(me.state).toBe('boost');
    expect(me.vel.length()).toBeGreaterThan(25);
    expect(me.vel.y).toBeGreaterThan(5);
  });

  it('dives to the ground', () => {
    const me = world.fighters[0];
    world.reset();
    run(60, (i) => ({ jumpPressed: i === 0 || i === 10, rise: true }));
    run(60, (i) => ({ divePressed: i === 0 }));
    expect(me.grounded).toBe(true);
    expect(log.some((e) => e.type === 'land' && e.power === 1)).toBe(true);
  });

  it('gives no vanish to a mashed dash', () => {
    run(12, once(6, { lightPressed: true }), (i) => ({ dashPressed: i % 4 === 0, moveX: 0.01 }));
    run(12);
    expect(saw('vanish')).toBe(false);
  });

});

describe('aimed toss and chase', () => {
  type Extra = (i: number, sinceToss: number) => Partial<Intent>;
  /** Two lights and a heavy, holding `aim`, then `after` once the toss has landed. */
  const toss = (frames: number, aim: Partial<Intent>, after: Extra = () => ({}), foe: Extra = () => ({})) => {
    const me = world.fighters[0];
    let since = -1;
    const track = () => {
      if (since >= 0 || log.some((e) => e.finisher)) since++;
      return since;
    };
    run(
      frames,
      (i) => {
        if (track() >= 0) return after(i, since);
        return me.combo >= 2 ? { ...aim, heavyPressed: me.state === 'attack' && me.move !== 'finisher' } : { lightPressed: true };
      },
      (i) => (since >= 0 ? foe(i, since) : {}),
    );
  };
  const chaseThen = (press: Partial<Intent>): Extra => (_, t) => ({ dashPressed: t === 1, ...(t > 20 && t < 36 ? press : {}) });

  it('throws where the attacker aims', () => {
    const land = (aim: Partial<Intent>) => {
      world.reset();
      world.fighters[0].pos.set(0, 0, -0.8);
      world.fighters[1].pos.set(0, 0, 0.8);
      log = [];
      const foe = world.fighters[1];
      let peak = 0;
      let at = foe.pos.clone();
      let slammed = false;
      toss(140, aim, (_, t) => {
        if (t <= 55) {
          peak = Math.max(peak, foe.pos.y);
          at = foe.pos.clone();
          slammed = saw('slam');
        }
        return {};
      });
      expect(log.some((e) => e.finisher)).toBe(true);
      return { x: at.x, z: at.z, peak, slammed };
    };
    const plain = land({});
    const up = land({ moveZ: 1 });
    const left = land({ moveX: 1 });
    const right = land({ moveX: -1 });
    const down = land({ moveZ: -1 });
    expect(up.peak).toBeGreaterThan(plain.peak + 1);
    expect(up.z).toBeLessThan(plain.z / 2);
    expect(left.x).toBeGreaterThan(2);
    expect(right.x).toBeLessThan(-2);
    expect(down.slammed).toBe(true);
    expect(plain.slammed).toBe(false);
  });

  it('knocks down with no chase and no way out when aimed into the ground', () => {
    const [me, target] = world.fighters;
    let floored = false;
    toss(200, { moveZ: -1 }, (_, t) => {
      floored ||= target.floored;
      return { dashPressed: t === 1, lightPressed: t > 20 && t < 32 };
    }, () => ({ dashPressed: true }));
    expect(floored).toBe(true);
    expect(saw('chase')).toBe(false);
    expect(saw('vanish')).toBe(false);
    expect(me.chaseReady).toBe(false);
    expect(target.floored).toBe(false);
  });

  it.each([{}, { moveZ: 1 }, { moveX: 1 }, { rise: true }])('catches up and lands two quick hits, aim %j', (aim) => {
    // The victim tries to escape on every frame.
    toss(150, aim, chaseThen({ lightPressed: true }), () => ({ dashPressed: true }));
    expect(saw('catch')).toBe(true);
    expect(log.filter((e) => e.type === 'hit').length).toBeGreaterThanOrEqual(5);
  });

  it('spikes the target into the ground', () => {
    toss(170, { moveZ: 1 }, chaseThen({ heavyPressed: true }));
    expect(log.some((e) => e.type === 'slam' && e.crater)).toBe(true);
    expect(world.fighters[1].hp).toBe(RESOURCES.maxHp - 3 - 3 - MOVES.finisher.damage - MOVES.spike.damage);
  });

  it('lets the target escape the spike', () => {
    toss(170, { moveZ: 1 }, chaseThen({ heavyPressed: true }), () => ({ dashPressed: true }));
    expect(log.some((e) => e.crater)).toBe(false);
    expect(world.fighters[1].hp).toBe(RESOURCES.maxHp - 3 - 3 - MOVES.finisher.damage);
  });

  it('stays bounded without links and never tosses twice in one combo', () => {
    const [me, foe] = world.fighters;
    // Open ground, so that only the combo rules bound what happens.
    world.city.fill(0);
    let tosses = 0;
    let chases = 0;
    let worst = 0;
    let totalChases = 0;
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let taken = 0;
    let hp = foe.hp;
    for (let i = 0; i < 40000; i++) {
      run(1, () => ({
        lightPressed: random() < 0.3,
        heavyPressed: me.combo >= 2 && random() < 0.15,
        dashPressed: me.connected && random() < 0.1,
        moveZ: Math.sign(foe.pos.z - me.pos.z) * (random() < 0.7 ? 1 : 0),
        descend: random() < 0.1,
      }));
      const stuck = foe.state === 'hit' || foe.state === 'launched';
      if (!stuck) {
        tosses = chases = taken = 0;
        // Bring them back together after each exchange.
        if (foe.state === 'idle' && me.state === 'idle' && me.pos.distanceTo(foe.pos) > 3) {
          me.pos.set(0, 0, -0.8);
          foe.pos.set(0, 0, 0.8);
        }
      }
      taken += hp - foe.hp;
      foe.hp = hp = RESOURCES.maxHp;
      me.stance = foe.stance = 100;
      for (const e of log.splice(0)) {
        if (e.finisher) tosses++;
        if (e.type === 'chase') {
          chases++;
          totalChases++;
        }
      }
      expect(tosses).toBeLessThanOrEqual(1);
      // Any chase after the first has to be linked.
      expect(chases).toBeLessThanOrEqual(1 + me.loops);
      if (me.loops > 0) taken = 0;
      worst = Math.max(worst, taken);
    }
    expect(totalChases).toBeGreaterThan(20);
    // A heavy opener, three lights, the toss, the knee and a heavy: the most one opening can be worth.
    expect(worst).toBeLessThanOrEqual(46);
  });
});

describe('stance', () => {
  it('moves from the target to the attacker on a landed heavy', () => {
    const [me, foe] = world.fighters;
    run(40, once(0, { heavyPressed: true }));
    expect(foe.stance).toBeLessThan(STANCE.start - 9);
    expect(me.stance).toBeGreaterThan(STANCE.start + 11);
  });

  it('does not move on lights', () => {
    const [me, foe] = world.fighters;
    run(20, once(0, { lightPressed: true }));
    expect(foe.hp).toBeLessThan(RESOURCES.maxHp);
    expect(Math.abs(foe.stance - me.stance)).toBeLessThan(0.01);
  });

  it('costs nothing to move', () => {
    const me = world.fighters[0];
    run(240, (i) => ({ moveX: 1, dashPressed: i % 20 === 0, dashHeld: true, jumpPressed: i % 50 === 10 }));
    expect(me.stance).toBeGreaterThan(STANCE.start);
  });

  it('goes through a guard with a heavy, but not with lights', () => {
    const foe = world.fighters[1];
    run(20, once(0, { lightPressed: true }), () => ({ guardHeld: true }));
    expect(saw('block')).toBe(true);
    expect(saw('hit')).toBe(false);
    world.reset();
    world.fighters[0].pos.set(0, 0, -0.8);
    foe.pos.set(0, 0, 0.8);
    log = [];
    run(40, once(0, { heavyPressed: true }), () => ({ guardHeld: true }));
    expect(log.find((e) => e.type === 'hit')?.pierced).toBe(true);
    expect(foe.hp).toBe(RESOURCES.maxHp - MOVES.heavy.damage);
    // Losing the exchange is not a break: there is stance left.
    expect(saw('break')).toBe(false);
  });

  it.each([
    ['away', 0, 1],
    ['left', 1, 0],
    ['right', -1, 0],
    ['with no direction', 0, 0],
  ])('dodges a heavy with a dash at any point of its wind-up: %s', (_, moveX, moveZ) => {
    for (let press = 1; press <= 21; press++) {
      world.reset();
      world.fighters[0].pos.set(0, 0, -0.8);
      world.fighters[1].pos.set(0, 0, 0.8);
      run(45, once(0, { heavyPressed: true }), (i) => (i === press ? { dashPressed: true, moveX, moveZ } : {}));
    }
    expect(saw('hit')).toBe(false);
  });

  it('warns of a heavy even after blocked lights', () => {
    run(60, (i) => ({ lightPressed: i === 0, heavyPressed: i === 8 }), () => ({ guardHeld: true }));
    expect(saw('block')).toBe(true);
    expect(saw('telegraph')).toBe(true);
  });

  it('breaks only on an empty bar, which stays empty until recovery', () => {
    const [me, foe] = world.fighters;
    foe.stance = 8;
    let lowest = 100;
    const lights = () => ({ lightPressed: !saw('break') && me.state === 'idle' });
    run(300, lights, () => {
      if (!saw('break')) lowest = foe.stance;
      return { guardHeld: true };
    });
    expect(saw('break')).toBe(true);
    expect(lowest).toBeLessThanOrEqual(STANCE.block + 0.1);
    expect(foe.stance).toBeGreaterThanOrEqual(STANCE.restored);
  });

  it('breaks on a landed heavy', () => {
    const foe = world.fighters[1];
    foe.stance = 5;
    run(50, once(0, { heavyPressed: true }));
    expect(saw('break')).toBe(true);
    expect(foe.state).toBe('stagger');
    expect(foe.stance).toBe(0);
    run(90);
    expect(foe.state).toBe('idle');
    expect(foe.stance).toBeGreaterThanOrEqual(STANCE.restored);
  });

  it('comes back by slipping a heavy', () => {
    const [att, def] = world.fighters;
    run(30, once(0, { heavyPressed: true }), once(16, { guardPressed: true }));
    expect(saw('parry')).toBe(true);
    expect(def.stance).toBeGreaterThan(STANCE.start + 19);
    expect(att.stance).toBeLessThan(STANCE.start - 12);
  });
});

describe('escapes and links', () => {
  const caught = () => world.fighters[1].state === 'hit';

  it('escapes a combo with one press just before the next hit', () => {
    const [me, foe] = world.fighters;
    let pressed = false;
    run(60, () => ({ lightPressed: !log.some((e) => e.escape) }), () => {
      const now = !pressed && caught() && me.state === 'attack' && !me.hasHit && me.frame === MOVES[me.move].startup - 3;
      pressed ||= now;
      return { dashPressed: now };
    });
    expect(log.some((e) => e.escape)).toBe(true);
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(1);
    expect(foe.stance).toBeLessThan(STANCE.start - STANCE.escape + 5);
  });

  it('lets a vanish be punished before the attacker recovers', () => {
    const [att] = world.fighters;
    run(50, () => ({ lightPressed: true }), (i) => ({ dashPressed: i === 4, moveZ: i === 4 ? 1 : 0, lightPressed: saw('vanish') }));
    expect(saw('vanish')).toBe(true);
    expect(log.find((e) => e.type === 'hit')?.who).toBe(att.index);
  });

  it.each([1, 2, 3, 5])('does not escape by mashing every %i frames', (gap) => {
    let i = 0;
    run(70, () => ({ lightPressed: true }), () => ({ dashPressed: caught() && i++ % gap === 0 }));
    expect(log.some((e) => e.escape)).toBe(false);
  });

  it('cannot escape without the stance to pay for it', () => {
    const [me, foe] = world.fighters;
    foe.stance = 20;
    run(60, () => ({ lightPressed: true }), () => ({ dashPressed: caught() && me.frame === MOVES[me.move].startup - 3 }));
    expect(log.some((e) => e.escape)).toBe(false);
  });

  /** Plays the toss, then chases and links with `late` frames of error, ending each chase as told. */
  const loop = (frames: number, end: 'light' | 'heavy', late: number, foe: () => Partial<Intent> = () => ({})) => {
    const me = world.fighters[0];
    let best = 0;
    run(
      frames,
      () => {
        best = Math.max(best, me.loops);
        const pressing: Partial<Intent> = end === 'light' ? { lightPressed: true } : { heavyPressed: true };
        if (me.linkAge >= 0) return { dashPressed: me.linkAge === late };
        if (me.linkWait) return {};
        if (me.chaseReady) return { dashPressed: true };
        if (me.pursuit > 0 || me.state === 'chase' || me.move === 'airKnee') return pressing;
        if (best > 0 || log.some((e) => e.finisher)) return {};
        return me.combo >= 2 ? { heavyPressed: true } : { lightPressed: true };
      },
      foe,
    );
    return best;
  };

  it('takes the dash at any time while the chance is open', () => {
    for (const late of [0, 10, 25]) {
      begin();
      world.fighters[1].hp = 1e6;
      expect(loop(900, 'heavy', late)).toBeGreaterThan(0);
    }
    begin();
    expect(loop(900, 'heavy', LINK.window)).toBe(0);
  });

  it('charges more for every chase, so a loop ends', () => {
    expect(LINK.costs).toEqual([...LINK.costs].sort((a, b) => a - b));
    world.fighters[1].hp = 1e6;
    const best = loop(2400, 'heavy', 0);
    expect(best).toBeGreaterThanOrEqual(2);
    expect(best).toBeLessThan(10);
  });

  it('lets the victim counter a chase with one dash in flight', () => {
    const [me, foe] = world.fighters;
    foe.hp = 1e6;
    loop(900, 'heavy', 0, () => ({ dashPressed: me.state === 'chase' && me.frame === 6 }));
    expect(log.some((e) => e.turned)).toBe(true);
    expect(me.loops).toBe(0);
  });

  it.each([1, 3, 8])('does not counter a chase by mashing every %i frames', (gap) => {
    const foe = world.fighters[1];
    foe.hp = 1e6;
    let i = 0;
    // Mashing starts before the chase does, as a panicked hand would.
    loop(900, 'heavy', 0, () => ({ dashPressed: foe.state === 'launched' && i++ % gap === 0 && foe.frame < 8 }));
    expect(log.some((e) => e.turned)).toBe(false);
  });

  it('lets the victim out of a light loop with a timed escape', () => {
    const [me, foe] = world.fighters;
    foe.hp = 1e6;
    loop(900, 'light', 0, () => ({ dashPressed: me.loops > 0 && me.move === 'airKick' && me.state === 'attack' && !me.hasHit && me.frame === MOVES.airKick.startup - 3 }));
    expect(log.some((e) => e.escape)).toBe(true);
    expect(me.loops).toBe(0);
  });
});

describe('choices in a string', () => {
  /** One light, then Heavy with the stick held along `moveZ` (the target is toward +z). */
  const earlyEnder = (moveZ: number) => {
    const me = world.fighters[0];
    run(60, (i) => (i === 0 ? { lightPressed: true } : me.combo === 1 && me.move === 'jab' ? { heavyPressed: true, moveZ } : {}));
  };

  it('launches with Heavy aimed up after one light, and earns the chase', () => {
    const [me, target] = world.fighters;
    earlyEnder(1);
    expect(me.move).toBe('launcher');
    expect(target.pos.y).toBeGreaterThan(2);
    expect(me.chaseReady).toBe(true);
  });

  it('sweeps with Heavy aimed down after one light, leaving no follow-up', () => {
    const [me, target] = world.fighters;
    earlyEnder(-1);
    expect(me.move).toBe('sweep');
    expect(target.floored).toBe(true);
    expect(me.chaseReady).toBe(false);
  });

  /** Lights into a finisher whose Heavy stays down; `answer` is what the target does on each frame of it. */
  const delayed = (held: boolean, answer: (frame: number) => Partial<Intent>) => {
    const [me] = world.fighters;
    let since = -1;
    run(
      140,
      () => {
        if (me.move === 'finisher') return { heavyHeld: held };
        return me.combo >= 2 ? { heavyPressed: true, heavyHeld: held } : { lightPressed: true };
      },
      () => (me.move === 'finisher' && me.state === 'attack' ? answer(++since) : {}),
    );
  };

  it('lands a held heavy later, still inside the string', () => {
    delayed(true, () => ({}));
    expect(log.filter((e) => e.type === 'hit')).toHaveLength(3);
    expect(log.filter((e) => e.type === 'hit').at(-1)?.finisher).toBe(true);
  });

  it('catches a dash timed for the quick heavy', () => {
    delayed(false, (i) => (i === 17 ? { dashPressed: true } : {}));
    expect(saw('vanish')).toBe(true);
    world = new World();
    world.fighters[0].pos.set(0, 0, -0.8);
    world.fighters[1].pos.set(0, 0, 0.8);
    log = [];
    delayed(true, (i) => (i === 17 ? { dashPressed: true } : {}));
    expect(saw('vanish')).toBe(false);
    expect(log.some((e) => e.finisher)).toBe(true);
  });

  it('can still be slipped when the guard press waits for it', () => {
    delayed(true, (i) => (i === 45 ? { guardPressed: true } : {}));
    expect(saw('parry')).toBe(true);
  });

  it.each([
    [2, 'blockstun', false],
    [3, 'stagger', true],
  ])('after %i blocked lights the attacker is in %s', (lights, _, open) => {
    let pressed = 0;
    run(20 * lights, (i) => (i % 8 === 0 && pressed++ < lights ? { lightPressed: true } : {}), () => ({ guardHeld: true }));
    expect(log.filter((e) => e.type === 'block')).toHaveLength(lights);
    expect(log.some((e) => e.open)).toBe(open);
  });
});
