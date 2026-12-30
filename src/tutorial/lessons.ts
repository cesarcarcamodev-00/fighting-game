import { LINK, MOVE, MOVES } from '../config/tuning';
import { linkOpen } from '../helpers/link';
import type { Fighter } from '../sim/fighter';
import type { Intent, SimEvent } from '../sim/types';

/** What can be asked for: a key, or the stick. */
export type Control = 'Stick' | 'Space' | 'ShiftLeft' | 'KeyJ' | 'KeyK' | 'KeyF';
/** What the player calls each control. */
export type Words = Record<'move' | 'jump' | 'dash' | 'light' | 'heavy' | 'guard' | 'rush', string>;

export interface Scene {
  me: Fighter;
  foe: Fighter;
  words: Words;
  /** Time stands still at each step until the right button is pressed. */
  stops: boolean;
  /** Parts finished so far, in a lesson made of `parts`. */
  at: number;
}

/** What to do right now. */
export interface Step {
  /** Which entry of the lesson's row this is. */
  at: number;
  say: string;
  keys: Control[];
  /** The moment to press: time waits here while the lesson still stops for the player. */
  now?: boolean;
}

export interface Lesson {
  title: string;
  /** Read before starting, for as long as the player likes. */
  intro(w: Words): string;
  /** The whole sequence, on screen from start to finish. */
  row(w: Words): string[];
  /** Null while the last press plays out: the previous instruction stays up. */
  step(s: Scene): Step | null;
  /** Did this event complete the lesson once? */
  passed?(e: SimEvent, s: Scene): boolean;
  /** Or: things to do one after another, each done by an event or by walking for a while. */
  parts?: ((e: SimEvent) => boolean)[] | undefined;
  walkFirst?: boolean;
  /** Distance to the dummy at the start. */
  gap: number;
  /** Starts over from the same place after every try. */
  staged?: boolean;
  /** The dummy walks up and does this. Without it, it stands still where it is. */
  dummy?(s: Scene): Partial<Intent>;
  /** One entry per repetition: the speed of play while the timing being taught is on. 0 stops until the press. */
  paces: number[];
  /** The timing being taught is on. */
  timing?(s: Scene): boolean;
  /** Does being hit now mean the try failed? */
  failed?(s: Scene): boolean;
  /** Presses to ignore while time stops for the player, so an early one does not spoil the try. */
  tooSoon?(s: Scene): boolean;
}

const contactDone = (f: Fighter) => f.state === 'attack' && f.connected && f.frame > MOVES[f.move].startup + MOVES[f.move].active;

/** Follows the player through a toss, a chase and the gold circle. `finish` ends each chase. */
const comboStep = ({ me, foe, words: w }: Scene, finish: 'kicks' | 'spike' = 'kicks'): Step | null => {
  const ring = finish === 'kicks' ? 6 : 5;
  if (me.linkWait) return { at: ring, say: 'Wait for them to hit the ground…', keys: [] };
  if (me.linkAge >= 0) {
    return linkOpen(me.linkAge, me.loops)
      ? { at: ring, say: `GOLD! Press ${w.dash}`, keys: ['ShiftLeft'], now: true }
      : { at: ring, say: 'Wait for the circle to turn gold…', keys: [] };
  }
  if (me.chaseReady) return { at: 3, say: `Press ${w.dash} to fly after them`, keys: ['ShiftLeft'], now: foe.state === 'launched' && foe.frame >= 8 };
  if (me.pursuit > 0 && me.state === 'idle') {
    return finish === 'kicks'
      ? { at: 4, say: `Caught them! Press ${w.light}`, keys: ['KeyJ'], now: me.pursuit < 29 }
      : { at: 4, say: `Caught them! Press ${w.heavy}`, keys: ['KeyK'], now: me.pursuit < 29 };
  }
  if (me.state === 'attack' && me.move === 'airKnee') return contactDone(me) ? { at: 5, say: `${w.light} again, or they drop`, keys: ['KeyJ'], now: true } : null;
  if (foe.tossed || me.state === 'chase' || (me.state === 'attack' && ['finisher', 'spike', 'airKick'].includes(me.move))) return null;
  if (me.combo >= 2) return { at: 2, say: `Press ${w.heavy} to send them flying`, keys: ['KeyK'], now: contactDone(me) };
  if (me.combo === 1) return { at: 1, say: `Press ${w.light} again`, keys: ['KeyJ'], now: contactDone(me) };
  return { at: 0, say: `Press ${w.light}`, keys: ['KeyJ'] };
};

const mine = (e: SimEvent, type: SimEvent['type']) => e.type === type && e.who === 0;
const inRing = ({ me }: Scene) => me.linkAge >= 0;
const beforeGold = ({ me }: Scene) => me.linkWait || (me.linkAge >= 0 && me.linkAge < LINK.opensAt);
/** The dummy is winding up a blow. */
const winding = ({ foe }: Scene) => foe.exposed;
/** The blow is `frames` or fewer from landing. */
const landing = ({ foe }: Scene, frames: number) => foe.exposed && foe.frame >= MOVES[foe.move].startup - frames;
/** Close at hand and harmless. */
const still = () => ({});
const heavies = ({ foe, me }: Scene) => ({ heavyPressed: foe.state === 'idle' && foe.frame > 80 && ['idle', 'guard'].includes(me.state) });

/** The course everyone is offered: just enough to fight and to keep a combo going. */
export const BASICS: Lesson[] = [
  {
    title: 'Move, dash, jump',
    intro: (w) => `${w.move} to walk. ${w.dash} bursts wherever you are heading. ${w.jump} jumps, and pressed again in the air it flies.`,
    row: (w) => ['Walk', w.dash, w.jump],
    walkFirst: true,
    parts: [() => false, (e) => mine(e, 'dash'), (e) => mine(e, 'jump')],
    step: ({ at, words: w }) =>
      [
        { at: 0, say: w.move, keys: ['Stick'] as Control[] },
        { at: 1, say: `Press ${w.dash}`, keys: ['ShiftLeft'] as Control[] },
        { at: 2, say: `Press ${w.jump}`, keys: ['Space'] as Control[] },
      ][at] ?? null,
    gap: 9,
    paces: [1],
  },
  {
    title: 'Send them flying',
    intro: () => `Two quick hits, then a heavy one: the heavy throws them across the arena. Time waits for you at every step, so there is no rush.`,
    row: (w) => [w.light, w.light, w.heavy],
    step: (s) => comboStep(s),
    passed: (e) => e.type === 'hit' && e.who === 1 && !!e.finisher,
    gap: 2.4,
    staged: true,
    dummy: still,
    paces: [0],
  },
  {
    title: 'Chase and hit again',
    intro: (w) => `While they are flying, ${w.dash} takes you to them. Then hit ${w.light} TWICE. One hit is not enough: they drop.`,
    row: (w) => [w.light, w.light, w.heavy, w.dash, w.light, w.light],
    step: (s) => comboStep(s),
    passed: (e, s) => e.type === 'hit' && e.who === 1 && s.me.move === 'airKick',
    gap: 2.4,
    staged: true,
    dummy: still,
    paces: [0],
  },
  {
    title: 'The gold circle',
    intro: (w) => `After those two hits a white circle closes in on them. When it turns GOLD, press ${w.dash} to chase again. That is how a combo keeps going.`,
    row: (w) => [w.light, w.light, w.heavy, w.dash, w.light, w.light, `Gold: ${w.dash}`],
    step: (s) => comboStep(s),
    passed: (e) => mine(e, 'chase') && !!e.loops,
    gap: 2.4,
    staged: true,
    dummy: still,
    paces: [0, 0.3],
    timing: inRing,
    tooSoon: beforeGold,
  },
  {
    title: 'Stop their heavy',
    intro: (w) => `Hold ${w.guard} to block light hits. Heavy hits go straight through it. When their eyes flash RED, tap ${w.guard} just before it lands to slip past.`,
    row: (w) => ['Red eyes', `Tap ${w.guard}`],
    step: (s) =>
      landing(s, s.stops ? 6 : 11)
        ? { at: 1, say: `Tap ${s.words.guard} now!`, keys: ['KeyF'], now: landing(s, 6) }
        : { at: 0, say: winding(s) ? 'Red eyes! Get ready…' : 'Watch their eyes…', keys: [] },
    passed: (e) => e.type === 'parry' && e.who === 1,
    gap: 2.4,
    dummy: heavies,
    paces: [0, 0.3],
    timing: winding,
    failed: () => true,
    tooSoon: (s) => winding(s) && !landing(s, s.stops ? 6 : 11),
  },
];

/** For those who want more. */
export const ADVANCED: Lesson[] = [
  {
    title: 'Fly',
    intro: (w) => `${w.jump} once to jump, and again in the air to fly. Hold it to climb.`,
    row: (w) => [w.jump, `${w.jump} in the air`],
    parts: [(e) => mine(e, 'jump'), (e) => mine(e, 'takeoff')],
    step: ({ at, words: w }) => (at < 2 ? { at, say: at ? `Press ${w.jump} again` : `Press ${w.jump}`, keys: ['Space'] } : null),
    gap: 9,
    paces: [1],
  },
  {
    title: 'Rush in',
    intro: (w) => `Attack out of a dash to swoop in from far away. ${w.rush}.`,
    row: (w) => [w.dash, `${w.light} or ${w.heavy}`],
    step: ({ me, words: w }) => {
      if (me.state === 'dash') return { at: 1, say: `Now ${w.light} or ${w.heavy}`, keys: ['KeyJ', 'KeyK'], now: me.frame >= MOVE.dashStrikeAt };
      return me.state === 'attack' ? null : { at: 0, say: w.rush, keys: ['ShiftLeft'] };
    },
    passed: (e) => e.type === 'hit' && e.who === 1 && !!e.rush,
    gap: 8,
    staged: true,
    paces: [0],
  },
  {
    title: 'Spike',
    intro: (w) => `After a chase, ${w.heavy} smashes them into the ground instead. The circle starts when they hit it.`,
    row: (w) => [w.light, w.light, w.heavy, w.dash, w.heavy, `Gold: ${w.dash}`],
    step: (s) => comboStep(s, 'spike'),
    passed: (e) => mine(e, 'chase') && !!e.loops,
    gap: 2.4,
    staged: true,
    dummy: still,
    paces: [0],
    timing: inRing,
    tooSoon: beforeGold,
  },
  {
    title: 'Vanish',
    intro: (w) => `${w.dash} just before a hit lands and you reappear behind them.`,
    row: (w) => ['Red eyes', w.dash],
    step: (s) =>
      landing(s, s.stops ? 5 : 9)
        ? { at: 1, say: `Press ${s.words.dash} now!`, keys: ['ShiftLeft'], now: landing(s, 5) }
        : { at: 0, say: winding(s) ? 'Red eyes! Get ready…' : 'Watch their eyes…', keys: [] },
    passed: (e) => mine(e, 'vanish') && !e.escape,
    gap: 2.4,
    dummy: heavies,
    paces: [0, 0.3],
    timing: winding,
    failed: () => true,
    tooSoon: (s) => winding(s) && !landing(s, s.stops ? 5 : 9),
  },
  {
    title: 'Escape a combo',
    intro: (w) => `Caught in a combo? Press ${w.dash} ONCE, just before the next hit. Let them hit you first.`,
    row: (w) => ['Get hit', `${w.dash} before the next`],
    step: (s) => {
      if (s.me.state !== 'hit') return { at: 0, say: 'Let them hit you…', keys: [] };
      return landing(s, s.stops ? 4 : 5) ? { at: 1, say: `Press ${s.words.dash} now!`, keys: ['ShiftLeft'], now: landing(s, 4) } : { at: 1, say: 'Wait for the next hit…', keys: [] };
    },
    passed: (e) => mine(e, 'vanish') && !!e.escape,
    gap: 2.4,
    dummy: ({ foe }) => ({ lightPressed: foe.state === 'attack' || (foe.state === 'idle' && foe.frame > 80) }),
    paces: [0],
    timing: ({ me }) => me.state === 'hit',
    // The first hit is the way in; the second is the one to get out of.
    failed: ({ foe }) => foe.combo === 2,
    tooSoon: (s) => s.me.state === 'hit' && !landing(s, s.stops ? 4 : 5),
  },
];

/** Where the part about tosses, chases and the gold circle begins. */
export const CHASE_LESSON = 1;
