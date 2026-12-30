import { Vector3 } from 'three';
import { AIR_MOVES, BLOCKED, LAUNCH, SWEEP, CHASE, CITY, COMBO, COUNTER, CRASH, ESCAPE, GRAB_STEAL, HEAVIES, JUGGLE, KNOCKDOWN, LIGHTS, MOVES, RUSH, SIDESTEP, STALE, STANCE, TOSS } from '../config/tuning';
import { centerOf, flatDistance, forwardOf, isFacing } from '../helpers/spatial';
import { floorAt, type Wall } from '../helpers/arena';
import { GRABS, SCRIPTS } from '../helpers/grab';
import { linkCost, linkDamage } from '../helpers/link';
import { aimOf, tossVelocity } from '../helpers/toss';
import { Fighter, type FighterHost } from './fighter';
import type { Intent, SimEvent } from './types';

/** Owns both fighters and every interaction between them. */
export class World implements FighterHost {
  readonly fighters: [Fighter, Fighter];
  events: SimEvent[] = [];
  hitstop = 0;
  readonly city = CITY.map(() => CRASH.buildingHp);

  constructor() {
    this.fighters = [new Fighter(0, this), new Fighter(1, this)];
    this.reset();
  }

  reset() {
    this.events = [];
    this.hitstop = 0;
    this.city.fill(CRASH.buildingHp);
    this.fighters[0].reset(0, -5, 0);
    this.fighters[1].reset(0, 5, Math.PI);
  }

  emit(event: SimEvent) {
    this.events.push(event);
  }

  /** Share of its effect an ending has now, and notes that it was used. */
  private use(att: Fighter, ender: string) {
    const repeats = [...att.recent].filter((used) => used === ender).length;
    att.recent = (att.recent + ender).slice(-STALE.memory);
    return STALE.scale[Math.min(repeats, STALE.scale.length - 1)];
  }

  crash(who: Fighter, { building, normal }: Wall, speed: number) {
    // -2 is a roof landed on: the fighter's own fall already bounced them.
    const roof = building === -2;
    const hit = roof
      ? CITY.findIndex((b, i) => this.city[i] > 0 && Math.abs(who.pos.y - b.height) < 0.1 && Math.abs(who.pos.x - b.x) <= b.width / 2 + 0.3 && Math.abs(who.pos.z - b.z) <= b.depth / 2 + 0.3)
      : building;
    let down = false;
    if (hit >= 0) {
      this.city[hit] = Math.max(0, this.city[hit] - speed * CRASH.wear);
      down = this.city[hit] === 0;
      if (down) this.emit({ type: 'collapse', pos: new Vector3(CITY[hit].x, 0, CITY[hit].z), dir: normal.clone(), power: 1, who: who.index, building: hit });
    }
    if (roof) return;
    if (who.state !== 'ko') who.hp = Math.max(1, who.hp - CRASH.damage);
    this.emit({ type: 'crash', pos: centerOf(who.pos), dir: normal.clone(), power: Math.min(1, speed / 30), who: who.index });
    if (down) {
      who.vel.multiplyScalar(CRASH.through);
      return;
    }
    who.vel.addScaledVector(normal, speed * (1 + CRASH.rebound));
    who.vel.y = Math.max(who.vel.y, 3);
    who.holdAir(CRASH.hang);
    this.hitstop = Math.max(this.hitstop, 6);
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

    this.counterChase(a, b);
    this.counterChase(b, a);
    a.update(intents[0], b);
    b.update(intents[1], a);
    if (a.state === 'grab') this.grabBlow(a, b);
    if (b.state === 'grab') this.grabBlow(b, a);
    // A combo lasts only while its target is stuck in it.
    this.endCombo(a, b);
    this.endCombo(b, a);
    this.separate(a, b);
    this.resolveMelee(a, b);
  }

  /** One dash, pressed while the chaser is in flight, slips behind them. Mashing does not count. */
  private counterChase(def: Fighter, att: Fighter) {
    if (att.state !== 'chase' || def.state !== 'launched') return;
    if (!def.escapeReady || def.escapeAge !== 0 || def.broken || def.stance <= STANCE.counter) return;
    def.dropDash();
    att.chaseReady = false;
    att.dropLinks();
    this.vanish(def, att, STANCE.counter, true);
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
    att.pursuit = att.juggle = 0;
    att.dropLinks();
    def.tossed = def.spared = def.floored = false;
  }

  private separate(a: Fighter, b: Fighter) {
    if (a.state === 'grab' || b.state === 'grab') return;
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
    // A dash gets away from a grab, and nobody can be grabbed out of a combo.
    if (att.move === 'grab' && ['dash', 'chase', 'boost', 'hit', 'launched'].includes(def.state)) return false;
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
    // A blow that lands on the same frame as a grab wins.
    if (aHits && bHits && (a.move === 'grab') !== (b.move === 'grab')) {
      if (a.move === 'grab') this.strike(b, a);
      else this.strike(a, b);
      return;
    }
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
    if (att.move === 'grab') return this.grab(att, def);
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
      const open = (LIGHTS as readonly string[]).indexOf(att.move) >= BLOCKED.from;
      if (open) {
        att.vel.set(0, 0, 0);
        att.setState('stagger', BLOCKED.stagger);
      }
      this.emit({ type: 'block', pos, dir, power: 0.3, who: def.index, open });
      if (def.drainStance(STANCE.block)) {
        def.setState('stagger', STANCE.breakFrames);
        this.breakStance(def, dir);
      }
      return;
    }

    att.connected = true;
    const stringHit = att.move === LIGHTS[LIGHTS.length - 1] && att.combo + 1 >= LIGHTS.length && !def.tossed;
    const aim = finisher ? aimOf(dir, att.wish, att.lift) : null;
    // What this blow ends the combo with, if it ends it.
    const ender = aim ? aim[0] : att.move === 'launcher' ? 'r' : att.move === 'sweep' ? 'w' : stringHit ? 'l' : att.move === 'spike' ? 'k' : att.move === 'airKick' ? 'a' : null;
    const stale = ender ? this.use(att, ender) : 1;
    const counter = def.exposed;
    const rush = att.approach !== null;
    const flanked = rush && !facing && (def.state === 'guard' || def.state === 'blockstun');
    const chased = (AIR_MOVES as readonly string[]).includes(att.move);
    const scale = stale * (counter ? COUNTER.counterHitScale : 1) * (chased ? linkDamage(att.loops) : 1);
    this.hitstop = Math.round(spec.hitstop * (counter ? 1.4 : 1));
    const power = Math.min(1, (spec.damage * scale) / 9);
    const spent = !finisher && !chased && (att.combo >= COMBO.spentAt || def.tossed);
    att.combo++;
    this.emit({ type: 'hit', pos, dir, power, who: def.index, counter, finisher, pierced: guarding, rush, flanked, stale });

    const stun = spent ? COMBO.spentStun : Math.round(spec.stun * (counter ? 1.25 : 1));
    this.damage(def, spec.damage * scale, dir.clone().multiplyScalar(spec.push), stun);
    if (def.hp > 0) {
      const steal = (STANCE.steal[att.move === 'finisher' && !finisher ? 'heavy' : att.move] ?? 0) * stale;
      att.gainStance(steal);
      const broke = steal > 0 && def.drainStance(steal);
      if (broke) this.breakStance(def, dir);
      // The last light of an unbroken string. A stance break is worth more, so it wins.
      const stringEnd = stringHit && !broke;
      if (aim) {
        def.launch(tossVelocity(aim, dir, att.wish), stun, TOSS[aim].rebound);
        def.tossed = true;
        if (aim === 'down') {
          def.floored = true;
          def.hp = Math.max(1, def.hp - KNOCKDOWN.slamDamage * stale);
        } else att.chaseReady = true;
        att.juggle = aim === 'up' ? JUGGLE : 0;
      } else if (att.move === 'launcher') {
        def.launch(dir.clone().multiplyScalar(LAUNCH.forward).setY(LAUNCH.lift), stun, TOSS.up.rebound);
        def.tossed = true;
        att.chaseReady = true;
        att.juggle = 0;
      } else if (att.move === 'sweep' && !broke) {
        att.gainStance(SWEEP.steal * stale);
        if (def.drainStance(SWEEP.steal * stale)) this.breakStance(def, dir);
        def.launch(dir.clone().multiplyScalar(SWEEP.push).setY(SWEEP.lift), stun, 0);
        def.tossed = def.floored = true;
      } else if (stringEnd) {
        att.gainStance(KNOCKDOWN.stringSteal * stale);
        if (def.drainStance(KNOCKDOWN.stringSteal * stale)) this.breakStance(def, dir);
        def.launch(dir.clone().multiplyScalar(KNOCKDOWN.stringPush).setY(KNOCKDOWN.stringLift), stun, 0);
        def.tossed = def.floored = true;
      } else if (att.move === 'spike') {
        def.launch(def.vel.clone().setY(-CHASE.spikeSpeed), stun, CHASE.spikeRebound);
        def.spared = true;
        def.escapeAt = Infinity;
        att.linkWait = att.stance > linkCost(att.loops);
      } else if (att.move === 'airKick') {
        def.launch(def.vel.clone().setY(5), stun, TOSS.plain.rebound);
        def.spared = true;
        def.escapeAt = Infinity;
        if (att.stance > linkCost(att.loops)) att.linkAge = 0;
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

  private grab(att: Fighter, def: Fighter) {
    // Varies like chance, but both players of an online match get the same one.
    const kind = (att.serial * 7 + def.serial * 3 + Math.round(def.hp)) % GRABS.length;
    this.hitstop = MOVES.grab.hitstop;
    att.grabScale = this.use(att, 'g');
    att.gainStance(GRAB_STEAL * att.grabScale);
    att.combo = att.pursuit = 0;
    att.dropLinks();
    def.drainStance(GRAB_STEAL * att.grabScale);
    att.seize(def, kind);
    this.emit({ type: 'grab', pos: centerOf(def.pos), dir: forwardOf(att.yaw), power: 0.6, who: att.index, stale: att.grabScale });
  }

  /** The blows of a finisher, on the frames its script names. */
  private grabBlow(att: Fighter, def: Fighter) {
    const { beats, release } = SCRIPTS[att.grabKind];
    const beat = beats.findIndex(([frame]) => frame === att.frame);
    if (beat < 0 || def.state !== 'grabbed') return;
    const damage = beats[beat][1] * att.grabScale;
    const last = beat === beats.length - 1;
    const dir = forwardOf(att.grabYaw);
    const pos = centerOf(def.pos);
    this.hitstop = last ? 14 : 5;
    this.emit({ type: 'hit', pos, dir, power: last ? 1 : 0.45, who: def.index, thrown: last });
    if (!last) {
      def.hp = Math.max(1, def.hp - damage);
      return;
    }
    const velocity = dir.clone().multiplyScalar(release[0]).setY(release[1]);
    this.damage(def, damage, velocity, 60);
    if (def.hp > 0) {
      def.launch(velocity, 60, 0);
      def.tossed = def.floored = true;
    }
    if (def.pos.y - floorAt(this.city, def.pos.x, def.pos.z, def.pos.y + 0.1) < 0.3) this.emit({ type: 'slam', pos: def.pos.clone(), dir: new Vector3(0, 1, 0), power: 1, who: def.index, crater: true });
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
  private vanish(def: Fighter, att: Fighter, cost: number, turned = false) {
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
    this.emit({ type: 'vanish', pos: from, dir: forwardOf(att.yaw), power: 0.7, who: def.index, escape: cost === STANCE.escape, turned });
  }
}
