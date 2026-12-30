import { LINK } from '../config/tuning';

/** Frames in which a chase can be linked, after `loops` links already made in this combo. */
export const linkWindow = (loops: number) => LINK.windows[Math.min(loops, LINK.windows.length - 1)];

/** Is a press `age` frames after the blow inside the window? */
export const linkOpen = (age: number, loops: number) => age >= LINK.opensAt && age < LINK.opensAt + linkWindow(loops);

/** Share of full damage left after `loops` links. */
export const linkDamage = (loops: number) => Math.max(LINK.minDamage, LINK.damage ** loops);
