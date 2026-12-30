import { describe, expect, it } from 'vitest';
import { FOLEY, WHOOSH_PEAK, type SoundName } from '../src/helpers/foley';
import { RATE, seeded, type Track } from '../src/helpers/synth';

const energy = (track: Track, from = 0, to = track.length / RATE) => track.subarray(Math.round(from * RATE), Math.round(to * RATE)).reduce((sum, v) => sum + v * v, 0);
const names = Object.keys(FOLEY) as SoundName[];

describe('fight sounds', () => {
  it.each(names)('%s is clean: no overload, no click at the end, and never quite the same twice', (name) => {
    const a = FOLEY[name](seeded(1));
    const b = FOLEY[name](seeded(2));
    const peak = a.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    expect(peak).toBeGreaterThan(0.8);
    expect(peak).toBeLessThanOrEqual(0.96);
    expect(a.every(Number.isFinite)).toBe(true);
    expect(Math.abs(a[a.length - 1])).toBeLessThan(0.001);
    expect(a.some((v, i) => Math.abs(v - b[i]) > 0.1)).toBe(true);
  });

  it.each(['punch', 'body', 'heavy', 'block', 'crack', 'slam'] as const)('%s lands at once', (name) => {
    const track = FOLEY[name](seeded(3));
    expect(track.subarray(0, Math.round(0.012 * RATE)).some((v) => Math.abs(v) > 0.6)).toBe(true);
  });

  it('gives a heavy more weight and a longer tail than a light', () => {
    const late = (name: SoundName) => energy(FOLEY[name](seeded(4)), 0.08);
    expect(late('heavy')).toBeGreaterThan(late('punch') * 3);
  });

  it.each(['swish', 'sweep'] as const)('%s is loudest around its marked peak', (name) => {
    const track = FOLEY[name](seeded(5));
    const peak = WHOOSH_PEAK[name];
    expect(energy(track, peak - 0.05, peak + 0.05)).toBeGreaterThan(energy(track) * 0.5);
  });
});
