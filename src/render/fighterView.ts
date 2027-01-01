import { AdditiveBlending, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3, type Scene } from 'three';
import { Animator, TWIST_END } from '../anim/animator';
import { Rig } from '../anim/rig';
import { MOVES, SIDESTEP, type MoveId, HEAVIES } from '../config/tuning';
import type { Palette } from '../helpers/mannequin';
import { lerpAngle } from '../helpers/math';
import { pivot } from '../helpers/mesh';
import type { Fighter } from '../sim/fighter';
import type { Effects } from './effects';
import { clinch, type Body } from './clinch';
import { Sash } from './sash';

export const PHASE_RED = 0xff1f3d;
/** Frames the parry tell stays lit at the start of a heavy. */
const TELL_FRAMES = 11;

/** Which limbs leave a trail in each strike. */
const STRIKING: Record<MoveId, ('handL' | 'handR' | 'footL' | 'footR')[]> = {
  jab: ['handL'],
  cross: ['handR'],
  roundhouse: ['footR'],
  gutKick: ['footL'],
  heelKick: ['footR'],
  dashStrike: ['footR'],
  heavy: ['handR'],
  finisher: ['footR'],
  grab: [],
  airKnee: ['footR'],
  airKick: ['footR'],
  spike: ['handL', 'handR'],
  launcher: ['footR'],
  sweep: ['footR'],
};

/** The on-screen body of one fighter. */
export class FighterView {
  readonly rig: Rig;
  readonly animator = new Animator();
  readonly position = new Vector3();
  private aura: Mesh<SphereGeometry, MeshBasicMaterial>;
  /** Mark on the ground below, for judging height and position in the air. */
  private marker: Mesh<RingGeometry, MeshBasicMaterial>;
  private sashes: Sash[];
  private yaw = 0;
  /** A foot came down this frame. */
  stepped = false;
  private time = 0;
  private ghostTimer = 0;
  private phase = 0;
  private streakTimer = 0;
  private furrowTimer = 0;
  /** How far the body is drawn from its place, to stay in a grabber's hands. */
  private nudge = new Vector3();
  /** Where the body was last frame. */
  private wake = new Vector3();

  /** Marks the wind-up of a heavy. Off for the player's own fighter, who has nothing to read there. */
  tells = true;

  constructor(scene: Scene, palette: Palette, readonly energy: number) {
    this.rig = new Rig(palette);
    const { group, joints } = this.rig.body;
    scene.add(group);

    const glow = new MeshBasicMaterial({ color: energy, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    this.aura = new Mesh(new SphereGeometry(1, 20, 14), glow);
    this.aura.position.y = 0.05;
    // Hung from the body root, so it lines up with the flight.
    joints.root.add(this.aura);

    this.marker = new Mesh(
      new RingGeometry(0.42, 0.52, 28),
      new MeshBasicMaterial({ color: energy, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    scene.add(this.marker);

    this.sashes = [-0.06, 0.06].map((x, i) => new Sash(scene, pivot(joints.hips, x, 0.04, -0.14), energy, i * 2));
  }

  update(f: Fighter, floor: number, alpha: number, dt: number, shaking: boolean, effects: Effects) {
    this.time += dt;
    this.position.lerpVectors(f.prevPos, f.pos, alpha);
    // In a grab the two turn together exactly, or the hands would trail the ankles they hold.
    this.yaw = f.state === 'grab' || f.state === 'grabbed' ? f.yaw : lerpAngle(this.yaw, f.yaw, 1 - Math.exp(-28 * dt));

    const { group, material } = this.rig.body;
    group.position.copy(this.position);
    group.rotation.y = this.yaw;
    // During hitstop only the one who was struck rattles.
    if (shaking) group.position.x += Math.sin(this.time * 190) * 0.07;

    const pose = this.animator.update(f, alpha, dt);
    const { stretch, hop, ride, footfall } = this.animator;
    group.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    this.rig.apply(pose, f.grounded, hop, dt, ride);
    this.stepped = footfall && f.grounded;
    if (this.stepped && f.vel.length() > 8) effects.dust(this.position, f.state === 'boost' ? 3 : 1);
    // Feet meeting the ground again after the twist.
    if (f.state === 'sidestep' && f.frame === TWIST_END && f.grounded) effects.dust(this.position, 1);
    for (const sash of this.sashes) sash.update(dt);

    const flashing = f.state === 'hit' && f.frame < 3;
    const slipping = f.state === 'sidestep' ? Math.sin(Math.min(1, (f.frame + alpha) / SIDESTEP.frames) * Math.PI) : 0;
    this.phase = Math.max(slipping, this.phase * Math.exp(-14 * dt));
    // Half gone and glowing red through the slip, solid again on arrival.
    material.transparent = this.phase > 0.02;
    material.opacity = 1 - this.phase * 0.8;
    if (flashing) material.emissive.setHex(0x999999);
    else material.emissive.setRGB(this.phase * 1.4, 0, this.phase * 0.06);

    this.updateAura(f, floor);
    if (this.tells && f.state === 'attack' && f.telegraph && f.frame < TELL_FRAMES) {
      // At the eyes: the fist is hidden behind the body during the wind-up.
      const eyes = this.rig.body.joints.neck.localToWorld(new Vector3(0.05, 0.2, 0.17));
      effects.glint(eyes, PHASE_RED, 0.25 + 0.75 * Math.sin((Math.PI * (f.frame + alpha)) / TELL_FRAMES));
    }
    this.speedEffects(f, dt, effects);
    this.trails(f, effects);
  }

  /** Called once both bodies are posed: moves this one to where the grabber's hands and blows are. */
  follow(f: Fighter, grabber: FighterView, dt: number) {
    const held = f.state === 'grabbed';
    if (held) this.nudge.copy(clinch(f.grabKind, f.frame, grabber.point, this.point));
    // Let go, it slides back to where the sim says it is.
    else this.nudge.multiplyScalar(Math.exp(-12 * dt));
    this.rig.body.group.position.add(this.nudge);
    if (held) {
      const low = Math.min(this.point('neck').y, this.point('footL').y, this.point('footR').y, this.point('hips').y) - 0.15;
      if (low < 0) this.rig.body.group.position.y -= low;
    }
  }

  private point: Body = (joint) => {
    const { body } = this.rig;
    return (joint === 'handL' || joint === 'handR' ? body[joint] : body.joints[joint]).getWorldPosition(new Vector3());
  };

  private updateAura(f: Fighter, floor: number) {
    const rushing = (f.state === 'boost' && !f.grounded) || f.state === 'dive';
    const strength = rushing ? 0.2 : 0;
    this.aura.material.opacity = strength * (0.8 + Math.sin(this.time * 34) * 0.2);
    this.aura.visible = strength > 0;
    const flicker = Math.sin(this.time * 27) * 0.05;
    this.aura.scale.set(0.58 - flicker, 1.3 + flicker * 2, 0.58 - flicker);
    this.marker.position.set(this.position.x, floor + 0.04, this.position.z);
    this.marker.material.opacity = Math.min(0.7, (this.position.y - floor) * 0.25);
    this.marker.scale.setScalar(1 + this.position.y * 0.03);
  }

  private speedEffects(f: Fighter, dt: number, effects: Effects) {
    this.ghostTimer -= dt;
    if ((f.state === 'dash' || f.state === 'chase' || (f.state === 'grab' && f.vel.length() > 6)) && this.ghostTimer <= 0) {
      this.ghostTimer = 0.06;
      effects.ghost(this.rig.body.group, this.energy);
    }
    if (f.state === 'sidestep' && this.ghostTimer <= 0) {
      this.ghostTimer = 0.035;
      effects.ghost(this.rig.body.group, PHASE_RED, 0.4, false);
    }
    const center = this.position.clone().setY(this.position.y + 1);
    if (f.rushing) {
      // A ribbon of light and close-packed afterimages draw the curve in the air.
      effects.ribbon(this.wake, center, this.energy, f.telegraph ? 0.12 : 0.08);
      if (this.ghostTimer <= 0) {
        this.ghostTimer = 0.035;
        effects.ghost(this.rig.body.group, this.energy, 0.32);
      }
    }
    const speed = f.vel.length();
    // The path of a swung or plunging body.
    if (f.state === 'grabbed' && speed > 8) effects.ribbon(this.wake, center, 0xffffff, 0.06);
    if (f.state === 'launched' && speed > 14) {
      effects.ribbon(this.wake, center, 0xffffff, 0.05);
      // Thrown low enough to tear up the ground on the way.
      this.furrowTimer -= dt;
      if (this.position.y < 1.6 && this.furrowTimer <= 0) {
        this.furrowTimer = 0.035;
        effects.dust(this.position.clone().setY(0.1), 6);
      }
    }
    this.wake.copy(center);
    this.streakTimer -= dt * speed;
    if (speed > 18 && this.streakTimer <= 0) {
      this.streakTimer = 2.4;
      effects.streak(this.position.clone().setY(this.position.y + 1), f.vel);
    }
  }

  private trails(f: Fighter, effects: Effects) {
    if (f.state !== 'attack') return;
    const spec = MOVES[f.move];
    if (f.frame < spec.startup - 4 || f.frame > spec.startup + spec.active + 1) return;
    const size = HEAVIES.includes(f.move) ? 0.24 : 0.14;
    for (const limb of STRIKING[f.move]) {
      effects.trail(this.rig.body[limb].getWorldPosition(new Vector3()), this.energy, size);
    }
  }
}
