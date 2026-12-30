import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerpAngle, yawOf } from '../helpers/math';
import { flatDistance, toLocal } from '../helpers/spatial';
import type { Fighter } from '../sim/fighter';

const REST_PITCH = 0.12;

/** Third-person chase camera with optional lock-on, shake, impact zoom and a sense of speed. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(62, 1, 0.1, 600);
  yaw = 0;
  pitch = REST_PITCH;
  private position = new Vector3(0, 3, -10);
  private look = new Vector3();
  private trauma = 0;
  private punch = 0;
  private roll = 0;
  private time = 0;
  /** Field of view on a wide screen; an upright one opens it further. */
  private lens = 62;
  /** Held upright, with a picture taller than it is wide. */
  upright = false;
  private settle = 1;
  private swoop = 0;

  /** Fits the picture to the screen. Held upright, the fight sits above the thumbs. */
  frame(width: number, height: number) {
    this.upright = height > width;
    this.camera.aspect = width / height;
    if (this.upright) this.camera.setViewOffset(width, height, 0, height * 0.1, width, height);
    else this.camera.clearViewOffset();
    this.focus();
  }

  private focus() {
    // An upright screen is so narrow that the usual lens would lose the opponent off the sides.
    const widen = this.upright ? Math.min(1.5, Math.sqrt(1 / this.camera.aspect)) : 1;
    this.camera.fov = (Math.atan(Math.tan((this.lens * Math.PI) / 360) * widen) * 360) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  zoom(amount: number) {
    this.punch = Math.max(this.punch, amount);
  }

  turn(dx: number, dy: number, locked: boolean) {
    if (!locked) this.yaw -= dx * 0.0028;
    this.pitch = clamp(this.pitch + dy * 0.0022, -1.2, 1.25);
  }

  /** How steeply "forward" climbs: at the target when locked on, otherwise where the camera looks. */
  slope(me: Vector3, foe: Vector3, locked: boolean) {
    if (locked) {
      const rise = foe.y - me.y;
      return Math.abs(rise) < 0.6 ? 0 : clamp(rise / Math.max(flatDistance(me, foe), 0.5), -4, 4);
    }
    const tilt = REST_PITCH - this.pitch;
    return Math.abs(tilt) < 0.12 ? 0 : clamp(Math.tan(tilt), -4, 4);
  }

  /** A staged view: circles `center` instead of following the player. */
  shot(center: Vector3, yaw: number, distance: number, height: number, dt: number) {
    const wanted = new Vector3(center.x - Math.sin(yaw) * distance, Math.max(0.4, center.y + height), center.z - Math.cos(yaw) * distance);
    this.position.lerp(wanted, 1 - Math.exp(-3.5 * dt));
    this.look.lerp(center, 1 - Math.exp(-5 * dt));
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);
    this.lens = damp(this.lens, 50, 4, dt);
    this.focus();
    this.settle = 0;
  }

  /** Jumps straight to where a staged view begins. */
  cut(center: Vector3, yaw: number, distance: number, height: number) {
    this.shot(center, yaw, distance, height, 10);
  }

  update(me: Vector3, foe: Vector3, locked: boolean, mine: Fighter, dt: number) {
    this.time += dt;
    const speed = mine.vel.length();
    const rush = clamp((speed - 12) / 22, 0, 1);
    // Hangs back through a rush, so the curve is seen instead of cancelled out.
    this.swoop = damp(this.swoop, mine.rushing ? 1 : 0, mine.rushing ? 14 : 4, dt);
    let distance = 5.4 + rush * 1.3 + this.swoop * 1.4;
    const focus = new Vector3(me.x, me.y + 1.45, me.z);
    let elevation = this.pitch;
    // 1 toe to toe, 0 at range. Up close your own back would cover the opponent.
    let close = 0;

    if (locked) {
      const gap = flatDistance(me, foe);
      close = clamp(1 - (gap - 2) / 5, 0, 1);
      // Holding the old yaw when stacked vertically avoids the camera whipping round.
      if (gap > 1.5) this.yaw = lerpAngle(this.yaw, yawOf(foe.x - me.x, foe.z - me.z), 1 - Math.exp(-(7 - 4.5 * this.swoop) * dt));
      elevation += clamp(-Math.atan2(foe.y - me.y, Math.max(gap, 3)) * 0.7, -0.8, 0.8);
      distance += clamp(gap * 0.12, 0, 3);
    }

    const forward = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new Vector3(-forward.z, 0, forward.x);
    const wanted = focus
      .clone()
      .addScaledVector(forward, -distance * Math.cos(elevation))
      .addScaledVector(right, this.upright ? 0.8 + close * 0.9 : 1.25 + close * 1.5);
    // Further round the shoulder and higher, to see what they are doing and answer it.
    wanted.y += distance * Math.sin(elevation) + 0.35 + close * 0.8;
    wanted.y = Math.max(0.5, wanted.y);
    // Eases back behind the player after a staged view.
    this.settle = Math.min(1, this.settle + dt * 1.6);
    this.position.lerp(wanted, 1 - Math.exp(-(3 + 9 * this.settle) * dt));

    const aim = locked
      ? focus.clone().lerp(new Vector3(foe.x, foe.y + 1.2, foe.z), 0.45)
      : focus.clone().addScaledVector(forward, 6 * Math.cos(elevation)).setY(focus.y - Math.sin(elevation) * 6);
    this.look.lerp(aim, 1 - Math.exp(-18 * dt));

    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);

    // Tip into fast sideways movement.
    const sideways = toLocal(mine.vel, this.yaw).x;
    this.roll = damp(this.roll, clamp(sideways / 34, -1, 1) * 0.07, 6, dt);

    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const s = this.trauma * this.trauma;
    this.camera.position.y += Math.sin(this.time * 83) * s * 0.35;
    this.camera.position.x += Math.sin(this.time * 97) * s * 0.25;
    this.camera.rotateZ(this.roll + Math.sin(this.time * 71) * s * 0.035);

    this.punch = damp(this.punch, 0, 9, dt);
    this.lens = damp(this.lens, 62 - this.punch * 9 + rush * 17, 10, dt);
    this.focus();
  }
}
