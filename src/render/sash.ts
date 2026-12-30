import { BoxGeometry, InstancedMesh, MeshLambertMaterial, Object3D, Vector3, type Scene } from 'three';

const SEGMENTS = 7;
const LENGTH = 0.125;

/** A strip of cloth tied to the body. It trails every dash and flip, which makes the motion readable. */
export class Sash {
  private points: Vector3[] = [];
  private previous: Vector3[] = [];
  private strips: InstancedMesh;
  private dummy = new Object3D();
  private time = Math.random() * 10;

  constructor(scene: Scene, private anchor: Object3D, color: number, private phase: number) {
    const geometry = new BoxGeometry(0.1, 0.015, LENGTH * 1.12);
    this.strips = new InstancedMesh(geometry, new MeshLambertMaterial({ color }), SEGMENTS);
    this.strips.castShadow = true;
    this.strips.frustumCulled = false;
    scene.add(this.strips);
    for (let i = 0; i <= SEGMENTS; i++) {
      this.points.push(new Vector3(0, 1 - i * LENGTH, 0));
      this.previous.push(this.points[i].clone());
    }
  }

  update(dt: number) {
    const step = Math.min(dt, 1 / 30);
    this.time += step;
    const root = this.anchor.getWorldPosition(new Vector3());
    const jump = root.clone().sub(this.points[0]);
    // Carried along on a teleport instead of being stretched across the arena.
    if (jump.length() > 3) for (const list of [this.points, this.previous]) for (const p of list) p.add(jump);

    this.points[0].copy(root);
    const drag = Math.exp(-3.5 * step);
    for (let i = 1; i <= SEGMENTS; i++) {
      const p = this.points[i];
      const velocity = p.clone().sub(this.previous[i]).multiplyScalar(drag);
      this.previous[i].copy(p);
      p.add(velocity);
      p.y -= 9 * step * step;
      p.x += Math.sin(this.time * 6 + i * 0.9 + this.phase) * 2.2 * step * step;
      p.z += Math.cos(this.time * 5 + i * 0.8 + this.phase) * 2.2 * step * step;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i <= SEGMENTS; i++) {
        const a = this.points[i - 1];
        const b = this.points[i];
        const gap = b.clone().sub(a);
        const error = (gap.length() - LENGTH) / (gap.length() || 1);
        if (i === 1) b.addScaledVector(gap, -error);
        else {
          a.addScaledVector(gap, error * 0.5);
          b.addScaledVector(gap, -error * 0.5);
        }
        b.y = Math.max(0.03, b.y);
      }
    }
    for (let i = 0; i < SEGMENTS; i++) {
      this.dummy.position.lerpVectors(this.points[i], this.points[i + 1], 0.5);
      this.dummy.lookAt(this.points[i + 1]);
      this.dummy.updateMatrix();
      this.strips.setMatrixAt(i, this.dummy.matrix);
    }
    this.strips.instanceMatrix.needsUpdate = true;
  }
}
