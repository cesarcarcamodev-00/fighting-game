import { Vector3 } from 'three';
import { AIR_MOVES, ARENA, CHASE, CITY, COMBO, COUNTER, CRASH, DELAY, DT, ESCAPE, FPS, HEAVIES, LIGHTS, LINK, MOVE, MOVES, RESOURCES, RUSH, SIDESTEP, STANCE, TRACK, WALL, type MoveId } from '../config/tuning';
import { approachAt, planApproach, type Approach } from '../helpers/approach';
import { floorAt, pushOut, type Wall } from '../helpers/arena';
import { SCRIPTS, type Spot } from '../helpers/grab';
import { linkCost } from '../helpers/link';
import { clamp, damp, easeSine, lerp, lerpAngle, wrapAngle, yawOf } from '../helpers/math';
import { centerOf, flatDistance, forwardOf, turnToward, wishOf } from '../helpers/spatial';
import { aimOf } from '../helpers/toss';
import type { FighterState, Intent, SimEvent } from './types';

/** How long an early press is remembered, so inputs never feel dropped. */
const BUFFER = 9;
const isAirMove = (move: MoveId) => (AIR_MOVES as readonly string[]).includes(move);

export interface FighterHost {
  emit(event: SimEvent): void;
  /** What is left of each building. */
  readonly city: number[];
  /** A thrown body hit a building or the edge; `speed` is how hard. */
  crash(who: Fighter, wall: Wall, speed: number): void;
}

export class Fighter {
  pos = new Vector3();
  prevPos = new Vector3();
  vel = new Vector3();
  yaw = 0;
  state: FighterState = 'idle';
  frame = 0;
  duration = 0;
  move: MoveId = 'jab';
  hasHit = false;
  connected = false;
  grounded = true;
  flying = false;
  hp = RESOURCES.maxHp;
  stance = STANCE.start;
  /** Stance ran out: open, and unable to escape, until free again. */
  broken = false;
  /** Bumped on every state change so animation can restart its blend. */
  serial = 0;
  guardAge = 999;
  guardGap = 999;
  parryReady = false;
  airFrames = 0;
  private lightBuffer = 0;
  private heavyBuffer = 0;
  private dashBuffer = 0;
  private jumpBuffer = 0;
  private diveBuffer = 0;
  private grabBuffer = 0;
  /** Which finisher a grab turned into, and where and which way it began. */
  grabKind = 0;
  grabYaw = 0;
  readonly grabFrom = new Vector3();
  /** Share of its damage the running finisher does, having been used before. */
  grabScale = 1;
  /** The last endings landed, one letter each. */
  recent = '';
  /** Already hit something since being launched. */
  crashed = false;
  /** Still climbing from a jump whose height the button can cut short. */
  private jumpRising = false;
  private hop = false;
  private dashGap = 999;
  /** A fresh dash, not one from a mashed string, can turn into a vanish. */
  vanishReady = false;
  /** Frames the running heavy has been held back. */
  private held = 0;
  /** Approach speed carried into an attack. */
  private carry = 0;
  /** The curve this attack follows in, if it came out of a dash. */
  approach: Approach | null = null;
  /** Winding up a heavy the opponent is free to parry. */
  telegraph = false;
  /** Hits landed in a row while the opponent could not act. */
  combo = 0;
  /** Hit the ground since being launched. */
  bounced = false;
  /** Frame of a launch from which its victim can dash or guard out. */
  escapeAt: number = CHASE.escapeAt;
  /** Frames since a dash was pressed while caught in a combo. */
  escapeAge = 999;
  private escapeGap = 999;
  escapeReady = false;
  /** Frames since a blow that can be linked into another chase, or -1. */
  linkAge = -1;
  /** Waiting for a spiked body to hit the ground before the link opens. */
  linkWait = false;
  /** Chases linked in this combo. */
  loops = 0;
  private rebound = 0;
  /** Frames left hanging in the air after being caught. */
  private hang = 0;
  /** Thrown by a finisher and not yet recovered, so it cannot happen twice in one combo. */
  tossed = false;
  /** Hit by the last blow of a chase: nothing more connects until they recover. */
  spared = false;
  /** Landed a toss and may still give chase, once. */
  chaseReady = false;
  /** Knocked down: nothing connects and there is no way out until back up. */
  floored = false;
  /** Extra air knees left from an upward toss. */
  juggle = 0;
  /** Frames left to start a follow-up after catching up. */
  pursuit = 0;
  /** Climb minus sink held, for aiming a toss. */
  lift = 0;
  /** Building whose face was touched on the last frame, or -1. */
  private contact = -1;
  /** Building already run on, which cannot be again before landing or jumping off another. */
  private wallSpent = -1;
  /** Points out of the wall being run on. */
  readonly wallNormal = new Vector3();
  /** -1..1 along the face; 0 runs straight up. */
  wallAlong = 0;
  /** Frames left in which a dash is a long one, having just left a wall. */
  offWall = 0;
  /** The running dash is the long one off a wall. */
  pounce = false;
  /** Frames since dash was last pressed. */
  private tapGap = 999;
  /** Quick presses in a row, so that mashing does not count as a double tap. */
  private taps = 0;
  /** The buffered dash is the second of two quick presses. */
  private twice = false;
  /** The running dash follows the opponent. */
  tracking = false;
  readonly orbit = { side: 1, angle: 0, arc: 0, radius: 0, height: 0 };
  /** Direction held on the ground plane, for moves that pick a side. */
  readonly wish = new Vector3();
  readonly dashDir = new Vector3();
  readonly dashFrom = new Vector3();

  constructor(readonly index: number, readonly host: FighterHost) {}

  reset(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.prevPos.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.hp = RESOURCES.maxHp;
    this.stance = STANCE.start;
    this.broken = false;
    this.dropLinks();
    this.grounded = true;
    this.flying = false;
    this.airFrames = 0;
    this.lightBuffer = this.heavyBuffer = this.dashBuffer = this.jumpBuffer = this.diveBuffer = this.grabBuffer = 0;
    this.jumpRising = false;
    this.dashGap = 999;
    this.guardAge = this.guardGap = this.escapeAge = this.escapeGap = 999;
    this.parryReady = this.escapeReady = false;
    this.combo = 0;
    this.tossed = this.spared = this.chaseReady = this.floored = false;
    this.juggle = 0;
    this.pursuit = this.hang = 0;
    this.grabScale = 1;
    this.recent = '';
    this.crashed = false;
    this.contact = this.wallSpent = -1;
    this.offWall = this.wallAlong = 0;
    this.pounce = this.twice = this.tracking = false;
    this.tapGap = 999;
    this.taps = 0;
    this.wallNormal.set(0, 0, 0);
    this.setState('idle');
  }

  setState(state: FighterState, duration = 0) {
    this.state = state;
    this.approach = null;
    this.frame = 0;
    this.duration = duration;
    this.serial++;
  }

  get invulnerable() {
    return this.spared || this.floored || ['vanish', 'sidestep', 'down', 'getup', 'grab', 'grabbed', 'ko'].includes(this.state);
  }

  gainStance(amount: number) {
    if (this.broken) return;
    this.stance = Math.min(RESOURCES.maxStance, this.stance + amount);
  }

  /** Takes stance away. True if that emptied the bar, which stays empty until the fighter is free. */
  drainStance(amount: number) {
    if (this.broken) return false;
    this.stance -= amount;
    if (this.stance > 0) return false;
    this.stance = 0;
    this.broken = true;
    return true;
  }

  recoverStance() {
    if (!this.broken) return;
    this.broken = false;
    this.stance = STANCE.restored;
  }

  dropLinks() {
    this.linkAge = -1;
    this.linkWait = false;
    this.loops = 0;
  }

  /** A dash while the chance is open earns another chase. A spiked body has to land first. */
  private tryLink() {
    if (this.linkAge < 0 || this.stance <= linkCost(this.loops)) return;
    this.stance -= linkCost(this.loops);
    this.loops++;
    this.chaseReady = true;
    this.linkAge = -1;
    // Held until the blow has played out.
    this.dashBuffer = CHASE.maxFrames;
  }

  /** The press was spent on a counter, so no dash follows from it. */
  dropDash() {
    this.dashBuffer = 0;
  }

  /** In the wind-up of something, so a hit now counts as a counter. */
  get exposed() {
    return this.state === 'attack' && this.frame < MOVES[this.move].startup;
  }

  /** Curving in on the opponent, before the blow. */
  get rushing() {
    return this.exposed && this.approach !== null;
  }

  /** Records presses even during hitstop, so buffering works through impacts. */
  readInput(intent: Intent) {
    this.wish.set(intent.moveX, 0, intent.moveZ);
    this.lift = (intent.rise ? 1 : 0) - (intent.descend ? 1 : 0);
    // A blow asked for during a chase waits for the arrival.
    const keep = this.state === 'chase' ? CHASE.maxFrames : BUFFER;
    // Light while guarding is a grab, and so is its own button.
    if (intent.grabPressed || (intent.lightPressed && intent.guardHeld)) this.grabBuffer = BUFFER;
    else if (intent.lightPressed) this.lightBuffer = keep;
    if (intent.heavyPressed) this.heavyBuffer = keep;
    if (intent.dashPressed) {
      this.dashBuffer = BUFFER;
      this.taps = this.tapGap <= TRACK.window ? this.taps + 1 : 1;
      this.twice = this.taps === 2;
      this.tapGap = 0;
      this.tryLink();
      if (this.state === 'hit' || this.state === 'launched') {
        // One deliberate press, not mashing, slips out of a combo.
        this.escapeReady = this.escapeGap > ESCAPE.lockout;
        this.escapeAge = 0;
        this.escapeGap = 0;
      }
    }
    if (intent.jumpPressed) {
      this.jumpBuffer = BUFFER;
      this.hop = intent.hop;
      // A swiped jump replaces the dash its touch began, even when both arrive on one frame.
      if (intent.hop) {
        this.dashBuffer = 0;
        this.tapGap = 999;
      }
    }
    if (intent.divePressed && !this.grounded) this.diveBuffer = BUFFER;
    if (intent.guardPressed) {
      // Mashing guard does not earn a parry window.
      this.parryReady = this.guardGap > COUNTER.parryLockout;
      this.guardAge = 0;
      this.guardGap = 0;
    }
  }

  update(intent: Intent, foe: Fighter) {
    this.prevPos.copy(this.pos);
    this.frame++;
    this.guardAge++;
    this.guardGap++;
    this.dashGap++;
    this.tapGap++;
    this.pursuit--;
    this.escapeAge++;
    this.escapeGap++;
    this.offWall = Math.max(0, this.offWall - 1);
    if (this.linkAge >= 0 && ++this.linkAge >= LINK.window) this.linkAge = -1;
    if (this.state !== 'ko') this.gainStance(STANCE.regen);

    switch (this.state) {
      case 'idle':
        this.updateFree(intent, foe);
        break;
      case 'dash':
        this.updateDash(intent, foe);
        break;
      case 'wallrun':
        this.updateWallRun(intent, foe);
        break;
      case 'chase':
        this.updateChase(foe);
        break;
      case 'boost':
        this.updateBoost(intent, foe);
        break;
      case 'dive':
        this.updateDive(intent, foe);
        break;
      case 'attack':
        this.updateAttack(intent, foe);
        break;
      case 'guard':
        this.updateGuard(intent, foe);
        break;
      case 'sidestep':
        this.updateSidestep(foe);
        break;
      case 'launched':
        this.updateLaunched(intent, foe);
        break;
      case 'grab':
        this.updateGrab(foe);
        break;
      case 'grabbed':
        break;
      case 'down':
        this.brake(8);
        if (this.frame >= this.duration) this.setState('getup', 20);
        break;
      case 'getup':
      case 'blockstun':
      case 'stagger':
      case 'hit':
      case 'vanish':
        this.brake(this.state === 'hit' ? 5 : 7);
        this.endAfter();
        break;
      case 'ko':
        this.brake(3);
        break;
    }

    this.integrate();
  }

  private endAfter() {
    if (this.frame >= this.duration) this.setState('idle');
  }

  private updateFree(intent: Intent, foe: Fighter) {
    const moving = Math.hypot(intent.moveX, intent.moveZ) > 0.1;
    if (this.tryJump(intent)) return;
    // Just off a wall the jump carries itself, whatever is still held.
    if (this.offWall > WALL.window - WALL.lock && !this.grounded && !this.flying) {
      if (this.tryDash(intent, foe)) return;
      this.tryAttack(foe);
      return;
    }
    // Having caught someone, the stick no longer drifts away from them.
    if (this.pursuit > 0 && foe.tossed) this.cling(foe);
    else this.locomote(intent, this.flying ? MOVE.flySpeed : this.grounded ? MOVE.runSpeed : MOVE.airSpeed);

    if (intent.lockOn) this.faceFoe(foe, 0.25);
    else if (moving) this.yaw = lerpAngle(this.yaw, yawOf(intent.moveX, intent.moveZ), 0.25);

    if (this.tryDash(intent, foe)) return;
    if (this.tryAttack(foe)) return;
    if (!this.grounded && intent.dropPressed) this.flying = false;
    if (!this.grounded && (this.diveBuffer > 0 || (!this.flying && intent.descend && this.airFrames > 6))) {
      this.startDive();
    } else if (intent.guardHeld) this.setState('guard');
  }

  private startDive() {
    this.diveBuffer = 0;
    this.setState('dive');
    this.host.emit({ type: 'dash', pos: centerOf(this.pos), dir: new Vector3(0, -1, 0), power: 0.6, who: this.index });
  }

  /**
   * On the ground, jump. In the air, take off into flight. A jump out of a run-up
   * becomes a long leap. `keepState` lets a guard hop without dropping.
   */
  private tryJump(intent: Intent, keepState = false) {
    if (this.jumpBuffer <= 0) return false;
    this.jumpBuffer = 0;
    const dir = new Vector3(0, 1, 0);
    if (this.hop && Math.hypot(intent.moveX, intent.moveZ) < 0.1) this.vel.x = this.vel.z = 0;
    if (this.grounded) {
      const speed = Math.hypot(this.vel.x, this.vel.z);
      const leap = this.state === 'dash' || this.state === 'boost';
      if (speed > MOVE.leapCarry) {
        this.vel.x *= MOVE.leapCarry / speed;
        this.vel.z *= MOVE.leapCarry / speed;
      }
      this.vel.y = leap ? MOVE.leapSpeed : MOVE.jumpSpeed;
      this.grounded = false;
      this.flying = false;
      this.jumpRising = true;
      this.host.emit({ type: 'jump', pos: this.pos.clone(), dir, power: leap ? 0.8 : 0.4, who: this.index });
    } else {
      if (!this.flying) this.host.emit({ type: 'takeoff', pos: centerOf(this.pos), dir, power: 0.5, who: this.index });
      this.flying = true;
      this.jumpRising = false;
      this.vel.y = Math.max(this.vel.y, MOVE.takeoffSpeed);
      // Shift still held from the run-up: go straight into the boost.
      if (!keepState && intent.dashHeld) {
        this.setState('boost');
        return true;
      }
    }
    if (!keepState && this.state !== 'idle') this.setState('idle');
    return true;
  }

  /** Running, air control and flight, shared by every state that allows movement. */
  private locomote(intent: Intent, speed: number) {
    if (this.state !== 'idle') this.tryJump(intent, true);
    if (this.flying) {
      const wish = wishOf(intent);
      this.steer(wish.x, wish.z, speed, MOVE.flyAccel);
      this.vel.y = damp(this.vel.y, wish.y * speed, MOVE.flyAccel, DT);
      return;
    }
    this.steer(intent.moveX, intent.moveZ, speed, this.grounded ? MOVE.groundAccel : MOVE.airAccel);
    if (this.jumpRising && this.airFrames > 4) {
      if (this.vel.y <= 0) this.jumpRising = false;
      else if (!intent.rise) {
        this.vel.y *= MOVE.jumpCut;
        this.jumpRising = false;
      }
    }
  }

  private steer(x: number, z: number, speed: number, accel: number) {
    // Already moving faster in the wished direction: let the momentum run out slowly.
    const along = this.vel.x * x + this.vel.z * z;
    const carrying = along > 0 && Math.hypot(this.vel.x, this.vel.z) > speed * 1.05;
    const rate = carrying ? accel * MOVE.glide : accel;
    this.vel.x = damp(this.vel.x, x * speed, rate, DT);
    this.vel.z = damp(this.vel.z, z * speed, rate, DT);
  }

  private brake(rate: number) {
    this.steer(0, 0, 0, this.grounded ? rate : rate * 0.4);
    if (this.flying) this.vel.y = damp(this.vel.y, 0, rate, DT);
  }

  private faceFoe(foe: Fighter, t: number) {
    if (flatDistance(this.pos, foe.pos) > 0.3) {
      this.yaw = lerpAngle(this.yaw, yawOf(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z), t);
    }
  }

  private startChase(foe: Fighter) {
    this.dashBuffer = 0;
    this.chaseReady = false;
    // Linked again: the victim is back in play, and has a fresh chance to get out.
    if (this.loops > 0) {
      foe.spared = false;
      foe.recoverStance();
    }
    this.grounded = false;
    this.flying = true;
    this.jumpRising = false;
    const frames = Math.round((this.pos.distanceTo(foe.pos) / CHASE.speed) * FPS);
    this.setState('chase', clamp(frames, CHASE.minFrames, CHASE.maxFrames));
    this.host.emit({ type: 'chase', pos: centerOf(this.pos), dir: foe.vel.clone().normalize(), power: 1, who: this.index, loops: this.loops });
  }

  /** Homes in on a tossed opponent and stops them in the air. If they escape first, it is lost. */
  private updateChase(foe: Fighter) {
    if (foe.state !== 'launched') {
      this.vel.multiplyScalar(0.35);
      this.setState('idle');
      return;
    }
    const left = Math.max(1, this.duration - this.frame + 1);
    const side = new Vector3(this.pos.x - foe.pos.x, 0, this.pos.z - foe.pos.z);
    if (side.length() < 0.5) side.copy(forwardOf(this.yaw)).negate();
    const target = foe.pos.clone().addScaledVector(foe.vel, left * DT).addScaledVector(side.normalize(), CHASE.distance);
    target.y = Math.max(target.y, 0.3);
    this.vel.subVectors(target, this.pos).divideScalar(left * DT);
    this.faceFoe(foe, 0.6);
    if (this.frame < this.duration) return;
    foe.catchInAir();
    // Caught is caught: after the first chase too there is time for the blows to land.
    foe.escapeAt = this.loops > 0 ? foe.frame + LINK.escapeAfter : Math.max(foe.escapeAt, foe.frame + CHASE.caughtFor);
    this.vel.copy(foe.vel);
    this.pursuit = CHASE.hang;
    this.faceFoe(foe, 1);
    this.host.emit({ type: 'catch', pos: centerOf(this.pos), dir: forwardOf(this.yaw), power: 0.5, who: this.index });
    if (!this.tryAttack(foe)) this.setState('idle');
  }

  /** Moves with a caught opponent, drawn to striking distance on whichever side this fighter is. */
  private cling(foe: Fighter) {
    const side = new Vector3(this.pos.x - foe.pos.x, 0, this.pos.z - foe.pos.z);
    if (side.length() < 0.3) side.copy(forwardOf(this.yaw)).negate();
    const spot = foe.pos.clone().addScaledVector(side.normalize(), CHASE.distance);
    spot.y = Math.max(spot.y, 0);
    this.vel.copy(foe.vel).add(spot.sub(this.pos).multiplyScalar(CHASE.pull).clampLength(0, CHASE.pullSpeed));
  }

  /** Stays up for a moment, as after hitting a wall. */
  holdAir(frames: number) {
    this.hang = Math.max(this.hang, frames);
  }

  private catchInAir() {
    this.hang = CHASE.hang;
    this.vel.multiplyScalar(0.12).setY(1);
  }

  /** Starts a run if this wall is being pushed into, from the air or at a sprint. */
  private tryWallRun(normal: Vector3, building: number) {
    if (building < 0 || building === this.wallSpent || this.broken) return false;
    const sprinting = this.state === 'boost' || this.state === 'dash';
    const jumping = this.state === 'idle' && !this.grounded && !this.flying;
    if (!sprinting && !jumping) return false;
    const into = this.wish.dot(normal);
    if (into > -WALL.into || this.pos.y > CITY[building].height - 2) return false;
    const tangent = new Vector3(normal.z, 0, -normal.x);
    let along = this.wish.dot(tangent);
    if (Math.abs(along) < 0.35) along = 0;
    this.wallNormal.copy(normal);
    this.wallAlong = clamp(along * 1.3, -1, 1);
    this.wallSpent = building;
    this.grounded = false;
    this.flying = false;
    this.jumpRising = false;
    this.dashBuffer = 0;
    this.setState('wallrun', WALL.frames);
    this.yaw = this.wallAlong === 0 ? yawOf(-normal.x, -normal.z) : yawOf(tangent.x * along, tangent.z * along);
    this.moveOnWall();
    this.host.emit({ type: 'dash', pos: centerOf(this.pos), dir: new Vector3(0, 1, 0), power: 0.5, who: this.index });
    return true;
  }

  private moveOnWall() {
    const { x, z } = this.wallNormal;
    const run = this.wallAlong * WALL.speed;
    const k = this.frame / WALL.frames;
    const share = Math.abs(this.wallAlong);
    // Straight up keeps climbing; along the face it arcs up and then comes down.
    this.vel.set(z * run - x * WALL.press, WALL.climb * (1 - share * 0.55 - k * (0.65 + share * 0.45)), -x * run - z * WALL.press);
  }

  private updateWallRun(intent: Intent, foe: Fighter) {
    if (this.jumpBuffer > 0) return this.wallJump();
    this.offWall = WALL.window;
    if (this.dashBuffer > 0) {
      this.vel.copy(this.wallNormal).multiplyScalar(4);
      this.tryDash(intent, foe);
      return;
    }
    const height = this.contact >= 0 ? CITY[this.contact].height : CITY[this.wallSpent].height;
    if (this.pos.y > height - 1 && this.vel.y > 0) {
      // Over the edge and onto the roof.
      this.vel.set(-this.wallNormal.x * 7, WALL.vault, -this.wallNormal.z * 7);
      this.setState('idle');
      return;
    }
    const letGo = this.frame > 6 && this.wish.dot(this.wallNormal) > WALL.into;
    // Past the corner, down at the street, out of breath, or pulled away.
    if (this.contact < 0 || this.grounded || letGo || this.frame >= this.duration) {
      this.vel.set(this.vel.x * 0.6 + this.wallNormal.x * 4, this.vel.y, this.vel.z * 0.6 + this.wallNormal.z * 4);
      this.setState('idle');
      return;
    }
    this.moveOnWall();
  }

  /** Kicks off the face, carrying the run, and toward wherever the stick leads away from it. */
  private wallJump() {
    this.jumpBuffer = 0;
    const normal = this.wallNormal;
    const run = this.wallAlong * WALL.speed * 0.6;
    const out = new Vector3(normal.x * WALL.jumpOut + normal.z * run, 0, normal.z * WALL.jumpOut - normal.x * run);
    if (this.wish.dot(normal) > 0.2) out.addScaledVector(this.wish, WALL.jumpOut * 0.6);
    this.vel.copy(out).setY(WALL.jumpUp);
    this.yaw = yawOf(out.x, out.z);
    this.offWall = WALL.window;
    this.setState('idle');
    this.host.emit({ type: 'jump', pos: this.pos.clone(), dir: out.clone().normalize(), power: 0.8, who: this.index });
  }

  private tryDash(intent: Intent, foe: Fighter) {
    if (this.dashBuffer <= 0) return false;
    if (this.chaseReady && foe.state === 'launched') {
      this.startChase(foe);
      return true;
    }
    this.dashBuffer = 0;
    // Off a wall the dash is faster and farther, and still goes where it is steered.
    const tracking = this.canTrack(foe);
    const pounce = this.offWall > 0 || (tracking && this.state === 'dash' && this.pounce);
    this.twice = false;
    this.offWall = 0;
    if (tracking) this.dashDir.subVectors(foe.pos, this.pos);
    else wishOf(intent, this.dashDir);
    // A stick still held toward the wall just left does not send the dash back into it.
    if (!tracking && pounce && this.dashDir.dot(this.wallNormal) < -WALL.into) this.dashDir.set(0, 0, 0);
    // With no direction held, a dash closes on the opponent, or dodges back from a blow on its way.
    if (this.dashDir.lengthSq() < 0.01) {
      this.dashDir.subVectors(foe.pos, this.pos);
      if (foe.exposed && this.dashDir.length() < MOVE.dodgeRange) this.dashDir.negate().setY(0);
    }
    // From the ground, only a clear upward aim leaves it.
    if (this.grounded && !tracking && this.dashDir.y < 0.35) this.dashDir.y = 0;
    if (this.dashDir.lengthSq() < 0.01) this.dashDir.copy(forwardOf(this.yaw));
    this.dashDir.normalize();
    if (this.dashDir.y > 0.2) this.grounded = false;
    this.dashFrom.copy(this.pos);
    this.vanishReady = this.dashGap > COUNTER.vanishLockout;
    this.dashGap = 0;
    this.jumpRising = false;
    this.setState('dash', tracking ? TRACK.frames : pounce ? WALL.pounceFrames : MOVE.dashFrames);
    this.pounce = pounce;
    this.tracking = tracking;
    if (pounce) this.flying = false;
    this.host.emit({ type: 'dash', pos: centerOf(this.pos), dir: this.dashDir.clone(), power: 0.4, who: this.index });
    return true;
  }

  private canTrack(foe: Fighter) {
    // Breaking out of a toss is never a follow.
    return this.twice && this.state !== 'launched' && this.pos.distanceTo(foe.pos) <= TRACK.reach;
  }

  private updateDash(intent: Intent, foe: Fighter) {
    const t = this.frame / this.duration;
    const wish = wishOf(intent);
    if (this.grounded) wish.y = 0;
    if (this.pounce && wish.dot(this.wallNormal) < -WALL.into) wish.set(0, 0, 0);
    let arrived = false;
    if (this.tracking) {
      const to = foe.pos.clone().sub(this.pos);
      if (this.grounded && to.y < 1) to.y = 0;
      arrived = to.length() <= CHASE.distance + 0.2;
      if (!arrived) turnToward(this.dashDir, to.normalize(), TRACK.turn * DT);
      if (this.dashDir.y > 0.2) this.grounded = false;
    } else if (wish.lengthSq() > 0.2) turnToward(this.dashDir, wish.normalize(), MOVE.dashTurn * DT);
    this.vel.copy(this.dashDir).multiplyScalar((this.pounce ? WALL.pounceSpeed : MOVE.dashSpeed) * (arrived ? 0 : 1 - t * t * 0.5));
    if (intent.lockOn) this.faceFoe(foe, 0.3);
    else if (Math.hypot(this.dashDir.x, this.dashDir.z) > 0.2) {
      this.yaw = lerpAngle(this.yaw, yawOf(this.dashDir.x, this.dashDir.z), 0.3);
    }
    if (this.frame >= MOVE.dashStrikeAt && this.tryAttack(foe)) return;
    // Everything cancels the back half of a dash, another dash included.
    // A second quick tap does not wait, so that it can turn the first into a follow.
    if ((this.frame >= MOVE.dashChainAt || (this.canTrack(foe) && !this.tracking)) && this.tryDash(intent, foe)) return;
    if (this.frame > 3 && this.tryJump(intent)) return;
    if (!this.grounded && this.diveBuffer > 0) return this.startDive();
    if (this.frame < this.duration && !arrived) return;
    if (intent.dashHeld && !arrived && wishOf(intent).lengthSq() > 0.01) this.setState('boost');
    else {
      this.vel.multiplyScalar(0.6);
      this.setState('idle');
    }
  }

  /** Sprint on the ground, high-speed flight in the air: speed builds and the course bends. */
  private updateBoost(intent: Intent, foe: Fighter) {
    if (!this.grounded) this.flying = true;
    else if (this.tryJump(intent)) return;

    const wish = wishOf(intent);
    if (this.grounded) wish.y = 0;
    const moving = wish.lengthSq() > 0.01;
    if (moving) {
      wish.normalize();
      const speed = this.vel.length();
      const top = this.grounded ? MOVE.sprintSpeed : MOVE.boostSpeed;
      const next = speed < top ? Math.min(top, speed + MOVE.boostRamp * DT) : damp(speed, top, 4, DT);
      const course = speed > 1 ? this.vel.clone().divideScalar(speed) : wish.clone();
      this.vel.copy(turnToward(course, wish, MOVE.boostTurn * DT)).multiplyScalar(next);
      if (this.grounded) this.vel.y = 0;
    }
    if (Math.hypot(this.vel.x, this.vel.z) > 4) this.yaw = lerpAngle(this.yaw, yawOf(this.vel.x, this.vel.z), 0.25);

    if (this.tryDash(intent, foe) || this.tryAttack(foe)) return;
    // Pull up in striking range instead of flying through a locked target.
    const toFoe = foe.pos.clone().sub(this.pos);
    if (intent.lockOn && toFoe.length() < 2.6 && this.vel.dot(toFoe) > 0) {
      this.vel.multiplyScalar(0.25);
      this.setState('idle');
    } else if (intent.guardHeld) this.setState('guard');
    else if (!intent.dashHeld || !moving) this.setState('idle');
  }

  /** Meteor drop: straight down, steerable, cancellable into anything. */
  private updateDive(intent: Intent, foe: Fighter) {
    this.flying = false;
    this.steer(intent.moveX, intent.moveZ, MOVE.diveSteer, MOVE.airAccel);
    this.vel.y = damp(this.vel.y, -MOVE.diveSpeed, 9, DT);
    if (intent.lockOn) this.faceFoe(foe, 0.25);
    if (this.tryJump(intent) || this.tryDash(intent, foe) || this.tryAttack(foe)) return;
    if (intent.guardHeld) this.setState('guard');
  }

  private tryAttack(foe: Fighter) {
    if (this.pursuit > 0 && foe.tossed && (this.heavyBuffer > 0 || this.lightBuffer > 0)) {
      this.pursuit = 0;
      this.startAttack(this.heavyBuffer > 0 ? 'spike' : 'airKnee', foe);
      return true;
    }
    if (this.grabBuffer > 0) {
      this.grabBuffer = 0;
      this.startAttack('grab', foe);
      return true;
    }
    if (this.heavyBuffer > 0) {
      this.startAttack(this.heavyFor(foe), foe);
      return true;
    }
    if (this.lightBuffer > 0) {
      // Picks the string up where it left off, so a dash mid-combo does not reset it.
      const opening = this.combo === 0 && this.canRush(foe);
      this.startAttack(opening ? 'dashStrike' : LIGHTS[this.combo % LIGHTS.length], foe);
      return true;
    }
    return false;
  }

  /** After two hits a heavy tosses. After one, aiming up or down turns it into an early ender. */
  private heavyFor(foe: Fighter): MoveId {
    if (foe.tossed) return 'heavy';
    if (this.combo >= COMBO.finisherAt) return 'finisher';
    if (this.combo !== 1 || foe.state !== 'hit' || !this.grounded || this.canRush(foe)) return 'heavy';
    const toFoe = foe.pos.clone().sub(this.pos).setY(0).normalize();
    const aim = aimOf(toFoe, this.wish, this.lift);
    return aim === 'up' ? 'launcher' : aim === 'down' ? 'sweep' : 'heavy';
  }

  private canRush(foe: Fighter) {
    return ['dash', 'boost', 'dive'].includes(this.state) && this.pos.distanceTo(foe.pos) <= RUSH.reach;
  }

  /** Curves in from wherever the held direction points, or failing that the dash. */
  private planRush(foe: Fighter, frames: number) {
    const aim = this.wish.clone().setY(this.lift);
    if (this.state === 'dive') aim.y = 1;
    else if (aim.lengthSq() < 0.01 && this.state === 'dash') aim.copy(this.dashDir).setY(0);
    if (aim.lengthSq() > 1) aim.normalize();
    return planApproach(this.pos, this.vel, foe.pos, aim, frames);
  }

  startAttack(move: MoveId, foe: Fighter) {
    const spec = MOVES[move];
    const approach = move !== 'grab' && this.canRush(foe) ? this.planRush(foe, spec.startup) : null;
    this.move = move;
    this.lightBuffer = this.heavyBuffer = 0;
    this.held = 0;
    this.hasHit = false;
    this.connected = false;
    this.setState('attack', spec.startup + spec.active + spec.recovery);
    // They hang there until the blow arrives, unless they find a way out.
    if (isAirMove(move) && foe.state === 'launched') foe.hang = Math.max(foe.hang, spec.startup + spec.active);
    this.approach = approach;
    if (approach) {
      this.jumpRising = false;
      this.host.emit({ type: 'rush', pos: centerOf(this.pos), dir: this.vel.clone().normalize(), power: HEAVIES.includes(move) ? 1 : 0.5, who: this.index });
    } else if (flatDistance(this.pos, foe.pos) < 9) this.faceFoe(foe, 1);
    this.carry = clamp(this.vel.dot(forwardOf(this.yaw)), 0, 24);
    this.telegraph = HEAVIES.includes(move);
    if (this.telegraph) this.host.emit({ type: 'telegraph', pos: centerOf(this.pos), dir: forwardOf(this.yaw), power: 0.3, who: this.index });
    if (this.telegraph) foe.holdFor(spec.startup + 2);
    this.host.emit({
      type: 'swing',
      pos: centerOf(this.pos),
      dir: forwardOf(this.yaw),
      power: move === 'finisher' || move === 'spike' ? 1 : move === 'heavy' ? 0.7 : 0.3,
      who: this.index,
    });
  }

  private followApproach(approach: Approach, foe: Fighter) {
    const lead = foe.pos.clone().sub(approach.goal).clampLength(0, RUSH.track * DT);
    approach.goal.add(lead);
    this.vel.subVectors(approachAt(approach, this.frame), this.pos).divideScalar(DT);
    if (this.pos.y > 0.5 && !foe.grounded) this.flying = true;
    // Looks where it is going, then snaps onto the target for the blow.
    if (this.frame >= approach.frames) this.faceFoe(foe, 1);
    else if (this.frame > approach.frames * 0.5) this.faceFoe(foe, 0.45);
    else if (Math.hypot(this.vel.x, this.vel.z) > 4) this.yaw = lerpAngle(this.yaw, yawOf(this.vel.x, this.vel.z), 0.4);
  }

  private updateAttack(intent: Intent, foe: Fighter) {
    const spec = MOVES[this.move];
    const gap = flatDistance(this.pos, foe.pos);
    const rise = foe.pos.y - this.pos.y;
    const homing = gap < 9 && Math.abs(rise) < 4;
    const chasing = isAirMove(this.move) && foe.tossed;

    const delayable = (this.move === 'heavy' || this.move === 'finisher') && !this.approach && this.grounded;
    if (delayable && intent.heavyHeld && this.frame === DELAY.holdAt && this.held < DELAY.max) {
      this.held++;
      this.frame--;
      this.brake(10);
      // Someone caught in the string stays caught until it lands, unless they get themselves out.
      if (foe.state === 'hit') foe.duration++;
      return;
    }

    if (this.approach && this.frame <= spec.startup) {
      this.followApproach(this.approach, foe);
      // A light rush can be a feint: out of one line and into another.
      if (!this.telegraph && this.frame <= RUSH.feintUntil && this.tryDash(intent, foe)) return;
    } else if (chasing && this.frame <= spec.startup) {
      this.faceFoe(foe, 0.6);
      this.cling(foe);
    } else if (this.frame <= spec.startup) {
      if (homing) this.faceFoe(foe, 0.25);
      const step = homing && gap < spec.range * 0.6 ? 0 : Math.max(spec.lunge, this.carry);
      const forward = forwardOf(this.yaw);
      this.steer(forward.x, forward.z, step, 18);
      if (!this.grounded) this.vel.y = homing ? clamp(rise * 8, -12, 12) : damp(this.vel.y, 0, 12, DT);
    } else {
      if (this.approach) this.vel.clampLength(0, RUSH.follow);
      this.brake(10);
      if (!this.grounded) this.vel.y = damp(this.vel.y, 0, 10, DT);
    }

    const contactDone = this.frame >= spec.startup + spec.active;
    if (this.connected) {
      // Only a connected attack can be cancelled; a whiff is punishable.
      // Space aims a finisher upward, so it does not jump out of one.
      if (this.tryDash(intent, foe) || (this.move !== 'finisher' && this.tryJump(intent))) return;
    }
    if (contactDone && this.connected && this.move === 'dashStrike' && this.tryAttack(foe)) return;
    const next = LIGHTS.indexOf(this.move as (typeof LIGHTS)[number]) + 1;
    if (contactDone && this.heavyBuffer > 0 && next > 0) {
      this.tryAttack(foe);
      return;
    }
    if (contactDone && this.connected && this.lightBuffer > 0 && this.move === 'airKnee') {
      const again = this.juggle > 0;
      if (again) this.juggle--;
      this.startAttack(again ? 'airKnee' : 'airKick', foe);
      return;
    }
    if (contactDone && this.lightBuffer > 0 && next > 0 && next < LIGHTS.length) {
      this.startAttack(LIGHTS[next], foe);
      return;
    }
    this.endAfter();
  }

  private updateGuard(intent: Intent, foe: Fighter) {
    // A guard already up turns slowly, so circling it works. One raised late already faces the blow.
    this.faceFoe(foe, foe.approach ? RUSH.guardTurn : 0.35);
    this.locomote(intent, MOVE.guardSpeed);
    if (this.tryDash(intent, foe)) return;
    if (this.grabBuffer > 0 && this.tryAttack(foe)) return;
    if (!intent.guardHeld && this.frame > 6) this.setState('idle');
  }

  /** Takes hold of `foe`. From here both follow the finisher's script. */
  seize(foe: Fighter, kind: number) {
    this.grabKind = foe.grabKind = kind;
    this.grabFrom.copy(this.pos);
    this.grabYaw = yawOf(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z);
    this.flying = foe.flying = false;
    this.vel.set(0, 0, 0);
    foe.vel.set(0, 0, 0);
    this.setState('grab', SCRIPTS[kind].frames);
    foe.setState('grabbed', SCRIPTS[kind].frames);
  }

  private updateGrab(foe: Fighter) {
    const script = SCRIPTS[this.grabKind];
    const { a, d } = script.at(this.frame, -this.grabFrom.y);
    const forward = forwardOf(this.grabYaw);
    const move = (who: Fighter, [ahead, up, side]: Spot) => {
      const target = this.grabFrom.clone().addScaledVector(forward, ahead);
      target.x += forward.z * side;
      target.z -= forward.x * side;
      target.y = Math.max(0, target.y + up);
      who.vel.subVectors(target, who.pos).divideScalar(DT);
    };
    move(this, a);
    if (foe.state === 'grabbed') {
      move(foe, d);
      this.faceFoe(foe, 1);
      foe.faceFoe(this, 1);
    }
    if (this.frame < this.duration) return;
    this.vel.set(0, 0, 0);
    this.setState('idle');
  }

  /** Begins the slip around `foe`. `side` is +1 or -1, the way round. */
  sidestep(foe: Fighter, side: number) {
    this.orbit.side = side;
    this.orbit.angle = yawOf(this.pos.x - foe.pos.x, this.pos.z - foe.pos.z);
    // Aim at the attacker's flank, however far round this fighter already was.
    const arc = wrapAngle(foe.yaw + side * SIDESTEP.flank - this.orbit.angle) * side;
    this.orbit.arc = clamp(arc < 0 ? arc + Math.PI * 2 : arc, SIDESTEP.minArc, SIDESTEP.maxArc);
    this.orbit.radius = flatDistance(this.pos, foe.pos);
    this.orbit.height = this.pos.y;
    this.setState('sidestep', SIDESTEP.frames);
  }

  /** Follows an arc round the opponent, always facing them. Real travel, never a teleport. */
  private updateSidestep(foe: Fighter) {
    const t = easeSine(Math.min(1, this.frame / SIDESTEP.frames));
    const angle = this.orbit.angle + this.orbit.side * this.orbit.arc * t;
    // Swings a little wide in the middle to clear the opponent's body.
    const radius = lerp(this.orbit.radius, SIDESTEP.distance, t) + Math.sin(t * Math.PI) * 0.45;
    const target = new Vector3(foe.pos.x + Math.sin(angle) * radius, lerp(this.orbit.height, foe.pos.y, t), foe.pos.z + Math.cos(angle) * radius);
    this.vel.subVectors(target, this.pos).divideScalar(DT);
    this.faceFoe(foe, 0.6);
    if (this.frame < SIDESTEP.cancelAt) return;
    const attacking = this.tryAttack(foe);
    if (attacking || this.frame >= this.duration) {
      this.vel.set(0, 0, 0);
      if (!attacking) this.setState('idle');
    }
  }

  private updateLaunched(intent: Intent, foe: Fighter) {
    if (this.hang > 0) this.hang--;
    else if (!this.grounded) this.vel.y -= MOVE.gravity * 0.5 * DT;
    this.vel.x *= 0.982;
    this.vel.z *= 0.982;
    // Air recovery before the ground arrives: dash away, or stop dead and guard.
    // Someone already flying in can only be answered with a counter-dash, which the world judges.
    const free = foe.state !== 'chase' && this.frame > this.escapeAt && !this.grounded && !this.broken && !this.floored;
    if (free && this.dashBuffer > 0) {
      this.flying = true;
      this.tryDash(intent, foe);
    } else if (free && this.guardAge <= 1) {
      this.flying = true;
      this.vel.multiplyScalar(0.2);
      this.setState('guard');
    } else if (this.frame >= this.duration && this.pos.y > 4) {
      this.flying = true;
      this.setState('idle');
    } else if (this.grounded && this.frame > 10) {
      this.setState('down', 26);
    }
  }

  /** Keeps a stunned fighter in place for a blow on its way, if they were nearly held long enough already. */
  holdFor(frames: number) {
    const short = frames - (this.duration - this.frame);
    if (this.state === 'hit' && short > 0 && short <= COMBO.heavyHold) this.duration += short;
  }

  launch(velocity: Vector3, duration: number, rebound: number) {
    this.escapeAt = CHASE.escapeAt;
    this.rebound = rebound;
    this.hang = 0;
    this.vel.copy(velocity);
    this.grounded = false;
    this.flying = false;
    this.bounced = false;
    this.crashed = false;
    this.setState('launched', duration);
  }

  private integrate() {
    const held = ['wallrun', 'dash', 'chase', 'attack', 'dive', 'sidestep', 'launched', 'grab', 'grabbed'].includes(this.state);
    if (!this.grounded && !this.flying && !held) {
      this.vel.y -= MOVE.gravity * (Math.abs(this.vel.y) < 3 ? MOVE.hangScale : 1) * DT;
    }
    this.pos.addScaledVector(this.vel, DT);
    this.pos.y = Math.min(this.pos.y, ARENA.ceiling);
    const wall = pushOut(this.host.city, this.pos, this.prevPos);
    this.contact = wall ? wall.building : -1;
    if (wall) this.meet(wall);

    const floor = floorAt(this.host.city, this.pos.x, this.pos.z, this.prevPos.y);
    if (this.pos.y <= floor) {
      this.pos.y = floor;
      if (!this.grounded) this.touchDown();
    } else if (this.pos.y > floor + 0.02) {
      this.grounded = false;
    }
    this.airFrames = this.grounded ? 0 : this.airFrames + 1;

    this.lightBuffer--;
    this.heavyBuffer--;
    this.dashBuffer--;
    this.jumpBuffer--;
    this.diveBuffer--;
    this.grabBuffer--;
  }

  /** Stops against a wall, or bounces off it when thrown hard enough. */
  private meet({ normal, building }: Wall) {
    const speed = -this.vel.dot(normal);
    if (speed <= 0) return;
    if ((this.state === 'launched' || this.state === 'ko') && speed >= CRASH.speed && !this.crashed) {
      this.crashed = true;
      this.host.crash(this, { normal, building }, speed);
    } else if (this.state !== 'wallrun' && !this.tryWallRun(normal, building)) this.vel.addScaledVector(normal, speed);
  }

  private touchDown() {
    const impact = -this.vel.y;
    const pos = this.pos.clone();
    const dir = new Vector3(0, 1, 0);
    if (this.state === 'launched' && impact > 5 && !this.bounced) {
      this.bounced = true;
      this.vel.set(this.vel.x * 0.6, impact * this.rebound, this.vel.z * 0.6);
      // Coming down that hard on a roof wears the building too.
      if (pos.y > 0.5 && impact >= CRASH.speed) this.host.crash(this, { normal: dir.clone(), building: -2 }, impact);
      this.host.emit({ type: 'slam', pos, dir, power: clamp(impact / 14, 0.4, 1), who: this.index, crater: impact > 30 });
      return;
    }
    const dived = this.state === 'dive';
    this.wallSpent = -1;
    this.offWall = 0;
    this.grounded = true;
    this.flying = false;
    this.jumpRising = false;
    this.vel.y = 0;
    if (dived) this.setState('idle');
    if (impact > 4) this.host.emit({ type: 'land', pos, dir, power: dived ? 1 : clamp(impact / 26, 0.1, 0.7), who: this.index });
  }
}
