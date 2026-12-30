import type { AiMode } from '../sim/ai';

export interface MenuActions {
  /** Called whenever the game stops or starts. */
  onChange(open: boolean): void;
  rematch(): void;
  setMode(mode: AiMode): void;
  toggleLock(): void;
}

/** Leaving mouse capture and the Esc key can arrive together; the second is ignored. */
const SETTLE = 250;

/** Pause screen: the controls, the opponent and rematch. */
export class PauseMenu {
  open = false;
  private root = document.querySelector<HTMLElement>('#menu')!;
  private lock = document.querySelector<HTMLElement>('#lock')!;
  private modes = [...document.querySelectorAll<HTMLButtonElement>('#menu [data-mode]')];
  private openedAt = -1e9;

  constructor(private actions: MenuActions) {
    addEventListener('keydown', (e) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) this.toggle();
    });
    // Esc while the mouse is captured only releases it, so that is what pauses.
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) this.show();
    });
    // Leaving the page, by app switch or screen lock, pauses too.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.show();
    });
    document.querySelector('#resume')!.addEventListener('click', () => this.hide());
    document.querySelector('#rematch')!.addEventListener('click', () => {
      actions.rematch();
      this.hide();
    });
    this.lock.addEventListener('click', () => actions.toggleLock());
    for (const button of this.modes) button.addEventListener('click', () => actions.setMode(button.dataset.mode as AiMode));
  }

  /** Marks the current settings. */
  reflect(mode: AiMode, locked: boolean) {
    for (const button of this.modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    this.lock.setAttribute('aria-pressed', String(locked));
    this.lock.textContent = locked ? 'Lock-on: on' : 'Lock-on: off';
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.openedAt = performance.now();
    this.root.hidden = false;
    document.querySelector<HTMLElement>('#resume')!.focus();
    this.actions.onChange(true);
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
    this.actions.onChange(false);
  }

  private toggle() {
    if (!this.open) this.show();
    else if (performance.now() - this.openedAt > SETTLE) this.hide();
  }
}
