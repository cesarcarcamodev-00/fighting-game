import { RESOURCES } from '../config/tuning';
import { emptyIntent } from '../helpers/intent';
import { flatDistance } from '../helpers/spatial';
import type { Intent, SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import { BASICS, type Control, type Lesson, type Scene, type Step, type Words } from './lessons';

/** Frames to enjoy a success before the next try or lesson. */
const PRAISE = 80;
/** Frames between a failed try and the next one. */
const RETRY = 50;
/** Failed tries after which time stops for the player again. */
const PATIENCE = 2;
/** Frames of walking that count as having walked. */
const WALK = 60;
/** The dummy comes this close when a lesson needs it at hand. */
const REACH = 2.6;
/** Slowdown of the timing being taught while time also stops for the press, so what leads up to it can be seen. */
const LEAD_IN = 0.35;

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
  course: readonly Lesson[] = BASICS;
  index = 0;
  reps = 0;
  /** The explanation is up, and everything waits until the player has read it. */
  briefing = false;
  /** How the last try went. Stays up during the next one. */
  note = '';
  /** What to tell the player. An instruction stays until there is a new one. */
  step: Step = { at: 0, say: '', keys: [] };
  private part = 0;
  private misses = 0;
  private walked = 0;
  private praise = 0;
  private retry = 0;
  private tried = false;
  /** What was asked when the player last pressed the right thing, until the moment is over. */
  private answered = '';

  constructor(
    private world: World,
    readonly words: () => Words,
  ) {}

  /** All lessons done; the dummy stays for free practice. */
  get finished() {
    return this.index >= this.course.length;
  }

  get lesson() {
    return this.course[Math.min(this.index, this.course.length - 1)];
  }

  begin(course: readonly Lesson[], index = 0) {
    this.active = true;
    this.course = course;
    this.enter(index);
  }

  stop() {
    this.active = this.briefing = false;
  }

  /** Read and understood. */
  start() {
    this.briefing = false;
  }

  next() {
    if (!this.finished) this.enter(this.index + 1);
  }

  /** Speed of play. */
  get pace() {
    if (this.finished || this.praise > 0 || !this.lesson.timing?.(this.scene)) return 1;
    return this.wanted || LEAD_IN;
  }

  /** Should time stand still until the player presses what is asked? */
  waits(intent: Intent) {
    if (this.briefing) return true;
    if (this.finished || this.praise > 0) this.answered = '';
    if (this.finished || this.praise > 0 || this.world.hitstop > 0) return false;
    const step = this.lesson.step(this.scene);
    if (!this.stops) {
      this.once(step, intent);
      return false;
    }
    if (!step?.now || step.say !== this.answered) this.answered = '';
    if (this.answered) intent.dashPressed = intent.guardPressed = false;
    if (!step?.now || this.answered) return false;
    if (!step.keys.some((key) => PRESS[key]?.(intent))) {
      this.step = step;
      return true;
    }
    this.answered = step.say;
    return false;
  }

  /** One press is enough. A nervous second one would undo a guard, so it is dropped, here and where time stops. */
  private once(step: Step | null, intent: Intent) {
    if (step?.say !== this.answered) this.answered = '';
    if (!step?.keys.some((key) => PRESS[key]?.(intent))) return;
    if (this.answered) intent.dashPressed = intent.guardPressed = false;
    else this.answered = step.say;
  }

  /** The dummy's move, after dropping any press of the player's that would spoil a guided try. */
  play(player: Intent): Intent {
    if (this.finished) return this.approach({});
    const s = this.scene;
    if (this.lesson.tooSoon?.(s) && (player.dashPressed || player.guardPressed)) {
      if (this.stops) player.dashPressed = player.guardPressed = false;
      this.note = 'Too early. Wait until the button lights up.';
    }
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
      if (this.reps >= this.goal) this.enter(this.index + 1);
      else if (this.lesson.staged) this.stage();
      return;
    }
    const { parts, walkFirst, passed, staged, failed } = this.lesson;
    const s = this.scene;
    if (parts) {
      const walking = walkFirst && this.part === 0;
      if (walking ? Math.hypot(player.moveX, player.moveZ) > 0.3 && ++this.walked >= WALK : events.some(parts[this.part])) this.part++;
      if (this.part >= parts.length) return this.pass();
    } else if (events.some((e) => passed?.(e, s))) return this.pass();
    else if (staged) this.watchTry(events);
    else if (events.some((e) => e.type === 'hit' && e.who === 0) && failed?.(s)) this.miss('Not quite. Try again.');
    this.refresh();
  }

  get goal() {
    return this.lesson.paces.length;
  }

  private get scene(): Scene {
    const [me, foe] = this.world.fighters;
    return { me, foe, words: this.words(), stops: this.stops, at: this.part };
  }

  private get wanted() {
    const { paces } = this.lesson;
    return this.misses >= PATIENCE ? 0 : paces[Math.min(this.reps, paces.length - 1)];
  }

  /** Only the timing being taught is ever left running: the steps around it always wait. */
  private get stops() {
    const [me, foe] = this.world.fighters;
    return this.wanted === 0 || !this.lesson.timing?.({ me, foe, words: this.words(), stops: false, at: this.part });
  }

  /** Keeps the last instruction up while it plays out, with its button dark and its step ticked. */
  private refresh() {
    const step = this.lesson.step(this.scene);
    if (step && step.say !== this.answered) this.step = step;
    else if (this.step.keys.length) this.step = { at: this.step.at + 1, say: this.step.say, keys: [] };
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
      this.miss('They got away. Try again.');
    }
  }

  private miss(why: string) {
    this.misses++;
    // Being early is the more useful thing to know.
    if (!this.note.startsWith('Too early')) this.note = why;
  }

  private pass() {
    this.reps++;
    this.misses = 0;
    this.praise = PRAISE;
    this.note = '';
    this.step = { at: this.lesson.row(this.words()).length, say: this.reps < this.goal ? 'Yes! Once more. This time it will not wait' : 'Well done!', keys: [] };
  }

  private enter(index: number) {
    this.index = index;
    this.reps = this.misses = this.walked = this.praise = this.part = 0;
    this.note = '';
    this.briefing = true;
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
    this.step = this.lesson.step(this.scene) ?? this.step;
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
