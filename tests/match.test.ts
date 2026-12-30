import { beforeEach, describe, expect, it } from 'vitest';
import { MATCH, RESOURCES } from '../src/config/tuning';
import { emptyIntent } from '../src/helpers/intent';
import { seeded } from '../src/helpers/synth';
import { Match } from '../src/sim/match';
import type { Intent } from '../src/sim/types';

let match: Match;
const step = (frames: number, a: Partial<Intent> = {}) => {
  for (let i = 0; i < frames; i++) match.step([{ ...emptyIntent(), ...a }, emptyIntent()]);
};
const until = (phase: Match['phase']) => {
  for (let i = 0; i < 2000 && match.phase !== phase; i++) step(1);
  expect(match.phase).toBe(phase);
};
const knockOut = (...who: number[]) => {
  until('fight');
  for (const i of who) match.world.fighters[i].setState('ko');
  step(1);
};

beforeEach(() => {
  match = new Match();
});

describe('match', () => {
  it('holds both fighters still until the round starts', () => {
    const [me] = match.world.fighters;
    const start = me.pos.clone();
    step(MATCH.intro - 1, { moveZ: 1, lightPressed: true });
    expect(me.pos.distanceTo(start)).toBe(0);
    expect(me.state).toBe('idle');
    step(20, { moveZ: 1 });
    expect(me.pos.z).toBeGreaterThan(start.z);
  });

  it('is won by the first to two rounds, with full health each round', () => {
    knockOut(1);
    expect(match.wins).toEqual([1, 0]);
    match.world.fighters[0].hp = 5;
    until('intro');
    expect(match.round).toBe(2);
    expect(match.world.fighters.map((f) => f.hp)).toEqual([RESOURCES.maxHp, RESOURCES.maxHp]);
    knockOut(0);
    until('intro');
    expect(match.lastRound).toBe(true);
    knockOut(1);
    until('won');
    expect(match.wins).toEqual([2, 1]);
    expect(match.cues.at(-1)).toEqual({ type: 'matchWon', who: 0 });
    step(1000);
    expect(match.phase).toBe('won');
  });

  it('fights a double knockout again', () => {
    knockOut(0, 1);
    expect(match.wins).toEqual([0, 0]);
    until('intro');
    expect(match.round).toBe(1);
  });

  it('plays out identically from the same inputs', () => {
    const play = () => {
      const m = new Match();
      const random = seeded(11);
      const press = (): Intent => ({ ...emptyIntent(), lockOn: true, moveX: random() * 2 - 1, moveZ: random() * 2 - 1, lightPressed: random() < 0.15, heavyPressed: random() < 0.05, dashPressed: random() < 0.04, guardPressed: random() < 0.04, jumpPressed: random() < 0.02 });
      for (let i = 0; i < 12000; i++) m.step([press(), press()]);
      return JSON.stringify([m.phase, m.round, m.wins, m.world.fighters.map((x) => [x.pos.toArray(), x.vel.toArray(), x.hp, x.stance, x.state, x.frame, x.serial])]);
    };
    expect(play()).toBe(play());
  });

  it('starts over on a rematch', () => {
    knockOut(1);
    match.restart();
    expect([match.wins, match.round, match.phase]).toEqual([[0, 0], 1, 'intro']);
  });
});
