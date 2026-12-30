import { LINK, RESOURCES } from '../config/tuning';
import { emptyIntent } from '../helpers/intent';
import { flatDistance } from '../helpers/spatial';
import type { Intent, SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import { LESSONS, type Control, type Scene, type Step, type Words } from './lessons';

/** Frames to enjoy a success before the next try or lesson. */
const PRAISE = 55;
/** Frames between a failed try and the next one. */
const RETRY = 25;
/** Failed tries after which time stops for the player again. */
const PATIENCE = 3;
/** Frames of walking that count as one repetition. */
const WALK = 40;
/** The dummy comes this close when a lesson needs it at hand. */
const REACH = 2.6;

const PRESS: Partial<Record<Control, (i: Intent) => boolean>> = {
  Space: (i) => i.jumpPressed,
  ShiftLeft: (i) => i.dashPressed,
  KeyJ: (i) => i.lightPressed,
  KeyK: (i) => i.heavyPressed,
  KeyF: (i) => i.guardPressed,
};

/** Teaches one move at a time on a dummy. No rendering and no clock of its own. */
export class Tutorial {
  active = false;
  index = 0;
  reps = 0;
  /** Why the last try failed. */
  note = '';
  private misses = 0;
  private walked = 0;
  private praise = 0;
  private retry = 0;
  private tried = false;
  /** What was asked when the player last pressed the right thing, until the moment is over. */
  private answered = '';

  constructor(
    private world: World,
    private words: () => Words,
  ) {}

  /** All lessons done; the dummy stays for free practice. */
  get finished() {
    return this.index >= LESSONS.length;
  }

  get lesson() {
    return LESSONS[Math.min(this.index, LESSONS.length - 1)];
  }

  begin(index = 0) {
    this.active = true;
    this.enter(index);
  }

  stop() {
    this.active = false;
  }

  next() {
    if (!this.finished) this.enter(this.index + 1);
  }

  /** What to tell the player now. */
  get step(): Step {
    const w = this.words();
    if (this.finished) return { say: `${w.light}, ${w.light}, ${w.heavy} → ${w.dash} → ${w.light}, ${w.light} → ${w.dash} on gold. Repeat!`, keys: [] };
    if (this.praise > 0) return { say: this.reps >= this.lesson.goal ? 'Got it!' : 'Yes! Once more', keys: [] };
    const step = this.lesson.step(this.scene);
    return this.answered && step.say === this.answered ? { say: 'Good…', keys: [] } : step;
  }

  /** Speed of play. */
  get pace() {
    if (this.finished || this.praise > 0) return 1;
    const pace = this.wanted;
    // A lesson that stops still plays at full speed in between.
    return pace > 0 && this.lesson.timing?.(this.scene) ? pace : 1;
  }

  /** Should time stand still until the player presses what is asked? */
  waits(intent: Intent) {
    if (this.finished || this.praise > 0 || !this.stops) this.answered = '';
    if (this.finished || this.praise > 0 || !this.stops || this.world.hitstop > 0) return false;
    const { now, keys, say } = this.lesson.step(this.scene);
    if (!now || say !== this.answered) this.answered = '';
    if (!now || this.answered) return false;
    if (!keys.some((key) => PRESS[key]?.(intent))) return true;
    this.answered = say;
    return false;
  }

  /** The dummy's move, after dropping any press of the player's that would spoil a guided try. */
  play(player: Intent): Intent {
    if (this.finished) return this.approach({});
    const s = this.scene;
    const early = this.lesson.tooSoon?.(s) && (player.dashPressed || player.guardPressed);
    if (early && this.stops) {
      player.dashPressed = player.guardPressed = false;
      this.note = 'Not yet…';
    } else if (early) this.note = 'Too early. Wait for the button to light up';
    // The ring closed on its own, just now.
    else if (s.me.linkAge >= 0 && s.me.linkAge + 1 >= LINK.opensAt && !player.dashPressed) this.note = '';
    if (this.praise > 0 || !this.lesson.dummy) return emptyIntent();
    return this.approach(this.lesson.dummy(s));
  }

  /** Call after every simulation step with what happened in it. */
  watch(events: readonly SimEvent[], player: Intent) {
    const [me, foe] = this.world.fighters;
    // Nobody runs out of anything here.
    me.hp = RESOURCES.maxHp;
    if (me.combo === 0 || foe.hp < 60) foe.hp = RESOURCES.maxHp;
    me.stance = foe.stance = RESOURCES.maxStance;
    if (this.finished) return;

    if (this.praise > 0) {
      if (--this.praise > 0) return;
      if (this.reps >= this.lesson.goal) this.enter(this.index + 1);
      else if (this.lesson.staged) this.stage();
      return;
    }
    const s = this.scene;
    if (this.lesson.walk && Math.hypot(player.moveX, player.moveZ) > 0.3 && ++this.walked >= WALK) this.pass();
    else if (events.some((e) => this.lesson.passed(e, s))) this.pass();
    else if (this.lesson.staged) this.watchTry(events);
    else if (events.some((e) => e.type === 'hit' && e.who === 0) && this.lesson.failed?.(s)) this.miss();
  }

  private get scene(): Scene {
    const [me, foe] = this.world.fighters;
    return { me, foe, reps: this.reps, words: this.words(), stops: this.stops };
  }

  private get wanted() {
    const { paces } = this.lesson;
    if (!paces) return 1;
    return this.misses >= PATIENCE ? 0 : paces[Math.min(this.reps, paces.length - 1)];
  }

  private get stops() {
    return this.wanted === 0;
  }

  /** A staged try is over once the dummy is back on its feet. */
  private watchTry(events: readonly SimEvent[]) {
    const [me, foe] = this.world.fighters;
    if (events.some((e) => (e.type === 'hit' && e.finisher) || (e.type === 'dash' && e.who === 0))) this.tried = true;
    if (!this.tried || this.retry > 0) {
      if (this.retry > 0 && --this.retry === 0) this.stage();
      return;
    }
    const busy = ['dash', 'boost', 'chase'].includes(me.state) || me.rushing;
    if (!busy && !['hit', 'launched', 'down', 'getup'].includes(foe.state) && me.combo === 0) {
      this.retry = RETRY;
      if (!this.note) this.note = 'Too late. Try again';
      this.miss();
    }
  }

  private miss() {
    this.misses++;
    if (!this.note) this.note = 'Not quite. Try again';
  }

  private pass() {
    this.reps++;
    this.misses = this.walked = 0;
    this.note = '';
    this.praise = this.lesson.walk && this.reps < this.lesson.goal ? 0 : PRAISE;
  }

  private enter(index: number) {
    this.index = index;
    this.reps = this.misses = this.walked = this.praise = 0;
    this.note = '';
    this.stage();
  }

  /** Puts both back at their marks. */
  private stage() {
    this.retry = 0;
    this.tried = false;
    this.answered = '';
    this.world.reset();
    const { gap } = this.lesson;
    this.world.fighters.forEach((f, i) => {
      f.pos.set(0, 0, (i ? 1 : -1) * (gap / 2));
      f.prevPos.copy(f.pos);
    });
  }

  /** Walks, or flies, up to the player, then does as told. */
  private approach(act: Partial<Intent>): Intent {
    const [me, foe] = this.world.fighters;
    const intent = emptyIntent();
    if (foe.state !== 'idle' && foe.state !== 'attack') return intent;
    const gap = flatDistance(me.pos, foe.pos);
    const height = me.pos.y - foe.pos.y;
    if (gap > REACH && foe.state === 'idle') {
      intent.moveX = (me.pos.x - foe.pos.x) / gap;
      intent.moveZ = (me.pos.z - foe.pos.z) / gap;
    }
    // Follows a player who has settled in the air, and comes back down with them.
    if (height > 1.5 && me.flying && me.state === 'idle') {
      intent.rise = true;
      intent.jumpPressed = foe.grounded || !foe.flying;
    } else if (height < -1 && foe.flying) intent.descend = true;
    return gap <= REACH + 0.4 && Math.abs(height) < 1.5 ? { ...intent, ...act } : intent;
  }
}
