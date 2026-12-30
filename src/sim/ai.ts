import { CHASE, CITY, COMBO, DELAY, HEAVIES, MOVE, MOVES } from '../config/tuning';
import { blocks } from '../helpers/arena';
import { emptyIntent } from '../helpers/intent';
import { flatDistance } from '../helpers/spatial';
import type { Fighter } from './fighter';
import type { Intent } from './types';

export type AiMode = 'passive' | 'spar' | 'fight';

/** Simple sparring opponent: approaches, strikes, guards and sometimes counters. */
export class Ai {
  mode: AiMode = 'spar';
  private timer = 0;
  private plan: 'approach' | 'circle' | 'attack' | 'guard' = 'approach';
  private side = 1;
  private seen = -1;
  /** Frames left holding a heavy back. */
  private hold = 0;
  /** Dashing with an attack in mind: which one, and the line held to shape its curve. */
  private rush: { heavy: boolean; x: number; z: number; rise: boolean } | null = null;

  think(me: Fighter, foe: Fighter): Intent {
    const intent = emptyIntent();
    if (this.mode === 'passive' || me.state === 'ko' || foe.state === 'ko') return intent;
    const skill = this.mode === 'fight' ? 1 : 0.45;
    const gap = flatDistance(me.pos, foe.pos);
    const dx = (foe.pos.x - me.pos.x) / (gap || 1);
    const dz = (foe.pos.z - me.pos.z) / (gap || 1);
    const height = foe.pos.y - me.pos.y;

    this.react(intent, me, foe, gap, skill);

    if (--this.timer <= 0) this.choose(gap, skill);
    if (this.hold > 0) {
      this.hold--;
      intent.heavyHeld = true;
    }
    // A blocked third hit, or anything else that leaves them reeling, is there to be punished.
    if (foe.state === 'stagger' && gap < 4 && Math.random() < 0.1 * skill) {
      this.plan = 'attack';
      this.timer = 40;
    }

    // Match the opponent's altitude.
    if (height > 1.5) {
      intent.rise = true;
      intent.jumpPressed = me.grounded || !me.flying;
    } else if (height < -1.5 && me.flying) intent.descend = true;

    const move = (x: number, z: number) => {
      intent.moveX = x;
      intent.moveZ = z;
    };
    // Cash in a successful parry.
    if (me.state === 'sidestep') {
      this.plan = 'attack';
      this.timer = 60;
      intent.lightPressed = me.frame > 10;
    }
    // Thrown: the better the fighter, the sooner they look for a way out.
    if (me.state === 'launched') {
      // One dash as they fly in, when it is quick enough to see it.
      if (foe.state === 'chase') {
        intent.dashPressed = foe.frame === 6 && Math.random() < 0.35 * skill;
        return intent;
      }
      if (me.frame > CHASE.escapeAt && Math.random() < 0.05 * skill) {
        if (Math.random() < 0.5) intent.dashPressed = true;
        else intent.guardPressed = intent.guardHeld = true;
      }
      return intent;
    }
    // Throwing: pick an aim for each toss, then usually go after them.
    if (me.state === 'attack' && me.move === 'finisher' && !me.hasHit) {
      const aim = me.serial % 5;
      if (aim === 0) move(-dx, -dz);
      else if (aim === 1) move(dx, dz);
      else if (aim === 2) move(-dz, dx);
      else if (aim === 3) intent.descend = true;
      else intent.rise = true;
      return intent;
    }
    // Goes for a grab when the guard is up, and now and then regardless.
    if (me.state === 'idle' && gap < 1.9 && ['idle', 'guard'].includes(foe.state) && Math.random() < (foe.state === 'guard' ? 0.05 : 0.008) * skill) {
      intent.grabPressed = true;
      return intent;
    }
    // Times a heavy to meet them as they stand up.
    if (foe.state === 'getup' && foe.frame <= 2 && me.state === 'idle' && gap < 3) {
      intent.heavyPressed = Math.random() < 0.2 * skill;
    }
    // Not always at once, so the other side cannot time the counter by heart.
    if (me.linkWait || me.linkAge >= 0) {
      intent.dashPressed = me.linkAge >= 0 && Math.random() < 0.12 * skill;
      return intent;
    }
    if (me.chaseReady) intent.dashPressed = Math.random() < 0.12 * skill;
    if (me.pursuit > 0 && me.state === 'idle') {
      const roll = Math.random();
      intent.heavyPressed = roll < 0.12;
      intent.lightPressed = roll > 0.75;
      return intent;
    }
    if (me.state === 'attack' && me.move === 'airKnee') intent.lightPressed = me.connected;
    if (this.rush) {
      const { heavy, x, z, rise } = this.rush;
      if (me.state === 'dash') {
        move(x, z);
        intent.rise = rise;
        if (me.frame >= MOVE.dashStrikeAt - 1) {
          intent.lightPressed = !heavy;
          intent.heavyPressed = heavy;
        }
        return intent;
      }
      this.rush = null;
    } else if (me.state === 'idle' && gap > 3.5 && gap < 11 && Math.random() < 0.006 + 0.012 * skill) {
      // Straight in, round either side, or over the top.
      const across = this.side * [0, 1, 1, 0.6][Math.floor(Math.random() * 4)];
      move(dx * (1 - Math.abs(across)) - dz * across, dz * (1 - Math.abs(across)) + dx * across);
      intent.rise = Math.random() < 0.3;
      intent.dashPressed = true;
      this.rush = { heavy: Math.random() < 0.3, x: intent.moveX, z: intent.moveZ, rise: intent.rise };
      return intent;
    }
    if (this.plan === 'approach') {
      move(dx, dz);
      intent.moveY = Math.abs(height) > 0.5 ? Math.max(-3, Math.min(3, height / (gap || 1))) : 0;
      if (gap > 12 && Math.random() < 0.04) intent.dashPressed = true;
      intent.dashHeld = gap > 10;
      if (gap < 2.2) this.timer = 0;
    } else if (this.plan === 'circle') {
      const pull = gap > 6 ? 0.5 : gap < 3 ? -0.5 : 0;
      move(-dz * this.side + dx * pull, dx * this.side + dz * pull);
    } else if (this.plan === 'attack') {
      if (gap > 2.2) move(dx, dz);
      else if (me.state === 'idle') {
        if (Math.random() < 0.35) intent.heavyPressed = true;
        else intent.lightPressed = true;
      }
      else if (me.state === 'attack' && me.connected && Math.random() < 0.05 + 0.25 * skill) {
        // Mixes short strings with long ones, so the toss is not always on the third hit.
        if (me.combo >= COMBO.finisherAt && Math.random() < 0.4) {
          intent.heavyPressed = true;
          // Sometimes held back, to catch a press made too soon.
          if (Math.random() < 0.5 * skill) {
            this.hold = DELAY.holdAt + 8 + Math.floor(Math.random() * 20);
            intent.heavyHeld = true;
          }
        } else if (me.combo === 1 && Math.random() < 0.45) {
          // An early launcher or sweep: aimed at them, or away.
          const way = Math.random() < 0.5 ? 1 : -1;
          move(dx * way, dz * way);
          intent.heavyPressed = true;
        } else intent.lightPressed = true;
      }
    } else if (this.plan === 'guard') {
      intent.guardHeld = true;
    }

    // A building in the way: go over it.
    const eye = me.pos.clone().setY(me.pos.y + 0.5);
    const target = foe.pos.clone().setY(foe.pos.y + 0.5);
    if (this.plan !== 'guard' && CITY.some((b, i) => me.host.city[i] > 0 && blocks(b, eye, target))) {
      intent.rise = true;
      intent.descend = false;
      intent.jumpPressed = me.grounded || !me.flying;
    }

    return intent;
  }

  private react(intent: Intent, me: Fighter, foe: Fighter, gap: number, skill: number) {
    // One reaction roll per incoming attack, taken part-way through its wind-up.
    if (foe.state !== 'attack' || gap > 3.5 || foe.serial === this.seen) return;
    if (foe.frame < MOVES[foe.move].startup - 6) return;
    this.seen = foe.serial;
    const roll = Math.random();
    // Guard does not stop a grab: dash away, or jab first.
    if (foe.move === 'grab') {
      if (roll < 0.35 * skill) intent.dashPressed = true;
      else if (roll < 0.7 * skill) intent.lightPressed = true;
      return;
    }
    // Guard does not stop a heavy: slip it, dash out, or take it.
    if (HEAVIES.includes(foe.move)) {
      // Harder to time while being hit than when seen coming.
      const calm = me.state === 'hit' || me.state === 'launched' ? 0.5 : 1;
      if (roll < 0.4 * skill * calm) intent.guardPressed = true;
      else if (roll < 0.65 * skill * calm) intent.dashPressed = true;
    } else if (roll < 0.2 * skill) intent.guardPressed = true;
    else if (roll < 0.32 * skill) intent.dashPressed = true;
    else if (roll < 0.75 * skill) {
      this.plan = 'guard';
      this.timer = 24;
    }
    if (intent.guardPressed) {
      this.plan = 'guard';
      this.timer = 18;
    }
  }

  private choose(gap: number, skill: number) {
    const roll = Math.random();
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.timer = Math.floor((40 + Math.random() * 50) * (1.6 - skill * 0.6));
    if (gap > 14) this.plan = 'approach';
    else if (gap > 4) this.plan = roll < 0.7 ? 'approach' : 'circle';
    else this.plan = roll < 0.35 + skill * 0.25 ? 'attack' : roll < 0.85 ? 'circle' : 'guard';
  }
}
