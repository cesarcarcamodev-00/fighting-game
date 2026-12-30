import { stickVector } from '../helpers/stick';
import { swipeOf, type Swipe } from '../helpers/swipe';
import type { Input } from './input';

const RADIUS = 56;
const DEAD_ZONE = 0.18;
/** A downward swipe finished this soon (ms) is a flick, which dives. */
const FLICK = 240;
/** Shown one at a time to a new player, each until it has been done once. */
const LESSONS = {
  up: 'Swipe up on Dash to jump, again in the air to fly',
  slide: 'Slide from Dash onto Light or Heavy to rush in',
  down: 'In the air, swipe down on Dash to drop',
};
type Lesson = keyof typeof LESSONS;
const LEARNED = 'skybreak.touch';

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
  /** The finger on Dash, which can also swipe and slide. */
  private dash: { id: number; x: number; y: number; at: number; swipe: Swipe; slid: HTMLElement | null } | null = null;
  /** The finger on Heavy: pulled down, it aims a toss into the ground. */
  private slam: { id: number; x: number; y: number; swipe: Swipe } | null = null;
  private hint = document.querySelector<HTMLElement>('#hint')!;
  private learned = new Set<string>();
  private portrait = matchMedia('(orientation: portrait)');

  constructor(
    private input: Input,
    private onSwitch: (active: boolean) => void,
    actions: { pause(): void; rematch(): void },
  ) {
    try {
      this.learned = new Set((localStorage.getItem(LEARNED) ?? '').split(' '));
    } catch {
      // Storage can be blocked; the hints just come back next time.
    }
    this.teach();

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
        if (button.dataset.key === 'KeyK' && !this.slam) this.slam = { id: e.pointerId, x: e.clientX, y: e.clientY, swipe: null };
        if (button.dataset.key === 'ShiftLeft' && !this.dash) {
          this.dash = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, swipe: null, slid: null };
        }
      });
    }
    addEventListener('pointermove', (e) => this.slam?.id === e.pointerId && this.moveSlam(e));
    addEventListener('pointermove', (e) => this.dash?.id === e.pointerId && this.moveDash(e));
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.thumb) this.releaseStick();
      if (e.pointerId === this.dash?.id) this.releaseDash();
      if (e.pointerId === this.slam?.id) this.releaseSlam();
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
    this.releaseDash();
    this.releaseSlam();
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

  /** The dash has already begun; this turns it into a jump, a drop or an attack. */
  private moveDash(e: PointerEvent) {
    const dash = this.dash!;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#pads [data-slide]') ?? null;
    if (under !== dash.slid) {
      this.leaveSlide();
      dash.slid = under;
      if (under) {
        under.classList.add('down');
        this.input.press(under.dataset.key!);
        this.learn('slide');
      }
    }
    const swipe = under ? null : swipeOf(e.clientX - dash.x, e.clientY - dash.y, dash.swipe);
    if (swipe === dash.swipe) return;
    this.input.release('Space');
    this.input.release('KeyC');
    dash.swipe = swipe;
    if (!swipe) return;
    // Height is held at flying speed, not boosted.
    this.input.release('ShiftLeft');
    if (swipe === 'up') this.input.leap();
    else if (e.timeStamp - dash.at < FLICK) this.input.plunge();
    else this.input.press('KeyC');
    this.learn(swipe);
  }

  private moveSlam(e: PointerEvent) {
    const slam = this.slam!;
    const swipe = swipeOf(e.clientX - slam.x, e.clientY - slam.y, slam.swipe);
    if (swipe === slam.swipe) return;
    slam.swipe = swipe;
    if (swipe === 'down') this.input.press('KeyC');
    else this.input.release('KeyC');
  }

  private releaseSlam() {
    if (this.slam?.swipe === 'down') this.input.release('KeyC');
    this.slam = null;
  }

  private leaveSlide() {
    const button = this.dash?.slid;
    // Another finger may be holding the same button.
    if (button && ![...this.fingers.values()].includes(button)) this.releaseButton(button);
  }

  private releaseDash() {
    if (!this.dash) return;
    this.leaveSlide();
    this.input.release('Space');
    this.input.release('KeyC');
    this.dash = null;
  }

  private learn(lesson: Lesson) {
    if (this.learned.has(lesson)) return;
    this.learned.add(lesson);
    try {
      localStorage.setItem(LEARNED, [...this.learned].join(' ').trim());
    } catch {
      // As above.
    }
    this.teach();
  }

  private teach() {
    const next = (Object.keys(LESSONS) as Lesson[]).find((lesson) => !this.learned.has(lesson));
    this.hint.hidden = !next;
    if (next) this.hint.textContent = LESSONS[next];
  }

  /** A short vibration, on phones that have it. */
  buzz(ms: number) {
    if (this.active) navigator.vibrate?.(ms);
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
