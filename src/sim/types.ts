import type { Vector3 } from 'three';

/** What a controller (keyboard or AI) asks a fighter to do on one frame. */
export interface Intent {
  /** World-space direction on the ground plane, length 0..1. */
  moveX: number;
  moveZ: number;
  /** Climb that goes with the horizontal input (rise over run). Only used off the ground. */
  moveY: number;
  lockOn: boolean;
  rise: boolean;
  descend: boolean;
  jumpPressed: boolean;
  /** A jump that goes straight up when no direction is held, whatever the run-up. */
  hop: boolean;
  /** Leave flight and fall. */
  dropPressed: boolean;
  divePressed: boolean;
  dashPressed: boolean;
  dashHeld: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  /** Still held: delays a heavy. */
  heavyHeld: boolean;
  guardPressed: boolean;
  guardHeld: boolean;
  grabPressed: boolean;
}

export type FighterState =
  | 'idle'
  | 'dash'
  | 'chase'
  | 'wallrun'
  | 'boost'
  | 'dive'
  | 'attack'
  | 'guard'
  | 'blockstun'
  | 'sidestep'
  | 'stagger'
  | 'vanish'
  | 'hit'
  | 'launched'
  | 'down'
  | 'getup'
  | 'grab'
  | 'grabbed'
  | 'ko';

export type EventType =
  | 'swing'
  | 'telegraph'
  | 'hit'
  | 'block'
  | 'parry'
  | 'vanish'
  | 'break'
  | 'clash'
  | 'jump'
  | 'takeoff'
  | 'land'
  | 'slam'
  | 'chase'
  | 'catch'
  | 'dash'
  | 'rush'
  | 'grab'
  | 'crash'
  | 'collapse'
  | 'ko';

export interface SimEvent {
  type: EventType;
  pos: Vector3;
  /** Direction the force travels. */
  dir: Vector3;
  /** 0..1, scales effects. */
  power: number;
  /** Fighter on the receiving end, or the one acting for self events. */
  who: number;
  counter?: boolean;
  finisher?: boolean;
  /** A slam hard enough to crack the ground. */
  crater?: boolean;
  /** Went straight through a guard. */
  pierced?: boolean;
  /** Landed out of a rush. */
  rush?: boolean;
  /** Came round the side of a guard. */
  flanked?: boolean;
  /** A vanish out of the middle of a combo. */
  escape?: boolean;
  /** The blow that ends a grab. */
  thrown?: boolean;
  /** A block that left the attacker open. */
  open?: boolean;
  /** How many chases have been linked so far. */
  loops?: number;
  /** A vanish that answered a chase. */
  turned?: boolean;
  /** Which building came down. */
  building?: number;
  /** Share of its effect an ending had, having been used before. */
  stale?: number;
}
