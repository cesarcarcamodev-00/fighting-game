import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Object3D,
  RingGeometry,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type Object3D as Node,
  type Scene,
} from 'three';
import { EFFECTS } from '../config/tuning';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';

interface Particle {
  pos: Vector3;
  vel: Vector3;
  /** Direction a spark or ring faces. */
  aim: Vector3 | null;
  scale: Vector3;
  color: Color;
  life: number;
  max: number;
  grow: number;
  /** Lengthens with its own speed. */
  stretch: boolean;
}

const CAPACITY = 400;
const GHOST_LIFE = 0.22;
const GHOST_OPACITY = 0.18;

/** All particles of one shape, drawn in a single call. */
class Batch {
  private live: Particle[] = [];
  private mesh: InstancedMesh;
  private dummy = new Object3D();
  private tint = new Color();

  constructor(scene: Scene, geometry: BufferGeometry, private glow: boolean, private onTop = false) {
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: 2, opacity: glow ? 1 : 0.35 });
    if (glow) material.blending = AdditiveBlending;
    if (onTop) {
      material.depthTest = false;
      material.opacity = 0.9;
    }
    this.mesh = new InstancedMesh(geometry, material, CAPACITY);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, this.tint);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    if (onTop) this.mesh.renderOrder = 10;
    scene.add(this.mesh);
  }

  add(pos: Vector3, color: number, life: number, scale: Vector3, options: Partial<Particle> = {}) {
    if (this.live.length >= CAPACITY) this.live.shift();
    this.live.push({ pos: pos.clone(), vel: new Vector3(), aim: null, scale, color: new Color(color), life, max: life, grow: 0, stretch: false, ...options });
  }

  update(dt: number) {
    // Cues are added afresh every frame, so each is drawn exactly once whatever the frame rate.
    if (!this.onTop) this.live = this.live.filter((p) => (p.life -= dt) > 0);
    const drag = Math.exp(-6 * dt);
    this.live.forEach((p, i) => {
      p.vel.multiplyScalar(drag);
      p.pos.addScaledVector(p.vel, dt);
      p.scale.addScalar(p.grow * dt);
      if (p.stretch) p.scale.set(1, 1, Math.max(0.1, p.vel.length() * 0.035));
      const fade = p.life / p.max;
      const { dummy } = this;
      dummy.position.copy(p.pos);
      dummy.rotation.set(0, 0, 0);
      const aim = p.stretch ? p.vel : p.aim;
      if (aim) dummy.lookAt(p.pos.x + aim.x, p.pos.y + aim.y, p.pos.z + aim.z);
      dummy.scale.copy(p.scale);
      // Glows fade by darkening, which additive blending turns to nothing; dust thins out by shrinking.
      if (!this.glow) dummy.scale.multiplyScalar(Math.min(1, fade * 2));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, this.tint.copy(p.color).multiplyScalar(this.glow ? fade * EFFECTS.light : 1));
    });
    this.mesh.count = this.live.length;
    if (this.onTop) this.live = [];
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Short-lived visuals: sparks, shock rings, flashes, dust, wind and afterimages. */
export class Effects {
  private ghosts: { body: Node; material: MeshBasicMaterial; life: number; max: number }[] = [];
  private lines: Batch;
  private rings: Batch;
  private orbs: Batch;
  private clouds: Batch;
  /** Solid and never hidden: warnings must read against a bright sky and through bodies. */
  private signals: Batch;
  private cracks: Batch;
  private hoops: Batch;

  constructor(private scene: Scene) {
    this.lines = new Batch(scene, new BoxGeometry(0.025, 0.025, 1), true);
    this.rings = new Batch(scene, new RingGeometry(0.965, 1, 56), true);
    this.orbs = new Batch(scene, new SphereGeometry(1, 12, 8), true);
    this.clouds = new Batch(scene, new SphereGeometry(1, 8, 6), false);
    this.hoops = new Batch(scene, new RingGeometry(0.95, 1, 56), false, true);
    this.cracks = new Batch(scene, new BoxGeometry(0.05, 0.05, 1), false);
    this.signals = new Batch(scene, new BoxGeometry(0.05, 0.05, 1), false, true);
  }

  sparks(pos: Vector3, dir: Vector3, color: number, count: number, speed: number) {
    for (let i = 0; i < count * EFFECTS.amount; i++) {
      const vel = new Vector3().randomDirection().addScaledVector(dir, 0.9).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      this.lines.add(pos, color, 0.14 + Math.random() * 0.14, new Vector3(1, 1, 1), { vel, stretch: true });
    }
  }

  shockwave(pos: Vector3, facing: Vector3, color: number, size: number) {
    this.rings.add(pos, color, 0.22, new Vector3(0.2, 0.2, 0.2), { grow: (size * EFFECTS.size) / 0.22, aim: facing.clone() });
  }

  flash(pos: Vector3, color: number, size: number) {
    const s = size * EFFECTS.size;
    this.orbs.add(pos, color, 0.09, new Vector3(s, s, s), { grow: s * 2 });
  }

  dust(pos: Vector3, puffs: number) {
    const amount = Math.ceil(puffs * EFFECTS.amount);
    for (let i = 0; i < amount; i++) {
      const angle = (i / amount) * Math.PI * 2 + Math.random();
      const vel = new Vector3(Math.cos(angle), 0.25 + Math.random() * 0.4, Math.sin(angle)).multiplyScalar(3 + Math.random() * 4);
      this.clouds.add(pos, 0xb9ad94, 0.45, new Vector3(0.1, 0.1, 0.1).multiplyScalar(EFFECTS.size), { vel, grow: 0.7 * EFFECTS.size });
    }
  }

  /** Cracks split the floor around a hard landing, with dirt thrown up. */
  crater(pos: Vector3) {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const angle = ((i + Math.random() * 0.7) / count) * Math.PI * 2;
      const length = 0.8 + Math.random() * 1.3;
      const aim = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      const middle = pos.clone().addScaledVector(aim, length / 2 + 0.2).setY(0.02);
      this.cracks.add(middle, 0x2b2418, 2.6, new Vector3(1.5 + Math.random() * 2, 0.3, length), { aim });
    }
    this.dust(pos, 20);
  }

  /** Fading dot; chained along a fist it reads as a motion trail. */
  trail(pos: Vector3, color: number, size: number) {
    const s = size * EFFECTS.size;
    this.orbs.add(pos, color, 0.14, new Vector3(s, s, s), { grow: -s * 5 });
  }

  /** Strands of light joining two points; drawn every frame they hang in the air as the curve a body flew. */
  ribbon(from: Vector3, to: Vector3, color: number, width: number) {
    const aim = to.clone().sub(from);
    const length = aim.length();
    if (length < 0.02) return;
    aim.divideScalar(length);
    const across = new Vector3(-aim.z, 0, aim.x);
    if (across.lengthSq() < 0.01) across.set(1, 0, 0);
    across.normalize();
    const up = new Vector3().crossVectors(across, aim);
    // Light added to bright ground turns white, so start from a deeper shade to keep the fighter's colour.
    const shade = new Color(color);
    const deep = shade.multiply(shade.clone()).getHex();
    // One bright core with thinner strands around it, always in the same places so they join up.
    for (const [x, y, share] of [[0, 0, 1], [0.24, 0.3, 0.45], [-0.24, 0.3, 0.45], [0.2, -0.45, 0.35], [-0.2, -0.45, 0.35]]) {
      const middle = from.clone().lerp(to, 0.5).addScaledVector(across, x).addScaledVector(up, y);
      const thick = (width * share * EFFECTS.size) / 0.025;
      this.lines.add(middle, deep, 0.28, new Vector3(thick, thick, length * 1.08), { aim });
    }
  }

  /** Small star of light, redrawn each frame while it lasts. */
  glint(pos: Vector3, color: number, size: number) {
    for (const aim of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) {
      this.signals.add(pos, color, 0.03, new Vector3(0.8, 0.8, size), { aim });
    }
  }

  /** Ring drawn for one frame, for a timing cue that closes in. */
  timing(pos: Vector3, facing: Vector3, color: number, size: number) {
    this.hoops.add(pos, color, 0.02, new Vector3(size, size, size), { aim: facing.clone() });
  }

  /** Wind line left hanging in the air beside something moving fast. */
  streak(near: Vector3, vel: Vector3) {
    const dir = vel.clone().normalize();
    const pos = near.clone().addScaledVector(new Vector3().randomDirection().projectOnPlane(dir).normalize(), 0.9 + Math.random() * 2.2);
    this.lines.add(pos, 0xffffff, 0.22, new Vector3(0.5, 0.5, 1.5 + vel.length() * 0.08), { aim: dir });
  }

  /** Afterimage: a fading copy of a body in its current pose. */
  ghost(source: Group, color: number, life = GHOST_LIFE, glow = true) {
    const material = new MeshBasicMaterial({ color, transparent: true, opacity: GHOST_OPACITY, depthWrite: false, blending: glow ? AdditiveBlending : NormalBlending });
    const body = cloneRig(source);
    body.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      // Anything drawn as light is a glow, not part of the body.
      if (node.material.blending === AdditiveBlending) node.visible = false;
      node.material = material;
      node.castShadow = false;
    });
    this.scene.add(body);
    this.ghosts.push({ body, material, life, max: life });
  }

  update(dt: number) {
    this.ghosts = this.ghosts.filter((g) => {
      g.life -= dt;
      g.material.opacity = Math.max(0, (g.life / g.max) * GHOST_OPACITY);
      if (g.life > 0) return true;
      this.scene.remove(g.body);
      g.material.dispose();
      g.body.traverse((node) => {
        if (node instanceof SkinnedMesh) node.skeleton.dispose();
      });
      return false;
    });
    for (const batch of [this.lines, this.rings, this.orbs, this.clouds, this.signals, this.cracks, this.hoops]) batch.update(dt);
  }
}
