import { Vector3 } from 'three';
import { AIR_MOVES, CHASE, COMBO, COUNTER, ESCAPE, HEAVIES, LINK, MOVES, RUSH, SIDESTEP, STANCE, TOSS } from '../config/tuning';
import { centerOf, flatDistance, forwardOf, isFacing } from '../helpers/spatial';
import { linkDamage } from '../helpers/link';
import { aimOf, tossVelocity } from '../helpers/toss';
import { Fighter, type FighterHost } from './fighter';
import type { Intent, SimEvent } from './types';

/** Owns both fighters and every interaction between them. */
export class World implements FighterHost {
  readonly fighters: [Fighter, Fighter];
  events: SimEvent[] = [];
  hitstop = 0;

  constructor() {
    this.fighters = [new Fighter(0, this), new Fighter(1, this)];
    this.reset();
  }

  reset() {
    this.events = [];
    this.hitstop = 0;
    this.fighters[0].reset(0, -5, 0);
    this.fighters[1].reset(0, 5, Math.PI);
  }

  emit(event: SimEvent) {
    this.events.push(event);
  }

  step(intents: [Intent, Intent]) {
    const [a, b] = this.fighters;
    a.readInput(intents[0]);
    b.readInput(intents[1]);

    // Hitstop freezes the world on contact; inputs above are still buffered.
    if (this.hitstop > 0) {
      this.hitstop--;
      a.prevPos.copy(a.pos);
      b.prevPos.copy(b.pos);
      return;
    }

    a.update(intents[0], b);
    b.update(intents[1], a);
    // A combo lasts only while its target is stuck in it.
    this.endCombo(a, b);
    this.endCombo(b, a);
    this.separate(a, b);
    this.resolveMelee(a, b);
  }

  private endCombo(att: Fighter, def: Fighter) {
    if (def.state !== 'launched') att.chaseReady = false;
    if (att.linkWait && def.bounced) {
      att.linkWait = false;
      att.linkAge = 0;
    }
    // The link was missed: the victim may recover in the air as usual.
    if (def.spared && !att.linkWait && att.linkAge < 0 && !att.chaseReady) def.escapeAt = Math.min(def.escapeAt, CHASE.escapeAt);
    if (def.state !== 'hit' && def.state !== 'launched' && def.state !== 'stagger') def.recoverStance();
    if (def.state === 'hit' || def.state === 'launched') return;
    // Only just out of stun, with no chance to act yet.
    if (def.state === 'idle' && def.frame === 0) return;
    att.combo = 0;
    att.pursuit = 0;
    att.dropLinks();
    def.tossed = def.spared = false;
  }

  private separate(a: Fighter, b: Fighter) {
    const gap = flatDistance(a.pos, b.pos);
    if (gap >= 0.9 || Math.abs(a.pos.y - b.pos.y) > 1.6) return;
    const x = gap > 0.01 ? (b.pos.x - a.pos.x) / gap : 1;
    const z = gap > 0.01 ? (b.pos.z - a.pos.z) / gap : 0;
    const push = (0.9 - gap) / 2;
    a.pos.x -= x * push;
    a.pos.z -= z * push;
    b.pos.x += x * push;
    b.pos.z += z * push;
  }

  private connects(att: Fighter, def: Fighter) {
    if (att.state !== 'attack' || att.hasHit || def.invulnerable) return false;
    const spec = MOVES[att.move];
    if (att.frame < spec.startup || att.frame >= spec.startup + spec.active) return false;
    // A last-moment dash is judged from where it began, so it vanishes instead of just leaving range.
    const target = this.vanishing(def) ? def.dashFrom : def.pos;
    return (
      att.pos.distanceTo(target) <= spec.range &&
      Math.abs(att.pos.y - target.y) <= 1.8 &&
      isFacing(att.pos, att.yaw, target, 1.3)
    );
  }

  private vanishing(f: Fighter) {
    return f.state === 'dash' && f.vanishReady && f.frame <= COUNTER.vanishWindow && f.stance > STANCE.vanish;
  }

  /** A single dash pressed just before the next blow of a combo. */
  private escaping(f: Fighter) {
    const caught = f.state === 'hit' || f.state === 'launched';
    return caught && !f.broken && f.escapeReady && f.escapeAge <= ESCAPE.window && f.stance > STANCE.escape;
  }

  private breakStance(f: Fighter, dir: Vector3) {
    this.hitstop = Math.max(this.hitstop, 16);
    this.emit({ type: 'break', pos: centerOf(f.pos), dir, power: 1, who: f.index });
  }

  private resolveMelee(a: Fighter, b: Fighter) {
    const aHits = this.connects(a, b);
    const bHits = this.connects(b, a);
    const collide = a.rushing && b.rushing && a.pos.distanceTo(b.pos) < RUSH.clash;
    if (collide || (aHits && bHits)) {
      this.clash(a, b);
      return;
    }
    if (aHits) this.strike(a, b);
    if (bHits) this.strike(b, a);
  }

  private clash(a: Fighter, b: Fighter) {
    const rush = a.approach !== null && b.approach !== null;
    const dir = new Vector3().subVectors(b.pos, a.pos).setY(0).normalize();
    const recoil = rush ? 22 : 12;
    a.vel.copy(dir).multiplyScalar(-recoil);
    b.vel.copy(dir).multiplyScalar(recoil);
    a.setState('blockstun', 18);
    b.setState('blockstun', 18);
    this.hitstop = 14;
    const pos = centerOf(a.pos).lerp(centerOf(b.pos), 0.5);
    this.emit({ type: 'clash', pos, dir, power: 0.9, who: 0, rush });
  }

  private strike(att: Fighter, def: Fighter) {
    const finisher = att.move === 'finisher' && att.combo >= COMBO.finisherAt && !def.tossed;
    // A finisher that arrives after the combo dropped is only a heavy.
    const spec = MOVES[att.move === 'finisher' && !finisher ? 'heavy' : att.move];
    att.hasHit = true;
    const dir = forwardOf(att.yaw);
    const pos = centerOf(def.pos).addScaledVector(dir, -0.35);
    pos.y += 0.3;
    const facing = isFacing(def.pos, def.yaw, att.pos, 1.7);

    if (this.vanishing(def)) {
      this.vanish(def, att, STANCE.vanish);
      return;
    }
    if (this.escaping(def)) {
      this.vanish(def, att, STANCE.escape);
      return;
    }
    // Guard stops lights, the timed slip answers heavies.
    const heavy = HEAVIES.includes(att.move);
    // Tumbling through the air there is no front to turn toward the blow. Every heavy can be
    // slipped, so one that circles in counts as seen too: its warning is the same.
    const sees = facing || def.state === 'launched' || att.approach !== null;
    if (heavy && def.parryReady && def.guardAge <= COUNTER.parryWindow && sees && this.canSlip(def)) {
      this.parry(def, att, pos);
      return;
    }

    const guarding = (def.state === 'guard' || def.state === 'blockstun') && facing;
    if (guarding && !heavy) {
      att.connected = true;
      def.vel.copy(dir).multiplyScalar(spec.push * 0.6);
      def.hp = Math.max(1, def.hp - spec.damage * 0.15);
      def.setState('blockstun', Math.round(spec.stun * 0.55));
      this.hitstop = Math.round(spec.hitstop * 0.6);
      this.emit({ type: 'block', pos, dir, power: 0.3, who: def.index });
      if (def.drainStance(STANCE.block)) {
        def.setState('stagger', STANCE.breakFrames);
        this.breakStance(def, dir);
      }
      return;
    }

    att.connected = true;
    const counter = def.exposed;
    const rush = att.approach !== null;
    const flanked = rush && !facing && (def.state === 'guard' || def.state === 'blockstun');
    const chased = (AIR_MOVES as readonly string[]).includes(att.move);
    const scale = (counter ? COUNTER.counterHitScale : 1) * (chased ? linkDamage(att.loops) : 1);
    this.hitstop = Math.round(spec.hitstop * (counter ? 1.4 : 1));
    const power = Math.min(1, (spec.damage * scale) / 9);
    const spent = !finisher && !chased && (att.combo >= COMBO.spentAt || def.tossed);
    att.combo++;
    this.emit({ type: 'hit', pos, dir, power, who: def.index, counter, finisher, pierced: guarding, rush, flanked });

    const stun = spent ? COMBO.spentStun : Math.round(spec.stun * (counter ? 1.25 : 1));
    this.damage(def, spec.damage * scale, dir.clone().multiplyScalar(spec.push), stun);
    if (def.hp > 0) {
      const steal = STANCE.steal[att.move === 'finisher' && !finisher ? 'heavy' : att.move] ?? 0;
      att.gainStance(steal);
      const broke = steal > 0 && def.drainStance(steal);
      if (broke) this.breakStance(def, dir);
      if (finisher) {
        const aim = aimOf(dir, att.wish, att.lift);
        def.launch(tossVelocity(aim, dir, att.wish), stun, TOSS[aim].rebound);
        def.tossed = true;
        att.chaseReady = true;
      } else if (att.move === 'spike') {
        def.launch(def.vel.clone().setY(-CHASE.spikeSpeed), stun, CHASE.spikeRebound);
        def.spared = true;
        def.escapeAt = Infinity;
        att.linkWait = att.stance > LINK.cost;
      } else if (att.move === 'airKick') {
        def.launch(def.vel.clone().setY(5), stun, TOSS.plain.rebound);
        def.spared = true;
        def.escapeAt = Infinity;
        if (att.stance > LINK.cost) att.linkAge = 0;
      } else if (att.move === 'airKnee') def.vel.y = 3;
      else if (broke) def.setState('stagger', STANCE.breakFrames);
    }
    // Air combos keep the attacker level with the target.
    if (!att.grounded) att.vel.y = 0;
  }

  /** Even in the middle of a combo. Only a broken stance takes the slip away. */
  private canSlip(f: Fighter) {
    return !f.broken && ['idle', 'guard', 'blockstun', 'boost', 'hit', 'launched'].includes(f.state);
  }

  private damage(def: Fighter, amount: number, velocity: Vector3, stun: number) {
    def.hp = Math.max(0, def.hp - amount);
    def.vel.copy(velocity);
    if (def.hp > 0) {
      def.setState('hit', stun);
      return;
    }
    // Knocked out: whatever held them up is gone.
    def.vel.y = 4;
    def.grounded = false;
    def.flying = false;
    def.setState('ko');
    this.hitstop = 24;
    this.emit({ type: 'ko', pos: centerOf(def.pos), dir: velocity.clone().normalize(), power: 1, who: def.index });
  }

  /** Timed guard: the attacker is left hanging while the defender slips round to their flank. */
  private parry(def: Fighter, att: Fighter, pos: Vector3) {
    def.parryReady = false;
    def.gainStance(STANCE.slipGain);
    const broke = att.drainStance(STANCE.slipDrain);
    att.setState('stagger', broke ? STANCE.breakFrames + 12 : SIDESTEP.stagger);
    att.vel.set(0, 0, 0);
    // The held direction picks the side; otherwise alternate.
    const across = new Vector3(0, 1, 0).cross(forwardOf(att.yaw)).dot(def.wish);
    def.sidestep(att, Math.abs(across) > 0.3 ? Math.sign(across) : -def.orbit.side);
    this.hitstop = 7;
    this.emit({ type: 'parry', pos, dir: forwardOf(def.yaw), power: 0.8, who: att.index });
    if (broke) this.breakStance(att, forwardOf(def.yaw));
  }

  /** Reappear behind the attacker, who is left mid-swing. */
  private vanish(def: Fighter, att: Fighter, cost: number) {
    const from = centerOf(def.pos);
    def.stance -= cost;
    def.escapeReady = false;
    def.pos.copy(att.pos).addScaledVector(forwardOf(att.yaw), -1.5);
    def.prevPos.copy(def.pos);
    def.vel.set(0, 0, 0);
    def.grounded = att.grounded;
    def.flying = !att.grounded;
    def.yaw = att.yaw;
    def.setState('vanish', 6);
    att.vel.set(0, 0, 0);
    att.setState('stagger', cost === STANCE.escape ? STANCE.escapeOpening : STANCE.vanishOpening);
    this.hitstop = 8;
    this.emit({ type: 'vanish', pos: from, dir: forwardOf(att.yaw), power: 0.7, who: def.index, escape: cost === STANCE.escape });
  }
}
