import { stickVector } from '../helpers/stick';
import { swipeOf, type Swipe } from '../helpers/swipe';
import type { Input } from './input';

const RADIUS = 56;
const DEAD_ZONE = 0.18;
/** Offset (px) at which the dash pad reads a direction, and how long (ms) it waits for one. */
const AIM_AT = 12;
const AIM_WAIT = 70;
/** A downward swipe finished this soon (ms) is a flick, which dives. */
const FLICK = 240;
/** An attack this soon (ms) after a dash counts as having learned the rush. */
const RUSH_WITHIN = 400;
/** Shown one at a time to a new player, each until it has been done once. */
const LESSONS = {
  dash: 'Swipe Dash in any direction to dash that way',
  rush: 'Tap Light or Heavy during a dash to rush in',
  drop: 'Jump again in the air to fly; drag down on Jump to drop',
};
type Lesson = keyof typeof LESSONS;
const LEARNED = 'skybreak.touch.pads';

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
  /** The finger on Dash. Its offset aims the dash, then steers the boost. */
  private dash: { id: number; x: number; y: number; fired: boolean; wait: number } | null = null;
  private dashedAt = -1e9;
  /** The finger on Jump: held to climb, pulled down to sink. */
  private jump: { id: number; x: number; y: number; at: number; swipe: Swipe } | null = null;
  /** The finger on Heavy: pulled down, it aims a toss into the ground. */
  private slam: { id: number; x: number; y: number; swipe: Swipe } | null = null;
  private hint = document.querySelector<HTMLElement>('#hint')!;
  private learned = new Set<string>();
  private portrait = matchMedia('(orientation: portrait)');

  constructor(
    private input: Input,
    private onSwitch: (active: boolean) => void,
    actions: {
      pause(): void;
      rematch(): void;
      /** True when a dash only needs its timing, such as an escape or a chase, so it must not wait to be aimed. */
      urgent(): boolean;
    },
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
      if (this.dash) this.input.stick = { x: 0, y: 0 };
    });
    addEventListener('pointermove', (e) => e.pointerId === this.thumb && this.move(e.clientX - this.origin.x, e.clientY - this.origin.y));
    for (const button of document.querySelectorAll<HTMLElement>('#pads [data-key]')) {
      button.addEventListener('pointerdown', (e) => {
        this.fingers.set(e.pointerId, button);
        button.classList.add('down');
        const { key } = button.dataset;
        if (key === 'ShiftLeft') return this.startDash(e, actions.urgent());
        input.press(key!);
        if (key === 'Space' && !this.jump) this.jump = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, swipe: null };
        if ((key === 'KeyJ' || key === 'KeyK') && e.timeStamp - this.dashedAt < RUSH_WITHIN) this.learn('rush');
        if (key === 'KeyK' && !this.slam) this.slam = { id: e.pointerId, x: e.clientX, y: e.clientY, swipe: null };
      });
    }
    addEventListener('pointermove', (e) => this.slam?.id === e.pointerId && this.moveSlam(e));
    addEventListener('pointermove', (e) => this.jump?.id === e.pointerId && this.moveJump(e));
    addEventListener('pointermove', (e) => this.dash?.id === e.pointerId && this.steerDash(e.clientX, e.clientY));
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.thumb) this.releaseStick();
      if (e.pointerId === this.dash?.id) {
        // Lifted before it was aimed: a plain tap.
        if (e.type === 'pointerup' && !this.dash.fired) this.fireDash();
        this.releaseDash();
      }
      if (e.pointerId === this.jump?.id) this.releaseJump();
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
    this.releaseJump();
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

  private startDash(e: PointerEvent, urgent: boolean) {
    if (this.dash) return;
    this.dash = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false, wait: 0 };
    // Nothing to wait for when the stick is already giving a direction.
    if (urgent || this.input.stick.x !== 0 || this.input.stick.y !== 0) this.fireDash();
    else this.dash.wait = window.setTimeout(() => this.fireDash(), AIM_WAIT);
  }

  private steerDash(x: number, y: number) {
    const dash = this.dash!;
    const aim = stickVector(x - dash.x, y - dash.y, AIM_AT, 0.99);
    const length = Math.hypot(aim.x, aim.y);
    // The stick wins while a thumb is on it.
    if (this.thumb !== null || length === 0) return;
    this.input.stick = { x: aim.x / length, y: aim.y / length };
    if (!dash.fired) this.learn('dash');
    this.fireDash();
  }

  private fireDash() {
    const dash = this.dash;
    if (!dash || dash.fired) return;
    dash.fired = true;
    clearTimeout(dash.wait);
    this.dashedAt = performance.now();
    this.input.dash();
  }

  private releaseDash() {
    if (!this.dash) return;
    clearTimeout(this.dash.wait);
    this.dash = null;
    this.input.release('ShiftLeft');
    if (this.thumb === null) this.input.stick = { x: 0, y: 0 };
  }

  private moveJump(e: PointerEvent) {
    const jump = this.jump!;
    const swipe = swipeOf(e.clientX - jump.x, e.clientY - jump.y, jump.swipe);
    if (swipe === jump.swipe) return;
    jump.swipe = swipe;
    this.input.release('KeyC');
    if (swipe !== 'down') return;
    this.input.release('Space');
    if (e.timeStamp - jump.at < FLICK) this.input.plunge();
    else this.input.press('KeyC');
    this.learn('drop');
  }

  private releaseJump() {
    if (this.jump) this.input.release('KeyC');
    this.jump = null;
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
