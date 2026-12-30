import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Scene,
  type BufferGeometry,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA, LAKE, STREETS } from '../config/tuning';

/** The ground of the town: streets, plaza, park and lake, and the skyline beyond the barrier. */
export const buildStage = () => {
  const scene = new Scene();
  scene.background = new Color(0x8fb4d9);
  scene.fog = new Fog(0x8fb4d9, 70, 240);
  scene.add(new HemisphereLight(0xffffff, 0x6b6450, 1.7));

  const sun = new DirectionalLight(0xfff2dd, 1.8);
  sun.position.set(54, 90, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { far: 220, left: -24, right: 24, top: 24, bottom: -24 });
  scene.add(sun, sun.target);

  /** Everything of one color is drawn in one go. `layer` lifts flat paint over what lies under it. */
  const paint = (color: number, parts: BufferGeometry[], layer = 0) => {
    const material = new MeshLambertMaterial({ color, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4 });
    const mesh = new Mesh(mergeGeometries(parts), material);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const flat = (x: number, z: number, width: number, depth: number) => new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(x, 0, z);
  const disc = (x: number, z: number, radius: number) => new CircleGeometry(radius, 48).rotateX(-Math.PI / 2).translate(x, 0, z);

  const edge = ARENA.radius;
  const { at, width } = STREETS;
  // How far a street runs before it meets the barrier.
  const reach = Math.sqrt(edge * edge - at * at);
  paint(0x8f8c86, [disc(0, 0, edge + 1)]);

  const roads: BufferGeometry[] = [];
  const walks: BufferGeometry[] = [];
  const lines: BufferGeometry[] = [];
  const stripes: BufferGeometry[] = [];
  for (const side of [-at, at]) {
    roads.push(flat(side, 0, width, reach * 2), flat(0, side, reach * 2, width));
    for (const kerb of [-1, 1]) {
      const out = side + kerb * (width / 2 + 0.6);
      walks.push(flat(out, 0, 1.2, reach * 2), flat(0, out, reach * 2, 1.2));
    }
    // Dashes down the middle, broken off at the crossings.
    for (let along = -reach + 2; along < reach - 1; along += 3) {
      if (Math.abs(Math.abs(along) - at) < width) continue;
      lines.push(flat(side, along, 0.18, 1.4), flat(along, side, 1.4, 0.18));
    }
  }
  // Zebra crossings on all four sides of the plaza.
  for (const side of [-at, at]) {
    for (const stop of [-at + width / 2 + 1.5, at - width / 2 - 1.5]) {
      for (let k = -2; k <= 2; k++) stripes.push(flat(side + k * 0.9, stop, 0.5, 1.8), flat(stop, side + k * 0.9, 1.8, 0.5));
    }
  }
  // Sidewalks first, so the streets cut across them.
  paint(0xb9b5ac, walks, 1);
  paint(0x44464d, roads, 2);
  paint(0xe8c95a, lines, 3);
  paint(0xe9e9e4, stripes, 3);

  // The plaza, ringed like a square with a fountain that was never built.
  const inner = (at - width / 2 - 1.2) * 2;
  paint(0xa99f8d, [flat(0, 0, inner, inner)], 3);
  paint(0x8d8272, [disc(0, 0, 5.2)], 4);
  paint(0xb8ae9b, [disc(0, 0, 4.6)], 5);

  // The park fills the south-west corner, round the lake.
  const lawn = at + width / 2 + 1.2;
  paint(0x6f9a4e, [flat(-(lawn + 9.5), -(lawn + 9.5), 19, 19)], 3);
  paint(0xc9c2ae, [disc(LAKE.x, LAKE.z, LAKE.radius + 0.8)], 4);
  paint(0x3f86b8, [disc(LAKE.x, LAKE.z, LAKE.radius)], 5);
  paint(0x5ea3cf, [disc(LAKE.x - 1.4, LAKE.z + 1, LAKE.radius * 0.45)], 6);

  // Trees and lamps are thin enough to run through.
  const trunks: BufferGeometry[] = [];
  // Each crown is its own mesh, so one the camera backs into can be put away.
  const leafPaint = new MeshLambertMaterial({ color: 0x4f8a43 });
  const crowns: Mesh[] = [];
  const tree = (x: number, z: number, scale: number) => {
    const size = scale * 1.6;
    trunks.push(new CylinderGeometry(0.14, 0.2, 1.4 * size, 6).translate(x, 0.7 * size, z));
    const crown = new Mesh(new IcosahedronGeometry(size, 0), leafPaint);
    crown.position.set(x, 1.4 * size + 0.6 * size, z);
    crown.castShadow = crown.receiveShadow = true;
    crown.userData.reach = size + 1.6;
    crowns.push(crown);
    scene.add(crown);
  };
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const out = LAKE.radius + 2 + (i % 3) * 0.7;
    const x = LAKE.x + Math.cos(angle) * out;
    const z = LAKE.z + Math.sin(angle) * out;
    if (Math.hypot(x, z) < edge - 1 && x < -lawn && z < -lawn) tree(x, z, 0.8 + (i % 4) * 0.15);
  }
  const posts: BufferGeometry[] = [];
  const bulbs: BufferGeometry[] = [];
  const kerb = at - width / 2 - 0.6;
  for (const x of [-kerb, kerb]) {
    for (const z of [-kerb, kerb]) {
      posts.push(new CylinderGeometry(0.11, 0.17, 6.2, 6).translate(x, 3.1, z));
      bulbs.push(new BoxGeometry(0.65, 0.35, 0.65).translate(x, 6.3, z));
      tree(x * 0.86, z * 0.62, 0.7);
    }
  }
  paint(0x6b4d33, trunks);
  paint(0x33363d, posts);
  paint(0xffe9a8, bulbs);

  // The barrier at the edge of town.
  const barrier = new Mesh(
    new CylinderGeometry(edge + 0.5, edge + 0.5, 1.6, 96, 1, true),
    new MeshLambertMaterial({ color: 0xd9dde3, side: DoubleSide, transparent: true, opacity: 0.6 }),
  );
  barrier.position.y = 0.8;
  scene.add(barrier);

  // The rest of the city, out of reach.
  const skyline: BufferGeometry[][] = [[], [], []];
  for (let i = 0; i < 90; i++) {
    const angle = i * 2.4;
    const out = edge + 9 + ((i * 13) % 45);
    const height = 10 + ((i * 17) % 26) * 1.6;
    const tower = new BoxGeometry(4 + (i % 4) * 2, height, 4 + (i % 3) * 2);
    skyline[i % 3].push(tower.rotateY(-angle).translate(Math.cos(angle) * out, height / 2, Math.sin(angle) * out));
  }
  paint(0x707c8c, [disc(0, 0, edge + 70).translate(0, -0.05, 0)]);
  [0x8b97a8, 0xa39a8c, 0x7f8fa0].forEach((color, i) => paint(color, skyline[i]));

  /** Hides any tree crown that `eye` is inside or right against. */
  const clearView = (eye: Vector3) => {
    for (const crown of crowns) crown.visible = crown.position.distanceTo(eye) > (crown.userData.reach as number);
  };

  return { scene, sun, clearView };
};
