import { COMBO, RESOURCES, STANCE } from '../config/tuning';
import type { Match } from '../sim/match';

/** Health and stance bars plus short combat call-outs. */
export class Hud {
  private bars = [0, 1].map((i) => ({
    hp: document.querySelector<HTMLElement>(`#p${i} .hp i`)!,
    stance: document.querySelector<HTMLElement>(`#p${i} .stance i`)!,
    wins: [...document.querySelectorAll<HTMLElement>(`#p${i} .wins b`)],
  }));
  private call = document.querySelector<HTMLElement>('#call')!;
  private mode = document.querySelector<HTMLElement>('#mode')!;
  private combo = document.querySelector<HTMLElement>('#combo')!;
  private red = document.querySelector<HTMLElement>('#red')!;
  /** Leaves out the names of moves and the prompts, which crowd a phone. */
  quiet = false;
  /** Keys worth pressing right now. */
  prompt: readonly string[] = [];
  private timer = 0;
  private statusTimer = 0;

  announce(text: string, color = '#fff', seconds = 0.7) {
    this.call.textContent = text;
    this.call.style.color = color;
    this.call.classList.remove('pop');
    void this.call.offsetWidth; // restart the CSS animation
    this.call.classList.add('pop');
    this.timer = seconds;
  }

  /** Names a move as it happens. */
  callout(text: string, color: string) {
    if (!this.quiet) this.announce(text, color);
  }

  /** Red edges closing in for a moment. */
  tint() {
    this.red.classList.remove('pulse');
    void this.red.offsetWidth; // restart the CSS animation
    this.red.classList.add('pulse');
  }

  /** Shows a setting for a moment, then goes back to the menu hint. */
  status(text: string) {
    this.mode.textContent = text;
    this.statusTimer = 2;
  }

  /** Marks which of the two is the player. */
  names(names: readonly string[], seat: 0 | 1) {
    names.forEach((name, i) => (document.querySelector(`#p${i} .name`)!.textContent = i === seat ? `${name} (you)` : name));
  }

  update({ world, wins }: Match, seat: 0 | 1, dt: number) {
    world.fighters.forEach((f, i) => {
      this.bars[i].hp.style.width = `${(f.hp / RESOURCES.maxHp) * 100}%`;
      this.bars[i].stance.style.width = `${(f.stance / RESOURCES.maxStance) * 100}%`;
      this.bars[i].stance.classList.toggle('low', f.stance <= STANCE.escape);
      this.bars[i].wins.forEach((mark, n) => mark.classList.toggle('won', n < wins[i]));
    });
    const me = world.fighters[seat];
    const foe = world.fighters[1 - seat];
    const hits = me.combo;
    let next = '';
    // Being chased: the one moment to answer.
    const chased = foe.state === 'chase' && me.state === 'launched' && me.stance > STANCE.counter;
    if (chased) next = 'SHIFT TO COUNTER!';
    else if (me.linkAge >= 0 || me.chaseReady) next = 'SHIFT!';
    else if (me.pursuit > 0) next = 'LIGHT / HEAVY!';
    else if (hits >= COMBO.finisherAt && !foe.tossed) next = 'HEAVY!';
    if (chased || me.linkAge >= 0 || me.chaseReady) this.prompt = ['ShiftLeft'];
    else if (me.pursuit > 0) this.prompt = ['KeyJ', 'KeyK'];
    else this.prompt = next === 'HEAVY!' ? ['KeyK'] : [];
    if (this.quiet) next = '';
    const ready = next !== '';
    this.combo.textContent = hits < 2 ? '' : ready ? `${hits} HITS  ·  ${next}` : `${hits} HITS`;
    this.combo.classList.toggle('ready', ready);
    if (this.statusTimer > 0 && (this.statusTimer -= dt) <= 0) this.mode.textContent = 'Esc: menu and controls';
    this.timer -= dt;
    if (this.timer <= 0) this.call.textContent = '';
  }
}
