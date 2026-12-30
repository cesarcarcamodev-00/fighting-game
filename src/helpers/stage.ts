import {
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  GridHelper,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  Scene,
  CylinderGeometry,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA } from '../config/tuning';
import { bakeGeometry } from './fuse';

/** Flat test arena: grid and posts give a sense of speed and distance. */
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

  const ground = new Mesh(new CircleGeometry(ARENA.radius + 1, 64), new MeshLambertMaterial({ color: 0x9a9478 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new GridHelper(ARENA.radius * 2, 30, 0x6f6a55, 0x857f68);
  grid.position.y = 0.01;
  scene.add(grid);

  const edge = new Mesh(new RingGeometry(ARENA.radius, ARENA.radius + 0.6, 96), new MeshBasicMaterial({ color: 0xffffff }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.02;
  scene.add(edge);

  const rocks: BufferGeometry[] = [];
  const post = new CylinderGeometry(1.2, 1.6, 1, 7);
  const stone = new MeshLambertMaterial({ color: 0x7d7466 });
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const height = 5 + ((i * 7) % 11);
    const rock = new Mesh(post, stone);
    rock.scale.y = height;
    rock.position.set(Math.cos(angle) * (ARENA.radius + 6), height / 2, Math.sin(angle) * (ARENA.radius + 6));
    rocks.push(bakeGeometry(rock));
  }
  // Floating rocks give the sky something to fly past.
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4;
    const out = ARENA.radius + 8 + ((i * 13) % 40);
    const rock = new Mesh(post, stone);
    rock.scale.set(1 + (i % 4), 1.5 + (i % 5), 1 + (i % 3));
    rock.rotation.set(i, i * 2, i * 3);
    rock.position.set(Math.cos(angle) * out, 8 + ((i * 11) % 38), Math.sin(angle) * out);
    rocks.push(bakeGeometry(rock));
  }
  scene.add(new Mesh(mergeGeometries(rocks), stone));
  return { scene, sun };
};
