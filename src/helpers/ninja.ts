import { BufferAttribute, BufferGeometry, MeshLambertMaterial, Skeleton, SkinnedMesh, SRGBColorSpace, TextureLoader, type Bone, type Group } from 'three';
import * as data from './ninjaData';

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

const attribute = (array: ArrayLike<number>, size: number) => new BufferAttribute(Float32Array.from(array), size);

/** Binds the ninja model to `bones`, given in the order of `JOINTS` and standing in their rest pose. */
export const skinNinja = (group: Group, bones: Bone[], outfit: 'teal' | 'crimson') => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', attribute(Array.from(new Int16Array(bytes(data.position)), (v) => v / 8192), 3));
  geometry.setAttribute('normal', attribute(Array.from(new Int8Array(bytes(data.normal)), (v) => v / 127), 3));
  geometry.setAttribute('uv', attribute(Array.from(new Uint16Array(bytes(data.uv)), (v) => v / 65535), 2));
  geometry.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from(new Uint8Array(bytes(data.skinIndex))), 4));
  geometry.setAttribute('skinWeight', attribute(Array.from(new Uint8Array(bytes(data.skinWeight)), (v) => v / 255), 4));
  geometry.setIndex(new BufferAttribute(new Uint16Array(bytes(data.index)), 1));

  const material = new MeshLambertMaterial();
  // Tests build fighters without a page to decode pictures on.
  if (typeof document !== 'undefined') {
    material.map = new TextureLoader().load(`data:image/jpeg;base64,${data[outfit]}`);
    material.map.flipY = false;
    material.map.colorSpace = SRGBColorSpace;
  }

  const skin = new SkinnedMesh(geometry, material);
  skin.normalizeSkinWeights();
  skin.castShadow = true;
  skin.frustumCulled = false;
  group.add(skin);
  group.updateMatrixWorld(true);
  skin.bind(new Skeleton(bones));
  return material;
};
