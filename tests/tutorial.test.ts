import { beforeEach, describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import { linkOpen } from '../src/helpers/link';
import { Match } from '../src/sim/match';
import type { Intent } from '../src/sim/types';
import { ADVANCED, BASICS, CHASE_LESSON, type Control } from '../src/tutorial/lessons';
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
  if (tutorial.briefing) tutorial.start();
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

const COURSES = [BASICS, ADVANCED];
const ALL = COURSES.flatMap((course) => course.map((lesson, index) => ({ title: lesson.title, course, index })));
const GOLD = BASICS.findIndex((l) => l.title === 'The gold circle');

describe('tutorial', () => {
  it.each(ALL)('is passed cleanly by doing what it says: $title', ({ course, index }) => {
    for (const delay of [0, 1, 4, 9]) {
      tutorial.begin(course, index);
      const player = obey(delay);
      const over = () => tutorial.index > index;
      // A slow player may miss once it speeds up, but always gets there.
      expect(playUntil(() => over() || (delay < 2 && tutorial.note !== ''), player), tutorial.step.say).toBe(true);
      if (delay < 2) expect(tutorial.note).toBe('');
      expect(match.phase).toBe('fight');
    }
  });

  it('stays short', () => {
    expect(BASICS.length).toBeLessThanOrEqual(5);
    expect(BASICS.reduce((n, l) => n + l.paces.length, 0)).toBeLessThanOrEqual(7);
  });

  it.each(ALL)('waits to be read before anything moves: $title', ({ course, index }) => {
    tutorial.begin(course, index);
    const before = match.frame;
    for (let i = 0; i < 600; i++) expect(tutorial.waits({ ...emptyIntent(), lightPressed: true, dashPressed: true })).toBe(true);
    expect(match.frame).toBe(before);
    tutorial.start();
    expect(turn({})).toBe(true);
  });

  it.each(ALL)('never leaves the player without an instruction, or flashes one by: $title', ({ course, index }) => {
    tutorial.begin(course, index);
    const player = obey(1);
    let shown = '';
    let since = 0;
    for (let i = 0; i < 4000 && tutorial.index === index; i++) {
      turn(player());
      const { say, keys, at } = tutorial.step;
      expect(say).not.toBe('');
      expect(at).toBeLessThanOrEqual(course[index].row(WORDS).length);
      since += 1 / tutorial.pace;
      if (say === shown) continue;
      // One that asks for nothing has to be up long enough to read, unless a press replaced it.
      if (shown && !keys.length) expect(since, shown + ' -> ' + say).toBeGreaterThan(3);
      shown = say;
      since = 0;
    }
  });

  it('ticks the steps off in order', () => {
    tutorial.begin(BASICS, GOLD);
    const player = obey(2);
    const seen: number[] = [];
    while (tutorial.reps === 0) {
      turn(player());
      if (tutorial.step.at !== seen.at(-1)) seen.push(tutorial.step.at);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('waits as long as it takes on gold, then links', () => {
    tutorial.begin(BASICS, GOLD);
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

  it('forgives an early press while it is still guiding, and says so', () => {
    tutorial.begin(BASICS, GOLD);
    const [me] = match.world.fighters;
    playUntil(() => me.linkAge === 3, obey(0));
    turn({ dashPressed: true });
    expect(me.linkAge).toBe(4);
    expect(tutorial.note).toMatch(/^Too early/);
  });

  it('goes back to waiting after repeated misses', () => {
    tutorial.begin(BASICS, GOLD);
    playUntil(() => tutorial.reps === 1, obey(0));
    stopped = 0;
    const [me] = match.world.fighters;
    const player = obey(0);
    // Never presses on the ring.
    let held = 0;
    let missed = false;
    for (let i = 0; i < 6000 && !held; i++) {
      const ring = me.linkAge >= 0;
      if (!turn(ring ? {} : player()) && ring) held++;
      if (ring && !held) missed = true;
    }
    expect(tutorial.reps).toBe(1);
    expect(missed).toBe(true);
    expect(held).toBeGreaterThan(0);
  });

  it('lets a slow player take their time over the combo on every try', () => {
    tutorial.begin(BASICS, GOLD);
    playUntil(() => tutorial.reps === 1, obey(0));
    const [me] = match.world.fighters;
    // Two seconds for each step, up to the ring.
    expect(playUntil(() => me.linkAge >= 0, obey(120), 6000)).toBe(true);
    expect(tutorial.note).toBe('');
  });

  it.each([
    [BASICS, 'Stop their heavy'],
    [ADVANCED, 'Vanish'],
  ])('is not spoiled by tapping again: %#', (course, title) => {
    for (const gap of [2, 4, 7]) {
      tutorial.begin(course, course.findIndex((l) => l.title === title));
      const goal = tutorial.goal;
      let lit = false;
      let since = 0;
      let done = false;
      for (let i = 0; i < 4000 && !done; i++) {
        // Starts tapping when the button lights up, and keeps at it until the blow is over.
        if (tutorial.step.keys.length) lit = true;
        if (match.world.fighters[1].state !== 'attack') lit = false;
        since = lit ? since + 1 : 0;
        turn(lit && since % gap === 1 ? { ...PRESS.KeyF, ...PRESS.ShiftLeft, ...(title === 'Vanish' ? { guardPressed: false, guardHeld: false } : { dashPressed: false }) } : {});
        done = tutorial.reps === goal;
        expect(tutorial.note, `every ${gap}`).toBe('');
      }
      expect(done).toBe(true);
    }
  });

  it('never knocks anyone out and ends in free practice', () => {
    tutorial.begin(BASICS, CHASE_LESSON);
    for (let i = CHASE_LESSON; i < BASICS.length; i++) tutorial.next();
    expect(tutorial.finished).toBe(true);
    for (let i = 0; i < 1500; i++) turn(i % 3 ? {} : { lightPressed: true });
    expect(match.phase).toBe('fight');
  });
});
