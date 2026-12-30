import { addAir, addGrit, addKnock, addSmack, addThud, burst, finish, silence, swell, vary, type Random, type Track } from './synth';

// Each sound is layered the way film punches are: a slap for contact, a thud for weight,
// a knock for what is inside, and cloth for the movement around it.

const cloth = (out: Track, random: Random, at: number, gain: number) =>
  addAir(out, random, { at, from: vary(random, 2600, 0.25), to: 1100, slide: 0.1, q: 0.6, gain, shape: burst(0.012, 0.035) });

const make = (seconds: number, drive: number, layers: (out: Track, random: Random) => void) => (random: Random) => {
  const out = silence(seconds);
  layers(out, random);
  return finish(out, drive);
};

export const FOLEY = {
  /** Fist to the head or guard line: mostly slap, gone at once. */
  punch: make(0.26, 2.2, (out, r) => {
    addSmack(out, r, { pitch: vary(r, 2100, 0.2), decay: 0.011, gain: 2.4, contacts: 4 });
    addAir(out, r, { from: vary(r, 750, 0.2), q: 0.8, gain: 2, shape: burst(0.0008, 0.024) });
    addThud(out, { from: vary(r, 230, 0.15), to: vary(r, 78, 0.1), drop: 0.016, decay: 0.045, gain: 0.42 });
    cloth(out, r, 0.02, 0.22);
  }),
  /** Into the ribs or stomach: less slap, more meat. */
  body: make(0.32, 2.4, (out, r) => {
    addSmack(out, r, { pitch: vary(r, 1150, 0.2), decay: 0.013, gain: 1.8, contacts: 3 });
    addAir(out, r, { from: vary(r, 420, 0.2), q: 0.8, gain: 2.6, shape: burst(0.001, 0.034) });
    addKnock(out, r, { pitches: [165, 243, 391], decay: 0.03, gain: 0.5 });
    addThud(out, { from: vary(r, 190, 0.15), to: vary(r, 62, 0.1), drop: 0.02, decay: 0.07, gain: 0.6 });
    cloth(out, r, 0.02, 0.28);
  }),
  heavy: make(0.6, 3.2, (out, r) => {
    addSmack(out, r, { pitch: vary(r, 1800, 0.2), decay: 0.017, gain: 2.9, contacts: 6 });
    addAir(out, r, { from: vary(r, 560, 0.2), to: 240, slide: 0.08, q: 0.7, gain: 3.2, shape: burst(0.0008, 0.05) });
    addKnock(out, r, { at: 0.003, pitches: [148, 221, 367, 610], decay: 0.035, gain: 0.7 });
    addThud(out, { from: vary(r, 210, 0.12), to: vary(r, 46, 0.08), drop: 0.03, decay: 0.13, gain: 0.8 });
    cloth(out, r, 0.03, 0.4);
  }),
  /** Forearms taking it: a closed, dry thump. */
  block: make(0.2, 2, (out, r) => {
    addSmack(out, r, { pitch: vary(r, 900, 0.2), decay: 0.009, gain: 1.5, contacts: 2 });
    addKnock(out, r, { pitches: [212, 334, 521], decay: 0.022, gain: 0.8 });
    addThud(out, { from: 170, to: vary(r, 95, 0.1), drop: 0.012, decay: 0.03, gain: 0.35 });
    cloth(out, r, 0.012, 0.2);
  }),
  /** Something giving way: splintering snaps, spread over a few hundredths of a second. */
  crack: make(0.3, 2.8, (out, r) => {
    for (const at of [0, 0.009 + r() * 0.008, 0.026 + r() * 0.014]) {
      addSmack(out, r, { at, pitch: vary(r, 3000, 0.3), decay: 0.004, gain: 1.4 - at * 18, contacts: 3 });
      addKnock(out, r, { at, pitches: [540, 910, 1430], decay: 0.008, gain: 0.8 - at * 10 });
    }
    addThud(out, { from: 240, to: 85, drop: 0.014, decay: 0.04, gain: 0.4 });
  }),
  /** Deep pressure under the biggest moments. */
  boom: make(1.3, 2.4, (out, r) => {
    addThud(out, { from: vary(r, 125, 0.1), to: vary(r, 33, 0.06), drop: 0.06, decay: 0.34, gain: 1.4 });
    addAir(out, r, { from: 420, to: 75, slide: 0.4, q: 0.6, gain: 2, shape: burst(0.002, 0.16) });
  }),
  /** Body or feet hitting the ground hard, and the ground answering. */
  slam: make(1.2, 2.8, (out, r) => {
    addSmack(out, r, { pitch: vary(r, 800, 0.2), decay: 0.02, gain: 2, contacts: 5 });
    addThud(out, { from: vary(r, 150, 0.12), to: vary(r, 40, 0.08), drop: 0.035, decay: 0.19, gain: 0.95 });
    addAir(out, r, { from: 520, to: 160, slide: 0.3, q: 0.6, gain: 2.6, shape: burst(0.002, 0.11) });
    addGrit(out, r, { at: 0.04, seconds: 0.95, grains: 75, gain: 0.8 });
  }),
  swish: make(0.26, 1.3, (out, r) => {
    const peak = 0.075;
    addAir(out, r, { from: 480, to: vary(r, 1500, 0.2), slide: peak, q: 1.2, gain: 1, shape: swell(peak, 0.045) });
    addAir(out, r, { from: 2600, q: 0.8, gain: 0.3, shape: swell(peak, 0.03) });
  }),
  /** The same arc with an arm or a leg's full weight behind it. */
  sweep: make(0.5, 1.5, (out, r) => {
    const peak = 0.17;
    addAir(out, r, { from: 170, to: vary(r, 620, 0.15), slide: peak, q: 1.1, gain: 1.4, shape: swell(peak, 0.085) });
    addAir(out, r, { from: 600, to: vary(r, 1700, 0.15), slide: peak, q: 1, gain: 0.55, shape: swell(peak, 0.05) });
    cloth(out, r, 0.16, 0.25);
  }),
  /** Pushing off and cutting through the air. */
  rush: make(0.55, 1.6, (out, r) => {
    addThud(out, { from: 120, to: 55, drop: 0.02, decay: 0.04, gain: 0.16 });
    addAir(out, r, { from: vary(r, 1300, 0.15), to: 330, slide: 0.35, q: 0.9, gain: 1.3, shape: burst(0.022, 0.12) });
    cloth(out, r, 0.03, 0.35);
  }),
  /** Air rushing in, then the gap closing: gone from one place, there in another. */
  vanish: make(0.5, 1.8, (out, r) => {
    addAir(out, r, { from: 380, to: vary(r, 2400, 0.1), slide: 0.12, q: 1, gain: 1.2, shape: swell(0.12, 0.022) });
    addThud(out, { at: 0.13, from: 140, to: 44, drop: 0.025, decay: 0.09, gain: 1 });
    addAir(out, r, { at: 0.13, from: 900, to: 260, slide: 0.2, q: 0.8, gain: 0.8, shape: burst(0.004, 0.08) });
  }),
  /** A sharp breath in through the nose: warning, not alarm. Loud from the first instant so it can be timed. */
  breath: make(0.3, 1.4, (out, r) => {
    addAir(out, r, { from: 1300, to: 2900, slide: 0.2, q: 1.5, gain: 1, shape: (t) => (1 - Math.exp(-t / 0.008)) * Math.exp(-((t / 0.17) ** 4)) });
    addThud(out, { from: 110, to: 62, drop: 0.02, decay: 0.04, gain: 0.1 });
  }),
  step: make(0.16, 1.6, (out, r) => {
    addThud(out, { from: vary(r, 135, 0.2), to: 68, drop: 0.01, decay: 0.02, gain: 0.4 });
    addAir(out, r, { from: vary(r, 700, 0.3), q: 0.7, gain: 0.8, shape: burst(0.002, 0.017) });
    addGrit(out, r, { at: 0.008, seconds: 0.09, grains: 14, gain: 0.7 });
  }),
} satisfies Record<string, (random: Random) => Track>;

export type SoundName = keyof typeof FOLEY;

/** Where a whoosh is loudest, in seconds, so it can be lined up with the blow. */
export const WHOOSH_PEAK = { swish: 0.075, sweep: 0.17 };
