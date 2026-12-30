import { Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { Animator } from '../anim/animator';
import * as movePoses from '../anim/movePoses';
import * as poses from '../anim/poses';
import { Rig } from '../anim/rig';
import { gaitFor } from '../helpers/gait';
import type { Pose } from '../helpers/pose';
import type { FighterState } from '../sim/types';
import { World } from '../sim/world';

// Development page: every pose side by side. ?set=fight, move, live, run or strafe.

const set = new URLSearchParams(location.search).get('set') ?? 'live';
const entries: [string, Pose, boolean, Animator['ride']?][] = [];

if (set === 'live') {
  // The animator driven by real fighter states, to check blends, pitch and roll together.
  const cases: [string, FighterState, [number, number, number], 'ground' | 'fly' | 'air', number?][] = [
    ['idle', 'idle', [0, 0, 0], 'ground'],
    ['run', 'idle', [0, 0, 10], 'ground'],
    ['strafe left', 'idle', [10, 0, 0], 'ground'],
    ['strafe right', 'idle', [-10, 0, 0], 'ground'],
    ['backpedal', 'idle', [0, 0, -10], 'ground'],
    ['sprint', 'boost', [0, 0, 21], 'ground'],
    ['jump', 'idle', [0, 12, 4], 'air'],
    ['apex', 'idle', [0, 0, 4], 'air'],
    ['fall', 'idle', [0, -12, 4], 'air'],
    ['hover', 'idle', [0, 0, 0], 'fly'],
    ['fly forward', 'idle', [0, 0, 16], 'fly'],
    ['fly back', 'idle', [0, 0, -16], 'fly'],
    ['fly left', 'idle', [16, 0, 0], 'fly'],
    ['fly right', 'idle', [-16, 0, 0], 'fly'],
    ['fly up', 'idle', [0, 16, 0], 'fly'],
    ['fly down', 'idle', [0, -16, 0], 'fly'],
    ['boost', 'boost', [0, 0, 34], 'fly'],
    ['boost climb', 'boost', [0, 24, 24], 'fly'],
    ['boost down', 'boost', [0, -24, 24], 'fly'],
    ['boost straight up', 'boost', [0, 34, 0], 'fly'],
    ['dive', 'dive', [0, -40, 0], 'air', 20],
    ['dash ground', 'dash', [0, 0, 34], 'ground', 6],
    ['dash air', 'dash', [0, 0, 34], 'air', 8],
    ['slide left', 'dash', [34, 0, 0], 'ground', 6],
    ['guard air', 'guard', [0, 0, 0], 'fly'],
    ['knocked out', 'ko', [0, 0, 0], 'ground', 60],
  ];
  for (const [name, state, vel, mode, frame] of cases) {
    const f = new World().fighters[0];
    const animator = new Animator();
    f.setState(state, 40);
    f.frame = frame ?? 1;
    f.vel.set(...vel);
    f.dashDir.copy(f.vel).normalize();
    f.grounded = mode === 'ground';
    f.flying = mode === 'fly';
    for (let i = 0; i < 66; i++) animator.update(f, 0, 1 / 60);
    entries.push([name, animator.pose.slice(), f.grounded]);
  }
} else if (set === 'run' || set === 'strafe') {
  // Nine moments of one cycle at each speed.
  const straight = [['guard walk', 'guard', 0, 3], ['run', 'idle', 0, 10.5], ['sprint', 'boost', 0, 21], ['back', 'idle', 0, -10.5]] as const;
  const sideways = [['left', 'idle', 10.5, 0], ['right', 'idle', -10.5, 0], ['diagonal', 'idle', 7.4, 7.4], ['guard left', 'guard', 3, 0]] as const;
  for (const [name, state, x, z] of set === 'run' ? straight : sideways) {
    const speed = Math.hypot(x, z);
    const f = new World().fighters[0];
    const animator = new Animator();
    f.setState(state, 40);
    f.vel.set(x, 0, z);
    f.grounded = true;
    for (let i = 0; i < 90; i++) animator.update(f, 0, 1 / 60);
    const cycle = gaitFor(speed, z < 0).stride / speed;
    for (let i = 0; i < 9; i++) {
      animator.update(f, 0, cycle / 9);
      entries.push([`${name} ${i}`, animator.pose.slice(), true, { ...animator.ride }]);
    }
  }
} else {
  const source: Record<string, Pose | Pose[]> = set === 'move' ? { ...movePoses } : { ...poses };
  for (const [name, pose] of Object.entries(source)) {
    if (Array.isArray(pose)) pose.forEach((p, i) => entries.push([`${name} ${i}`, p, true]));
    else entries.push([name, pose, true]);
  }
}

const COLUMNS = 9;
const CELL = 2.5;
const rows = Math.ceil(entries.length / COLUMNS);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new Scene();
scene.background = new Color(0x8fb4d9);
const sun = new DirectionalLight(0xffffff, 2);
sun.position.set(3, 6, 8);
scene.add(new HemisphereLight(0xffffff, 0x666666, 1.8), sun);

const height = rows * CELL;
const width = (height * innerWidth) / innerHeight;
const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 100);
camera.position.z = 30;
camera.updateMatrixWorld();

entries.forEach(([name, pose, planted, ride], i) => {
  const rig = new Rig({ main: 0x1f8a8a, dark: 0x20262e, skin: 0xd9a47c });
  // Pose at the origin so grounding sees a floor at zero, then move into the grid.
  rig.body.group.rotation.y = set === 'strafe' ? 0.25 : 1.3;
  for (let k = 0; k < 30; k++) rig.apply(pose, planted, 0, 1 / 30, ride);
  const x = ((i % COLUMNS) + 0.5 - COLUMNS / 2) * (width / COLUMNS);
  const y = height / 2 - (Math.floor(i / COLUMNS) + 1) * CELL + 0.35;
  rig.body.group.position.set(x, y, 0);
  scene.add(rig.body.group);
  const at = new Vector3(x, y - 0.1, 0).project(camera);
  const label = document.createElement('span');
  label.textContent = name;
  label.style.left = `${((at.x + 1) / 2) * innerWidth}px`;
  label.style.top = `${((1 - at.y) / 2) * innerHeight}px`;
  document.body.append(label);
});
renderer.render(scene, camera);
