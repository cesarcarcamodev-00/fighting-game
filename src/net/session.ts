import { Vector3 } from 'three';
import { emptyIntent } from '../helpers/intent';
import type { Cue, Match } from '../sim/match';
import type { EventType, Intent, SimEvent } from '../sim/types';
import { loadEvent, loadIntent, loadMatch, saveEvent, saveIntent, saveMatch, type Plain } from './snapshot';

export type Message = { [key: string]: Plain };

/** One side of an online match. Knows nothing of how messages travel. */
export interface Session {
  /** Which fighter this player is. */
  readonly seat: 0 | 1;
  /** Plays one step. False while the match has to wait for the other side. */
  tick(player: Intent, now: number): boolean;
  receive(message: Message, now: number): void;
  /** What to show and hear, once each. */
  takeEvents(): SimEvent[];
  takeCues(): Cue[];
  rematch(): void;
  /** The other side has gone quiet. */
  waiting(now: number): boolean;
  /** Where to draw each fighter relative to where they are, while a correction is smoothed out. */
  readonly offsets: readonly [Vector3, Vector3];
  settle(dt: number): void;
}

/** Silence, in ms, after which the match stops for the other player. */
const SILENCE = 1000;
/** Steps between two updates from the host. */
const EVERY = 2;
/** Guest inputs kept in hand; more than this for a while means needless lag. */
const SLACK = 2;
const PATIENCE = 30;
const MOST = 8;
/** Steps a guest may run ahead of the host's last word. */
const AHEAD = 45;
/** A correction larger than this, in metres, is shown at once. */
const LEAP = 2.5;

const holding = (intent: Intent): Intent => ({
  ...intent,
  jumpPressed: false,
  hop: false,
  dropPressed: false,
  divePressed: false,
  dashPressed: false,
  lightPressed: false,
  heavyPressed: false,
  guardPressed: false,
});

/** Two steps' worth of input in one: the newer direction, and every press of either. */
const merge = (a: Intent, b: Intent): Intent => {
  const both = { ...b };
  for (const key of ['jumpPressed', 'hop', 'dropPressed', 'divePressed', 'dashPressed', 'lightPressed', 'heavyPressed', 'guardPressed'] as const) both[key] = a[key] || b[key];
  return both;
};

abstract class Side {
  readonly offsets = [new Vector3(), new Vector3()] as const;
  protected events: SimEvent[] = [];
  protected cues: Cue[] = [];
  protected heard: number;

  constructor(
    protected match: Match,
    protected send: (message: Message) => void,
    now: number,
  ) {
    this.heard = now;
  }

  waiting(now: number) {
    return now - this.heard > SILENCE;
  }

  takeEvents() {
    return this.events.splice(0);
  }

  takeCues() {
    return this.cues.splice(0);
  }

  settle(dt: number) {
    for (const offset of this.offsets) offset.multiplyScalar(Math.exp(-12 * dt));
  }

  /** Collects what the last step produced. */
  protected drain() {
    const { world } = this.match;
    const events = world.events;
    world.events = [];
    return { events, cues: this.match.cues.splice(0) };
  }
}

/** Runs the real match, with the guest's inputs as they arrive. */
export class HostSession extends Side implements Session {
  readonly seat = 0;
  private queue: { seq: number; intent: Intent }[] = [];
  private last = emptyIntent();
  private ack = 0;
  private crowded = 0;
  private steps = 0;
  private outEvents: Plain[] = [];
  private outCues: Plain[] = [];

  receive(message: Message, now: number) {
    this.heard = now;
    if (message.t === 'i') this.queue.push({ seq: message.n as number, intent: loadIntent(message.i as number[]) });
    else if (message.t === 'r') this.rematch();
  }

  /** The same guest again, starting its count from the top. */
  resume(now: number) {
    this.heard = now;
    this.queue = [];
    this.last = emptyIntent();
    this.ack = this.crowded = 0;
  }

  rematch() {
    if (this.match.phase === 'won') this.match.restart();
  }

  tick(player: Intent, now: number) {
    if (this.waiting(now)) return false;
    // Rounded as the guest will see it, so both work from the same numbers.
    const mine = loadIntent(saveIntent(player));
    this.match.step([mine, this.nextInput()]);
    const { events, cues } = this.drain();
    this.events.push(...events);
    this.cues.push(...cues);
    this.outEvents.push(...events.map(saveEvent));
    this.outCues.push(...cues.map((cue) => ({ ...cue })));
    if (++this.steps % EVERY === 0) {
      this.send({ t: 's', a: this.ack, m: saveMatch(this.match), h: saveIntent(holding(mine)), e: this.outEvents, c: this.outCues });
      this.outEvents = [];
      this.outCues = [];
    }
    return true;
  }

  private nextInput() {
    const next = this.queue.shift();
    // Nothing yet: whatever they were holding, they still are.
    if (!next) return holding(this.last);
    this.ack = next.seq;
    this.last = next.intent;
    this.crowded = this.queue.length > SLACK ? this.crowded + 1 : 0;
    while (this.queue.length > MOST || this.crowded > PATIENCE) {
      const extra = this.queue.shift()!;
      this.ack = extra.seq;
      this.last = merge(this.last, extra.intent);
      this.crowded = 0;
    }
    return this.last;
  }
}

/** What a fighter does by itself: shown to its own player at once, without asking the host. */
const OWN: readonly EventType[] = ['swing', 'telegraph', 'jump', 'takeoff', 'dash', 'rush', 'chase', 'land'];
const isOwn = (e: SimEvent) => e.who === 1 && OWN.includes(e.type);

/** Plays ahead on a copy of the match and bends it back to the host's whenever that arrives. */
export class GuestSession extends Side implements Session {
  readonly seat = 1;
  private pending: { seq: number; intent: Intent }[] = [];
  private seq = 0;
  private host = emptyIntent();
  private started = false;
  private pinged = 0;

  rematch() {
    this.send({ t: 'r' });
  }

  tick(player: Intent, now: number) {
    if (!this.started || this.waiting(now) || this.pending.length >= AHEAD) {
      // Still here, though not playing.
      if (now - this.pinged > 200) {
        this.pinged = now;
        this.send({ t: 'k' });
      }
      return false;
    }
    const data = saveIntent(player);
    const intent = loadIntent(data);
    this.pending.push({ seq: ++this.seq, intent });
    this.send({ t: 'i', n: this.seq, i: data });
    this.match.step([this.host, intent]);
    this.events.push(...this.drain().events.filter(isOwn));
    return true;
  }

  receive(message: Message, now: number) {
    this.heard = now;
    if (message.t !== 's') return;
    const { fighters } = this.match.world;
    const shown = fighters.map((f) => f.pos.clone());
    loadMatch(this.match, message.m);
    this.host = loadIntent(message.h as number[]);
    const ack = message.a as number;
    this.pending = this.pending.filter(({ seq }) => seq > ack);
    for (const { intent } of this.pending) this.match.step([this.host, intent]);
    // Played before; only the first time counts.
    this.drain();
    fighters.forEach((f, i) => {
      const offset = this.offsets[i];
      offset.add(shown[i].sub(f.pos));
      if (!this.started || offset.length() > LEAP) offset.set(0, 0, 0);
    });
    this.started = true;
    this.events.push(...(message.e as Plain[]).map(loadEvent).filter((e) => !isOwn(e)));
    this.cues.push(...(message.c as unknown as Cue[]));
  }
}
