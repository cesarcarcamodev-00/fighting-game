import { clamp, easeBack, easeIn, easeInOut, easeOut, type Ease } from './math';
import { mixPose, type Pose } from './pose';

export interface Key {
  frame: number;
  pose: Pose;
  /** Easing used to arrive at this key. */
  ease?: Ease;
}

export const sampleClip = (out: Pose, keys: Key[], frame: number) => {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].frame <= frame) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const t = a === b ? 0 : clamp((frame - a.frame) / (b.frame - a.frame), 0, 1);
  return mixPose(out, a.pose, b.pose, (b.ease ?? easeInOut)(t));
};

/**
 * Wind-up, snap to contact, drive through, settle. The strike itself eases in so
 * the limb is fastest at the moment of impact.
 */
export const strikeClip = (
  spec: { startup: number; active: number; recovery: number },
  wind: Pose,
  hit: Pose,
  rest: Pose,
): Key[] => {
  const total = spec.startup + spec.active + spec.recovery;
  const end = spec.startup + spec.active;
  return [
    { frame: 0, pose: rest },
    { frame: spec.startup * 0.65, pose: wind, ease: easeOut },
    { frame: spec.startup, pose: hit, ease: easeIn },
    { frame: end + 2, pose: hit, ease: easeBack },
    { frame: end + spec.recovery * 0.4, pose: hit },
    { frame: total, pose: rest, ease: easeInOut },
  ];
};
