import { BoxGeometry, Group, Mesh, MeshLambertMaterial, type Scene, type Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY, CRASH } from '../config/tuning';
import { blocks } from '../helpers/arena';

const WALLS = [0xb7715a, 0x8d99a6, 0xd2b887, 0x6f8f8a, 0xa85b52, 0xc9c4bb, 0x7d86a8];
/** Seconds a building takes to come down. */
const FALL = 0.7;

/** The buildings on screen, drawn from what the sim says is left of each. */
export const buildCity = (scene: Scene) => {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  const shape = (parent: Group, material: MeshLambertMaterial, parts: BoxGeometry[]) => {
    const mesh = new Mesh(mergeGeometries(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  };

  const buildings = CITY.map((b, i) => {
    const color = WALLS[i % WALLS.length];
    const wall = new MeshLambertMaterial({ color, transparent: true });
    const glass = new MeshLambertMaterial({ color: 0x33495f, transparent: true });
    const trim = new MeshLambertMaterial({ color: 0xe4ded2, transparent: true });
    const tower = new Group();
    tower.position.set(b.x, 0, b.z);
    const { width: w, depth: d, height: h } = b;
    const walls = [box(0, h / 2, 0, w, h, d)];
    const windows: BoxGeometry[] = [];
    // A row of separate windows on every floor, standing just proud of the walls.
    for (let y = 4.9; y < h - 1; y += 3.2) {
      for (let x = -w / 2 + 1.5; x <= w / 2 - 1.4; x += 2.2) windows.push(box(x, y, 0, 1.3, 1.7, d + 0.08));
      for (let z = -d / 2 + 1.5; z <= d / 2 - 1.4; z += 2.2) windows.push(box(0, y, z, w + 0.08, 1.7, 1.3));
    }
    // Shop fronts and a door at street level, tall enough to walk through.
    windows.push(box(0, 1.4, 0, w - 1.4, 2.6, d + 0.06), box(0, 1.4, 0, w + 0.06, 2.6, d - 1.4));
    const trims = [box(0, 3.15, 0, w + 0.3, 0.3, d + 0.3)];
    // The rim of the roof.
    for (const side of [-1, 1]) {
      trims.push(box(0, h + 0.08, (side * d) / 2, w + 0.3, 0.3, 0.25), box((side * w) / 2, h + 0.08, 0, 0.25, 0.3, d + 0.3));
    }
    shape(tower, wall, walls);
    shape(tower, glass, windows);
    shape(tower, trim, trims);

    const rubble = new Group();
    rubble.position.set(b.x, 0, b.z);
    // Low enough to run through.
    const chunks = Array.from({ length: 14 }, (_, k) => {
      const chunk = new BoxGeometry(0.6 + (k % 3) * 0.5, 0.3 + (k % 2) * 0.3, 0.7 + (k % 4) * 0.3);
      return chunk.rotateX((k % 3) * 0.3).rotateY(k).translate((((k * 37) % 17) / 17 - 0.5) * w, 0.2, (((k * 53) % 19) / 19 - 0.5) * d);
    });
    shape(rubble, new MeshLambertMaterial({ color }), chunks);
    rubble.visible = false;
    scene.add(tower, rubble);
    return { tower, rubble, wall, glass, trim, color, fallen: 0 };
  });

  return {
    /** `watched` are the points that must stay visible from `eye`: a building in the way turns see-through. */
    update(city: readonly number[], eye: Vector3, watched: Vector3[], dt: number) {
      buildings.forEach((view, i) => {
        const b = CITY[i];
        const left = city[i] / CRASH.buildingHp;
        view.fallen = left > 0 ? 0 : Math.min(1, view.fallen + dt / FALL);
        view.tower.visible = view.fallen < 1;
        view.rubble.visible = left <= 0;
        view.tower.position.y = -view.fallen * view.fallen * b.height;
        // Damage shows as darker walls and a lean.
        view.wall.color.setHex(view.color).multiplyScalar(0.55 + 0.45 * left);
        view.tower.rotation.z = (left < 0.5 ? 0.03 : 0) + view.fallen * 0.2;
        const hiding = left > 0 && watched.some((point) => blocks(b, eye, point));
        view.wall.opacity = view.glass.opacity = view.trim.opacity = hiding ? 0.25 : 1;
        view.wall.depthWrite = view.glass.depthWrite = view.trim.depthWrite = !hiding;
      });
    },
  };
};
