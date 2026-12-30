import { emptyIntent } from '../helpers/intent';
import type { Intent } from '../sim/types';

/** Keyboard, mouse and touch, translated into fighter intent relative to the camera. */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  locked = true;
  /** On-screen stick: x right, y forward, length 0..1. */
  stick = { x: 0, y: 0 };
  /** Off while a menu has the keyboard. */
  private enabled = true;
  private lastDescend = -1e9;
  private dive = false;
  private aim: { x: number; y: number } | null = null;

  constructor(private canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) {
        this.capture();
        return;
      }
      this.press(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => this.held.delete(`Mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    });
  }

  /** Takes the mouse. Refused in some browsers, or right after Esc; a click on the game tries again. */
  capture() {
    this.canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  /** Stops or restarts listening, forgetting anything held or pressed. */
  enable(on: boolean) {
    this.enabled = on;
    this.held.clear();
    this.flush();
    this.mouseX = this.mouseY = 0;
  }

  release(code: string) {
    this.held.delete(code);
  }

  press(code: string) {
    if (!this.enabled) return;
    if (code === 'KeyC') {
      const now = performance.now();
      this.dive = now - this.lastDescend < 280;
      this.lastDescend = now;
    }
    this.held.add(code);
    this.pressed.add(code);
  }

  /** Touch: dash along the stick. The direction is kept until it is used, even if the thumb lifts first. */
  dash() {
    this.press('ShiftLeft');
    if (this.enabled) this.aim = { ...this.stick };
  }

  /** Touch: drop to the ground. */
  plunge() {
    this.press('KeyC');
    this.dive = this.enabled;
  }

  /** True once per key press. */
  take(code: string) {
    return this.pressed.delete(code);
  }

  private any(set: Set<string>, ...codes: string[]) {
    return codes.some((code) => set.has(code));
  }

  /** `slope` is the climb of "forward": toward the target, or where the camera looks. */
  intent(cameraYaw: number, slope: number): Intent {
    const intent = emptyIntent();
    const stick = this.aim ?? this.stick;
    const forward = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0) || stick.y;
    const right = (this.held.has('KeyD') ? 1 : 0) - (this.held.has('KeyA') ? 1 : 0) || stick.x;
    // Keys never exceed full speed on a diagonal; a stick may ask for less.
    const length = Math.max(1, Math.hypot(forward, right));
    intent.moveX = (Math.sin(cameraYaw) * forward - Math.cos(cameraYaw) * right) / length;
    intent.moveZ = (Math.cos(cameraYaw) * forward + Math.sin(cameraYaw) * right) / length;
    intent.moveY = (slope * forward) / length;
    intent.lockOn = this.locked;
    intent.divePressed = this.dive;
    intent.dropPressed = this.pressed.has('KeyX');
    intent.rise = this.held.has('Space');
    intent.descend = this.held.has('KeyC');
    intent.jumpPressed = this.pressed.has('Space');
    intent.dashPressed = this.any(this.pressed, 'ShiftLeft', 'ShiftRight');
    intent.dashHeld = this.any(this.held, 'ShiftLeft', 'ShiftRight');
    intent.lightPressed = this.any(this.pressed, 'Mouse0', 'KeyJ');
    intent.heavyPressed = this.any(this.pressed, 'Mouse2', 'KeyK');
    intent.guardPressed = this.any(this.pressed, 'KeyF', 'KeyI');
    intent.guardHeld = this.any(this.held, 'KeyF', 'KeyI');
    return intent;
  }

  /** Call after a simulation step has consumed the presses. */
  flush() {
    this.pressed.clear();
    this.dive = false;
    this.aim = null;
  }
}
