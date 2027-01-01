import { makePose, mirrorPose, type PoseSpec } from '../helpers/pose';

// Poses for getting around. `root` is left neutral in the flight poses because the
// animator pitches and rolls the whole body to match its actual course.

const body = (spec: PoseSpec) => makePose(spec);

// --- At ease, when nobody is fighting
/** Standing tall, weight on the back leg, one hand resting behind the back. */
export const calm = body({
  hips: [0, -0.4, 0.04],
  spine: [-0.02, 0.05, -0.03],
  chest: [-0.05, 0.05, 0],
  neck: [0.04, 0.3, 0.05],
  shoulderL: [0.05, 0, 0.12],
  elbowL: [-0.22, 0, 0],
  shoulderR: [0.55, 0.5, -0.22],
  elbowR: [-1.25, 0, 0.75],
  hipL: [-0.22, 0.25, 0.08],
  kneeL: [0.3, 0, 0],
  footL: [-0.08, 0, 0],
  hipR: [0.06, -0.15, -0.12],
  kneeR: [0.08, 0, 0],
  footR: [-0.12, 0, 0],
});
/** Hanging in the air with folded arms. */
export const float = body({
  hips: [0, -0.25, 0],
  spine: [-0.02, 0.05, 0],
  chest: [-0.06, 0.05, 0],
  neck: [0.1, 0.15, 0.04],
  shoulderL: [-0.72, 0, 0.12],
  elbowL: [-1.5, 0, -1.15],
  shoulderR: [-0.62, 0, -0.12],
  elbowR: [-1.4, 0, 1.15],
  hipL: [-0.5, 0.05, 0.03],
  kneeL: [1.0, 0, 0],
  footL: [0.8, 0, 0],
  hipR: [0.05, -0.05, -0.03],
  kneeR: [0.2, 0, 0],
  footR: [0.95, 0, 0],
});

/** The winner: arms folded, chin up, already done with it. */
export const victory = body({
  hips: [0, -0.3, 0.03],
  spine: [-0.04, 0.05, 0],
  chest: [-0.1, 0.05, 0],
  neck: [-0.06, 0.25, 0.08],
  shoulderL: [-0.72, 0, 0.12],
  elbowL: [-1.5, 0, -1.15],
  shoulderR: [-0.62, 0, -0.12],
  elbowR: [-1.4, 0, 1.15],
  hipL: [-0.18, 0.25, 0.14],
  kneeL: [0.18, 0, 0],
  hipR: [0.05, -0.15, -0.16],
  kneeR: [0.06, 0, 0],
  footR: [-0.1, 0, 0],
});

// --- Jump
export const jumpRise = body({
  root: [0.16, 0, 0],
  hips: [0, -0.2, 0],
  spine: [0.02, 0, 0],
  chest: [-0.06, 0.12, 0],
  neck: [-0.2, 0.1, 0],
  shoulderL: [0.6, 0, 0.3],
  elbowL: [-0.25, 0, 0],
  shoulderR: [0.8, 0, -0.3],
  elbowR: [-0.2, 0, 0],
  hipL: [-1.6, 0, 0.06],
  kneeL: [2.1, 0, 0],
  footL: [0.7, 0, 0],
  hipR: [0.18, 0, -0.04],
  kneeR: [0.12, 0, 0],
  footR: [0.95, 0, 0],
});
export const jumpApex = body({
  root: [0.18, 0, 0],
  hips: [0, -0.3, 0],
  spine: [0.2, 0, 0],
  chest: [0.08, 0.15, 0],
  neck: [-0.3, 0.15, 0],
  shoulderL: [0.35, 0, 0.55],
  elbowL: [-0.35, 0, 0],
  shoulderR: [0.65, 0, -0.5],
  elbowR: [-0.3, 0, 0],
  hipL: [-1.5, 0.1, 0.1],
  kneeL: [2.1, 0, 0],
  footL: [0.7, 0, 0],
  hipR: [-0.35, -0.1, -0.1],
  kneeR: [1.9, 0, 0],
  footR: [0.9, 0, 0],
});
export const jumpFall = body({
  root: [0.1, 0, 0],
  hips: [0, -0.25, 0],
  spine: [0.12, 0, 0],
  chest: [0, 0.1, 0],
  neck: [0.12, 0.1, 0],
  shoulderL: [0.3, 0, 1],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.5, 0, -0.9],
  elbowR: [-0.3, 0, 0],
  hipL: [-0.95, 0, 0.08],
  kneeL: [1.25, 0, 0],
  footL: [0.5, 0, 0],
  hipR: [-0.1, 0, -0.08],
  kneeR: [0.5, 0, 0],
  footR: [0.7, 0, 0],
});
export const tuck = body({
  spine: [0.65, 0, 0],
  chest: [0.4, 0, 0],
  neck: [0.45, 0, 0],
  shoulderL: [-1.05, 0, 0.12],
  elbowL: [-1.35, 0, 0],
  shoulderR: [-1.05, 0, -0.12],
  elbowR: [-1.35, 0, 0],
  hipL: [-2.05, 0, 0.1],
  kneeL: [2.3, 0, 0],
  footL: [0.4, 0, 0],
  hipR: [-1.95, 0, -0.1],
  kneeR: [2.25, 0, 0],
  footR: [0.4, 0, 0],
});

// --- Landing
export const landSoft = body({
  root: [0.25, 0, 0],
  hips: [0, -0.35, 0],
  spine: [0.45, 0, 0],
  chest: [0.2, 0, 0],
  neck: [-0.65, 0.3, 0],
  shoulderL: [-0.75, 0, 0.15],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.95, 0, -0.45],
  elbowR: [-0.2, 0, 0],
  hipL: [-1.6, 0.2, 0.22],
  kneeL: [2, 0, 0],
  footL: [-0.4, 0, 0],
  hipR: [-0.75, -0.2, -0.3],
  kneeR: [1.95, 0, 0],
  footR: [-0.3, 0, 0],
});
/** One knee and one fist on the ground, other arm flung back. */
export const landHeavy = body({
  root: [0.45, 0, 0],
  hips: [0, 0.2, 0],
  spine: [0.4, 0.15, 0],
  chest: [0.25, 0.2, 0],
  neck: [-0.75, -0.2, 0],
  shoulderL: [1.15, 0, 0.85],
  elbowL: [-0.2, 0, 0],
  shoulderR: [-1.0, 0, -0.1],
  elbowR: [-0.12, 0, 0],
  hipL: [-2.0, 0.25, 0.25],
  kneeL: [1.75, 0, 0],
  footL: [-0.2, 0, 0],
  hipR: [-0.75, -0.2, -0.25],
  kneeR: [2.1, 0, 0],
  footR: [0.5, 0, 0],
});

// --- Flight
export const hover = body({
  root: [0.05, 0, 0],
  hips: [0, -0.4, 0],
  spine: [0.08, 0.05, 0],
  chest: [-0.02, 0.05, 0],
  neck: [-0.05, 0.3, 0],
  shoulderL: [-0.5, 0, 0.42],
  elbowL: [-1.35, 0, 0],
  shoulderR: [-0.15, 0, -0.5],
  elbowR: [-1.6, 0, 0],
  hipL: [-0.85, 0.15, 0.1],
  kneeL: [1.5, 0, 0],
  footL: [0.6, 0, 0],
  hipR: [0.08, -0.1, -0.1],
  kneeR: [0.38, 0, 0],
  footR: [0.8, 0, 0],
});
/** Cruising forward: chest open, arms trailing, one knee forward. */
export const glide = body({
  spine: [-0.05, 0, 0],
  chest: [-0.1, 0, 0],
  neck: [-0.5, 0, 0],
  shoulderL: [0.4, 0, 0.22],
  elbowL: [-0.18, 0, 0],
  shoulderR: [0.4, 0, -0.22],
  elbowR: [-0.18, 0, 0],
  hipL: [-0.5, 0, 0.03],
  kneeL: [1.1, 0, 0],
  footL: [0.85, 0, 0],
  hipR: [0.1, 0, -0.03],
  kneeR: [0.18, 0, 0],
  footR: [1, 0, 0],
});
/** Full speed: one straight line from fists to toes. */
export const streak = body({
  spine: [-0.1, 0, 0],
  chest: [-0.2, 0, 0],
  neck: [-0.85, 0, 0],
  shoulderL: [0.32, 0, 0.24],
  elbowL: [-0.12, 0, 0],
  shoulderR: [0.32, 0, -0.24],
  elbowR: [-0.12, 0, 0],
  hipL: [0.12, 0, 0.03],
  kneeL: [0.12, 0, 0],
  footL: [1.0, 0, 0],
  hipR: [0.02, 0, -0.03],
  kneeR: [0.5, 0, 0],
  footR: [1.0, 0, 0],
});
export const flyBack = body({
  spine: [0.28, 0, 0],
  chest: [0.18, 0, 0],
  neck: [-0.05, 0, 0],
  shoulderL: [-0.35, 0, 0.35],
  elbowL: [-0.4, 0, 0],
  shoulderR: [-0.15, 0, -0.4],
  elbowR: [-0.45, 0, 0],
  hipL: [-1.0, 0, 0.12],
  kneeL: [0.75, 0, 0],
  footL: [0.5, 0, 0],
  hipR: [-0.7, 0, -0.12],
  kneeR: [0.95, 0, 0],
  footR: [0.6, 0, 0],
});
export const flyUp = body({
  spine: [-0.1, 0, 0],
  chest: [-0.2, 0, 0],
  neck: [-0.4, 0, 0],
  shoulderL: [0.18, 0, 0.35],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.18, 0, -0.35],
  elbowR: [-0.3, 0, 0],
  hipL: [-0.9, 0, 0.05],
  kneeL: [1.5, 0, 0],
  footL: [0.8, 0, 0],
  hipR: [0.08, 0, -0.04],
  kneeR: [0.12, 0, 0],
  footR: [1.0, 0, 0],
});
export const flyDown = body({
  spine: [0.2, 0, 0],
  chest: [0.05, 0, 0],
  neck: [0.35, 0, 0],
  shoulderL: [0.25, 0, 0.8],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.4, 0, -0.75],
  elbowR: [-0.3, 0, 0],
  hipL: [-1.1, 0, 0.15],
  kneeL: [1.6, 0, 0],
  footL: [0.3, 0, 0],
  hipR: [-0.35, 0, -0.12],
  kneeR: [0.75, 0, 0],
  footR: [0.4, 0, 0],
});
/** Head-first drop behind a leading fist. */
export const meteor = body({
  root: [2.75, 0, 0],
  spine: [-0.08, 0.1, 0],
  chest: [-0.1, 0.25, 0],
  neck: [-0.35, -0.2, 0],
  shoulderL: [0.35, 0, 0.35],
  elbowL: [-0.5, 0, 0],
  shoulderR: [-3.0, 0, -0.05],
  elbowR: [-0.05, 0, 0],
  hipL: [-0.75, 0, 0.05],
  kneeL: [1.5, 0, 0],
  footL: [0.8, 0, 0],
  hipR: [0.1, 0, -0.04],
  kneeR: [0.15, 0, 0],
  footR: [1.0, 0, 0],
});

// --- Dashes
export const lunge = body({
  hips: [0, -0.15, 0],
  spine: [0.18, 0, 0],
  chest: [0.06, 0, 0],
  neck: [-0.8, 0.15, 0],
  shoulderL: [0.7, 0, 0.28],
  elbowL: [-0.15, 0, 0],
  shoulderR: [0.85, 0, -0.28],
  elbowR: [-0.12, 0, 0],
  hipL: [-1.6, 0, 0.05],
  kneeL: [1.75, 0, 0],
  footL: [0.1, 0, 0],
  hipR: [0.4, 0, -0.05],
  kneeR: [0.25, 0, 0],
  footR: [0.95, 0, 0],
});
/** Low slide to the character's left; mirrored for the right. */
export const slideL = body({
  root: [0.18, 0, -0.45],
  hips: [0, 0.1, 0],
  spine: [0.35, 0, 0.22],
  chest: [0.12, 0, 0.12],
  neck: [-0.35, 0, 0.18],
  shoulderL: [0.2, 0, 0.35],
  elbowL: [-0.25, 0, 0],
  shoulderR: [0.55, 0, -1],
  elbowR: [-0.2, 0, 0],
  hipL: [-1.45, 0.2, 0.5],
  kneeL: [2, 0, 0],
  footL: [-0.3, 0, 0],
  hipR: [-0.2, -0.1, -0.75],
  kneeR: [0.1, 0, 0],
  footR: [0.2, 0, 0.3],
});
export const slideR = mirrorPose(slideL);

/** Trailing legs used under punches and guards while airborne. */
export const airLegs = body({
  hipL: [-1.05, 0.1, 0.12],
  kneeL: [1.6, 0, 0],
  footL: [0.6, 0, 0],
  hipR: [0.25, -0.1, -0.1],
  kneeR: [0.8, 0, 0],
  footR: [0.9, 0, 0],
});

// --- Parry sidestep, authored for travel to the character's left; mirrored for the right.
/** The blow is brushed past while the weight drops toward the escape side. */
export const slipL = body({
  root: [0.05, 0, -0.35],
  hips: [0, -0.25, 0],
  spine: [0.3, -0.2, -0.3],
  chest: [0.1, -0.3, -0.15],
  neck: [-0.2, 0.5, 0.2],
  shoulderL: [-0.5, 0, 0.9],
  elbowL: [-0.7, 0, 0],
  shoulderR: [-1.55, 0, 0.35],
  elbowR: [-0.9, 0, 0],
  hipL: [-1.2, 0.2, 0.5],
  kneeL: [1.6, 0, 0],
  footL: [-0.4, 0, 0],
  hipR: [-0.1, 0, -0.35],
  kneeR: [0.5, 0, 0],
});
/** No-hands cartwheel: chest open, legs scissored wide. */
export const aerialL = body({
  hips: [0, -0.3, 0],
  spine: [-0.15, 0, -0.15],
  chest: [-0.25, 0, -0.1],
  neck: [-0.15, 0.25, 0],
  shoulderL: [-0.35, 0, 1.35],
  elbowL: [-0.35, 0, 0],
  shoulderR: [0.35, 0, -1.25],
  elbowR: [-0.45, 0, 0],
  hipL: [-0.55, 0, 1.0],
  kneeL: [0.25, 0, 0],
  footL: [0.8, 0, 0],
  hipR: [0.45, 0, -0.95],
  kneeR: [0.7, 0, 0],
  footR: [0.9, 0, 0],
});
/** Lands low and coiled, already aimed at the flank. */
export const coiledL = body({
  root: [0.2, 0, 0],
  hips: [0, -0.6, 0],
  spine: [0.35, -0.1, 0],
  chest: [0.1, -0.15, 0],
  neck: [-0.45, 0.75, 0],
  shoulderL: [-0.7, 0, 0.2],
  elbowL: [-0.5, 0, 0],
  shoulderR: [0.95, 0, -0.45],
  elbowR: [-0.35, 0, 0],
  hipL: [-1.55, 0.4, 0.3],
  kneeL: [1.9, 0, 0],
  footL: [-0.35, 0, 0],
  hipR: [-0.1, -0.1, -0.55],
  kneeR: [1.25, 0, 0],
  footR: [-0.4, 0, 0],
});

// --- Butterfly twist, out of a blow's way
/** The dip before it: chest down and arms flung back, ready to throw the body round. */
export const twistLoad = body({
  root: [0.75, 0, 0],
  spine: [0.25, 0, 0],
  neck: [-0.4, 0, 0],
  shoulderL: [0.4, 0, 1.2],
  elbowL: [-0.3, 0, 0],
  shoulderR: [0.4, 0, -1.2],
  elbowR: [-0.3, 0, 0],
  hipL: [-1.2, 0, 0.35],
  kneeL: [1.3, 0, 0],
  hipR: [-0.7, 0, -0.3],
  kneeR: [1.0, 0, 0],
});
/** Laid flat, face down, back arched: arms pulled in to turn fast, legs straight and split behind. */
export const twistFlat = body({
  root: [1.45, 0, 0],
  spine: [-0.15, 0, 0],
  chest: [-0.2, 0, 0],
  neck: [-0.45, 0, 0],
  shoulderL: [-0.9, 0, 0.35],
  elbowL: [-1.7, 0, 0],
  shoulderR: [-0.9, 0, -0.35],
  elbowR: [-1.7, 0, 0],
  hipL: [0.25, 0, 0.55],
  kneeL: [0.15, 0, 0],
  footL: [0.5, 0, 0],
  hipR: [0.3, 0, -0.45],
  kneeR: [0.25, 0, 0],
  footR: [0.5, 0, 0],
});
