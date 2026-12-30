import { Group, type Bone, type Object3D } from 'three';
import { pivot } from './mesh';
import { skinNinja } from './ninja';
import { JOINTS, type Joint } from './pose';

export interface Palette {
  main: number;
  dark: number;
  skin: number;
  /** The second fighter, who wears the crimson outfit. */
  crimson?: boolean;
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

  const joint = (name: Joint, parent: Object3D, x = 0, y = 0, z = 0) => (joints[name] = pivot(parent, x, y, z));
  const contact = (parent: Object3D, radius: number, x = 0, y = 0, z = 0) => {
    const node = pivot(parent, x, y, z);
    contacts.push({ node, radius });
    return node;
  };

  const root = joint('root', group, 0, HIP_HEIGHT);
  const hips = joint('hips', root);
  contact(hips, 0.16);
  const spine = joint('spine', hips, 0, 0.1);
  const chest = joint('chest', spine, 0, 0.2);
  contact(chest, 0.16, 0, 0.15);
  const neck = joint('neck', chest, 0, 0.31);
  contact(neck, 0.15, 0, 0.19);

  const arm = (side: 'L' | 'R', x: number) => {
    const shoulder = joint(`shoulder${side}`, chest, x, 0.23);
    const elbow = joint(`elbow${side}`, shoulder, 0, -0.29);
    return contact(elbow, 0.08, 0, -0.32);
  };

  const leg = (side: 'L' | 'R', x: number) => {
    const hip = joint(`hip${side}`, hips, x, -HIP_DROP);
    const knee = joint(`knee${side}`, hip, 0, -0.44);
    const ankle = joint(`foot${side}`, knee, 0, -0.44);
    contact(ankle, 0.07, 0, 0, 0.17);
    return contact(ankle, 0.07);
  };

  const ends = { handL: arm('L', 0.215), handR: arm('R', -0.215), footL: leg('L', 0.11), footR: leg('R', -0.11) };

  const material = skinNinja(group, JOINTS.map((name) => joints[name]), palette.crimson ? 'crimson' : 'teal');
  return { group, joints, contacts, material, ...ends };
};
