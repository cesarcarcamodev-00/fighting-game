import { makePose } from '../helpers/pose';

// Low and side-on: lead hand reaching out, rear fist chambered at the ribs.
export const stance = makePose({
  root: [0.14, 0, 0],
  hips: [0, -0.7, 0],
  spine: [0.16, 0.05, 0],
  chest: [0.06, 0.05, 0],
  neck: [-0.25, 0.55, 0],
  shoulderL: [-0.95, 0, 0.3],
  elbowL: [-0.75, 0, 0],
  shoulderR: [0.3, 0, -0.38],
  elbowR: [-1.75, 0, 0],
  hipL: [-1.15, 0.35, 0.22],
  kneeL: [1.25, 0, 0],
  footL: [-0.2, 0, 0],
  hipR: [0.22, -0.25, -0.36],
  kneeR: [0.85, 0, 0],
  footR: [-0.4, 0, 0],
});

const s = (spec: Parameters<typeof makePose>[0]) => makePose(spec, stance);

export const guard = s({
  hips: [0, -0.35, 0],
  spine: [0.3, 0, 0],
  chest: [0.16, 0, 0],
  neck: [0.02, 0.3, 0],
  shoulderL: [-1.45, 0, 0.05],
  elbowL: [-1.35, 0, -0.75],
  shoulderR: [-1.3, 0, -0.05],
  elbowR: [-1.45, 0, 0.75],
  hipL: [-0.85, 0.25, 0.2],
  kneeL: [1.15, 0, 0],
  hipR: [0.1, -0.1, -0.3],
  kneeR: [0.9, 0, 0],
});

// Lead punch: a deep lunge, the other arm thrown back for balance.
export const jabWind = s({
  hips: [0, -0.9, 0],
  chest: [0.08, -0.3, 0],
  neck: [-0.25, 0.95, 0],
  shoulderL: [0.1, 0, 0.5],
  elbowL: [-2, 0, 0],
  shoulderR: [-0.5, 0, -0.3],
  elbowR: [-1.4, 0, 0],
});
export const jabHit = s({
  root: [0.28, 0, 0],
  hips: [0, -0.3, 0],
  spine: [0.2, -0.3, 0],
  chest: [0.08, -0.45, 0],
  neck: [-0.4, 0.9, 0],
  shoulderL: [-2.42, 0, 0.9],
  elbowL: [-0.03, 0, 0],
  shoulderR: [0.95, 0, -0.45],
  elbowR: [-0.75, 0, 0],
  hipL: [-1.4, 0.2, 0.1],
  kneeL: [1.3, 0, 0],
  hipR: [0.6, -0.15, -0.15],
  kneeR: [0.2, 0, 0],
  footR: [0.2, 0, 0],
});

/** Flying side kick: whole body behind one straight leg. */
export const dashStrikeWind = makePose({
  root: [0.55, 0, 0],
  hips: [0, -0.4, 0],
  spine: [0.3, 0, 0],
  chest: [0.12, 0.1, 0],
  neck: [-0.7, 0.3, 0],
  shoulderL: [0.7, 0, 0.4],
  elbowL: [-0.4, 0, 0],
  shoulderR: [0.8, 0, -0.4],
  elbowR: [-0.4, 0, 0],
  hipL: [-0.9, 0, 0.08],
  kneeL: [1.9, 0, 0],
  footL: [0.7, 0, 0],
  hipR: [-1.7, 0, -0.05],
  kneeR: [2.1, 0, 0],
  footR: [0.1, 0, 0],
});
export const dashStrikeHit = makePose({
  root: [-0.5, 0, 0],
  hips: [0, 0.35, 0],
  spine: [0.15, -0.1, 0],
  chest: [0.1, -0.15, 0],
  neck: [0.25, 0, 0],
  shoulderL: [-0.6, 0, 0.75],
  elbowL: [-0.7, 0, 0],
  shoulderR: [0.75, 0, -0.65],
  elbowR: [-0.3, 0, 0],
  hipL: [-1.15, 0.2, 0.2],
  kneeL: [2.1, 0, 0],
  footL: [0.6, 0, 0],
  hipR: [-1.25, 0, -0.05],
  kneeR: [0.02, 0, 0],
  footR: [-0.15, 0, 0],
});

export const crossWind = s({
  hips: [0, -0.95, 0],
  spine: [0.1, -0.25, 0],
  chest: [0.05, -0.4, 0],
  neck: [-0.15, 1.2, 0],
  shoulderR: [0.85, 0, -0.5],
  elbowR: [-1.9, 0, 0],
  shoulderL: [-1.35, 0, 0.1],
  elbowL: [-0.3, 0, 0],
});
export const crossHit = s({
  root: [0.32, 0, 0],
  hips: [0, 0.45, 0],
  spine: [0.22, 0.35, 0],
  chest: [0.12, 0.5, 0],
  neck: [-0.42, -0.9, 0],
  shoulderR: [-2.62, 0, -1.1],
  elbowR: [-0.02, 0, 0],
  shoulderL: [1, 0, 0.45],
  elbowL: [-0.7, 0, 0],
  hipL: [-1.45, -0.1, 0.1],
  kneeL: [1.35, 0, 0],
  hipR: [0.7, -0.4, -0.1],
  kneeR: [0.12, 0, 0],
  footR: [0.2, 0, 0],
});

export const hitHead = s({
  root: [-0.18, 0, 0],
  spine: [-0.3, 0.2, 0],
  chest: [-0.35, 0.25, 0],
  neck: [-0.6, 0.3, 0.2],
  shoulderL: [-0.3, 0, 0.8],
  elbowL: [-0.7, 0, 0],
  shoulderR: [0.3, 0, -0.9],
  elbowR: [-0.6, 0, 0],
});
export const hitBody = s({
  spine: [0.55, -0.15, 0],
  chest: [0.45, 0, 0],
  neck: [0.3, 0.2, 0],
  shoulderL: [-0.7, 0, 0.45],
  elbowL: [-0.9, 0, 0],
  shoulderR: [-0.6, 0, -0.45],
  elbowR: [-0.9, 0, 0],
  hipL: [-0.75, 0.2, 0.1],
  kneeL: [1.1, 0, 0],
  kneeR: [0.9, 0, 0],
});

export const launched = s({
  hips: [0, 0, 0],
  spine: [-0.45, 0, 0],
  chest: [-0.4, 0, 0],
  neck: [-0.4, 0, 0],
  shoulderL: [-1.9, 0, 0.7],
  elbowL: [-0.4, 0, 0],
  shoulderR: [-1.5, 0, -0.8],
  elbowR: [-0.5, 0, 0],
  hipL: [-0.9, 0, 0.25],
  kneeL: [0.7, 0, 0],
  hipR: [-0.45, 0, -0.25],
  kneeR: [1.0, 0, 0],
});

export const down = s({
  root: [-1.55, 0, 0],
  hips: [0, 0, 0],
  spine: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [0.1, 0.4, 0],
  shoulderL: [0.1, 0, 1.15],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.1, 0, -0.9],
  elbowR: [-0.8, 0, 0],
  hipL: [-0.15, 0, 0.18],
  kneeL: [0.25, 0, 0],
  footL: [0.4, 0, 0],
  hipR: [-0.6, 0, -0.14],
  kneeR: [1.1, 0, 0],
  footR: [0.2, 0, 0],
});

export const stagger = s({
  root: [-0.2, 0, 0],
  spine: [-0.25, 0.1, 0],
  chest: [-0.2, 0.2, 0],
  neck: [0.25, 0, 0.15],
  shoulderL: [-0.2, 0, 1.3],
  elbowL: [-0.5, 0, 0],
  shoulderR: [-0.9, 0, -1.2],
  elbowR: [-0.3, 0, 0],
  hipL: [-0.8, 0.2, 0.15],
  kneeL: [0.5, 0, 0],
  hipR: [0.35, -0.1, -0.2],
  kneeR: [0.9, 0, 0],
});

// Roundhouse: the hips turn over and the shin comes round at head height.
export const roundhouseWind = s({
  hips: [0, -0.5, 0],
  spine: [0.15, -0.3, 0],
  chest: [0.05, -0.35, 0],
  neck: [-0.2, 1, 0],
  shoulderL: [-0.6, 0, 0.6],
  elbowL: [-0.8, 0, 0],
  shoulderR: [-0.7, 0, -0.5],
  elbowR: [-0.8, 0, 0],
  hipL: [-0.4, 0.2, 0.1],
  kneeL: [0.75, 0, 0],
  hipR: [-0.5, 0, -0.75],
  kneeR: [1.95, 0, 0],
});
export const roundhouseHit = s({
  root: [-0.35, 0, 0.32],
  hips: [0, 0.8, 0],
  spine: [0.1, 0.1, 0],
  chest: [0.02, -0.35, 0],
  neck: [0.15, -0.5, -0.15],
  shoulderL: [0.45, 0, 0.75],
  elbowL: [-0.4, 0, 0],
  shoulderR: [0.85, 0, -0.5],
  elbowR: [-0.3, 0, 0],
  hipL: [0.3, 0.2, -0.05],
  kneeL: [0.25, 0, 0],
  footL: [-0.1, 0, 0],
  hipR: [-1.5, 0, -0.6],
  kneeR: [0.05, 0, 0],
  footR: [0.8, 0, 0],
});

// Thrust kick: knee to the chest, then straight through the stomach.
export const gutKickWind = s({
  root: [0.05, 0, 0],
  hips: [0, 0.1, 0],
  spine: [0.3, 0, 0],
  chest: [0.15, 0, 0],
  neck: [-0.3, -0.1, 0],
  shoulderL: [-0.4, 0, 0.4],
  elbowL: [-1, 0, 0],
  shoulderR: [-0.5, 0, -0.4],
  elbowR: [-1, 0, 0],
  hipL: [-2, 0, 0.08],
  kneeL: [2.2, 0, 0],
  hipR: [-0.35, 0, -0.1],
  kneeR: [0.65, 0, 0],
  footR: [-0.3, 0, 0],
});
export const gutKickHit = s({
  root: [-0.42, 0, 0],
  hips: [0, -0.35, 0],
  spine: [0.12, -0.05, 0],
  chest: [0.05, 0, 0],
  neck: [0.22, 0.4, 0],
  shoulderL: [0.7, 0, 0.5],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.75, 0, -0.55],
  elbowR: [-0.3, 0, 0],
  hipL: [-1.3, 0, 0.05],
  kneeL: [0.04, 0, 0],
  footL: [-0.1, 0, 0],
  hipR: [0.3, 0, -0.1],
  kneeR: [0.35, 0, 0],
  footR: [-0.15, 0, 0],
});

// Spinning heel kick: curled up for the turn, the leg opens at the end of it.
export const heelKickWind = s({
  hips: [0, 0.4, 0],
  spine: [0.3, 0.2, 0],
  chest: [0.15, 0.25, 0],
  neck: [-0.1, -0.5, 0],
  shoulderL: [-0.9, 0, -0.2],
  elbowL: [-1.5, 0, 0],
  shoulderR: [-0.8, 0, 0.1],
  elbowR: [-1.6, 0, 0],
  hipL: [-0.6, 0, 0.1],
  kneeL: [1, 0, 0],
  hipR: [-1.1, 0, -0.2],
  kneeR: [1.9, 0, 0],
});
export const heelKickHit = s({
  root: [-0.15, 0, 0.62],
  hips: [0, -0.15, 0],
  spine: [0.05, 0.1, 0.1],
  chest: [0, 0.2, 0],
  neck: [0.05, 0, -0.45],
  shoulderL: [0.2, 0, 0.9],
  elbowL: [-0.25, 0, 0],
  shoulderR: [0.6, 0, -0.6],
  elbowR: [-0.25, 0, 0],
  hipL: [0.1, 0.1, -0.5],
  kneeL: [0.2, 0, 0],
  footL: [0, 0, 0],
  hipR: [-2.05, 0, -0.45],
  kneeR: [0.05, 0, 0],
  footR: [-0.1, 0, 0],
});

// Heavy: coiled low with the fist far behind, then the whole body follows it through.
export const heavyWind = s({
  root: [0.1, 0, 0],
  hips: [0, -1.15, 0],
  spine: [0.2, -0.35, 0],
  chest: [0.05, -0.45, 0],
  neck: [-0.25, 1.6, 0],
  shoulderR: [1.15, 0, -0.55],
  elbowR: [-1.1, 0, 0],
  shoulderL: [-1.5, 0, 0.1],
  elbowL: [-0.15, 0, 0],
  hipL: [-1.35, 0.6, 0.25],
  kneeL: [1.6, 0, 0],
  hipR: [-0.15, -0.3, -0.55],
  kneeR: [1.5, 0, 0],
});
export const heavyHit = s({
  root: [0.5, 0, 0],
  hips: [0, 0.6, 0],
  spine: [0.28, 0.45, 0],
  chest: [0.14, 0.6, 0],
  neck: [-0.6, -1.05, 0],
  shoulderR: [-3.1, 0, -0.78],
  elbowR: [0, 0, 0],
  shoulderL: [1.35, 0, 0.5],
  elbowL: [-0.25, 0, 0],
  hipL: [-1.75, -0.2, 0.12],
  kneeL: [1.45, 0, 0],
  hipR: [0.65, -0.5, -0.1],
  kneeR: [0.05, 0, 0],
  footR: [0.3, 0, 0],
});

// Finisher: a full side kick that sends them flying.
export const launchKickWind = s({
  root: [0.1, 0, 0],
  hips: [0, 0.7, 0],
  spine: [0.3, 0.1, 0],
  chest: [0.15, -0.1, 0],
  neck: [-0.3, -0.5, 0],
  shoulderL: [-0.7, 0, 0.3],
  elbowL: [-1.3, 0, 0],
  shoulderR: [-0.9, 0, -0.2],
  elbowR: [-1.4, 0, 0],
  hipL: [-0.75, 0.2, 0.15],
  kneeL: [1.35, 0, 0],
  hipR: [-1.9, 0, -0.35],
  kneeR: [2.25, 0, 0],
});
export const launchKickHit = s({
  root: [-0.62, 0, 0.18],
  hips: [0, 0.85, 0],
  spine: [0.05, 0.15, 0],
  chest: [0, 0.1, 0],
  neck: [0.35, -0.75, 0],
  shoulderL: [0.6, 0, 1],
  elbowL: [-0.15, 0, 0],
  shoulderR: [0.95, 0, -0.5],
  elbowR: [-0.15, 0, 0],
  hipL: [0.5, 0.1, 0],
  kneeL: [0.12, 0, 0],
  footL: [0.15, 0, 0],
  hipR: [-1.45, 0, -0.75],
  kneeR: [0, 0, 0],
  footR: [-0.05, 0, 0],
});

// Chase follow-ups. Legs are authored here, unlike other strikes thrown in the air.
export const airKneeWind = s({
  root: [-0.1, 0, 0],
  spine: [-0.1, 0, 0],
  chest: [-0.15, 0, 0],
  shoulderL: [-1.5, 0, 0.2],
  elbowL: [-0.8, 0, 0],
  shoulderR: [-1.5, 0, -0.2],
  elbowR: [-0.8, 0, 0],
  hipL: [-0.4, 0, 0.1],
  kneeL: [1.1, 0, 0],
  hipR: [0.6, 0, -0.1],
  kneeR: [1.4, 0, 0],
});
export const airKneeHit = s({
  root: [-0.35, 0, 0],
  hips: [-0.2, 0.3, 0],
  spine: [0.35, 0, 0],
  chest: [0.2, -0.1, 0],
  neck: [0, -0.2, 0],
  shoulderL: [-0.5, 0, 0.3],
  elbowL: [-1.5, 0, 0],
  shoulderR: [-0.3, 0, -0.35],
  elbowR: [-1.6, 0, 0],
  hipL: [0.35, 0, 0.1],
  kneeL: [0.6, 0, 0],
  footL: [0.7, 0, 0],
  hipR: [-1.75, 0, 0.05],
  kneeR: [2.2, 0, 0],
  footR: [0.8, 0, 0],
});
export const airKickWind = s({
  hips: [0, -0.7, 0],
  spine: [0.1, -0.3, 0],
  chest: [0, -0.35, 0],
  neck: [-0.1, 1.1, 0],
  shoulderL: [-0.9, 0, 0.5],
  elbowL: [-1.2, 0, 0],
  shoulderR: [0.3, 0, -0.7],
  elbowR: [-0.9, 0, 0],
  hipL: [-0.5, 0, 0.1],
  kneeL: [1.2, 0, 0],
  hipR: [-0.6, 0, -0.7],
  kneeR: [1.9, 0, 0],
});
export const airKickHit = s({
  root: [-0.45, 0, 0.25],
  hips: [0, 0.75, 0],
  spine: [0.15, 0.1, 0],
  chest: [0.05, -0.3, 0],
  neck: [0.15, -0.5, 0],
  shoulderL: [0.5, 0, 0.9],
  elbowL: [-0.6, 0, 0],
  shoulderR: [0.7, 0, -0.6],
  elbowR: [-0.5, 0, 0],
  hipL: [0.1, 0, 0.15],
  kneeL: [1.3, 0, 0],
  footL: [0.6, 0, 0],
  hipR: [-1.35, 0, -0.65],
  kneeR: [0.05, 0, 0],
  footR: [0.8, 0, 0],
});
/** Hands locked together overhead, whole body drawn back like a bow. */
export const spikeWind = s({
  root: [-0.3, 0, 0],
  hips: [0, 0, 0],
  spine: [-0.35, 0, 0],
  chest: [-0.35, 0, 0],
  neck: [0.55, 0, 0],
  shoulderL: [-3.0, 0, -0.4],
  elbowL: [-0.75, 0, 0],
  shoulderR: [-3.0, 0, 0.4],
  elbowR: [-0.75, 0, 0],
  hipL: [0.35, 0, 0.12],
  kneeL: [1.5, 0, 0],
  hipR: [0.35, 0, -0.12],
  kneeR: [1.5, 0, 0],
});
export const spikeHit = s({
  root: [0.45, 0, 0],
  hips: [0, 0, 0],
  spine: [0.55, 0, 0],
  chest: [0.35, 0, 0],
  neck: [-0.5, 0, 0],
  shoulderL: [-1.75, 0, -0.42],
  elbowL: [-0.05, 0, 0],
  shoulderR: [-1.75, 0, 0.42],
  elbowR: [-0.05, 0, 0],
  hipL: [-1.1, 0, 0.12],
  kneeL: [1.5, 0, 0],
  hipR: [-0.5, 0, -0.12],
  kneeR: [1.2, 0, 0],
});

/** Both hands out to take hold. */
export const grabReach = s({ spine: [0.3, 0, 0], neck: [-0.35, 0.5, 0], shoulderL: [-1.55, 0, 0.2], elbowL: [-0.35, 0, 0], shoulderR: [-1.5, 0, -0.2], elbowR: [-0.4, 0, 0] });
/** Victim pressed overhead, knees bent to take the weight. */
export const grabLift = s({ root: [0, 0, 0], hips: [0, 0, 0], spine: [-0.1, 0, 0], neck: [-0.2, 0.3, 0], shoulderL: [-2.95, 0, 0.12], elbowL: [-0.1, 0, 0], shoulderR: [-2.95, 0, -0.12], elbowR: [-0.1, 0, 0], hipL: [-0.55, 0, 0.3], kneeL: [0.9, 0, 0], hipR: [-0.55, 0, -0.3], kneeR: [0.9, 0, 0] });
/** Leaning away from a weight swung on straight arms. */
export const grabSwing = s({ root: [-0.22, 0, 0], hips: [0, 0, 0], spine: [-0.05, 0, 0], chest: [0, 0, 0], neck: [0.1, 0, 0], shoulderL: [-1.45, 0, -0.42], elbowL: [-0.05, 0, 0], shoulderR: [-1.45, 0, 0.42], elbowR: [-0.05, 0, 0], hipL: [-0.45, 0, 0.35], kneeL: [0.8, 0, 0], hipR: [-0.1, 0, -0.35], kneeR: [0.7, 0, 0] });

const limp = (tilt: number, arms: number, legs: number, knees: number) =>
  s({ root: [tilt, 0, 0], hips: [0, 0, 0], spine: [-0.1, 0, 0], chest: [-0.1, 0, 0], neck: [-0.2, 0, 0], shoulderL: [arms, 0, 0.8], elbowL: [-0.2, 0, 0], shoulderR: [arms, 0, -0.8], elbowR: [-0.2, 0, 0], hipL: [-0.1, 0, legs], kneeL: [knees, 0, 0], hipR: [-0.1, 0, -legs], kneeR: [knees, 0, 0] });
/** Flat on their back in the air, sprawled. */
export const heldFlat = limp(-1.57, -1.2, 0.35, 0.3);
/** Turned head down, straight as a post. */
export const heldDown = limp(-3.14, -0.2, 0.18, 0.15);
/** Swung by the ankles: legs together, arms flung past the head. */
export const heldSwung = limp(-1.57, -2.9, 0.05, 0.05);
/** Folded round a blow from the front, or arched by one from behind. */
export const struckFront = s({ root: [-0.35, 0, 0], hips: [0, 0, 0], spine: [0.7, 0, 0], chest: [0.5, 0, 0], neck: [0.4, 0, 0], shoulderL: [-1.3, 0, 0.3], elbowL: [-0.4, 0, 0], shoulderR: [-1.3, 0, -0.3], elbowR: [-0.4, 0, 0], hipL: [-1.3, 0, 0.1], kneeL: [0.8, 0, 0], hipR: [-1.1, 0, -0.1], kneeR: [1, 0, 0] });
export const struckBack = s({ root: [0.35, 0, 0], hips: [0, 0, 0], spine: [-0.6, 0, 0], chest: [-0.55, 0, 0], neck: [-0.6, 0, 0], shoulderL: [0.6, 0, 0.9], elbowL: [-0.2, 0, 0], shoulderR: [0.6, 0, -0.9], elbowR: [-0.2, 0, 0], hipL: [0.4, 0, 0.15], kneeL: [0.9, 0, 0], hipR: [0.6, 0, -0.15], kneeR: [0.7, 0, 0] });
