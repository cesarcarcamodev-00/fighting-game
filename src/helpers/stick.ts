/** Turns a thumb's offset from where it landed into a direction of length 0..1. Screen down is negative y. */
export const stickVector = (dx: number, dy: number, radius: number, deadZone: number) => {
  const distance = Math.hypot(dx, dy);
  const strength = Math.min(1, distance / radius);
  if (strength < deadZone) return { x: 0, y: 0 };
  // Starts from zero at the edge of the dead zone, so there is no jump in speed.
  const scaled = (strength - deadZone) / (1 - deadZone);
  return { x: (dx / distance) * scaled, y: (-dy / distance) * scaled };
};
