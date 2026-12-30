import { Vector3 } from 'three';
import type { Joint } from '../helpers/pose';
import { clamp } from '../helpers/math';

/** A point on a posed body, in the world. */
export type Body = (joint: Joint | 'handL' | 'handR') => Vector3;

interface Hold {
  from: number;
  to: number;
  /** The parts of the victim that sit in the grabber's hands. */
  grip: [Joint, Joint];
}

/** Who is held where, in the order of `GRABS`. */
const HOLDS: Hold[][] = [
  [
    { from: 0, to: 8, grip: ['chest', 'chest'] },
    { from: 8, to: 50, grip: ['chest', 'hips'] },
    { from: 50, to: 66, grip: ['hips', 'hips'] },
  ],
  [
    { from: 0, to: 6, grip: ['chest', 'chest'] },
    { from: 6, to: 64, grip: ['footL', 'footR'] },
  ],
  [{ from: 0, to: 10, grip: ['chest', 'chest'] }],
];
/** Frames at which each blow of the barrage lands. */
const BARRAGE = [28, 42, 56];
/** Frames to pass from one grip to the next. */
const SETTLE = 8;

const middle = (body: Body, a: Parameters<Body>[0], b: Parameters<Body>[0]) => body(a).add(body(b)).multiplyScalar(0.5);

/**
 * How far to move the victim's body from where the sim has it, so that it stays in the grabber's hands
 * and is jolted by each blow as it lands.
 */
export const clinch = (kind: number, frame: number, grabber: Body, victim: Body) => {
  const offset = new Vector3();
  const i = HOLDS[kind].findIndex((hold) => frame >= hold.from && frame < hold.to);
  if (i >= 0) {
    const hands = middle(grabber, 'handL', 'handR');
    const to = (hold: Hold) => hands.clone().sub(middle(victim, ...hold.grip));
    const hold = HOLDS[kind][i];
    const settle = clamp((frame - hold.from + 1) / SETTLE, 0, 1);
    offset.copy(i > 0 ? to(HOLDS[kind][i - 1]).lerp(to(hold), settle) : to(hold).multiplyScalar(settle));
  }
  if (kind === 2) {
    for (const beat of BARRAGE) {
      const since = frame - beat;
      if (since <= 0 || since > 9) continue;
      const away = victim('chest').sub(grabber('chest')).normalize();
      offset.addScaledVector(away, 0.4 * (1 - (since - 1) / 9));
    }
  }
  return offset;
};
