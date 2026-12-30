import { Bone, BoxGeometry, CapsuleGeometry, Mesh, SphereGeometry, type Material, type Object3D } from 'three';

export const addMesh = (parent: Object3D, mesh: Mesh, x = 0, y = 0, z = 0) => {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
};

/** A limb segment hanging from its joint down to the next one. */
export const limb = (parent: Object3D, radius: number, length: number, material: Material) =>
  addMesh(parent, new Mesh(new CapsuleGeometry(radius, length, 4, 10), material), 0, -length / 2);

export const ball = (parent: Object3D, radius: number, material: Material, x = 0, y = 0, z = 0) =>
  addMesh(parent, new Mesh(new SphereGeometry(radius, 14, 10), material), x, y, z);

export const box = (parent: Object3D, w: number, h: number, d: number, material: Material, x = 0, y = 0, z = 0) =>
  addMesh(parent, new Mesh(new BoxGeometry(w, h, d), material), x, y, z);

export const pivot = (parent: Object3D, x = 0, y = 0, z = 0) => {
  const node = new Bone();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
};
