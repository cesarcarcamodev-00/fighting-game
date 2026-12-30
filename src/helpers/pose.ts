// A pose is a flat array of Euler angles, three per joint.
// Conventions (character faces +Z, its left is +X):
//   x-  swings a hanging limb forward / bends an elbow;  x+ bends a knee or leans the torso forward
//   y+  twists toward the character's left
//   z+  raises a left arm sideways;  z- raises a right arm sideways

export const JOINTS = [
  'root', 'hips', 'spine', 'chest', 'neck',
  'shoulderL', 'elbowL', 'shoulderR', 'elbowR',
  'hipL', 'kneeL', 'footL', 'hipR', 'kneeR', 'footR',
] as const;

export type Joint = (typeof JOINTS)[number];
export type Pose = Float32Array;
export type PoseSpec = Partial<Record<Joint, [number, number, number]>>;

export const POSE_SIZE = JOINTS.length * 3;

export const jointOffset = (joint: Joint) => JOINTS.indexOf(joint) * 3;

/** Builds a pose from `base`, replacing only the joints listed. */
export const makePose = (spec: PoseSpec, base?: Pose): Pose => {
  const pose = base ? base.slice() : new Float32Array(POSE_SIZE);
  for (const [joint, angles] of Object.entries(spec)) pose.set(angles, jointOffset(joint as Joint));
  return pose;
};

export const mixPose = (out: Pose, a: Pose, b: Pose, t: number) => {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
};

export const addJoint = (pose: Pose, joint: Joint, x: number, y = 0, z = 0) => {
  const i = jointOffset(joint);
  pose[i] += x;
  pose[i + 1] += y;
  pose[i + 2] += z;
};

/** Swaps left and right. */
export const mirrorPose = (pose: Pose): Pose => {
  const out = new Float32Array(POSE_SIZE);
  for (const joint of JOINTS) {
    const twin = joint.endsWith('L') ? joint.slice(0, -1) + 'R' : joint.endsWith('R') ? joint.slice(0, -1) + 'L' : joint;
    const from = jointOffset(joint);
    out.set([pose[from], -pose[from + 1], -pose[from + 2]], jointOffset(twin as Joint));
  }
  return out;
};

/** Moves only the listed joints toward another pose. */
export const mixJoints = (pose: Pose, other: Pose, joints: readonly Joint[], t: number) => {
  for (const joint of joints) {
    const i = jointOffset(joint);
    for (let k = i; k < i + 3; k++) pose[k] += (other[k] - pose[k]) * t;
  }
  return pose;
};
