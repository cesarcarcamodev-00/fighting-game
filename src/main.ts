import { Vector3, WebGLRenderer } from 'three';
import { Sfx } from './audio/sfx';
import { BODY_BLOWS, DT, HEAVIES, LINK, MATCH, MOVE, MOVES } from './config/tuning';
import { Input } from './core/input';
import { TouchControls } from './core/touch';
import { linkOpen } from './helpers/link';
import { easeInOut } from './helpers/math';
import { centerOf, hearFrom } from './helpers/spatial';
import { buildStage } from './helpers/stage';
import { ChaseCamera } from './render/camera';
import { Effects } from './render/effects';
import { FighterView, PHASE_RED } from './render/fighterView';
import { AdaptiveResolution } from './render/resolution';
import { Ai, type AiMode } from './sim/ai';
import type { SimEvent } from './sim/types';
import { Match, type Cue } from './sim/match';
import { Hud } from './ui/hud';
import { PauseMenu } from './ui/menu';

const renderer = new WebGLRenderer({ antialias: true });
const resolution = new AdaptiveResolution(renderer);
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const { scene, sun } = buildStage();
const sunOffset = sun.position.clone();
const chase = new ChaseCamera();
const effects = new Effects(scene);
const match = new Match();
const { world } = match;
const ai = new Ai();
const input = new Input(renderer.domElement);
const hud = new Hud();
const sfx = new Sfx();
const views = [
  new FighterView(scene, { main: 0x1f8a8a, dark: 0x20262e, skin: 0xd9a47c }, 0x66e8ff),
  new FighterView(scene, { main: 0xa8323e, dark: 0x2a2020, skin: 0xc08a63 }, 0xffa53d),
];

const MODES: Record<string, AiMode> = { Digit1: 'passive', Digit2: 'spar', Digit3: 'fight' };
const LABELS: Record<AiMode, string> = { passive: 'training dummy', spar: 'sparring', fight: 'full fight' };
const showMode = () => {
  hud.status(`Opponent: ${LABELS[ai.mode]}  ·  ${input.locked ? 'locked on' : 'free camera'}`);
  menu.reflect(ai.mode, input.locked);
};
const setMode = (mode: AiMode) => {
  ai.mode = mode;
  showMode();
};
const toggleLock = () => {
  input.locked = !input.locked;
  showMode();
};
const rematch = () => {
  match.restart();
  slowmo = 0;
};
const menu = new PauseMenu({
  rematch,
  setMode,
  toggleLock,
  onChange(open) {
    input.enable(!open);
    touch.reset();
    if (open) document.exitPointerLock?.();
    else if (!touch.active) input.capture();
  },
});
const touch = new TouchControls(
  input,
  (active) => {
    hud.quiet = active;
    // There is no camera control on touch, so it always follows the opponent.
    if (active) input.locked = true;
    showMode();
  },
  {
    pause: () => menu.show(),
    rematch,
    mustDash() {
      const [me, foe] = world.fighters;
      const caught = me.state === 'hit' || me.state === 'launched';
      const chasing = me.chaseReady || me.linkWait || me.linkAge >= 0;
      return caught || chasing || (foe.exposed && me.pos.distanceTo(foe.pos) < MOVE.dodgeRange);
    },
  },
);
touch.detect();

const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  chase.frame(innerWidth, innerHeight);
};
addEventListener('resize', resize);
addEventListener('mousedown', () => sfx.unlock());
// Phones only count a touch as permission for sound once it lifts.
addEventListener('pointerup', () => sfx.unlock());
addEventListener('keydown', () => sfx.unlock());
resize();
showMode();

/** Seconds of slow motion left, after counters and knockouts. */
let slowmo = 0;

const present = (event: SimEvent) => {
  const { pos, dir, power, who } = event;
  const from = hearFrom(chase.camera, pos);
  switch (event.type) {
    case 'hit':
      touch.buzz(12 + power * 28);
      effects.flash(pos, 0xffffff, 0.1 + power * 0.2);
      effects.sparks(pos, dir, event.counter ? 0xff4d6d : 0xffd27a, 8 + Math.round(power * 18), 10 + power * 22);
      views[who].animator.impulse(dir, world.fighters[who].yaw, 0.35 + power);
      chase.shake(0.2 + power * 0.55);
      chase.zoom(power);
      sfx.cancelSwing(who);
      sfx.hit(HEAVIES.includes(world.fighters[1 - who].move) ? 'heavy' : BODY_BLOWS.includes(world.fighters[1 - who].move) ? 'body' : 'punch', from);
      if (event.finisher) {
        effects.shockwave(pos, dir, 0xffffff, 5);
        effects.dust(world.fighters[who].pos, 14);
        sfx.boom(from);
        slowmo = 0.3;
        hud.callout('FINISH', '#ffd23f');
      } else if (event.pierced) {
        // The guard rings out as it gives way, so the reason for the hit is clear.
        effects.sparks(pos, dir.clone().negate(), 0x9fc4ff, 14, 14);
        sfx.crack(from);
        hud.callout('GUARD PIERCED', '#9fc4ff');
      } else if (event.flanked) hud.callout('FLANKED', '#7fe9ff');
      else if (event.counter) hud.callout('COUNTER', '#ff4d6d');
      if (event.rush) {
        const { energy } = views[1 - who];
        effects.flash(pos, energy, 0.55);
        effects.shockwave(pos, dir, energy, 3 + power * 3);
        effects.sparks(pos, dir, energy, 14, 26);
        chase.shake(0.2);
        chase.zoom(1);
        slowmo = Math.max(slowmo, 0.12 + power * 0.1);
      }
      break;
    case 'block':
      touch.buzz(10);
      effects.sparks(pos, dir.clone().negate(), 0x9fc4ff, 8, 9);
      views[who].animator.impulse(dir, world.fighters[who].yaw, 0.2 + power * 0.3);
      chase.shake(0.15);
      sfx.block(from);
      break;
    case 'parry':
      touch.buzz(35);
      effects.flash(pos, PHASE_RED, 0.5);
      effects.shockwave(pos, dir, PHASE_RED, 3);
      effects.sparks(pos, dir, 0xffd9c2, 16, 16);
      chase.shake(0.3);
      sfx.vanish(from);
      sfx.crack(from);
      slowmo = 0.45;
      hud.tint();
      hud.callout('SLIP', '#ff4d62');
      break;
    case 'break':
      effects.flash(pos, 0xffd23f, 0.7);
      effects.shockwave(pos, dir, 0xffd23f, 5);
      effects.sparks(pos, dir, 0xffd23f, 30, 20);
      chase.shake(0.7);
      chase.zoom(1);
      sfx.crack(from);
      sfx.boom(from);
      slowmo = 0.4;
      hud.announce('STANCE BREAK', '#ffd23f', 1);
      break;
    case 'clash':
      touch.buzz(45);
      effects.flash(pos, 0xffffff, 0.7);
      effects.shockwave(pos, dir, 0xffffff, 3.5);
      effects.sparks(pos, dir, 0xbff6ff, 20, 18);
      chase.shake(0.45);
      chase.zoom(1);
      sfx.hit('heavy', from);
      sfx.crack(from);
      if (event.rush) {
        // Two rushes met head on: rings in every direction and the ground gives way below.
        for (const facing of [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) effects.shockwave(pos, facing, 0xbff6ff, 9);
        effects.dust(pos.clone().setY(0.1), 24);
        chase.shake(0.5);
        sfx.boom(from);
        slowmo = 0.5;
      }
      hud.callout('CLASH', '#bff6ff');
      break;
    case 'slam':
      effects.dust(pos, 16);
      if (!event.crater) effects.shockwave(pos.clone().setY(0.1), new Vector3(0, 1, 0), 0xffffff, 4 * power);
      else {
        // Cracks only: the ring here is the one that times the next chase.
        effects.crater(pos);
        chase.shake(0.5);
        chase.zoom(1);
        slowmo = 0.35;
      }
      chase.shake(power * 0.6);
      sfx.slam(power, from);
      break;
    case 'vanish':
      effects.flash(pos, views[who].energy, 0.6);
      effects.shockwave(pos, dir, views[who].energy, 2);
      sfx.vanish(from);
      slowmo = 0.4;
      hud.callout(event.escape ? 'ESCAPE' : 'VANISH', '#c9a7ff');
      break;
    case 'land':
      effects.dust(pos, Math.round(4 + power * 14));
      views[who].animator.land(world.fighters[who], power);
      if (power >= 0.75) {
        effects.shockwave(pos.clone().setY(0.1), new Vector3(0, 1, 0), 0xffffff, 6);
        chase.shake(0.6);
        sfx.slam(power, from);
      } else sfx.step(0.5 + power, from);
      break;
    case 'jump':
      effects.dust(pos, 5 + Math.round(power * 8));
      views[who].animator.jump(power > 0.5);
      sfx.step(0.6 + power * 0.4, from);
      sfx.rush(from, 0.1 + power * 0.15);
      break;
    case 'takeoff':
      effects.shockwave(pos.clone().setY(pos.y - 0.8), new Vector3(0, 1, 0), views[who].energy, 2.4);
      views[who].animator.takeoff();
      sfx.rush(from);
      break;
    case 'dash':
      effects.shockwave(pos, dir, views[who].energy, 1.6);
      if (world.fighters[who].grounded) effects.dust(world.fighters[who].pos, 6);
      sfx.rush(from);
      break;
    case 'rush':
      effects.shockwave(pos, dir, views[who].energy, 2 + power * 2);
      effects.flash(pos, views[who].energy, 0.3);
      if (world.fighters[who].grounded) effects.dust(world.fighters[who].pos, 8);
      sfx.rush(from, 0.35 + power * 0.2);
      break;
    case 'chase':
      effects.flash(pos, views[who].energy, 0.5);
      effects.shockwave(pos, dir, views[who].energy, 3);
      effects.dust(world.fighters[who].pos, 10);
      chase.shake(0.2);
      sfx.rush(from, 0.55);
      hud.callout(event.loops ? `LINK ×${event.loops}` : 'CHASE', event.loops ? '#ffd23f' : '#7fe9ff');
      break;
    case 'catch':
      // A breath to choose between the quick hits and the spike.
      effects.shockwave(pos, dir, views[who].energy, 1.8);
      slowmo = Math.max(slowmo, 0.25);
      break;
    case 'telegraph':
      sfx.tell(from);
      break;
    case 'swing': {
      const { move, frame } = world.fighters[who];
      sfx.swing(who, HEAVIES.includes(move), (MOVES[move].startup - frame) * DT, from);
      break;
    }
    case 'ko':
      touch.buzz(120);
      sfx.boom(from);
      // The blow that decides the match gets the longest look.
      slowmo = match.wins.some((w) => w >= MATCH.winsNeeded) ? 2.6 : 1.6;
      chase.shake(1);
      chase.zoom(1);
      hud.announce('K.O.', '#ffd23f', 2);
      break;
  }
};

const NAMES = ['KAI', 'RUKA'];
const announce = ({ type, who }: Cue) => {
  if (type === 'round') {
    for (const view of views) view.animator.atEase();
    const { from, distance } = faceOff();
    chase.cut(FACE_OFF, from, distance, 0.5);
    hud.announce(match.lastRound ? 'FINAL ROUND' : `ROUND ${match.round}`, '#fff', match.introFrames / 60 - 0.2);
  } else if (type === 'fight') {
    for (const view of views) view.animator.ready();
    hud.announce('FIGHT', '#ffd23f');
  } else if (type === 'roundWon') hud.announce(who < 0 ? 'DOUBLE K.O.' : `${NAMES[who]} TAKES THE ROUND`, '#ffd23f', 1.6);
  else hud.announce(`${NAMES[who]} WINS` + (touch.active ? '' : '  ·  Enter for rematch'), '#ffd23f', 1e9);
};

/** Midway between the starting positions. */
const FACE_OFF = new Vector3(0, 1.1, 0);
/** Side-on, or on an upright screen from further back and more behind, where both fighters fit. */
const faceOff = () => (chase.upright ? { from: 0.75, distance: 15 } : { from: 1.7, distance: 8.5 });
/** Points the camera: circling before a round and after a knockout, behind the player in between. */
const film = (dt: number) => {
  if (match.phase === 'intro') {
    // Swings from the side round to behind the player.
    const t = Math.min(1, match.frame / match.introFrames);
    const { from, distance } = faceOff();
    chase.shot(FACE_OFF, from + (0.4 - from) * easeInOut(t), distance, 0.5, dt);
  } else if (match.phase !== 'fight' && match.winner >= 0 && slowmo <= 0) {
    const winner = world.fighters[match.winner];
    // From the front and slightly below, drifting round them.
    const drift = match.phase === 'won' ? 0.35 + Math.min(1.2, match.frame * 0.0012) : 0.35;
    chase.shot(centerOf(views[match.winner].position).setY(views[match.winner].position.y + 1.85), winner.yaw + Math.PI + drift, 4.4, -0.75, dt);
  } else chase.update(views[0].position, views[1].position, input.locked, world.fighters[0], dt);
};

const tick = () => {
  const [me, foe] = world.fighters;
  const player = input.intent(chase.yaw, chase.slope(me.pos, foe.pos, input.locked));
  match.step([player, ai.think(foe, me)]);
  input.flush();
  for (const event of world.events) present(event);
  world.events.length = 0;
  for (const cue of match.cues.splice(0)) announce(cue);
};

const commands = () => {
  if (input.take('Tab')) toggleLock();
  for (const [code, mode] of Object.entries(MODES)) {
    if (input.take(code)) setMode(mode);
  }
  if (input.take('Enter')) rematch();
};

let previous = performance.now();
let accumulator = 0;

renderer.setAnimationLoop((now: number) => {
  resolution.update((now - previous) / 1000);
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (menu.open) {
    renderer.render(scene, chase.camera);
    return;
  }
  slowmo = Math.max(0, slowmo - dt);
  const scale = slowmo > 0 ? 0.35 : 1;

  commands();
  chase.turn(input.mouseX, input.mouseY, input.locked);
  input.mouseX = input.mouseY = 0;

  accumulator += dt * scale;
  while (accumulator >= DT) {
    tick();
    accumulator -= DT;
  }

  const alpha = accumulator / DT;
  const frozen = world.hitstop > 0;
  world.fighters.forEach((f, i) => {
    views[i].animator.victorious = i === match.winner && slowmo <= 0;
    const struck = f.state === 'hit' || f.state === 'launched' || f.state === 'blockstun' || f.state === 'stagger' || f.state === 'ko';
    // Animation holds still during hitstop so the contact pose registers.
    views[i].update(f, frozen ? 1 : alpha, frozen ? 0.0001 : dt * scale, frozen && struck, effects);
    if (views[i].stepped) sfx.step(Math.min(1, f.vel.length() / 16), hearFrom(chase.camera, f.pos));
  });
  // Closes on the opponent while a chase can be linked, and turns gold when it is time.
  const [me] = world.fighters;
  if (me.linkAge >= 0) {
    const open = linkOpen(me.linkAge, me.loops);
    const left = Math.max(0, LINK.opensAt - me.linkAge - (frozen ? 0 : alpha));
    const center = centerOf(views[1].position);
    effects.timing(center, chase.camera.position.clone().sub(center), open ? 0xffc21a : 0xffffff, 0.75 + left * 0.09);
  }
  effects.update(dt * (frozen ? 0.3 : scale));
  film(dt);
  // The shadow covers the area around the player only, which keeps it sharp and cheap.
  sun.target.position.copy(views[0].position).setY(0);
  sun.position.copy(sun.target.position).add(sunOffset);
  hud.update(match, dt);
  touch.prompt(hud.prompt);
  touch.offerRematch(match.phase === 'won');
  renderer.render(scene, chase.camera);
});

if (import.meta.env.DEV) Object.assign(window, { game: { match, world, ai, input, chase, views, renderer, scene, sfx } });
