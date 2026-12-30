import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Animator } from '../src/anim/animator';
import { Rig } from '../src/anim/rig';
import type { FighterState } from '../src/sim/types';
import { World } from '../src/sim/world';

/** Runs the real animator and rig at a steady velocity and records both feet in world space. */
const record = (state: FighterState, vx: number, vz: number) => {
  const f = new World().fighters[0];
  const animator = new Animator();
  const rig = new Rig({ main: 0, dark: 0, skin: 0 });
  const dt = 1 / 120;
  f.setState(state, 1e6);
  f.vel.set(vx, 0, vz);
  f.yaw = 0;
  f.grounded = true;
  const frames: { balls: Vector3[]; low: number }[] = [];
  for (let i = 0; i < 600; i++) {
    rig.body.group.position.addScaledVector(f.vel, dt);
    rig.apply(animator.update(f, 0, dt), true, animator.hop, dt, animator.ride);
    rig.body.group.updateMatrixWorld(true);
    if (i < 240) continue;
    const { footL, footR } = rig.body.joints;
    const balls = [footL, footR].map((foot) => foot.localToWorld(new Vector3(0, 0, 0.17)));
    frames.push({ balls, low: Math.min(...balls.map((b) => b.y)) });
  }
  return { frames, dt };
};

describe('gait', () => {
  it.each([
    ['guard walk', 'guard', 0, 3],
    ['run', 'idle', 0, 10.5],
    ['diagonal run', 'idle', 7.4, 7.4],
    ['strafe', 'idle', 10.5, 0],
    ['guarded strafe', 'guard', -3, 0],
    ['backpedal', 'idle', 0, -10.5],
    ['sprint', 'boost', 0, 21],
  ] as const)('keeps planted feet still: %s', (_, state, vx, vz) => {
    const { frames, dt } = record(state, vx, vz);
    const slides: number[] = [];
    for (let i = 1; i < frames.length; i++) {
      for (const k of [0, 1]) {
        const a = frames[i - 1].balls[k];
        const b = frames[i].balls[k];
        if (a.y < 0.078 && b.y < 0.078) slides.push(Math.hypot(b.x - a.x, b.z - a.z) / dt);
      }
    }
    slides.sort((a, b) => a - b);
    expect(slides.length).toBeGreaterThan(20);
    // Typical slide of a planted foot, against the speed of the body.
    expect(slides[Math.floor(slides.length / 2)] / Math.hypot(vx, vz)).toBeLessThan(0.12);
    expect(Math.min(...frames.map((f) => f.low))).toBeGreaterThan(0.05);
  });

  it('leaves the ground between running steps', () => {
    const { frames } = record('idle', 0, 10.5);
    const airborne = frames.filter((f) => f.low > 0.1).length / frames.length;
    expect(airborne).toBeGreaterThan(0.25);
  });
});
