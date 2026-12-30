import { Vector3 } from 'three';
import { TOSS } from '../config/tuning';

export type TossAim = keyof typeof TOSS;

/** Reads the held direction as an aim. `dir` points from the attacker to the target, `lift` is climb minus sink. */
export const aimOf = (dir: Vector3, wish: Vector3, lift: number): TossAim => {
  if (lift < 0) return 'down';
  if (lift > 0) return 'up';
  const along = wish.dot(dir);
  const across = wish.clone().addScaledVector(dir, -along).length();
  if (across > 0.5 && across > Math.abs(along)) return 'side';
  if (along > 0.5) return 'far';
  return along < -0.5 ? 'up' : 'plain';
};

export const tossVelocity = (aim: TossAim, dir: Vector3, wish: Vector3) => {
  const { speed, lift } = TOSS[aim];
  const course = dir.clone();
  if (aim === 'side') course.multiplyScalar(0.45).add(wish.clone().addScaledVector(dir, -wish.dot(dir)).normalize()).normalize();
  return course.multiplyScalar(speed).setY(lift);
};
