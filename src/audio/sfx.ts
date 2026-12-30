import { FOLEY, WHOOSH_PEAK, type SoundName } from '../helpers/foley';
import { RATE, seeded, silence } from '../helpers/synth';
import type { Hearing } from '../helpers/spatial';

const VERSIONS = 5;
const HERE: Hearing = { pan: 0, near: 1 };

interface Voice {
  volume: number;
  /** Playback speed; lower is bigger and slower. */
  speed?: number;
  delay?: number;
  /** How much of it bounces back off the surroundings. */
  echo?: number;
  /** Stays under the hits instead of being pushed down by them. */
  hit?: boolean;
}

/** Fight sounds, built from layers when the game loads so there are no audio files. */
export class Sfx {
  private context: AudioContext | null = null;
  private tracks = new Map<SoundName, Float32Array<ArrayBuffer>[]>();
  private toBuild = Object.entries(FOLEY).flatMap(([name, build], i) =>
    Array.from({ length: VERSIONS }, (_, take) => () => {
      const takes = this.tracks.get(name as SoundName) ?? [];
      this.tracks.set(name as SoundName, [...takes, build(seeded(i * 100 + take + 1))]);
    }),
  );
  private sounds = new Map<SoundName, AudioBuffer[]>();
  private last = new Map<SoundName, number>();
  private hits!: GainNode;
  private rest!: GainNode;
  private echo!: GainNode;
  /** The whoosh each fighter has on the way, silenced if they are hit first. */
  private swings: (AudioBufferSourceNode | null)[] = [null, null];

  constructor() {
    // One at a time between frames, so loading never stalls.
    const next = () => {
      this.toBuild.shift()?.();
      if (this.toBuild.length > 0) setTimeout(next, 4);
    };
    setTimeout(next);
  }

  /** Browsers only allow audio after a user gesture. */
  unlock() {
    if (this.context) return void this.context.resume();
    const ctx = (this.context = new AudioContext());
    const buffer = (track: Float32Array<ArrayBuffer>, rate = RATE) => {
      const out = ctx.createBuffer(1, track.length, rate);
      out.copyToChannel(track, 0);
      return out;
    };
    // Someone quicker than the background work waits for what is left of it.
    for (const build of this.toBuild.splice(0)) build();
    for (const [name, takes] of this.tracks) this.sounds.set(name, takes.map((take) => buffer(take)));

    // Presses the loudest moments together, which reads as force, and stops pile-ups distorting.
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -14;
    master.ratio.value = 5;
    master.attack.value = 0.004;
    master.release.value = 0.12;
    const output = ctx.createGain();
    output.gain.value = 0.7;
    master.connect(output).connect(ctx.destination);
    this.hits = ctx.createGain();
    this.rest = ctx.createGain();
    this.echo = ctx.createGain();
    this.hits.connect(master);
    this.rest.connect(master);

    // A short dark tail, like open ground with rock around it.
    const random = seeded(7);
    const tail = silence(0.9, ctx.sampleRate);
    let smooth = 0;
    for (let i = 0; i < tail.length; i++) {
      const t = i / ctx.sampleRate;
      smooth += (random() * 2 - 1 - smooth) * (0.35 * Math.exp(-t * 4) + 0.04);
      tail[i] = t < 0.018 ? 0 : smooth * Math.exp(-t / 0.17);
    }
    const space = ctx.createConvolver();
    // The echo only accepts the speed the device itself plays at.
    space.buffer = buffer(tail, ctx.sampleRate);
    this.echo.connect(space).connect(master);
  }

  private play(name: SoundName, from: Hearing, voice: Voice) {
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return null;
    // Never the same version twice running.
    const take = ((this.last.get(name) ?? 0) + 1 + Math.floor(Math.random() * (VERSIONS - 1))) % VERSIONS;
    this.last.set(name, take);
    const source = ctx.createBufferSource();
    source.buffer = this.sounds.get(name)![take];
    source.playbackRate.value = (voice.speed ?? 1) * (0.95 + Math.random() * 0.1);
    const gain = ctx.createGain();
    gain.gain.value = voice.volume * from.near;
    const pan = ctx.createStereoPanner();
    pan.pan.value = from.pan;
    source.connect(gain).connect(pan).connect(voice.hit ? this.hits : this.rest);
    if (voice.echo) {
      const send = ctx.createGain();
      send.gain.value = voice.echo;
      pan.connect(send).connect(this.echo);
    }
    source.start(ctx.currentTime + Math.max(0, voice.delay ?? 0));
    return source;
  }

  /** Pulls everything but the hits down for a moment, so a big one stands alone. */
  private duck() {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { gain } = this.rest;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.25, now, 0.008);
    gain.setTargetAtTime(1, now + 0.16, 0.12);
  }

  hit(kind: 'punch' | 'body' | 'heavy', from = HERE) {
    if (kind !== 'heavy') return void this.play(kind, from, { volume: 0.75, echo: 0.12, hit: true });
    this.duck();
    this.play('heavy', from, { volume: 1.1, echo: 0.4, hit: true });
  }
  /** Layered under a heavy that ends a combo, breaks a stance or ends the fight. */
  boom(from = HERE) {
    this.duck();
    this.play('boom', from, { volume: 0.9, echo: 0.5, hit: true });
  }
  block(from = HERE) {
    this.play('block', from, { volume: 0.6, echo: 0.1, hit: true });
  }
  crack(from = HERE) {
    this.play('crack', from, { volume: 0.75, echo: 0.35, hit: true });
  }
  slam(power: number, from = HERE) {
    this.duck();
    this.play('slam', from, { volume: 0.55 + power * 0.5, speed: 1.15 - power * 0.2, echo: 0.4, hit: true });
  }
  /** `lands` is how many seconds away the blow is; the whoosh peaks just before it. */
  swing(who: number, heavy: boolean, lands: number, from = HERE) {
    const name = heavy ? 'sweep' : 'swish';
    this.swings[who] = this.play(name, from, { volume: heavy ? 0.5 : 0.28, delay: lands - WHOOSH_PEAK[name] - 0.02 });
  }
  cancelSwing(who: number) {
    this.swings[who]?.stop();
    this.swings[who] = null;
  }
  rush(from = HERE, volume = 0.4) {
    this.play('rush', from, { volume, echo: 0.1 });
  }
  vanish(from = HERE) {
    this.play('vanish', from, { volume: 0.7, echo: 0.3, hit: true });
  }
  tell(from = HERE) {
    this.play('breath', from, { volume: 0.45, hit: true });
  }
  step(power: number, from = HERE) {
    this.play('step', from, { volume: 0.1 + power * 0.22, speed: 1.1 - power * 0.2 });
  }
}
