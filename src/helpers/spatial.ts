import { Vector3, type Camera } from 'three';
import type { Intent } from '../sim/types';
import { clamp, wrapAngle, yawOf } from './math';

export const BODY_CENTER = 1;

export const centerOf = (feet: Vector3) => new Vector3(feet.x, feet.y + BODY_CENTER, feet.z);
export const forwardOf = (yaw: number) => new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
export const flatDistance = (a: Vector3, b: Vector3) => Math.hypot(b.x - a.x, b.z - a.z);

/** True when `target` is inside the cone of half-angle `halfAngle` in front of `from`. */
export const isFacing = (from: Vector3, yaw: number, target: Vector3, halfAngle: number) => {
  if (flatDistance(from, target) < 0.8) return true;
  return Math.abs(wrapAngle(yawOf(target.x - from.x, target.z - from.z) - yaw)) <= halfAngle;
};

/** The 3D direction an intent asks for, length 0..1. */
export const wishOf = (intent: Intent, out = new Vector3()) => {
  out.set(intent.moveX, intent.moveY + (intent.rise ? 1 : 0) - (intent.descend ? 1 : 0), intent.moveZ);
  return out.lengthSq() > 1 ? out.normalize() : out;
};

/** Rotates unit vector `from` toward unit vector `to` by at most `maxAngle`. */
export const turnToward = (from: Vector3, to: Vector3, maxAngle: number) => {
  const angle = from.angleTo(to);
  if (angle <= maxAngle) return from.copy(to);
  const axis = new Vector3().crossVectors(from, to);
  // Exactly opposite directions have no axis, so turn round the vertical.
  if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0);
  return from.applyAxisAngle(axis.normalize(), maxAngle).normalize();
};

/** How something sounds from the camera: left or right (-1..1), and how loud for its distance (0..1). */
export interface Hearing {
  pan: number;
  near: number;
}

export const hearFrom = (camera: Camera, pos: Vector3): Hearing => {
  const to = pos.clone().sub(camera.position);
  const distance = to.length();
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  // Never fully in one ear: these are fighters a few steps away, not whispers.
  return { pan: clamp((to.dot(right) / (distance || 1)) * 0.9, -0.7, 0.7), near: clamp(11 / Math.max(distance, 1), 0.2, 1) };
};

/** Velocity as seen by a character facing `yaw`: x is its left, z is forward. */
export const toLocal = (v: Vector3, yaw: number, out = new Vector3()) =>
  out.set(v.x * Math.cos(yaw) - v.z * Math.sin(yaw), v.y, v.x * Math.sin(yaw) + v.z * Math.cos(yaw));
