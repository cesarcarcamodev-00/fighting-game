import {
  type Bone,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Group,
  Mesh,
  type MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Bakes a mesh's transform into a copy of its geometry. */
export const bakeGeometry = (mesh: Mesh): BufferGeometry => {
  mesh.updateWorldMatrix(true, false);
  return mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
};

/**
 * Replaces every plain mesh hanging from `bones` with one skinned mesh that moves the
 * same way. Each part follows its bone rigidly; material colours become vertex colours.
 */
export const fuseToSkin = (group: Group, bones: Bone[], material: MeshLambertMaterial) => {
  group.updateMatrixWorld(true);
  const parts: Mesh<BufferGeometry, MeshLambertMaterial>[] = [];
  group.traverse((node) => {
    if (node instanceof Mesh) parts.push(node);
  });
  const geometries = parts.map((part) => {
    const geometry = bakeGeometry(part);
    const count = geometry.getAttribute('position').count;
    const { r, g, b } = new Color(part.material.color);
    const bone = bones.indexOf(part.parent as Bone);
    geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(Array.from({ length: count }, () => [bone, 0, 0, 0]).flat(), 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
    return geometry;
  });
  for (const part of parts) part.removeFromParent();

  const skin = new SkinnedMesh(mergeGeometries(geometries), material);
  skin.castShadow = true;
  skin.frustumCulled = false;
  group.add(skin);
  skin.updateMatrixWorld(true);
  skin.bind(new Skeleton(bones));
  return skin;
};
