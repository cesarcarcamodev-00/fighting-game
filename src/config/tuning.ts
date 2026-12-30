// All feel numbers live here. Times are in frames at 60 fps, distances in metres.

export const FPS = 60;
export const DT = 1 / FPS;
/** How fast the whole game plays. The rules still count in frames; each one just takes longer to arrive. */
export const GAME_SPEED = 0.89;

export const ARENA = { radius: 40, ceiling: 45 };

export interface Building {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

/** The buildings below are sized in old storeys; this brings them up to scale with a person. */
const TALLER = 1.6;
const block = (x: number, z: number, width: number, depth: number, height: number): Building => ({ x, z, width, depth, height: height * TALLER });

/** Two streets each way cross round the central plaza: their centres sit this far from the middle. */
export const STREETS = { at: 11, width: 5 };
/** Shallow water in the park, for looks. */
export const LAKE = { x: -22.5, z: -22.5, radius: 6.5 };

/** One on a corner crossing. */
const corner = (x: number, z: number, height: number) => block(x * 18.5, z * 18.5, 7, 7, height);
/** One fronting the plaza and a long one behind, on the east (1) or west (-1) side. */
const flank = (x: number, [a, b]: number[]) => [block(x * 18.5, -x * 4, 7, 6, a), block(x * 28, 0, 8, 12, b)];
/** The same to the north (1) or south (-1). */
const end = (z: number, [a, b]: number[]) => [block(z * 4, z * 18.5, 6, 7, a), block(0, z * 28, 12, 8, b)];

/** The town round the plaza, with a park where the fourth corner would be. Roofs can be stood on until a building comes down. */
export const CITY: Building[] = [
  corner(1, 1, 9),
  corner(-1, 1, 11),
  corner(1, -1, 13),
  ...flank(1, [6, 15]),
  ...flank(-1, [8, 12]),
  ...end(1, [7, 13]),
  ...end(-1, [5, 16]),
];

/** A thrown body hitting a building, a roof or the edge of the arena. */
export const CRASH = {
  /** Slower than this it only stops. */
  speed: 12,
  damage: 5,
  /** Share of the speed bounced back, and frames hung there so the thrower can follow up. */
  rebound: 0.45,
  hang: 10,
  buildingHp: 100,
  /** Building damage per metre a second of impact. */
  wear: 4,
  /** Share of the speed kept when the building gives way and the body goes on through. */
  through: 0.7,
};

/** An ending used again soon does less. `scale` goes by how many of the last `memory` endings were the same one. */
export const STALE = { memory: 3, scale: [1, 0.7, 0.5] };

export const MOVE = {
  runSpeed: 10.5,
  airSpeed: 11,
  flySpeed: 16,
  guardSpeed: 3,
  groundAccel: 15,
  airAccel: 5,
  flyAccel: 6,
  /** Share of the normal braking applied when already faster than the wished speed, so momentum carries. */
  glide: 0.25,

  jumpSpeed: 13,
  /** Jump out of a dash or sprint: higher, and keeps the run-up. */
  leapSpeed: 16,
  leapCarry: 25,
  /** Releasing jump early keeps this much of the rise. */
  jumpCut: 0.55,
  gravity: 32,
  /** Lighter gravity around the top of a jump. */
  hangScale: 0.55,
  takeoffSpeed: 12,

  dashFrames: 15,
  dashSpeed: 34,
  dashChainAt: 8,
  /** Frame of a dash from which an attack can come out of it. */
  dashStrikeAt: 5,
  /** Radians per second a dash can bend its course. */
  dashTurn: 5,
  /** Within this distance of an attack winding up, a dash with no direction hops back instead of closing in. */
  dodgeRange: 7,

  sprintSpeed: 21,
  boostSpeed: 34,
  boostRamp: 45,
  /** Radians per second a boost can bend its course. */
  boostTurn: 5.5,

  diveSpeed: 42,
  diveSteer: 16,
};

/** A dash tapped twice follows the opponent, if they are near. */
export const TRACK = {
  /** Most frames between the two presses. */
  window: 18,
  /** Farthest the opponent can be. */
  reach: 14,
  /** Longest it follows. */
  frames: 28,
  /** Radians per second it bends after them. */
  turn: 9,
};

/** Running on the sides of buildings, and leaving them. */
export const WALL = {
  /** Speed along the face. */
  speed: 17,
  /** Upward speed a run starts with. */
  climb: 13,
  /** Longest a run lasts. */
  frames: 55,
  /** Share of the stick that must point into a wall to run on it. */
  into: 0.5,
  /** Speed pressed into the face, which keeps the feet on it. */
  press: 3,
  jumpOut: 15,
  jumpUp: 13,
  /** Hop over the edge on reaching the roof. */
  vault: 11,
  /** Frames after a wall jump in which the stick cannot pull back. */
  lock: 14,
  /** Frames after leaving a wall in which a dash is faster and longer. */
  window: 50,
  pounceSpeed: 38,
  pounceFrames: 24,
};

/** Attacks out of a dash, boost or dive: they curve round the target and land from the side they were heading. */
export const RUSH = {
  /** Farthest a target can be when the rush begins. */
  reach: 14,
  /** Radians round the target when heading straight across: past the edge of a guard. */
  swing: 2.3,
  /** Radians above or below when aimed there, and the steepest a rush can end. */
  climb: 1,
  steepest: 1.1,
  /** Gap left on arrival, and the speed carried through it. */
  arrive: 1.4,
  follow: 6,
  /** Most run-up speed that shapes the curve. */
  drift: 34,
  /** Speed at which the aim follows the target: a run is caught, a dash gets away. */
  track: 16,
  /** Last frame in which a light rush can turn into another dash. */
  feintUntil: 10,
  /** Share of the turn toward a circling attacker a held guard makes each frame. A fresh guard faces them. */
  guardTurn: 0.03,
  /** Two rushes closer than this meet in a clash. */
  clash: 2.2,
};

export const COUNTER = {
  /** Frames before a heavy lands in which a guard press slips it. */
  parryWindow: 12,
  parryLockout: 24,
  vanishWindow: 11,
  /** Chained dashes closer together than this cannot vanish. */
  vanishLockout: 30,
  counterHitScale: 1.35,
};

export const RESOURCES = {
  maxHp: 200,
  maxStance: 100,
};

/** How loud the visual effects are, 1 being full. Gameplay cues are not affected. */
export const EFFECTS = {
  /** Number of sparks and dust puffs. */
  amount: 0.4,
  /** Size of rings, flashes, dust and trails. */
  size: 0.6,
  /** Brightness of everything that glows. */
  light: 0.5,
};

/** The bar both fighters fight over. Movement is free; only fighting spends or earns it. */
export const STANCE = {
  start: 70,
  /** Per frame: about 3 a second. Heavies are the real way to win it back. */
  regen: 0.05,
  /** Taken from the target and given to the attacker by a landed blow. */
  steal: { heavy: 12, finisher: 15, spike: 20 } as Partial<Record<MoveId, number>>,
  /** Lost by blocking a light. Heavies go straight through a guard. */
  block: 3,
  slipGain: 20,
  slipDrain: 15,
  vanish: 15,
  escape: 30,
  /** Dashing as they fly in to catch you: you reappear behind them. */
  counter: 20,
  /** Frames the attacker is thrown off by each: a vanish earns a punish, an escape only a reset. */
  vanishOpening: 22,
  escapeOpening: 13,
  /** Frames left wide open when the bar is empty, and what it returns to on recovering. */
  breakFrames: 62,
  restored: 40,
};

/** Dashing out of a combo: one press just before the next blow lands. */
export const ESCAPE = {
  window: 6,
  /** Presses closer together than this do not count. */
  lockout: 24,
};

/** Chasing again after an air kick or a spike: a dash, any time before the victim recovers. */
export const LINK = {
  /** Frames after the kick lands, or after the spiked body hits the ground, in which the dash counts. */
  window: 45,
  /** Stance paid for each further chase of one combo; the last price repeats. */
  costs: [10, 20, 30, 40],
  damage: 0.75,
  minDamage: 0.3,
  /** Frames after being caught again before the victim can dash or guard out. */
  escapeAfter: 8,
};

export const LIGHTS = ['jab', 'cross', 'roundhouse', 'gutKick', 'heelKick'] as const;
/** Follow-ups available only after chasing down a tossed opponent. */
export const AIR_MOVES = ['airKnee', 'airKick', 'spike'] as const;
/** Blows that land with full weight, and those that sink into the body. */
export const HEAVIES: readonly string[] = ['heavy', 'finisher', 'spike', 'launcher', 'sweep'];
export const BODY_BLOWS: readonly string[] = ['roundhouse', 'gutKick', 'airKnee', 'airKick', 'dashStrike'];
export type MoveId = (typeof LIGHTS)[number] | (typeof AIR_MOVES)[number] | 'dashStrike' | 'heavy' | 'finisher' | 'grab' | 'launcher' | 'sweep';

export interface MoveSpec {
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  range: number;
  /** Speed of the step-in during startup. */
  lunge: number;
  push: number;
  hitstop: number;
  stun: number;
}

/** Every heavy takes this long to land, wherever it comes from, so there is one timing to learn. */
const HEAVY_STARTUP = 22;

export const MOVES: Record<MoveId, MoveSpec> = {
  jab: { startup: 7, active: 3, recovery: 13, damage: 3, range: 2.0, lunge: 10, push: 4, hitstop: 5, stun: 22 },
  cross: { startup: 7, active: 3, recovery: 14, damage: 3, range: 2.0, lunge: 10, push: 4, hitstop: 5, stun: 23 },
  roundhouse: { startup: 8, active: 3, recovery: 15, damage: 4, range: 2.0, lunge: 11, push: 4, hitstop: 6, stun: 24 },
  gutKick: { startup: 8, active: 3, recovery: 16, damage: 4, range: 2.0, lunge: 11, push: 4, hitstop: 6, stun: 26 },
  heelKick: { startup: 11, active: 3, recovery: 20, damage: 5, range: 2.1, lunge: 11, push: 4, hitstop: 8, stun: 27 },
  // Beats a guard and cannot be slipped. Slower than a jab, and wide open if it misses. Its damage is in the finisher.
  grab: { startup: 12, active: 3, recovery: 28, damage: 0, range: 1.9, lunge: 11, push: 0, hitstop: 8, stun: 0 },
  // Opens a string from a dash. Slower than a jab, because it covers so much ground.
  dashStrike: { startup: 15, active: 3, recovery: 20, damage: 5, range: 2.2, lunge: 14, push: 4, hitstop: 9, stun: 27 },
  heavy: { startup: HEAVY_STARTUP, active: 4, recovery: 24, damage: 9, range: 2.2, lunge: 13, push: 6, hitstop: 11, stun: 28 },
  finisher: { startup: HEAVY_STARTUP, active: 4, recovery: 26, damage: 14, range: 2.4, lunge: 16, push: 26, hitstop: 16, stun: 60 },
  // The two early enders, out of a single light: quicker than a heavy, and they do less than the toss.
  launcher: { startup: 14, active: 4, recovery: 20, damage: 6, range: 2.3, lunge: 12, push: 2, hitstop: 10, stun: 55 },
  sweep: { startup: 14, active: 4, recovery: 18, damage: 5, range: 2.4, lunge: 12, push: 4, hitstop: 10, stun: 55 },
  // Quick enough to be certain after an instant chase; the spike is not, so it can be escaped.
  airKnee: { startup: 6, active: 3, recovery: 14, damage: 3, range: 2.3, lunge: 10, push: 2, hitstop: 6, stun: 24 },
  airKick: { startup: 9, active: 3, recovery: 18, damage: 4, range: 2.4, lunge: 11, push: 15, hitstop: 9, stun: 60 },
  spike: { startup: HEAVY_STARTUP, active: 4, recovery: 22, damage: 10, range: 2.4, lunge: 11, push: 6, hitstop: 16, stun: 60 },
};

/** Stance a grab takes from its victim. */
export const GRAB_STEAL = 12;

/** Holding Heavy keeps the blow cocked at `holdAt` for up to `max` frames, so an early escape or slip misses it. */
export const DELAY = { holdAt: 8, max: 30 };

/** A guard that holds up to the third light of a string leaves the attacker open. `from` counts lights from 0. */
export const BLOCKED = { from: 2, stagger: 32 };

export const LAUNCH = { forward: 3, lift: 18 };

export const SWEEP = { steal: 10, push: 4, lift: 5 };

export const COMBO = {
  /** Most extra stun a prompt heavy adds so that it still connects. A late one lets them recover first. */
  heavyHold: 6,
  /** Hits in a row needed before a heavy knocks the opponent away. */
  finisherAt: 2,
  /** Stun of any further hit that is not the finisher, short enough to escape. */
  spentStun: 8,
  /** Hits in a row after which that short stun applies. */
  spentAt: 5,
};

/** Where the finisher sends them: stick or keys up, down, left or right. `rebound` is the share of the fall kept as a bounce. */
export const TOSS = {
  plain: { speed: 26, lift: 7, rebound: 0.35 },
  side: { speed: 26, lift: 7, rebound: 0.35 },
  up: { speed: 5, lift: 21, rebound: 0.3 },
  down: { speed: 7, lift: -24, rebound: 0 },
};

/** Endings that put the opponent on the floor, safe from more hits, instead of setting up a chase. */
export const KNOCKDOWN = {
  /** Stance won by landing the whole light string. */
  stringSteal: 15,
  stringPush: 8,
  stringLift: 5,
  /** Extra damage for a finisher aimed into the ground. */
  slamDamage: 4,
};

/** Extra knees allowed before the air kick after chasing an upward toss. */
export const JUGGLE = 2;

/** Best of three. Times are in frames. */
export const MATCH = {
  winsNeeded: 2,
  /** Facing off before the first round, and before the later ones. */
  intro: 150,
  shortIntro: 80,
  /** From the knockout to naming the winner, then on to the next round. */
  verdict: 80,
  rest: 110,
};

/** Streaking after a tossed opponent. */
export const CHASE = {
  speed: 50,
  /** The flight is the warning for a counter-dash, so it is never shorter than this. */
  minFrames: 15,
  /** Frames after the first catch before the victim can dash or guard away: room for two quick hits. */
  caughtFor: 16,
  maxFrames: 22,
  /** Gap left between the two on arrival. */
  distance: 1.4,
  /** How firmly the chaser is drawn back to that gap between blows, per second, and the most speed it adds. */
  pull: 14,
  pullSpeed: 26,
  /** Frames the opponent hangs in the air once caught, and in which a follow-up can start. */
  hang: 30,
  /** Frame of a toss from which the victim can dash or guard out of it. */
  escapeAt: 20,
  spikeSpeed: 40,
  spikeRebound: 0.18,
};

/** The red slip around an attacker after a parry. */
export const SIDESTEP = {
  frames: 20,
  /** An attack can start from this frame. */
  cancelAt: 13,
  /** Where it ends, in radians round from the attacker's front: just past their shoulder. */
  flank: 1.7,
  minArc: 0.7,
  maxArc: 2.8,
  distance: 1.5,
  stagger: 56,
};
