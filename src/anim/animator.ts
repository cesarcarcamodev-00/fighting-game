import { Vector3 } from 'three';
import { AIR_MOVES, MOVE, MOVES, SIDESTEP, type MoveId } from '../config/tuning';
import { sampleClip, strikeClip, type Key } from '../helpers/clip';
import { gaitFor, hipHeight, strideLegs, strideUpper, turnStride } from '../helpers/gait';
import { clamp, damp, easeIn, easeInOut, easeOut, wrapAngle } from '../helpers/math';
import { addJoint, mixJoints, mirrorPose, mixPose, POSE_SIZE, type Joint, type Pose } from '../helpers/pose';
import { toLocal } from '../helpers/spatial';
import type { Fighter } from '../sim/fighter';
import * as M from './movePoses';
import * as P from './poses';

const attackClips: Record<MoveId, Key[]> = {
  jab: strikeClip(MOVES.jab, P.jabWind, P.jabHit, P.stance),
  cross: strikeClip(MOVES.cross, P.crossWind, P.crossHit, P.stance),
  roundhouse: strikeClip(MOVES.roundhouse, P.roundhouseWind, P.roundhouseHit, P.stance),
  gutKick: strikeClip(MOVES.gutKick, P.gutKickWind, P.gutKickHit, P.stance),
  heelKick: strikeClip(MOVES.heelKick, P.heelKickWind, P.heelKickHit, P.stance),
  dashStrike: strikeClip(MOVES.dashStrike, P.dashStrikeWind, P.dashStrikeHit, P.stance),
  heavy: strikeClip(MOVES.heavy, P.heavyWind, P.heavyHit, P.stance),
  finisher: strikeClip(MOVES.finisher, P.launchKickWind, P.launchKickHit, P.stance),
  grab: strikeClip(MOVES.grab, P.stance, P.grabReach, P.stance),
  airKnee: strikeClip(MOVES.airKnee, P.airKneeWind, P.airKneeHit, M.hover),
  airKick: strikeClip(MOVES.airKick, P.airKickWind, P.airKickHit, M.hover),
  spike: strikeClip(MOVES.spike, P.spikeWind, P.spikeHit, M.hover),
  launcher: strikeClip(MOVES.launcher, P.heavyWind, P.airKickHit, P.stance),
  sweep: strikeClip(MOVES.sweep, P.roundhouseWind, P.heelKickHit, P.stance),
};

/** The grabber's side of each finisher, in the order of `GRABS`. */
const grabClips: Key[][] = [
  [
    { frame: 0, pose: P.grabReach },
    { frame: 8, pose: P.grabReach },
    { frame: 22, pose: P.grabLift, ease: easeOut },
    { frame: 46, pose: P.grabLift },
    { frame: 54, pose: P.spikeWind },
    { frame: 66, pose: P.spikeHit, ease: easeIn },
    { frame: 78, pose: P.spikeHit },
    { frame: 92, pose: P.stance },
  ],
  [
    { frame: 0, pose: P.grabReach },
    { frame: 14, pose: P.grabSwing },
    { frame: 62, pose: P.grabSwing },
    { frame: 68, pose: P.grabLift, ease: easeOut },
    { frame: 78, pose: P.grabLift },
    { frame: 90, pose: P.stance },
  ],
  [
    { frame: 0, pose: P.grabReach },
    { frame: 8, pose: P.jabWind },
    { frame: 14, pose: P.crossHit, ease: easeIn },
    { frame: 22, pose: P.roundhouseWind },
    { frame: 28, pose: P.roundhouseHit, ease: easeIn },
    { frame: 33, pose: P.roundhouseHit },
    { frame: 39, pose: P.airKickWind },
    { frame: 42, pose: P.airKickHit, ease: easeIn },
    { frame: 47, pose: P.airKickHit },
    { frame: 53, pose: P.airKneeWind },
    { frame: 56, pose: P.airKneeHit, ease: easeIn },
    { frame: 61, pose: P.airKneeHit },
    { frame: 70, pose: P.spikeWind, ease: easeOut },
    { frame: 76, pose: P.spikeHit, ease: easeIn },
    { frame: 90, pose: P.spikeHit },
    { frame: 104, pose: P.stance },
  ],
];
/** The other side of each, keyed to the same frames. Nothing loops, so the body never flickers. */
const grabbedClips: Key[][] = [
  [
    { frame: 0, pose: P.hitBody },
    { frame: 8, pose: P.hitBody },
    { frame: 22, pose: P.heldFlat },
    { frame: 46, pose: P.heldFlat },
    { frame: 54, pose: P.heldDown },
    { frame: 92, pose: P.heldDown },
  ],
  [
    { frame: 0, pose: P.hitBody },
    { frame: 14, pose: P.heldSwung },
    { frame: 90, pose: P.heldSwung },
  ],
  [
    { frame: 0, pose: P.hitBody },
    { frame: 10, pose: P.hitHead },
    { frame: 22, pose: P.launched },
    { frame: 27, pose: P.launched },
    { frame: 29, pose: P.struckFront, ease: easeOut },
    { frame: 41, pose: P.launched },
    { frame: 43, pose: P.struckBack, ease: easeOut },
    { frame: 55, pose: P.launched },
    { frame: 57, pose: P.hitHead, ease: easeOut },
    { frame: 68, pose: P.heldFlat },
    { frame: 75, pose: P.heldFlat },
    { frame: 78, pose: P.struckFront, ease: easeOut },
    { frame: 104, pose: P.heldFlat },
  ],
];

/** Frame of a slip on which the flip is over and the feet are skidding. */
export const SLIDE_AT = 11;
// A sliding side flip: turn over low to the side, then skid out of it into the next blow.
const sidestepKeys: Key[] = [
  { frame: 0, pose: M.landSoft },
  { frame: 3, pose: M.tuck, ease: easeOut },
  { frame: 8, pose: M.tuck },
  { frame: SLIDE_AT, pose: M.skidL, ease: easeOut },
  { frame: 16, pose: M.skidL },
  { frame: SIDESTEP.frames, pose: M.coiledL },
];
const sidestepClips = {
  left: sidestepKeys,
  right: sidestepKeys.map((key) => ({ ...key, pose: mirrorPose(key.pose) })),
};
const getupClip: Key[] = [
  { frame: 0, pose: P.down },
  { frame: 9, pose: M.landSoft, ease: easeOut },
  { frame: 20, pose: P.stance },
];
const koClip: Key[] = [
  { frame: 0, pose: P.launched },
  { frame: 40, pose: P.down, ease: easeIn },
];

const LEGS: Joint[] = ['hipL', 'kneeL', 'footL', 'hipR', 'kneeR', 'footR'];
const ARMS: Joint[] = ['shoulderL', 'elbowL', 'shoulderR', 'elbowR'];
/** States whose legs hang and trail when performed off the ground. */
const AIR_LEGS = new Set(['attack', 'guard', 'blockstun', 'stagger', 'hit']);

/** Strikes whose legs are part of the blow, so they keep them in the air. */
const KICKS = new Set<MoveId>([...AIR_MOVES, 'dashStrike', 'roundhouse', 'gutKick', 'heelKick', 'finisher', 'launcher', 'sweep']);
/** States that bring the hands up. */
const FIGHTING = new Set(['attack', 'guard', 'blockstun', 'stagger', 'hit', 'launched', 'sidestep', 'vanish', 'chase', 'grab', 'grabbed']);
/** Seconds the hands stay up after the last of them. */
const WARY = 1.6;

type DashKind = 'forward' | 'back' | 'left' | 'right';

interface Spin {
  axis: 0 | 1 | 2;
  turns: number;
  time: number;
  length: number;
}

/** Turns a fighter's simulation state into a pose: clip or cycle, then spins and physical layers. */
export class Animator {
  /** Final pose, layers included. */
  readonly pose: Pose = P.stance.slice();
  /** Height the body is carried off the floor by a flip. */
  hop = 0;
  /** Squash and stretch along the body: above 1 is taller and thinner. */
  stretch = 1;
  /** Hip height the stride asks for, and how much it is in charge. */
  readonly ride = { height: 0, weight: 0 };
  /** True on the frame a running foot lands. */
  footfall = false;
  private gait = gaitFor(0, false);
  private stretchSpeed = 0;
  private base: Pose = P.stance.slice();
  private from: Pose = P.stance.slice();
  private target: Pose = new Float32Array(POSE_SIZE);
  private scratch: Pose = new Float32Array(POSE_SIZE);
  private serial = -1;
  private blendTime = 1;
  private blendLength = 0.1;
  private stride = 0;
  private twist = 0;
  /** 0 at ease, 1 in fighting stance. */
  private alert = 0;
  private sinceFight = WARY;
  /** Set on the winner, who then settles into a pose. */
  victorious = false;
  private pride = 0;
  private backpedal = false;
  private clock = Math.random() * 10;
  private spin: Spin | null = null;
  private dashKind: DashKind = 'forward';
  private held = false;
  private landing: { pose: Pose; time: number; hold: number } | null = null;
  private airborne = false;
  private lastYaw = 0;
  private bank = 0;
  /** Local velocity that trails the real one; the gap between them is felt acceleration. */
  private trailing = new Vector3();
  private local = new Vector3();
  private kick = { x: 0, z: 0, vx: 0, vz: 0 };

  /** Hands down for the face-off before a round. */
  atEase() {
    this.sinceFight = WARY;
    this.alert = this.pride = 0;
    this.victorious = false;
  }

  /** Straight into the fighting stance. */
  ready() {
    this.sinceFight = 0;
  }

  /** Knock the upper body away from a hit travelling along `dir`. */
  impulse(dir: Vector3, yaw: number, strength: number) {
    const push = toLocal(dir, yaw);
    this.kick.vx += push.z * strength * 9;
    this.kick.vz -= push.x * strength * 9;
  }

  jump(leap: boolean) {
    this.stretchSpeed += leap ? 5.5 : 4;
    if (leap) this.whirl(0, 1, 0.5);
  }

  takeoff() {
    this.stretchSpeed += 4;
    this.whirl(1, 1, 0.42);
  }

  land(f: Fighter, power: number) {
    if (f.state === 'ko') return;
    this.stretchSpeed -= 2 + power * 5;
    const speed = Math.hypot(f.vel.x, f.vel.z);
    if (power >= 0.75) this.landing = { pose: M.landHeavy, time: 0, hold: 0.32 };
    else if (speed > 13 && power > 0.3) this.whirl(0, 1, 0.4);
    else this.landing = { pose: M.landSoft, time: 0, hold: 0.04 + power * 0.1 };
  }

  /** Whole-body flip about the hips. Always whole turns, so it ends where it began. */
  private whirl(axis: Spin['axis'], turns: number, length: number) {
    this.spin = { axis, turns, time: 0, length };
  }

  update(f: Fighter, alpha: number, dt: number) {
    this.clock += dt;
    this.sinceFight = FIGHTING.has(f.state) ? 0 : this.sinceFight + dt;
    // Hands come up at once and are lowered without hurry.
    this.alert = this.sinceFight < WARY ? damp(this.alert, 1, 20, dt) : damp(this.alert, 0, 3.5, dt);
    this.pride = damp(this.pride, this.victorious ? 1 : 0, 5, dt);
    toLocal(f.vel, f.yaw, this.local);
    if (f.serial !== this.serial) this.enter(f);
    if (this.airborne !== !f.grounded) {
      this.airborne = !f.grounded;
      if (f.state === 'idle') this.restartBlend(this.airborne ? 0.08 : 0.12);
    }
    this.blendTime += dt;

    this.ride.weight = 0;
    this.footfall = false;
    this.sample(f, f.frame + alpha, dt);
    const ownLegs = f.state === 'attack' && KICKS.has(f.move);
    if (this.airborne && AIR_LEGS.has(f.state) && !ownLegs) {
      mixJoints(this.target, M.airLegs, LEGS, 0.8);
    }
    mixPose(this.base, this.from, this.target, easeOut(clamp(this.blendTime / this.blendLength, 0, 1)));
    this.pose.set(this.base);
    this.layer(f, dt);
    return this.pose;
  }

  private restartBlend(length: number) {
    this.from.set(this.base);
    // Unwind whole turns so blends take the short way round.
    for (let i = 0; i < 3; i++) this.from[i] = wrapAngle(this.from[i]);
    this.blendTime = 0;
    this.blendLength = length;
  }

  private enter(f: Fighter) {
    this.serial = f.serial;
    this.restartBlend(this.blendFor(f));
    if (f.state !== 'idle' && f.state !== 'boost') {
      this.spin = null;
      this.landing = null;
    }
    if (f.state === 'dash') {
      const dir = toLocal(f.dashDir, f.yaw);
      if (Math.abs(dir.x) > Math.abs(dir.z) * 1.1) this.dashKind = dir.x > 0 ? 'left' : 'right';
      else this.dashKind = dir.z < -0.2 ? 'back' : 'forward';
      if (this.dashKind === 'back') this.whirl(0, -1, 0.3);
      else if (this.dashKind !== 'forward' && !f.grounded) this.whirl(2, this.dashKind === 'left' ? -1 : 1, 0.3);
    } else if (f.state === 'attack' && f.move === 'heelKick') {
      this.whirl(1, 1, (MOVES.heelKick.startup - 1) / 60);
    } else if (f.state === 'chase') {
      this.dashKind = 'forward';
    } else if (f.state === 'attack' && f.move === 'airKick') {
      this.whirl(1, 1, (MOVES.airKick.startup - 1) / 60);
    } else if (f.state === 'launched' && !(this.held && (f.vel.y < 0 || f.pos.y < 2))) {
      // Driven into the floor out of a grab, they go straight down with no flip.
      this.whirl(0, -1, 0.7);
    } else if (f.state === 'sidestep') {
      this.whirl(2, f.orbit.side > 0 ? 1 : -1, SLIDE_AT / 60);
    } else if (f.state === 'vanish') {
      this.whirl(1, 1, 0.12);
    }
    this.held = f.state === 'grabbed';
  }

  private blendFor(f: Fighter) {
    if (f.state === 'attack') return 0.05;
    if (f.state === 'hit' || f.state === 'stagger' || f.state === 'blockstun') return 0.03;
    if (f.state === 'ko' || f.state === 'dash' || f.state === 'chase' || f.state === 'sidestep' || f.state === 'launched') return 0.06;
    return 0.16;
  }

  private sample(f: Fighter, frame: number, dt: number) {
    const out = this.target;
    switch (f.state) {
      case 'idle':
        if (f.flying) this.flight(f);
        else if (f.grounded) this.run(f, dt, 0);
        else this.jumpArc(f);
        break;
      case 'wallrun':
        this.wallRun(f, dt);
        break;
      case 'boost':
        if (f.grounded) this.run(f, dt, 1);
        else this.flight(f);
        break;
      case 'dive':
        mixPose(out, M.tuck, M.meteor, easeOut(clamp(frame / 9, 0, 1)));
        break;
      case 'dash':
      case 'chase':
        this.dash(f, frame);
        break;
      case 'attack':
        sampleClip(out, attackClips[f.move], frame);
        if (f.rushing) this.leanIntoRush(f);
        break;
      case 'guard':
        out.set(P.guard);
        if (f.grounded) this.stepOut(f, dt, clamp(Math.hypot(this.local.x, this.local.z) / 1.6, 0, 1), 1);
        break;
      case 'blockstun':
        mixPose(out, P.guard, P.hitHead, 0.25 * clamp(1 - frame / 12, 0, 1));
        break;
      case 'sidestep':
        // Circling to a higher angle carries the fighter toward their own right.
        sampleClip(out, f.orbit.side > 0 ? sidestepClips.right : sidestepClips.left, frame);
        break;
      case 'launched':
        // Put straight into the floor by a grab, they are already lying there.
        if (f.floored && f.grounded) {
          out.set(P.down);
          break;
        }
        out.set(P.launched);
        addJoint(out, 'root', -clamp(f.vel.length() / 18, 0, 1) * 0.9);
        break;
      case 'grab':
        sampleClip(out, grabClips[f.grabKind], frame);
        break;
      case 'grabbed':
        // Whoever holds them sets the finisher; both count frames together.
        sampleClip(out, grabbedClips[f.grabKind], frame);
        break;
      case 'down':
        out.set(P.down);
        break;
      case 'getup':
        sampleClip(out, getupClip, frame);
        break;
      case 'stagger':
        out.set(P.stagger);
        addJoint(out, 'chest', 0, 0, Math.sin(frame * 0.3) * 0.12);
        break;
      case 'vanish':
        out.set(M.landSoft);
        break;
      case 'hit':
        mixPose(out, f.serial % 2 === 0 ? P.hitBody : P.hitHead, P.stance, easeIn(clamp(frame / f.duration, 0, 1)));
        break;
      case 'ko':
        sampleClip(out, koClip, frame);
        break;
    }
  }

  /** Tips along the climb or drop and rolls into the curve. */
  private leanIntoRush(f: Fighter) {
    const share = clamp(f.vel.length() / 20, 0, 1);
    const climb = this.local.y / (this.local.length() || 1);
    addJoint(this.target, 'root', -climb * 0.8 * share, 0, clamp(-this.local.x / 26, -1, 1) * 0.6);
  }

  /** Legs follow the direction of travel while the torso keeps facing where the fighter looks. */
  private run(f: Fighter, dt: number, sprint: number) {
    const out = this.target;
    const speed = Math.hypot(this.local.x, this.local.z);
    const amount = clamp(speed / 2.4, 0, 1);
    mixPose(out, M.calm, P.stance, this.alert);
    mixPose(out, out, M.victory, this.pride);
    const breathe = Math.sin(this.clock * 3.1);
    addJoint(out, 'chest', breathe * 0.04);
    addJoint(out, 'shoulderL', breathe * 0.07);
    addJoint(out, 'shoulderR', breathe * 0.05);
    addJoint(out, 'kneeL', 0.06 + breathe * 0.06);
    addJoint(out, 'kneeR', 0.06 + breathe * 0.06);
    this.stepOut(f, dt, amount, 0.3 * this.alert * (1 - sprint));
  }

  /** Lays a walking or running stride over the current target. `guarded` is how much the arms hold their pose. */
  private stepOut(f: Fighter, dt: number, amount: number, guarded: number) {
    const out = this.target;
    if (amount < 0.04) {
      this.twist = damp(this.twist, 0, 10, dt);
      return;
    }
    // Hysteresis stops the stride flickering between forward and backward on a pure strafe.
    const angle = Math.atan2(this.local.x, this.local.z);
    this.backpedal = Math.abs(angle) > (this.backpedal ? 1.45 : 1.9);
    const heading = this.backpedal ? wrapAngle(angle + Math.PI) : angle;
    this.twist = damp(this.twist, clamp(heading, -Math.PI / 2, Math.PI / 2), 14, dt);

    const speed = Math.hypot(this.local.x, this.local.z);
    this.gait = gaitFor(speed, this.backpedal);
    const before = this.stride;
    // The cycle advances with distance covered, which keeps the feet from skating.
    this.stride += ((speed * dt) / this.gait.stride) * (this.backpedal ? -1 : 1);
    this.footfall = Math.floor(before * 2) !== Math.floor(this.stride * 2);

    const upper = strideUpper(this.gait, this.stride);
    turnStride(upper, this.twist, guarded);
    mixJoints(upper, out, ARMS, guarded);
    mixPose(out, out, upper, easeInOut(amount));
    this.ride.weight = easeInOut(amount);
    if (f.state === 'boost') addJoint(out, 'root', 0, 0, this.bank * 0.5);
  }

  /** Legs are solved last, once the lean of the body is known, so the feet still meet the floor. */
  private plantFeet() {
    if (this.ride.weight === 0) return;
    this.ride.weight *= clamp(this.blendTime / this.blendLength, 0, 1);
    this.scratch.set(this.pose);
    strideLegs(this.scratch, this.gait, this.stride);
    mixJoints(this.pose, this.scratch, LEGS, this.ride.weight);
    this.ride.height = hipHeight(this.gait, this.stride);
  }

  /** A sprint on a wall: the stride of the run, with the body laid out so the feet meet the face. */
  private wallRun(f: Fighter, dt: number) {
    const speed = f.vel.length();
    this.local.set(0, 0, Math.max(speed, 9));
    this.target.set(P.stance);
    this.stepOut(f, dt, 1, 0);
    const share = Math.abs(f.wallAlong);
    const side = toLocal(f.wallNormal, f.yaw).x;
    addJoint(this.target, 'root', -0.7 * (1 - share), 0, -side * 0.65 * share);
  }

  private jumpArc(f: Fighter) {
    const t = clamp(f.vel.y / 11, -1, 1);
    if (t > 0) mixPose(this.target, M.jumpApex, M.jumpRise, easeInOut(t));
    else mixPose(this.target, M.jumpApex, M.jumpFall, easeInOut(-t));
    addJoint(this.target, 'root', clamp(this.local.z * 0.018, -0.3, 0.35), 0, clamp(-this.local.x * 0.018, -0.3, 0.3));
  }

  /** Blends directional flight poses, then pitches the body along its real course. */
  private flight(f: Fighter) {
    const out = this.target;
    const { x: side, y: climb, z: forward } = this.local;
    const speed = this.local.length();
    const share = (v: number) => clamp(v / 12, 0, 1);

    mixPose(out, M.float, M.hover, this.alert * (1 - this.pride));
    const drift = Math.sin(this.clock * 2.3) * (1 - clamp(speed / 6, 0, 1));
    addJoint(out, 'hipL', drift * 0.12);
    addJoint(out, 'kneeR', drift * 0.14);
    addJoint(out, 'shoulderL', drift * 0.08);
    addJoint(out, 'shoulderR', -drift * 0.06);

    mixPose(out, out, M.flyDown, share(-climb) * 0.9);
    mixPose(out, out, M.flyUp, share(climb) * 0.9);
    mixPose(out, out, M.flyBack, share(-forward));
    mixPose(out, out, M.glide, share(forward));
    const rush = clamp((speed - MOVE.flySpeed) / 10, 0, 1) * share(forward + Math.abs(climb));
    mixPose(out, out, M.streak, rush);

    // Cruising tips halfway into the course; full speed lines the body up with it.
    const run = Math.max(0, forward);
    const course = Math.PI / 2 - Math.atan2(climb, Math.max(run, 0.01));
    const pitch = clamp(speed / 14, 0, 1) * (run > 1 || rush > 0 ? 0.55 + rush * 0.4 : 0);
    addJoint(out, 'root', clamp(course, 0, 2.7) * pitch - clamp(-forward / 14, 0, 1) * 0.35, 0, clamp(-side / 16, -1, 1) * 0.5);
    addJoint(out, 'hipL', 0, 0, clamp(-side / 16, -1, 1) * 0.35);
    addJoint(out, 'hipR', 0, 0, clamp(-side / 16, -1, 1) * 0.35);
    // Prone, rolling into a turn is a twist about the spine.
    if (f.state === 'boost') addJoint(out, 'root', 0, this.bank * rush, this.bank * (1 - rush) * 0.6);
  }

  private dash(f: Fighter, frame: number) {
    const out = this.target;
    if (this.dashKind === 'forward') {
      const climb = this.local.y / (this.local.length() || 1);
      mixPose(out, M.lunge, M.streak, f.grounded ? 0 : clamp(frame / 7, 0, 1));
      addJoint(out, 'root', f.grounded ? 0.72 : clamp(1.35 - Math.asin(clamp(climb, -1, 1)), 0, 2.7));
      return;
    }
    if (this.dashKind !== 'back' && f.grounded) {
      out.set(this.dashKind === 'left' ? M.slideL : M.slideR);
      return;
    }
    // Tight through the flip, opening up to spot the landing.
    mixPose(out, M.tuck, f.grounded ? M.landSoft : M.hover, easeInOut(clamp((frame - 9) / 7, 0, 1)));
  }

  private layer(f: Fighter, dt: number) {
    const turn = wrapAngle(f.yaw - this.lastYaw) / Math.max(dt, 1 / 240);
    this.lastYaw = f.yaw;
    this.bank = damp(this.bank, clamp(-turn * 0.28, -1.1, 1.1), 8, dt);

    // Lean into starts, stops and turns; loose limbs lag behind.
    const free = f.state === 'idle' || f.state === 'boost' || f.state === 'guard';
    const pullX = this.local.x - this.trailing.x;
    const pullY = this.local.y - this.trailing.y;
    const pullZ = this.local.z - this.trailing.z;
    this.trailing.lerp(this.local, 1 - Math.exp(-9 * dt));
    if (free) {
      addJoint(this.pose, 'root', clamp(pullZ * 0.045, -0.4, 0.35), 0, clamp(-pullX * 0.04, -0.35, 0.35));
      const lag = clamp(pullZ * 0.05, -0.5, 0.5);
      const lift = clamp(-pullY * 0.04, -0.25, 0.6);
      addJoint(this.pose, 'shoulderL', lag, 0, lift);
      addJoint(this.pose, 'shoulderR', lag, 0, -lift);
    }

    this.plantFeet();

    const k = this.kick;
    const step = Math.min(dt, 1 / 30);
    k.vx += (-k.x * 190 - k.vx * 15) * step;
    k.vz += (-k.z * 190 - k.vz * 15) * step;
    k.x += k.vx * step;
    k.z += k.vz * step;
    addJoint(this.pose, 'spine', k.x * 0.5, 0, k.z * 0.5);
    addJoint(this.pose, 'chest', k.x * 0.5, 0, k.z * 0.4);
    addJoint(this.pose, 'neck', k.x * 0.9, 0, k.z * 0.6);

    this.stretchSpeed += ((1 - this.stretch) * 420 - this.stretchSpeed * 24) * step;
    this.stretch = clamp(this.stretch + this.stretchSpeed * step, 0.8, 1.2);

    this.applyLanding(f, dt);
    this.applySpin(f, dt);
  }

  private applyLanding(f: Fighter, dt: number) {
    if (!this.landing) return;
    const l = this.landing;
    l.time += dt;
    const settle = 0.2;
    // Moving off releases the pose early, so landings never feel like a stall.
    if (Math.hypot(this.local.x, this.local.z) > 5) l.hold = Math.min(l.hold, l.time);
    const weight = Math.min(clamp(l.time / 0.045, 0, 1), 1 - easeInOut(clamp((l.time - l.hold) / settle, 0, 1)));
    if (!f.grounded || l.time > l.hold + settle) this.landing = null;
    else {
      mixPose(this.pose, this.pose, l.pose, weight);
      this.ride.weight *= 1 - weight;
    }
  }

  private applySpin(f: Fighter, dt: number) {
    this.hop = 0;
    if (!this.spin) return;
    this.ride.weight = 0;
    const s = this.spin;
    s.time += dt;
    const t = s.time / s.length;
    if (t >= 1) {
      this.spin = null;
      return;
    }
    const arc = Math.sin(t * Math.PI);
    // Somersaults curl up through the middle of the turn.
    if (s.axis === 0 && f.state !== 'launched') mixPose(this.pose, this.pose, M.tuck, Math.min(1, arc * 1.5));
    this.pose[s.axis] += easeInOut(t) * 0.5 * s.turns * Math.PI * 2 + t * 0.5 * s.turns * Math.PI * 2;
    if (f.grounded && f.state === 'dash') this.hop = arc * 0.75;
    // Kept low, so that it reads as travel to the side and not as a leap.
    if (f.grounded && f.state === 'sidestep') this.hop = arc * 0.55;
  }
}
