import { stickVector } from '../helpers/stick';
import { swipeOf, type Swipe } from '../helpers/swipe';
import type { Input } from './input';

const RADIUS = 56;
const DEAD_ZONE = 0.18;
/** A downward swipe finished this soon (ms) is a flick, which dives. */
const FLICK = 240;
/** A stick pushed this soon (ms) after the button still turns a jump into a dash: both thumbs moved together. */
const TOGETHER = 90;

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
  /** The finger on Jump / Dash. It jumps with the stick at rest and dashes with it pushed; it can also swipe and slide. */
  private dash: { id: number; x: number; y: number; at: number; jumped: boolean; swipe: Swipe; slid: HTMLElement | null } | null = null;
  /** The finger on Heavy: pulled down, it aims a toss into the ground. */
  private slam: { id: number; x: number; y: number; swipe: Swipe } | null = null;
  private pads = [...document.querySelectorAll<HTMLElement>('#pads [data-key]')];

  constructor(
    private input: Input,
    private onSwitch: (active: boolean) => void,
    actions: {
      pause(): void;
      rematch(): void;
      /** True when only a dash makes sense, whatever the stick is doing: a dodge, an escape or a chase. */
      mustDash(): boolean;
    },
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
        if (button.dataset.key === 'ShiftLeft') return this.startMove(e, actions.mustDash());
        input.press(button.dataset.key!);
        if (button.dataset.key === 'KeyK' && !this.slam) this.slam = { id: e.pointerId, x: e.clientX, y: e.clientY, swipe: null };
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

  /** Lights up the buttons worth pressing right now, by key. */
  prompt(keys: readonly string[]) {
    for (const button of this.pads) button.classList.toggle('cue', keys.includes(button.dataset.key!));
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
    if (this.dash?.jumped && this.pushed && performance.now() - this.dash.at < TOGETHER) this.turnToDash();
  }

  private releaseStick() {
    this.thumb = null;
    this.input.stick = { x: 0, y: 0 };
    this.knob.style.transform = '';
    this.base.style.left = this.base.style.top = '';
    this.base.classList.remove('held');
  }

  private get pushed() {
    return this.input.stick.x !== 0 || this.input.stick.y !== 0;
  }

  private startMove(e: PointerEvent, mustDash: boolean) {
    if (this.dash) return;
    const jumped = !this.pushed && !mustDash;
    this.dash = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), jumped, swipe: null, slid: null };
    this.input.press(jumped ? 'Space' : 'ShiftLeft');
  }

  private turnToDash() {
    this.dash!.jumped = false;
    this.input.release('Space');
    this.input.press('ShiftLeft');
  }

  /** The move has already begun; this turns it into a drop, an attack or, from a dash, a jump. */
  private moveDash(e: PointerEvent) {
    const dash = this.dash!;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#pads [data-slide]') ?? null;
    if (under !== dash.slid) {
      this.leaveSlide();
      dash.slid = under;
      if (under) {
        if (dash.jumped) this.turnToDash();
        under.classList.add('down');
        this.input.press(under.dataset.key!);
      }
    }
    const swipe = under ? null : swipeOf(e.clientX - dash.x, e.clientY - dash.y, dash.swipe);
    if (swipe === dash.swipe) return;
    // Already jumping: a thumb drifting up changes nothing.
    if (dash.jumped && swipe !== 'down' && dash.swipe !== 'down') return;
    this.input.release('Space');
    this.input.release('KeyC');
    dash.swipe = swipe;
    if (!swipe) return;
    // Height is held at flying speed, not boosted.
    this.input.release('ShiftLeft');
    if (swipe === 'up') this.input.leap();
    else if (performance.now() - dash.at < FLICK) this.input.plunge();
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
    if (!this.dash) return;
    this.leaveSlide();
    this.input.release('Space');
    this.input.release('KeyC');
    this.dash = null;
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
