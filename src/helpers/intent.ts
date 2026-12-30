import type { Intent } from '../sim/types';

export const emptyIntent = (): Intent => ({
  moveX: 0,
  moveZ: 0,
  moveY: 0,
  lockOn: true,
  rise: false,
  descend: false,
  jumpPressed: false,
  hop: false,
  dropPressed: false,
  divePressed: false,
  dashPressed: false,
  dashHeld: false,
  lightPressed: false,
  heavyPressed: false,
  heavyHeld: false,
  guardPressed: false,
  guardHeld: false,
  grabPressed: false,
});
