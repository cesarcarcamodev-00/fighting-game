import { Vector3 } from 'three';
import { RUSH } from '../config/tuning';
import { clamp, easeSine, lerp, yawOf } from './math';

/** A curved run-up that swings round the opponent and ends in striking range. */
export interface Approach {
  /** Where the opponent is believed to be. It follows them, but not fast enough to catch a dash. */
  goal: Vector3;
  /** Momentum at the start, which the curve bleeds off. */
  drift: Vector3;
  yaw: number;
  swing: number;
  elevation: number;
  climb: number;
  radius: number;
  frames: number;
}

/** `aim` is the way the attacker is heading: across the target to come in from the side, up to drop from above. */
export const planApproach = (from: Vector3, vel: Vector3, foe: Vector3, aim: Vector3, frames: number): Approach => {
  const out = from.clone().sub(foe);
  const yaw = yawOf(out.x, out.z);
  const elevation = Math.atan2(out.y, Math.max(0.01, Math.hypot(out.x, out.z)));
  const across = aim.x * Math.cos(yaw) - aim.z * Math.sin(yaw);
  // Nobody can come up through the floor.
  const end = clamp(elevation * 0.8 + aim.y * RUSH.climb, foe.y < 1 ? 0 : -RUSH.steepest, RUSH.steepest);
  return {
    goal: foe.clone(),
    drift: vel.clone().clampLength(0, RUSH.drift),
    yaw,
    swing: across * RUSH.swing,
    elevation,
    climb: end - elevation,
    radius: out.length(),
    frames,
  };
};

/** Where the attacker should be on `frame`. */
export const approachAt = (a: Approach, frame: number, out = new Vector3()) => {
  const t = clamp(frame / a.frames, 0, 1);
  const eased = easeSine(t);
  const yaw = a.yaw + a.swing * eased;
  const elevation = a.elevation + a.climb * eased;
  const radius = lerp(a.radius, RUSH.arrive, eased);
  out.set(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation));
  out.multiplyScalar(radius).add(a.goal);
  out.addScaledVector(a.drift, (a.frames / 60) * t * (1 - t) ** 2);
  out.y = Math.max(0, out.y);
  return out;
};
