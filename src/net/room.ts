import type { Message } from './session';

/** Carries messages between the browsers in one room. */
export interface Wire {
  send(message: Message, to: string): void;
  leave(): void;
}
export interface WireEvents {
  joined(peer: string): void;
  left(peer: string): void;
  message(message: Message, from: string): void;
  /** Found someone but could not get through to them. */
  blocked(): void;
}
export type Connect = (code: string, events: WireEvents) => Promise<Wire>;

/** `full`: two others are playing. `outdated`: the two run different versions. `offline`: no way to look for anyone. */
export type RoomStatus = 'looking' | 'connected' | 'full' | 'outdated' | 'blocked' | 'offline';

export interface Card {
  version: string;
  /** Stays the same when the page is reloaded, so a returning player gets their place back. */
  key: string;
  /** Made this room, and so hosts it. */
  made: boolean;
}

export interface RoomEvents {
  status(status: RoomStatus): void;
  /** Someone to play. `returning` if it is the same person as before. */
  paired(host: boolean, returning: boolean): void;
  message(message: Message): void;
}

/** Time between two introductions while nobody has answered. */
const REPEAT = 1500;
/** Silence after which an opponent's place may be taken. */
const GONE = 4000;

/** Whoever made the room hosts. Two makers, or none, settle it by key, so both sides agree. */
export const isHost = (me: Card, me_: string, them: Card, them_: string) =>
  me.made !== them.made ? me.made : me.key !== them.key ? me.key > them.key : me_ > them_;

/** Finds the one other player in a room, and finds them again after a reload or a lost connection. */
export class Room {
  status: RoomStatus = 'looking';
  private wire: Wire | null = null;
  private peers = new Set<string>();
  private rival: { peer: string; key: string } | null = null;
  private known = '';
  private heard = 0;
  private said = -1e9;
  private closed = false;
  private attempt = 0;

  constructor(
    readonly code: string,
    private card: Card,
    private connect: Connect,
    private events: RoomEvents,
    private clock: () => number = () => performance.now(),
  ) {}

  async open() {
    const attempt = ++this.attempt;
    this.wire?.leave();
    this.wire = null;
    this.peers.clear();
    this.drop();
    // Anything from an earlier connection is ignored.
    const current = () => !this.closed && attempt === this.attempt;
    try {
      const wire = await this.connect(this.code, {
        joined: (peer) => {
          if (!current()) return;
          this.peers.add(peer);
          // While playing, others have to ask.
          if (!this.alive) this.greet(peer);
        },
        left: (peer) => {
          if (!current()) return;
          this.peers.delete(peer);
          if (this.rival?.peer === peer) this.drop();
        },
        message: (message, from) => current() && this.receive(message, from),
        blocked: () => current() && !this.rival && this.set('blocked'),
      });
      if (!current()) return wire.leave();
      this.wire = wire;
      for (const peer of this.peers) this.greet(peer);
    } catch {
      if (current()) this.set('offline');
    }
  }

  send(message: Message) {
    if (this.rival) this.wire?.send(message, this.rival.peer);
  }

  /** Is anyone there right now? */
  get alive() {
    return this.rival !== null && this.clock() - this.heard < GONE;
  }

  /** Call every so often. */
  tick() {
    if (this.alive || this.clock() - this.said < REPEAT) return;
    this.said = this.clock();
    for (const peer of this.peers) this.greet(peer);
  }

  close() {
    this.closed = true;
    this.wire?.leave();
    this.wire = null;
    this.rival = null;
  }

  private greet(peer: string) {
    this.wire?.send({ t: 'hello', me: peer, ...this.card }, peer);
  }

  private receive(message: Message, from: string) {
    this.peers.add(from);
    if (message.t === 'hello') return this.meet(message, from);
    if (message.t === 'full') {
      if (!this.rival) this.set('full');
      return;
    }
    if (this.rival?.peer !== from) return;
    this.heard = this.clock();
    this.events.message(message);
  }

  private meet(message: Message, from: string) {
    const theirs = message as unknown as Card;
    if (theirs.version !== this.card.version) {
      if (!this.rival) this.set('outdated');
      // They need to hear it too.
      if (!message.re) this.wire?.send({ t: 'hello', me: from, re: true, ...this.card }, from);
      return;
    }
    if (this.rival && this.rival.peer !== from && this.rival.key !== theirs.key && this.alive) {
      this.wire?.send({ t: 'full' }, from);
      return;
    }
    if (!message.re) this.wire?.send({ t: 'hello', me: from, re: true, ...this.card }, from);
    this.heard = this.clock();
    if (this.rival?.peer === from) return;
    const returning = this.known === theirs.key;
    this.known = theirs.key;
    this.rival = { peer: from, key: theirs.key };
    this.set('connected');
    // What each calls the other is not the same name, but `me` is what they call us.
    this.events.paired(isHost(this.card, message.me as string, theirs, from), returning);
  }

  private drop() {
    this.rival = null;
    this.set('looking');
  }

  private set(status: RoomStatus) {
    if (status === this.status) return;
    this.status = status;
    this.events.status(status);
  }
}
