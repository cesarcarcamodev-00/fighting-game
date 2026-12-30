// Building blocks for sounds made from noise and falling thumps rather than steady notes:
// a pitch the ear can name is what makes a sound read as arcade.

export const RATE = 44100;
export type Track = Float32Array<ArrayBuffer>;
export type Random = () => number;

/** Repeatable random numbers, so every version of a sound is the same on each run. */
export const seeded = (seed: number): Random => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** `value` give or take a share of itself. */
export const vary = (random: Random, value: number, share: number) => value * (1 + (random() * 2 - 1) * share);

export const silence = (seconds: number, rate = RATE): Track => new Float32Array(Math.ceil(seconds * rate));

/** Past this many decay times a layer is inaudible, and computing it only slows loading. */
const GONE = 9;

/** A mass landing: a low wave whose pitch falls away within a few cycles. */
export const addThud = (out: Track, o: { at?: number; from: number; to: number; drop: number; decay: number; gain: number }) => {
  const start = Math.round((o.at ?? 0) * RATE);
  const end = Math.min(out.length, start + Math.ceil(o.decay * GONE * RATE));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = (i - start) / RATE;
    phase += (Math.PI * 2 * (o.to + (o.from - o.to) * Math.exp(-t / o.drop))) / RATE;
    // Rounding the wave off adds the overtones that let small speakers carry it.
    out[i] += Math.tanh(1.8 * Math.sin(phase)) * (1 - Math.exp(-t / 0.0012)) * Math.exp(-t / o.decay) * o.gain;
  }
};

interface Air {
  at?: number;
  /** Centre of the band in Hz, sliding from one to the other over `slide` seconds. */
  from: number;
  to?: number;
  slide?: number;
  /** Narrowness of the band. Above about 2 it starts to whistle. */
  q?: number;
  gain: number;
  /** Loudness over time in seconds. */
  shape: (t: number) => number;
}

/** Noise through a moving band: skin, cloth, grit and wind. */
export const addAir = (out: Track, random: Random, o: Air) => {
  const start = Math.round((o.at ?? 0) * RATE);
  const to = o.to ?? o.from;
  const k = 1 / (o.q ?? 0.8);
  let a = 0;
  let b = 0;
  let g = 0;
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / RATE;
    if ((i - start) % 16 === 0) g = Math.tan((Math.PI * o.from * (to / o.from) ** Math.min(1, t / (o.slide ?? 1))) / RATE);
    const loudness = o.shape(t);
    if (t > 0.03 && loudness < 1e-4) break;
    const input = random() * 2 - 1 - b;
    const scale = 1 / (1 + g * (g + k));
    const band = scale * a + g * scale * input;
    const low = b + g * band;
    a = 2 * band - a;
    b = 2 * low - b;
    out[i] += band * k * loudness * o.gain;
  }
};

export const burst = (attack: number, decay: number) => (t: number) => (1 - Math.exp(-t / attack)) * Math.exp(-t / decay);
/** Swells to full at `peak`, then falls over `fall`. */
export const swell = (peak: number, fall: number) => (t: number) => (t < peak ? (t / peak) ** 2.2 : Math.exp(-(((t - peak) / fall) ** 2)));

/** A slap is never one clean click: skin and cloth meet at several points within a few milliseconds. */
export const addSmack = (out: Track, random: Random, o: { at?: number; pitch: number; decay: number; gain: number; contacts: number }) => {
  for (let i = 0; i < o.contacts; i++) {
    addAir(out, random, {
      at: (o.at ?? 0) + (i === 0 ? 0 : random() * 0.011),
      from: vary(random, o.pitch, 0.35),
      q: 0.7,
      gain: o.gain * (i === 0 ? 1 : 0.35 + random() * 0.4),
      shape: burst(0.0003, vary(random, o.decay, 0.3)),
    });
  }
};

/** Dull knocks at unrelated pitches, dying at once: ribs, forearms, wood. */
export const addKnock = (out: Track, random: Random, o: { at?: number; pitches: number[]; decay: number; gain: number }) => {
  const start = Math.round((o.at ?? 0) * RATE);
  for (const pitch of o.pitches) {
    const step = (Math.PI * 2 * vary(random, pitch, 0.12)) / RATE;
    const decay = vary(random, o.decay * Math.sqrt(o.pitches[0] / pitch), 0.2) * RATE;
    const gain = (o.gain / o.pitches.length) * (0.6 + random() * 0.8);
    const end = Math.min(out.length, start + Math.ceil(decay * GONE));
    for (let i = start; i < end; i++) {
      const n = i - start;
      out[i] += Math.sin(n * step) * Math.exp(-n / decay) * Math.min(1, n / 20) * gain;
    }
  }
};

/** Loose sand and pebbles settling, thinning out over `seconds`. */
export const addGrit = (out: Track, random: Random, o: { at: number; seconds: number; grains: number; gain: number }) => {
  for (let i = 0; i < o.grains; i++) {
    const when = random() ** 1.8;
    const from = Math.round((o.at + when * o.seconds) * RATE);
    const grain = out.subarray(from, Math.min(out.length, from + 900));
    addAir(grain as Track, random, { from: 900 + random() * 3200, q: 1.4, gain: o.gain * (1 - when * 0.8) * random(), shape: burst(0.0004, 0.002 + random() * 0.004) });
  }
};

/** Glues the layers together by overloading them slightly, then sets the peak and fades the tail. */
export const finish = (out: Track, drive: number): Track => {
  const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 1e-6);
  const top = Math.tanh(drive);
  const fade = Math.min(out.length, Math.round(0.02 * RATE));
  for (let i = 0; i < out.length; i++) {
    out[i] = (Math.tanh((out[i] / peak) * drive) / top) * 0.95 * Math.min(1, (out.length - 1 - i) / fade);
  }
  return out;
};
