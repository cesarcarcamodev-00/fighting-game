import { stickVector } from '../helpers/stick';
import { swipeOf, type Swipe } from '../helpers/swipe';
import type { Input } from './input';

const RADIUS = 56;
const DEAD_ZONE = 0.18;
/** A downward swipe finished this soon (ms) is a flick, which dives. */
const FLICK = 240;
/** Keys that mean someone is at a keyboard. Phones send others, such as the volume buttons. */
const TYPED = /^(Key|Digit|Arrow|Space|Shift|Tab|Enter|Escape)/;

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
  /** The finger on Dash, which can slide onto an attack. */
  private dash: { id: number; slid: HTMLElement | null } | null = null;
  /** The finger on Jump, which can swipe down to sink or dive. */
  private jump: { id: number; x: number; y: number; at: number; swipe: Swipe } | null = null;
  /** The finger on Heavy: pulled down, it aims a toss into the ground. */
  private slam: { id: number; x: number; y: number; swipe: Swipe } | null = null;
  private pads = [...document.querySelectorAll<HTMLElement>('#pads [data-key]')];

  constructor(
    private input: Input,
    private onSwitch: (active: boolean) => void,
    actions: {
      pause(): void;
      rematch(): void;
    },
  ) {
    // The first touch brings the controls up; a key press puts them away.
    addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.set(true), true);
    addEventListener('keydown', (e) => TYPED.test(e.code) && this.set(false));
    // The first finger of a touch means no other is down, so anything still held was lost by the browser.
    addEventListener('pointerdown', (e) => e.pointerType === 'touch' && e.isPrimary && this.reset(), true);

    this.zone.addEventListener('pointerdown', (e) => {
      // A newer finger takes the stick over, from the middle.
      this.releaseStick();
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
        if (button.dataset.key === 'Space') input.leap();
        else input.press(button.dataset.key!);
        if (button.dataset.key === 'Space') this.jump = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), swipe: null };
        if (button.dataset.key === 'ShiftLeft') this.dash = { id: e.pointerId, slid: null };
        if (button.dataset.key === 'KeyK' && !this.slam) this.slam = { id: e.pointerId, x: e.clientX, y: e.clientY, swipe: null };
      });
    }
    addEventListener('pointermove', (e) => this.slam?.id === e.pointerId && this.moveSlam(e));
    addEventListener('pointermove', (e) => this.dash?.id === e.pointerId && this.moveDash(e));
    addEventListener('pointermove', (e) => this.jump?.id === e.pointerId && this.moveJump(e));
    const lift = (e: PointerEvent) => {
      if (e.pointerId === this.thumb) this.releaseStick();
      if (e.pointerId === this.dash?.id) this.releaseDash();
      if (e.pointerId === this.jump?.id) this.releaseJump();
      if (e.pointerId === this.slam?.id) this.releaseSlam();
      const button = this.fingers.get(e.pointerId);
      this.fingers.delete(e.pointerId);
      // Another finger may still be on the same button.
      if (button && ![...this.fingers.values()].includes(button)) this.releaseButton(button);
    };
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    // Phones sometimes take a touch over without saying it lifted, which leaves the stick pushed.
    this.zone.addEventListener('lostpointercapture', (e) => e.pointerId === this.thumb && this.releaseStick());
    const emptied = (e: TouchEvent) => e.touches.length === 0 && this.reset();
    addEventListener('touchend', emptied);
    addEventListener('touchcancel', emptied);
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());
    // A held thumb must not become a long press or a page gesture, which would steal the touch.
    for (const held of [this.zone, ...this.pads]) held.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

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

  /** Lights up the buttons worth pressing right now, by key. */
  prompt(keys: readonly string[]) {
    for (const button of this.pads) button.classList.toggle('cue', keys.includes(button.dataset.key!));
    this.base.classList.toggle('cue', keys.includes('Stick'));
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

  /** Sliding off Dash onto an attack throws it out of the dash. Where else the thumb drifts means nothing. */
  private moveDash(e: PointerEvent) {
    const dash = this.dash!;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#pads [data-slide]') ?? null;
    if (under === dash.slid) return;
    this.leaveSlide();
    dash.slid = under;
    if (!under) return;
    under.classList.add('down');
    this.input.press(under.dataset.key!);
  }

  /** Pulled down, Jump sinks instead of climbing; a quick flick dives. */
  private moveJump(e: PointerEvent) {
    const jump = this.jump!;
    const swipe = swipeOf(e.clientX - jump.x, e.clientY - jump.y, jump.swipe);
    if ((swipe === 'down') === (jump.swipe === 'down')) return;
    jump.swipe = swipe;
    if (swipe !== 'down') return this.input.release('KeyC');
    this.input.release('Space');
    if (performance.now() - jump.at < FLICK) this.input.plunge();
    else this.input.press('KeyC');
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
    this.leaveSlide();
    this.dash = null;
  }

  private releaseJump() {
    if (this.jump?.swipe === 'down') this.input.release('KeyC');
    this.jump = null;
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
    } catch {
      // Not every browser allows full screen; the game plays without.
    }
  }
}
