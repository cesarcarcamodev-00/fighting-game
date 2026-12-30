import type { WebGLRenderer } from 'three';
import { clamp, lerp } from '../helpers/math';

const MIN = 0.55;

/** Trades sharpness for frame rate: lowers the render resolution while frames run slow. */
export class AdaptiveResolution {
  private readonly max = Math.min(devicePixelRatio, 1.5);
  private ratio = this.max;
  private average = 1 / 60;
  private cooldown = 1.5;

  constructor(private renderer: WebGLRenderer) {
    renderer.setPixelRatio(this.ratio);
  }

  update(seconds: number) {
    // Long gaps are a hidden tab or a hiccup, not a slow graphics card.
    if (seconds > 0.2) return;
    this.average = lerp(this.average, seconds, 0.05);
    this.cooldown -= seconds;
    if (this.cooldown > 0) return;
    const next = this.average > 1 / 50 ? this.ratio * 0.85 : this.average < 1 / 58 ? this.ratio * 1.05 : this.ratio;
    this.cooldown = next > this.ratio ? 3 : 0.6;
    const ratio = clamp(next, this.max * MIN, this.max);
    if (Math.abs(ratio - this.ratio) < 0.01) return;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
  }
}
