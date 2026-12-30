import { stickVector } from '../helpers/stick';
import type { Input } from './input';

const RADIUS = 56;
const DEAD_ZONE = 0.18;

/** On-screen stick and buttons. Each button stands in for a key, so the fighting rules never know the difference. */
export class TouchControls {
  active = false;
  private zone = document.querySelector<HTMLElement>('#stick')!;
  private base = document.querySelector<HTMLElement>('#stick .base')!;
  private knob = document.querySelector<HTMLElement>('#stick .knob')!;
  private again = document.querySelector<HTMLElement>('#again')!;
  private thumb: number | null = null;
  private origin = { x: 0, y: 0 };
  /** Which button each finger is holding. */
  private fingers = new Map<number, HTMLElement>();
  private portrait = matchMedia('(orientation: portrait)');

  constructor(
    private input: Input,
    private onSwitch: (active: boolean) => void,
    actions: { pause(): void; rematch(): void },
  ) {
    // The first touch brings the controls up; a key press puts them away.
    addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.set(true), true);
    addEventListener('keydown', () => this.set(false));

    this.zone.addEventListener('pointerdown', (e) => {
      if (this.thumb !== null) return;
      this.thumb = e.pointerId;
      this.origin = { x: e.clientX, y: e.clientY };
      this.base.style.left = `${e.clientX}px`;
      this.base.style.top = `${e.clientY}px`;
      this.base.classList.add('held');
    });
    addEventListener('pointermove', (e) => e.pointerId === this.thumb && this.move(e.clientX - this.origin.x, e.clientY - this.origin.y));
    for (const button of document.querySelectorAll<HTMLElement>('#pads [data-key]')) {
      button.addEventListener('pointerdown', (e) => {
        this.fingers.set(e.pointerId, button);
        button.classList.add('down');
        input.press(button.dataset.key!);
      });
    }
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.thumb) this.releaseStick();
      const button = this.fingers.get(e.pointerId);
      this.fingers.delete(e.pointerId);
      // Another finger may still be on the same button.
      if (button && ![...this.fingers.values()].includes(button)) this.releaseButton(button);
    };
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);

    document.querySelector('#pause')!.addEventListener('click', () => actions.pause());
    this.again.addEventListener('click', () => actions.rematch());

    const full = document.querySelector<HTMLElement>('#full')!;
    full.hidden = !document.fullscreenEnabled;
    full.addEventListener('click', () => void this.fillScreen());
  }

  /** Turns the controls on from the start on phones and tablets. */
  detect() {
    this.set(matchMedia('(pointer: coarse)').matches);
  }

  /** Held upright there is no room to play, so the fight waits. */
  get blocked() {
    return this.active && this.portrait.matches;
  }

  /** Lets go of everything, for when a menu takes over. */
  reset() {
    this.releaseStick();
    for (const button of this.fingers.values()) this.releaseButton(button);
    this.fingers.clear();
  }

  offerRematch(over: boolean) {
    this.again.hidden = !(over && this.active);
  }

  private set(active: boolean) {
    if (active === this.active) return;
    this.active = active;
    document.body.classList.toggle('touch', active);
    this.reset();
    this.onSwitch(active);
  }

  private move(dx: number, dy: number) {
    const reach = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    this.knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
    this.input.stick = stickVector(dx, dy, RADIUS, DEAD_ZONE);
  }

  private releaseStick() {
    this.thumb = null;
    this.input.stick = { x: 0, y: 0 };
    this.knob.style.transform = '';
    this.base.style.left = this.base.style.top = '';
    this.base.classList.remove('held');
  }

  private releaseButton(button: HTMLElement) {
    button.classList.remove('down');
    this.input.release(button.dataset.key!);
  }

  private async fillScreen() {
    try {
      if (document.fullscreenElement) return void (await document.exitFullscreen());
      await document.documentElement.requestFullscreen();
      await (screen.orientation as ScreenOrientation & { lock?(to: string): Promise<void> }).lock?.('landscape');
    } catch {
      // Not every browser allows full screen or turning the display; the game plays without.
    }
  }
}
