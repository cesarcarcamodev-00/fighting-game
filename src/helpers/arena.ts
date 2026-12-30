import { Vector3 } from 'three';
import { ARENA, CITY, type Building } from '../config/tuning';

/** Half the width of a body, for keeping it out of walls. */
export const BODY = 0.45;

const inside = (b: Building, x: number, z: number, pad: number) => Math.abs(x - b.x) < b.width / 2 + pad && Math.abs(z - b.z) < b.depth / 2 + pad;

/** Height of what there is to stand on under a body that was at `from`: the street, or a roof it was above. */
export const floorAt = (city: readonly number[], x: number, z: number, from: number) =>
  CITY.reduce((floor, b, i) => (city[i] > 0 && from >= b.height - 0.05 && inside(b, x, z, BODY * 0.5) ? Math.max(floor, b.height) : floor), 0);

export interface Wall {
  /** Which building, or -1 for the edge of the arena. */
  building: number;
  /** Points away from the wall. */
  normal: Vector3;
}

/** Keeps `pos` out of the buildings and inside the arena. Returns the wall it ran into, if any. */
export const pushOut = (city: readonly number[], pos: Vector3, prev: Vector3): Wall | null => {
  let hit: Wall | null = null;
  CITY.forEach((b, i) => {
    if (city[i] <= 0 || pos.y >= b.height - 0.05 || prev.y >= b.height - 0.05 || !inside(b, pos.x, pos.z, BODY)) return;
    const w = b.width / 2 + BODY;
    const d = b.depth / 2 + BODY;
    // The face it came in through; failing that, the nearest.
    const alongX = Math.abs(prev.x - b.x) >= w - 1e-6 || (Math.abs(prev.z - b.z) < d - 1e-6 && w - Math.abs(pos.x - b.x) < d - Math.abs(pos.z - b.z));
    const side = Math.sign(alongX ? prev.x - b.x || pos.x - b.x : prev.z - b.z || pos.z - b.z) || 1;
    if (alongX) pos.x = b.x + side * w;
    else pos.z = b.z + side * d;
    hit = { building: i, normal: new Vector3(alongX ? side : 0, 0, alongX ? 0 : side) };
  });
  const out = Math.hypot(pos.x, pos.z);
  if (out > ARENA.radius) {
    pos.x *= ARENA.radius / out;
    pos.z *= ARENA.radius / out;
    hit = { building: -1, normal: new Vector3(-pos.x, 0, -pos.z).normalize() };
  }
  return hit;
};

/** Whether building `b` stands between two points. */
export const blocks = (b: Building, from: Vector3, to: Vector3) => {
  let near = 0;
  let far = 1;
  const slab = (start: number, end: number, low: number, high: number) => {
    const d = end - start;
    if (Math.abs(d) < 1e-6) {
      if (start < low || start > high) far = -1;
      return;
    }
    const a = (low - start) / d;
    const c = (high - start) / d;
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  };
  slab(from.x, to.x, b.x - b.width / 2, b.x + b.width / 2);
  slab(from.y, to.y, 0, b.height);
  slab(from.z, to.z, b.z - b.depth / 2, b.z + b.depth / 2);
  return near <= far;
};
