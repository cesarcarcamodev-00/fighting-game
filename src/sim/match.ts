import { MATCH } from '../config/tuning';
import { emptyIntent } from '../helpers/intent';
import type { Intent } from './types';
import { World } from './world';

export type Phase = 'intro' | 'fight' | 'ko' | 'won';

/** Moments worth announcing. `who` is the winner, or -1 when both went down. */
export interface Cue {
  type: 'round' | 'fight' | 'roundWon' | 'matchWon';
  who: number;
}

/** Best of three: rounds, who has won what, and when the fighters may act. No rendering and no clock of its own. */
export class Match {
  readonly world = new World();
  wins: [number, number] = [0, 0];
  round = 1;
  phase: Phase = 'intro';
  /** Steps since the phase began. */
  frame = 0;
  /** Winner of the round just finished, or -1. */
  winner = -1;
  cues: Cue[] = [];

  constructor() {
    this.restart();
  }

  restart() {
    this.wins = [0, 0];
    this.round = 1;
    this.begin();
  }

  /** Straight into an open-ended bout with no rounds, for the tutorial. */
  practice() {
    this.wins = [0, 0];
    this.round = 1;
    this.winner = -1;
    this.cues = [];
    this.world.reset();
    this.enter('fight');
  }

  get introFrames() {
    return this.round === 1 && this.wins[0] + this.wins[1] === 0 ? MATCH.intro : MATCH.shortIntro;
  }

  get lastRound() {
    return this.wins.every((w) => w === MATCH.winsNeeded - 1);
  }

  step(intents: [Intent, Intent]) {
    this.frame++;
    this.world.step(this.phase === 'fight' ? intents : [emptyIntent(), emptyIntent()]);
    if (this.phase === 'intro' && this.frame >= this.introFrames) {
      this.enter('fight');
      this.cues.push({ type: 'fight', who: -1 });
    } else if (this.phase === 'fight') this.checkKnockout();
    else if (this.phase === 'ko') this.afterKnockout();
  }

  private begin() {
    this.world.reset();
    this.winner = -1;
    this.enter('intro');
    this.cues.push({ type: 'round', who: -1 });
  }

  private enter(phase: Phase) {
    this.phase = phase;
    this.frame = 0;
  }

  private checkKnockout() {
    const [a, b] = this.world.fighters.map((f) => f.state === 'ko');
    if (!a && !b) return;
    this.winner = a && b ? -1 : a ? 1 : 0;
    if (this.winner >= 0) this.wins[this.winner]++;
    this.enter('ko');
  }

  private afterKnockout() {
    if (this.frame === MATCH.verdict) {
      const over = this.wins.some((w) => w >= MATCH.winsNeeded);
      this.cues.push({ type: over ? 'matchWon' : 'roundWon', who: this.winner });
      if (over) this.enter('won');
    } else if (this.frame >= MATCH.verdict + MATCH.rest) {
      // A double knockout is fought again.
      if (this.winner >= 0) this.round++;
      this.begin();
    }
  }
}
