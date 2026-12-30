export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Frame-rate independent exponential approach. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const lerpAngle = (a: number, b: number, t: number) => a + wrapAngle(b - a) * t;
export const yawOf = (x: number, z: number) => Math.atan2(x, z);

export type Ease = (t: number) => number;
export const easeLinear: Ease = (t) => t;
export const easeIn: Ease = (t) => t * t * t;
export const easeOut: Ease = (t) => 1 - (1 - t) ** 3;
export const easeInOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Gentle start and stop with no surge in the middle. */
export const easeSine: Ease = (t) => 0.5 - 0.5 * Math.cos(t * Math.PI);
/** Overshoots the target then settles; used on follow-through. */
export const easeBack: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
