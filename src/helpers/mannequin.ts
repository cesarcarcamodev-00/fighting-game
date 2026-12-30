import { Group, MeshLambertMaterial, type Bone, type Object3D } from 'three';
import { fuseToSkin } from './fuse';
import { ball, box, limb, pivot } from './mesh';
import { JOINTS, type Joint } from './pose';

export interface Palette {
  main: number;
  dark: number;
  skin: number;
}

export const HIP_HEIGHT = 0.98;
/** How far the leg sockets sit below the body root. */
export const HIP_DROP = 0.04;

/** A point of the body that can touch the floor. */
export interface Contact {
  node: Object3D;
  radius: number;
}

export const buildMannequin = (palette: Palette) => {
  const group = new Group();
  const joints = {} as Record<Joint, Bone>;
  const contacts: Contact[] = [];
  const main = new MeshLambertMaterial({ color: palette.main });
  const dark = new MeshLambertMaterial({ color: palette.dark });
  const skin = new MeshLambertMaterial({ color: palette.skin });

  const joint = (name: Joint, parent: Object3D, x = 0, y = 0, z = 0) => (joints[name] = pivot(parent, x, y, z));
  const contact = (parent: Object3D, radius: number, x = 0, y = 0, z = 0) => {
    const node = pivot(parent, x, y, z);
    contacts.push({ node, radius });
    return node;
  };

  const root = joint('root', group, 0, HIP_HEIGHT);
  const hips = joint('hips', root);
  box(hips, 0.34, 0.18, 0.22, dark);
  contact(hips, 0.16);

  const spine = joint('spine', hips, 0, 0.1);
  box(spine, 0.3, 0.2, 0.19, main, 0, 0.09);
  const chest = joint('chest', spine, 0, 0.2);
  box(chest, 0.44, 0.3, 0.25, main, 0, 0.14);
  contact(chest, 0.16, 0, 0.15);
  const neck = joint('neck', chest, 0, 0.31);
  limb(neck, 0.06, 0.08, skin).position.y = 0.04;
  ball(neck, 0.14, skin, 0, 0.19);
  ball(neck, 0.15, dark, 0, 0.23, -0.035);
  box(neck, 0.17, 0.035, 0.03, dark, 0, 0.2, 0.128); // brow, so facing reads at a glance
  contact(neck, 0.15, 0, 0.19);

  const arm = (side: 'L' | 'R', x: number) => {
    const shoulder = joint(`shoulder${side}`, chest, x, 0.23);
    ball(shoulder, 0.105, main);
    limb(shoulder, 0.078, 0.29, skin);
    const elbow = joint(`elbow${side}`, shoulder, 0, -0.29);
    limb(elbow, 0.068, 0.28, skin);
    // Bare fists and a wristband: anything rounder and darker reads as a boxing glove.
    box(elbow, 0.145, 0.1, 0.145, dark, 0, -0.2);
    box(elbow, 0.105, 0.115, 0.12, skin, 0, -0.32);
    return contact(elbow, 0.08, 0, -0.32);
  };

  const leg = (side: 'L' | 'R', x: number) => {
    const hip = joint(`hip${side}`, hips, x, -HIP_DROP);
    limb(hip, 0.11, 0.44, main);
    const knee = joint(`knee${side}`, hip, 0, -0.44);
    limb(knee, 0.085, 0.44, main);
    const ankle = joint(`foot${side}`, knee, 0, -0.44);
    box(ankle, 0.14, 0.1, 0.27, dark, 0, -0.02, 0.06);
    contact(ankle, 0.07, 0, 0, 0.17);
    return contact(ankle, 0.07);
  };

  const ends = { handL: arm('L', 0.29), handR: arm('R', -0.29), footL: leg('L', 0.13), footR: leg('R', -0.13) };

  // One draw call per fighter instead of one per body part.
  const material = new MeshLambertMaterial({ vertexColors: true });
  fuseToSkin(group, JOINTS.map((name) => joints[name]), material);
  return { group, joints, contacts, material, ...ends };
};
