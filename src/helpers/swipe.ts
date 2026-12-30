export type Swipe = 'up' | 'down' | null;

/** Travel that counts as a swipe, and how far back it must come to let go. */
const START = 28;
const KEEP = 14;
/** How much more vertical than sideways, so sliding across to another button is not mistaken for one. */
const STEEP = 1.6;

/** Reads a thumb's offset from where it landed as an up or down swipe. Screen down is positive. */
export const swipeOf = (dx: number, dy: number, current: Swipe): Swipe => {
  if (current === 'up' && dy < -KEEP) return 'up';
  if (current === 'down' && dy > KEEP) return 'down';
  if (Math.abs(dy) < START || Math.abs(dy) < Math.abs(dx) * STEEP) return null;
  return dy < 0 ? 'up' : 'down';
};
