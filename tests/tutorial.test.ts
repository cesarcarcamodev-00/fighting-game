import { beforeEach, describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import { linkOpen } from '../src/helpers/link';
import { Match } from '../src/sim/match';
import type { Intent } from '../src/sim/types';
import { CHASE_LESSON, LESSONS, type Control } from '../src/tutorial/lessons';
import { Tutorial } from '../src/tutorial/tutorial';

const WORDS = { move: 'move', jump: 'jump', dash: 'dash', light: 'light', heavy: 'heavy', guard: 'guard', rush: 'rush' };
const PRESS: Record<Control, Partial<Intent>> = {
  Stick: { moveX: 1 },
  Space: { jumpPressed: true },
  ShiftLeft: { dashPressed: true, dashHeld: true },
  KeyJ: { lightPressed: true },
  KeyK: { heavyPressed: true },
  KeyF: { guardPressed: true, guardHeld: true },
};

let match: Match;
let tutorial: Tutorial;
let stopped: number;
/** One turn of the game loop. Returns whether time moved. */
const turn = (press: Partial<Intent>) => {
  const player = { ...emptyIntent(), ...press };
  if (tutorial.waits(player)) {
    stopped++;
    return false;
  }
  const { world } = match;
  world.events.length = 0;
  match.step([player, tutorial.play(player)]);
  tutorial.watch(world.events, player);
  return true;
};
/** Someone who does only what the card says, `delay` turns after it lights up. */
const obey = (delay: number) => {
  let last = '';
  let since = 0;
  return () => {
    const { keys } = tutorial.step;
    const id = keys.join();
    since = id === last ? since + 1 : 0;
    last = id;
    if (!keys.length || since < delay || (since - delay) % 14) return keys.includes('Stick') ? PRESS.Stick : {};
    return Object.assign({}, ...keys.map((key) => PRESS[key]));
  };
};
const playUntil = (done: () => boolean, player: () => Partial<Intent>, turns = 4000) => {
  for (let i = 0; i < turns && !done(); i++) turn(player());
  return done();
};

beforeEach(() => {
  match = new Match();
  match.practice();
  tutorial = new Tutorial(match.world, () => WORDS);
  stopped = 0;
});

describe('tutorial', () => {
  it.each(LESSONS.map((l, i) => [l.title, i] as const))('can be passed by doing what it says: %s', (_, index) => {
    tutorial.begin(index);
    expect(playUntil(() => tutorial.index > index, obey(3)), tutorial.step.say).toBe(true);
    expect(match.phase).toBe('fight');
  });

  it.each([0, 1, 2, 5, 9])('accepts a press the moment a button lights up, or %i turns later', (delay) => {
    for (let index = CHASE_LESSON; index < LESSONS.length; index++) {
      if (!LESSONS[index].paces?.includes(0)) continue;
      tutorial.begin(index);
      expect(playUntil(() => tutorial.reps > 0 || tutorial.note !== '', obey(delay))).toBe(true);
      expect(tutorial.note, LESSONS[index].title).toBe('');
    }
  });

  it('never blames someone who presses as soon as a button lights up', () => {
    for (let index = CHASE_LESSON; index < LESSONS.length; index++) {
      tutorial.begin(index);
      const player = obey(1);
      expect(playUntil(() => tutorial.index > index || tutorial.note !== '', player)).toBe(true);
      expect(tutorial.note, LESSONS[index].title).toBe('');
    }
  });

  it('waits as long as it takes on gold, then links', () => {
    tutorial.begin(LESSONS.findIndex((l) => l.title === 'The gold circle'));
    const [me] = match.world.fighters;
    const player = obey(0);
    expect(playUntil(() => me.linkAge >= 0 && linkOpen(me.linkAge, 0), player)).toBe(true);
    const before = match.frame;
    for (let i = 0; i < 600; i++) turn({});
    expect(match.frame).toBe(before);
    // The wrong button does not start time again.
    turn({ lightPressed: true });
    expect(match.frame).toBe(before);
    turn({ dashPressed: true });
    expect(me.loops).toBe(1);
    expect(playUntil(() => tutorial.reps === 1, () => ({}), 60)).toBe(true);
  });

  it('forgives an early press while it is still guiding', () => {
    tutorial.begin(LESSONS.findIndex((l) => l.title === 'The gold circle'));
    const [me] = match.world.fighters;
    playUntil(() => me.linkAge === 3, obey(0));
    turn({ dashPressed: true });
    expect(me.linkAge).toBe(4);
    expect(tutorial.note).toBe('Not yet…');
  });

  it('starts guiding again after repeated misses', () => {
    tutorial.begin(LESSONS.findIndex((l) => l.title === 'The gold circle'));
    playUntil(() => tutorial.reps === 1, obey(0));
    stopped = 0;
    const [me] = match.world.fighters;
    const player = obey(0);
    // Never presses on the ring.
    for (let i = 0; i < 6000 && !stopped; i++) turn(me.linkAge >= 0 ? {} : player());
    expect(tutorial.reps).toBe(1);
    expect(stopped).toBeGreaterThan(0);
  });

  it('never knocks anyone out and ends in free practice', () => {
    tutorial.begin(CHASE_LESSON);
    for (let i = CHASE_LESSON; i < LESSONS.length; i++) tutorial.next();
    expect(tutorial.finished).toBe(true);
    for (let i = 0; i < 1500; i++) turn(i % 3 ? {} : { lightPressed: true });
    expect(match.phase).toBe('fight');
  });
});
