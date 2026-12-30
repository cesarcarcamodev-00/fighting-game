import { LINK, MOVE, MOVES } from '../config/tuning';
import { linkOpen } from '../helpers/link';
import { aimOf } from '../helpers/toss';
import type { Fighter } from '../sim/fighter';
import type { Intent, SimEvent } from '../sim/types';

/** What can be asked for: a key, or the stick. */
export type Control = 'Stick' | 'Space' | 'ShiftLeft' | 'KeyJ' | 'KeyK' | 'KeyF';
/** What the player calls each control. */
export type Words = Record<'move' | 'jump' | 'dash' | 'light' | 'heavy' | 'guard' | 'rush', string>;

export interface Scene {
  me: Fighter;
  foe: Fighter;
  /** Times this lesson has been done so far. */
  reps: number;
  words: Words;
  /** Time stands still at each step until the right button is pressed. */
  stops: boolean;
}

/** What to do right now. */
export interface Step {
  say: string;
  keys: Control[];
  /** The moment to press: time waits here while the lesson still stops for the player. */
  now?: boolean;
}

export interface Lesson {
  title: string;
  /** Times to do it. */
  goal: number;
  /** Distance to the dummy at the start. */
  gap: number;
  step(s: Scene): Step;
  /** Did this event complete the lesson once? */
  passed(e: SimEvent, s: Scene): boolean;
  /** Done by holding the stick rather than by an event. */
  walk?: boolean;
  /** Starts over from the same place after every try. */
  staged?: boolean;
  /** The dummy walks up and does this. Without it, it stands still where it is. */
  dummy?(s: Scene): Partial<Intent>;
  /** Speed of play for each repetition, while the timing being taught is on. 0 stops until the press. */
  paces?: number[];
  /** The timing being taught is on. */
  timing?(s: Scene): boolean;
  /** Does being hit now mean the try failed? */
  failed?(s: Scene): boolean;
  /** Presses to ignore while time stops for the player, so an early one does not spoil the try. */
  tooSoon?(s: Scene): boolean;
}

const contactDone = (f: Fighter) => f.state === 'attack' && f.connected && f.frame > MOVES[f.move].startup + MOVES[f.move].active;

type Stage = 'toss' | 'chase' | 'catch' | 'ring';
/** Walks through toss, chase, follow-up and ring, whatever the player has reached. */
const comboStep = ({ me, foe, words: w }: Scene, until: Stage, ending: 'KeyJ' | 'KeyK' = 'KeyJ'): Step => {
  if (until === 'ring') {
    if (me.linkWait) return { say: 'Wait for the body to hit the ground…', keys: [] };
    if (me.linkAge >= 0) {
      return linkOpen(me.linkAge, me.loops)
        ? { say: `GOLD! Press ${w.dash} now!`, keys: ['ShiftLeft'], now: true }
        : { say: 'White circle closing in… wait for gold', keys: [] };
    }
  }
  if (me.chaseReady && until !== 'toss') return { say: `They are flying! ${w.dash} to chase`, keys: ['ShiftLeft'], now: foe.state === 'launched' && foe.frame >= 8 };
  if (me.state === 'chase') return { say: 'Chasing…', keys: [] };
  if (until === 'catch' || until === 'ring') {
    if (me.pursuit > 0 && me.state === 'idle') {
      const say = ending === 'KeyJ' ? `Caught! ${w.light}, then ${w.light} again` : `Caught! ${w.heavy} to spike them down`;
      return { say, keys: [ending], now: me.pursuit < 29 };
    }
    if (me.state === 'attack' && me.move === 'airKnee') return { say: `${w.light} again!`, keys: ['KeyJ'], now: contactDone(me) };
  }
  if (foe.tossed || (me.state === 'attack' && ['finisher', 'spike', 'airKick'].includes(me.move))) return { say: 'Nice…', keys: [] };
  if (me.combo >= 2) return { say: `Now ${w.heavy} to toss them`, keys: ['KeyK'], now: contactDone(me) };
  return { say: me.combo === 1 ? `${w.light} again` : `Hit the dummy: ${w.light} twice`, keys: ['KeyJ'], now: me.combo === 1 && contactDone(me) };
};

const hitBy = (e: SimEvent, s: Scene, ...moves: string[]) => e.type === 'hit' && e.who === 1 && moves.includes(s.me.move);
const mine = (e: SimEvent, type: SimEvent['type']) => e.type === type && e.who === 0;
const inRing = ({ me }: Scene) => me.linkAge >= 0;
const beforeGold = ({ me }: Scene) => me.linkWait || (me.linkAge >= 0 && me.linkAge < LINK.opensAt);
/** The dummy is winding up a blow. */
const winding = ({ foe }: Scene) => foe.exposed;
/** The blow is `frames` or fewer from landing. */
const landing = ({ foe }: Scene, frames: number) => foe.exposed && foe.frame >= MOVES[foe.move].startup - frames;

export const LESSONS: Lesson[] = [
  {
    title: 'Move',
    goal: 3,
    gap: 9,
    walk: true,
    step: ({ words: w }) => ({ say: `${w.move} to walk around`, keys: ['Stick'] }),
    passed: () => false,
  },
  {
    title: 'Jump',
    goal: 2,
    gap: 9,
    step: ({ words: w }) => ({ say: `${w.jump} to jump. Hold it to go higher`, keys: ['Space'] }),
    passed: (e) => mine(e, 'jump'),
  },
  {
    title: 'Fly',
    goal: 1,
    gap: 9,
    step: ({ me, words: w }) =>
      me.grounded ? { say: `First jump: ${w.jump}`, keys: ['Space'] } : { say: `In the air: ${w.jump} again to fly. Hold it to climb`, keys: ['Space'] },
    passed: (e) => mine(e, 'takeoff'),
  },
  {
    title: 'Dash',
    goal: 3,
    gap: 12,
    step: ({ words: w }) => ({ say: `${w.move} and press ${w.dash} to dash that way`, keys: ['Stick', 'ShiftLeft'] }),
    passed: (e) => mine(e, 'dash'),
  },
  {
    title: 'Light combo',
    goal: 1,
    gap: 2.4,
    dummy: () => ({}),
    step: ({ me, words: w }) => ({ say: me.combo ? `${me.combo} of 5. Keep pressing ${w.light}` : `Press ${w.light} five times in a row`, keys: ['KeyJ'] }),
    passed: (e, { me }) => mine({ ...e, who: 1 - e.who }, 'hit') && me.combo >= 5,
  },
  {
    title: 'Rush in',
    goal: 2,
    gap: 8,
    staged: true,
    paces: [0, 1],
    step: ({ me, words: w }) =>
      me.state === 'dash' || me.rushing
        ? { say: `Now ${w.light} or ${w.heavy}!`, keys: ['KeyJ', 'KeyK'], now: me.state === 'dash' && me.frame >= MOVE.dashStrikeAt }
        : { say: w.rush, keys: ['ShiftLeft'] },
    passed: (e) => e.type === 'hit' && e.who === 1 && !!e.rush,
  },
  {
    title: 'Toss',
    goal: 2,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 1],
    step: (s) => comboStep(s, 'toss'),
    passed: (e) => e.type === 'hit' && e.who === 1 && !!e.finisher,
  },
  {
    title: 'Aim the toss',
    goal: 1,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    step: (s) => {
      const step = comboStep(s, 'toss');
      const heavy = s.me.combo >= 2 || (s.me.state === 'attack' && s.me.move === 'finisher');
      return heavy ? { say: `${s.words.move} any way as ${s.words.heavy} lands`, keys: ['Stick', 'KeyK'] } : step;
    },
    passed: (e, { me }) => e.type === 'hit' && e.who === 1 && !!e.finisher && aimOf(e.dir, me.wish, me.lift) !== 'plain',
  },
  {
    title: 'Chase',
    goal: 2,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 1],
    step: (s) => comboStep(s, 'chase'),
    passed: (e) => mine(e, 'chase'),
  },
  {
    title: 'After the chase: two kicks',
    goal: 2,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 1],
    step: (s) => comboStep(s, 'catch', 'KeyJ'),
    passed: (e, s) => hitBy(e, s, 'airKick'),
  },
  {
    title: 'After the chase: spike',
    goal: 2,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 1],
    step: (s) => comboStep(s, 'catch', 'KeyK'),
    passed: (e, s) => hitBy(e, s, 'spike'),
  },
  {
    title: 'The gold circle',
    goal: 3,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 0.4, 0.7],
    timing: inRing,
    tooSoon: beforeGold,
    step: (s) => comboStep(s, 'ring', 'KeyJ'),
    passed: (e) => mine(e, 'chase') && !!e.loops,
  },
  {
    title: 'Gold circle after a spike',
    goal: 2,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0, 0.5],
    timing: inRing,
    tooSoon: beforeGold,
    step: (s) => comboStep(s, 'ring', 'KeyK'),
    passed: (e) => mine(e, 'chase') && !!e.loops,
  },
  {
    title: 'Keep it going: two circles, one combo',
    goal: 1,
    gap: 2.4,
    staged: true,
    dummy: () => ({}),
    paces: [0.5],
    timing: inRing,
    tooSoon: beforeGold,
    step: (s) => comboStep(s, 'ring', 'KeyJ'),
    passed: (e) => mine(e, 'chase') && (e.loops ?? 0) >= 2,
  },
  {
    title: 'Guard',
    goal: 3,
    gap: 2.4,
    dummy: ({ foe }) => ({ lightPressed: foe.state === 'idle' && foe.frame > 60 }),
    step: ({ words: w }) => ({ say: `Hold ${w.guard}. It stops light attacks`, keys: ['KeyF'] }),
    passed: (e) => mine(e, 'block'),
  },
  {
    title: 'Slip a heavy',
    goal: 3,
    gap: 2.4,
    paces: [0, 0.5, 1],
    timing: winding,
    failed: () => true,
    tooSoon: (s) => winding(s) && !landing(s, s.stops ? 6 : 11),
    dummy: ({ foe, me }) => ({ heavyPressed: foe.state === 'idle' && foe.frame > 70 && ['idle', 'guard'].includes(me.state) }),
    step: (s) =>
      landing(s, s.stops ? 6 : 11)
        ? { say: `Tap ${s.words.guard} now!`, keys: ['KeyF'], now: landing(s, 6) }
        : { say: winding(s) ? 'Red eyes: a heavy! Wait…' : `Heavies go through a held guard. Tap ${s.words.guard} just before it lands`, keys: [] },
    passed: (e) => e.type === 'parry' && e.who === 1,
  },
  {
    title: 'Vanish',
    goal: 3,
    gap: 2.4,
    paces: [0, 0.5, 1],
    timing: winding,
    failed: () => true,
    tooSoon: (s) => winding(s) && !landing(s, s.stops ? 5 : 10),
    dummy: ({ foe, me }) => ({ heavyPressed: foe.state === 'idle' && foe.frame > 70 && me.state === 'idle' }),
    step: (s) =>
      landing(s, s.stops ? 5 : 10)
        ? { say: `${s.words.dash} now!`, keys: ['ShiftLeft'], now: landing(s, 5) }
        : { say: winding(s) ? 'Wait…' : `${s.words.dash} just before a hit lands to appear behind them`, keys: [] },
    passed: (e) => mine(e, 'vanish') && !e.escape,
  },
  {
    title: 'Escape a combo',
    goal: 2,
    gap: 2.4,
    paces: [0, 0.4],
    timing: ({ me }) => me.state === 'hit',
    // The first hit is the way in; the second is the one to get out of.
    failed: ({ foe }) => foe.combo === 2,
    tooSoon: (s) => s.me.state === 'hit' && !landing(s, s.stops ? 4 : 5),
    dummy: ({ foe }) => ({ lightPressed: foe.state === 'attack' || (foe.state === 'idle' && foe.frame > 70) }),
    step: (s) => {
      if (s.me.state !== 'hit') return { say: `Let them hit you. Then ${s.words.dash} once, just before the next hit`, keys: [] };
      return landing(s, s.stops ? 4 : 5) ? { say: `${s.words.dash} now!`, keys: ['ShiftLeft'], now: landing(s, 4) } : { say: 'Wait for the next hit…', keys: [] };
    },
    passed: (e) => mine(e, 'vanish') && !!e.escape,
  },
];

/** Where the part about tosses, chases and the gold circle begins. */
export const CHASE_LESSON = LESSONS.findIndex((l) => l.title === 'Toss');
