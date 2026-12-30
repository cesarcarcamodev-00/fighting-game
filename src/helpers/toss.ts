import { Vector3 } from 'three';
import { TOSS } from '../config/tuning';

export type TossAim = keyof typeof TOSS;

/** How far the stick must be pushed to count as pointing somewhere. */
const POINTING = 0.3;

/** Sideways part of the held direction, seen from the attacker. */
const acrossOf = (dir: Vector3, wish: Vector3) => wish.clone().addScaledVector(dir, -wish.dot(dir));

/**
 * Reads the held controls as an aim, the way they look on screen: stick up (toward the target) is up,
 * stick down is down, left and right are sideways. Jump and sink also mean up and down.
 * `dir` points from the attacker to the target.
 */
export const aimOf = (dir: Vector3, wish: Vector3, lift: number): TossAim => {
  if (lift < 0) return 'down';
  if (lift > 0) return 'up';
  if (wish.length() <= POINTING) return 'plain';
  const along = wish.dot(dir);
  if (acrossOf(dir, wish).length() > Math.abs(along)) return 'side';
  return along > 0 ? 'up' : 'down';
};

export const tossVelocity = (aim: TossAim, dir: Vector3, wish: Vector3) => {
  const { speed, lift } = TOSS[aim];
  const course = aim === 'side' ? acrossOf(dir, wish).normalize() : dir.clone();
  return course.multiplyScalar(speed).setY(lift);
};
