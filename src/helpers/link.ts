import { LINK } from '../config/tuning';

/** Price of the next chase, after `loops` already made in this combo. */
export const linkCost = (loops: number) => LINK.costs[Math.min(loops, LINK.costs.length - 1)];

/** Share of full damage left after `loops` links. */
export const linkDamage = (loops: number) => Math.max(LINK.minDamage, LINK.damage ** loops);
