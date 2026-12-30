import { Euler, Quaternion } from 'three';
import { clamp, easeInOut, lerp } from './math';
import { addJoint, jointOffset, makePose, type Joint, type Pose } from './pose';

// Walking and running built from where the feet are, not from drawn poses: a planted foot
// travels back exactly as fast as the body moves forward, so it never slides.

/** Thigh and shin are the same length. */
const BONE = 0.44;
/** Ankle to ball of the foot. */
const FOOT = 0.17;
/** Ankle height with the sole flat on the floor. */
const SOLE = 0.07;

export interface Gait {
  /** Distance covered by one full cycle, two steps. */
  stride: number;
  /** Share of the cycle each foot spends on the floor. */
  duty: number;
  /** Ground covered while a foot is planted. */
  sweep: number;
  /** How far ahead of the hips the foot lands. */
  reach: number;
  hipHeight: number;
  /** 0 walking, 1 running. */
  run: number;
  /** 0 up to a run, 1 at a full sprint. */
  sprint: number;
  back: boolean;
}

/** Ankle position relative to the floor under the hips, and the pitch of the foot (toes down is positive). */
interface Footing {
  z: number;
  y: number;
  pitch: number;
}

export const gaitFor = (speed: number, back: boolean): Gait => {
  const run = clamp((speed - 2) / 7, 0, 1);
  const sprint = clamp((speed - 11) / 8, 0, 1);
  const stride = 0.7 + Math.min(speed, 10.5) * 0.47 + Math.max(0, speed - 10.5) * 0.32;
  const sweep = Math.min(lerp(0.72, 0.92, run), stride * 0.6);
  return {
    stride,
    duty: sweep / stride,
    sweep,
    reach: sweep * (back ? 0.6 : lerp(0.48, 0.32, run)),
    // Low and level at speed: the ground goes by, the body glides.
    hipHeight: lerp(0.84, 0.8, run) - sprint * 0.08,
    run,
    sprint,
    back,
  };
};

const hermite = (a: number, b: number, slopeA: number, slopeB: number, t: number) => {
  const u = 1 - t;
  return a * (1 + 2 * t) * u * u + b * (3 - 2 * t) * t * t + slopeA * t * u * u - slopeB * t * t * u;
};

/** Smooth curve through unevenly spaced [time, value] keys with given end slopes. */
const curve = (keys: readonly [number, number][], start: number, end: number, t: number) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const slope = (k: number) => {
    if (k === 0) return start;
    if (k === keys.length - 1) return end;
    return (keys[k + 1][1] - keys[k - 1][1]) / (keys[k + 1][0] - keys[k - 1][0]);
  };
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  const span = t1 - t0;
  return hermite(a, b, slope(i) * span, slope(i + 1) * span, (t - t0) / span);
};

const planted = (g: Gait, s: number): Footing => {
  // The heel peels off first; the ball of the foot stays where it landed.
  const push = (g.back ? 0.35 : lerp(0.6, 0.95, g.run)) * easeInOut(clamp((s - 0.35) / 0.65, 0, 1));
  const ball = g.reach + FOOT - g.sweep * s;
  return { z: ball - FOOT * Math.cos(push), y: SOLE + FOOT * Math.sin(push), pitch: push };
};

/** Where one foot is at `phase` of its own cycle, 0 being touchdown. */
export const footing = (g: Gait, phase: number): Footing => {
  const p = phase - Math.floor(phase);
  if (p < g.duty) return planted(g, p / g.duty);
  const t = (p - g.duty) / (1 - g.duty);
  const off = planted(g, 1);
  const kick = (g.back ? 0.35 : 1) * lerp(0.3, 1, g.run) * (1 + g.sprint * 0.12);
  // Entering and leaving the floor at floor speed keeps the push and the landing fluid.
  const drag = -Math.min(2, (g.sweep * (1 - g.duty)) / g.duty);
  return {
    // Heel kick, pass under the hips, knee drive, reach.
    z: curve([[0, off.z], [0.24, off.z - 0.04], [0.5, -0.08], [0.76, g.reach + 0.12], [1, g.reach]], drag, drag, t),
    y: Math.max(SOLE, curve([[0, off.y], [0.24, SOLE + 0.46 * kick], [0.5, SOLE + 0.38 * kick], [0.76, SOLE + 0.24 * kick], [1, SOLE]], 0.6 * kick, -0.5 * kick, t)),
    pitch: curve([[0, off.pitch], [0.24, 1.3 * kick], [0.5, 0.75 * kick], [0.78, -0.1], [1, 0]], 0, 0, t),
  };
};

/** Hip height above the floor: sinks onto the planted leg, floats between steps. */
export const hipHeight = (g: Gait, phase: number) =>
  g.hipHeight - Math.cos((phase - g.duty / 2) * Math.PI * 4) * lerp(0.012, 0.03, g.run) * (1 - g.sprint * 0.55);

const angles = new Euler();
const spare = new Quaternion();
const rotation = (out: Quaternion, x: number, y: number, z: number) => out.setFromEuler(angles.set(x, y, z));

/** Bends one leg so its foot meets its target. `frame` turns pelvis space into the upright line of travel. */
const solveLeg = (out: Pose, side: 'L' | 'R', foot: Footing, hip: number, frame: Quaternion, run: number) => {
  const drop = hip - foot.y;
  const length = clamp(Math.hypot(foot.z, drop), 0.12, BONE * 2 - 0.004);
  const bend = Math.acos(length / (BONE * 2));
  const thigh = Math.atan2(foot.z, drop) + bend;
  const inward = (side === 'L' ? -1 : 1) * run * 0.07;
  angles.setFromQuaternion(rotation(spare, -thigh, 0, inward).premultiply(frame));
  out.set([angles.x, angles.y, angles.z], jointOffset(`hip${side}`));
  out.set([bend * 2, 0, 0], jointOffset(`knee${side}`));
  out.set([foot.pitch + thigh - bend * 2, 0, 0], jointOffset(`foot${side}`));
};

/**
 * Writes both legs of a stride. Left foot lands at phase 0, right at a half.
 * Whatever lean and turn the pose already gives the pelvis is taken back out of the legs.
 */
export const strideLegs = (out: Pose, g: Gait, phase: number) => {
  const root = jointOffset('root');
  const hips = jointOffset('hips');
  const pelvis = rotation(new Quaternion(), out[root], out[root + 1], out[root + 2]);
  pelvis.multiply(rotation(spare, out[hips], out[hips + 1], out[hips + 2]));
  const frame = pelvis.invert().multiply(rotation(spare, 0, out[root + 1], out[root + 2]));
  const hip = hipHeight(g, phase);
  solveLeg(out, 'L', footing(g, phase), hip, frame, g.run);
  solveLeg(out, 'R', footing(g, phase + 0.5), hip, frame, g.run);
  return out;
};

/** Share of the legs' turn that the shoulders keep when moving sideways, and the same with hands up. */
const FOLLOW = 0.5;
const FOLLOW_GUARDED = 0.25;

/**
 * Turns a stride by `twist` toward its direction of travel. The body unwinds gradually from the
 * hips up: shoulders come part of the way round and the eyes stay on the opponent.
 */
export const turnStride = (upper: Pose, twist: number, guarded: number) => {
  const follow = lerp(FOLLOW, FOLLOW_GUARDED, guarded);
  // The lean goes where the legs go. Above the turned hips, a forward bend is a bend along the travel.
  const root = jointOffset('root');
  const lean = upper[root] * (1 - Math.cos(twist));
  addJoint(upper, 'root', -lean, twist);
  addJoint(upper, 'spine', lean * 0.8, -twist * (1 - follow) * 0.6);
  addJoint(upper, 'chest', 0, -twist * (1 - follow) * 0.4);
  addJoint(upper, 'neck', -lean * 0.4, -twist * follow);
};

/**
 * Torso and arms for a stride. The body stays quiet while the legs do the work: loose arms
 * low at the sides when running, both trailing behind a deep lean at a sprint.
 */
export const strideUpper = (g: Gait, phase: number): Pose => {
  // Slightly after the feet, as the upper body follows the legs.
  const swing = Math.cos((phase - 0.04) * Math.PI * 2);
  const power = lerp(0.3, 0.55, g.run) * (1 - g.sprint * 0.6) * (g.back ? 0.6 : 1);
  const trail = easeInOut(g.sprint);
  const lean = g.back ? -0.04 : 0.03 + g.run * 0.2 + trail * 0.34;
  const flutter = Math.sin(phase * Math.PI * 4) * 0.05 * trail;
  const arm = (side: 1 | -1): [number, number, number] => {
    const back = swing * side;
    return [lerp(0.1 + g.run * 0.2 + back * 0.75 * power, 0.72 + back * 0.08 + flutter, trail), 0, side * lerp(0.16, 0.26, trail)];
  };
  // The forward arm folds a little more than the one behind.
  const elbow = (side: 1 | -1): [number, number, number] => [lerp(-0.35 - g.run * 0.3 + swing * side * 0.35 * power, -0.14 - flutter, trail), 0, 0];
  const turn = swing * power;
  const sway = Math.sin(phase * Math.PI * 2) * 0.03 * power;
  const joints: Partial<Record<Joint, [number, number, number]>> = {
    root: [lean, 0, 0],
    hips: [0, -0.16 * turn, sway],
    spine: [0.06 + g.run * 0.06 + trail * 0.1, 0.12 * turn, -sway],
    chest: [0.04 + trail * 0.06, 0.2 * turn, -sway * 0.5],
    // Eyes stay level and forward whatever the body does.
    neck: [-lean * 0.8 - 0.08 - trail * 0.12, -0.18 * turn, sway * 0.5],
    shoulderL: arm(1),
    elbowL: elbow(1),
    shoulderR: arm(-1),
    elbowR: elbow(-1),
  };
  return makePose(joints);
};
