import { Vector3 } from 'three';
import { buildMannequin, HIP_DROP, HIP_HEIGHT, type Palette } from '../helpers/mannequin';
import { lerp } from '../helpers/math';
import { JOINTS, type Pose } from '../helpers/pose';

/** Jointed mannequin. Poses rotate the joints; grounding keeps it planted. */
export class Rig {
  readonly body: ReturnType<typeof buildMannequin>;
  private probe = new Vector3();
  private lift = 0;

  constructor(palette: Palette) {
    this.body = buildMannequin(palette);
  }

  /**
   * Applies a pose, then shifts the body so that when `planted` its lowest point rests
   * `hop` above the floor. Airborne bodies hang from the hips but still never sink in.
   * A stride sets the height of the hips itself through `ride`, which gives it time in the air.
   */
  apply(pose: Pose, planted: boolean, hop: number, dt: number, ride = { height: 0, weight: 0 }) {
    const { joints, contacts, group } = this.body;
    for (let i = 0; i < JOINTS.length; i++) {
      joints[JOINTS[i]].rotation.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2]);
    }
    const root = joints.root;
    root.position.y = HIP_HEIGHT;
    group.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const { node, radius } of contacts) {
      lowest = Math.min(lowest, this.probe.setFromMatrixPosition(node.matrixWorld).y - radius);
    }
    const resting = -lowest + hop;
    // Sinking is corrected at once; floating settles over a few frames.
    const goal = planted ? lerp(resting, ride.height + HIP_DROP - HIP_HEIGHT, ride.weight) : 0;
    const rate = planted ? 35 + ride.weight * 60 : 12;
    this.lift += (goal - this.lift) * (1 - Math.exp(-rate * dt));
    this.lift = Math.max(this.lift, resting);
    root.position.y += this.lift;
  }
}
