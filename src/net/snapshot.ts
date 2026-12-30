import { Vector3 } from 'three';
import * as tuning from '../config/tuning';
import { emptyIntent } from '../helpers/intent';
import type { Fighter } from '../sim/fighter';
import type { Match, Phase } from '../sim/match';
import type { Intent, SimEvent } from '../sim/types';

/** Anything that survives being sent as JSON. */
export type Plain = null | string | number | boolean | Plain[] | { [key: string]: Plain };

const round = (n: number) => Math.round(n * 1e4) / 1e4;
const VECTOR = '$v';
const ENDLESS = '$inf';

const pack = (value: unknown): Plain => {
  if (value instanceof Vector3) return { [VECTOR]: [round(value.x), round(value.y), round(value.z)] };
  if (typeof value === 'number') return Number.isFinite(value) ? round(value) : ENDLESS;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, pack(v)]));
  return null;
};

const unpack = (value: Plain): unknown => {
  if (value === ENDLESS) return Infinity;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  if (VECTOR in value) return new Vector3(...(value[VECTOR] as [number, number, number]));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v)]));
};

type Bag = Record<string, unknown>;
/** Everything a fighter remembers, private fields included, in a fixed order so names need not be sent. */
const fieldsOf = (f: Fighter) => Object.keys(f).filter((key) => key !== 'index' && key !== 'host').sort();

const saveFighter = (f: Fighter): Plain => fieldsOf(f).map((key) => pack((f as unknown as Bag)[key]));

const loadFighter = (f: Fighter, data: Plain[]) => {
  const bag = f as unknown as Bag;
  fieldsOf(f).forEach((key, i) => {
    const next = unpack(data[i]);
    const now = bag[key];
    // Others hold on to a fighter's vectors, so those are filled rather than replaced.
    if (now instanceof Vector3 && next instanceof Vector3) now.copy(next);
    else bag[key] = next;
  });
};

export const saveMatch = ({ world, wins, round: number, phase, frame, winner }: Match): Plain => [
  [...wins],
  number,
  phase,
  frame,
  winner,
  world.hitstop,
  ...world.fighters.map(saveFighter),
  [...world.city],
];

export const loadMatch = (match: Match, data: Plain) => {
  const [wins, number, phase, frame, winner, hitstop, a, b, city] = data as [[number, number], number, Phase, number, number, number, Plain[], Plain[], number[]];
  match.wins = [...wins];
  match.round = number;
  match.phase = phase;
  match.frame = frame;
  match.winner = winner;
  match.world.hitstop = hitstop;
  match.world.city.splice(0, city.length, ...city);
  loadFighter(match.world.fighters[0], a);
  loadFighter(match.world.fighters[1], b);
};

export const saveEvent = (e: SimEvent) => pack(e);
export const loadEvent = (data: Plain) => unpack(data) as SimEvent;

const FLAGS = (Object.keys(emptyIntent()) as (keyof Intent)[]).filter((key) => typeof emptyIntent()[key] === 'boolean');

/** Three directions, then every button as one bit. */
export const saveIntent = (intent: Intent): number[] => [
  round(intent.moveX),
  round(intent.moveZ),
  round(intent.moveY),
  FLAGS.reduce((bits, key, i) => bits | (intent[key] ? 1 << i : 0), 0),
];

export const loadIntent = ([moveX, moveZ, moveY, bits]: number[]): Intent => {
  const intent = { ...emptyIntent(), moveX, moveZ, moveY };
  for (const [i, key] of FLAGS.entries()) (intent as unknown as Bag)[key] = (bits & (1 << i)) !== 0;
  return intent;
};

/** Both players must run the same rules. Changes by itself whenever the tuning or a fighter's fields do. */
export const rulesVersion = (f: Fighter) => {
  const text = JSON.stringify([1, tuning, fieldsOf(f), FLAGS]);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
};
