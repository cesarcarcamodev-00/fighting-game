import { clamp, easeInOut, lerp } from './math';

/** The finishers a grab can turn into. */
export const GRABS = ['SKY DRIVER', 'CYCLONE', 'METEOR BARRAGE'] as const;

/** A place relative to the spot of the grab: forward toward the victim, up, and to the side. */
export type Spot = [forward: number, up: number, side: number];

interface Script {
  frames: number;
  /** Frame and damage of each blow. The last one lets the victim go. */
  beats: [number, number][];
  /** Velocity the last blow gives: forward and up. */
  release: [number, number];
  /** Where both fighters are on a frame. `ground` is the floor, seen from the spot of the grab. */
  at(frame: number, ground: number): { a: Spot; d: Spot };
}

const span = (frame: number, from: number, to: number) => easeInOut(clamp((frame - from) / (to - from), 0, 1));
const drop = (frame: number, from: number, to: number) => clamp((frame - from) / (to - from), 0, 1) ** 2;
const between = (p: Spot, q: Spot, t: number): Spot => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];

/** Eases from each place to the next. Two entries with the same place hold it. */
const path = (places: [number, Spot][], f: number): Spot => {
  const next = places.findIndex(([frame]) => f <= frame);
  if (next === 0) return places[0][1];
  if (next < 0) return places[places.length - 1][1];
  const [from, p] = places[next - 1];
  const [to, q] = places[next];
  return between(p, q, span(f, from, to));
};

/** Hips of a held body are this far above the spot it is put at, so these heights are measured to them. */
export const SCRIPTS: Script[] = [
  // Pressed overhead, carried into the sky, turned over and driven in head first.
  {
    frames: 92,
    beats: [[66, 18]],
    release: [2, 0],
    at: (f, ground) => {
      const high = 11 * span(f, 24, 46);
      // Above the hands while carried; below the attacker on the way down.
      const height = f < 50 ? high : lerp(11, ground + 0.7, drop(f, 52, 66));
      const a: Spot = [0, f < 66 ? height : lerp(ground + 0.7, ground, drop(f, 66, 76)), 0];
      const press = span(f, 8, 22);
      const over = span(f, 46, 54);
      const held = between([0.9, 0, 0], [0, 1.25, 0], press);
      const [ahead, up, side] = between(held, [0.6, -0.7, 0], over);
      return { a, d: [ahead, Math.max(ground, (f < 66 ? height : ground + 0.7) + up), side] };
    },
  },
  // Taken by the ankles, swung round twice and let fly.
  {
    frames: 90,
    beats: [[30, 3], [46, 3], [64, 12]],
    release: [34, 9],
    at: (f) => {
      const turn = Math.PI * 4 * clamp((f - 14) / 50, 0, 1) ** 1.5;
      const radius = lerp(0.9, 1.45, span(f, 4, 16));
      return { a: [0, 0, 0], d: [Math.cos(turn) * radius, 0.45 * span(f, 6, 18), Math.sin(turn) * radius] };
    },
  },
  // Knocked up, struck from the front, the back and below, then smashed down from above.
  {
    frames: 104,
    beats: [[28, 3], [42, 3], [56, 3], [76, 9]],
    release: [0, -36],
    at: (f, ground) => {
      const lift = 3.4 * span(f, 10, 22);
      return {
        a: path(
          [
            [14, [0, 0, 0]],
            [26, [0.15, 3.4, 0]],
            [32, [0.15, 3.4, 0]],
            [36, [1.1, 5.1, 0]],
            [40, [2.05, 3.4, 0]],
            [46, [2.05, 3.4, 0]],
            [54, [0.65, 3.4, 0]],
            [60, [0.65, 3.4, 0]],
            [70, [0.45, 5.3, 0]],
            [76, [0.55, 3.9, 0]],
            [84, [0.55, 3.9, 0]],
            [98, [-0.5, ground, 0]],
          ],
          f,
        ),
        d: [1.1, lift, 0],
      };
    },
  },
];
