import { Vector3, WebGLRenderer } from 'three';
import { Sfx } from './audio/sfx';
import { BODY_BLOWS, CITY, DT, GAME_SPEED, HEAVIES, LAKE, MATCH, MOVES } from './config/tuning';
import { Input } from './core/input';
import { TouchControls } from './core/touch';
import { easeInOut } from './helpers/math';
import { centerOf, forwardOf, hearFrom } from './helpers/spatial';
import { buildStage } from './helpers/stage';
import { ChaseCamera } from './render/camera';
import { Effects } from './render/effects';
import { FighterView, PHASE_RED } from './render/fighterView';
import { AdaptiveResolution } from './render/resolution';
import { Ai, type AiMode } from './sim/ai';
import type { SimEvent } from './sim/types';
import { Match, type Cue } from './sim/match';
import { floorAt } from './helpers/arena';
import { buildCity } from './render/city';
import { GRABS } from './helpers/grab';
import { ADVANCED, BASICS, CHASE_LESSON, type Words } from './tutorial/lessons';
import { Tutorial } from './tutorial/tutorial';
import { isMine, linkTo, myKey, myRoom, roomInUrl, showInUrl } from './net/link';
import { Room } from './net/room';
import { GuestSession, HostSession, type Message, type Session } from './net/session';
import { rulesVersion } from './net/snapshot';
import { connect } from './net/wire';
import { Lobby } from './ui/lobby';
import { Coach } from './ui/coach';
import { Hud } from './ui/hud';
import { PauseMenu, type Part } from './ui/menu';

const renderer = new WebGLRenderer({ antialias: true });
const resolution = new AdaptiveResolution(renderer);
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const { scene, sun, clearView } = buildStage();
const city = buildCity(scene);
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
  new FighterView(scene, { main: 0xa8323e, dark: 0x2a2020, skin: 0xc08a63, crimson: true }, 0xffa53d),
];

const MODES: Record<string, AiMode> = { Digit1: 'passive', Digit2: 'spar', Digit3: 'fight' };
const NAMES = ['KAI', 'RUKA'];
const LABELS: Record<AiMode, string> = { passive: 'training dummy', spar: 'sparring', fight: 'full fight' };
const showMode = () => {
  hud.status(`Opponent: ${LABELS[ai.mode]}  ·  ${input.locked ? 'locked on' : 'free camera'}`);
  menu.reflect(ai.mode, input.locked);
};
/** Seconds of slow motion left, after counters and knockouts. */
let slowmo = 0;
/** The online match being played, if any, and the room it is in. */
let session: Session | null = null;
let room: Room | null = null;
/** Which fighter the player at this screen is. */
let seat: 0 | 1 = 0;
const setMode = (mode: AiMode) => {
  if (session) return;
  // Choosing an opponent ends the tutorial.
  if (tutorial.active) rematch();
  ai.mode = mode;
  showMode();
};
const toggleLock = () => {
  input.locked = !input.locked;
  showMode();
};
const TOUCH_WORDS: Words = { move: 'Push the left stick', jump: 'Jump', dash: 'Dash', light: 'Light', heavy: 'Heavy', guard: 'Guard', rush: 'Press Dash and slide onto Light or Heavy' };
const KEY_WORDS: Words = { move: 'Hold W, A, S or D', jump: 'Space', dash: 'Shift', light: 'Left click', heavy: 'Right click', guard: 'F', rush: 'Shift, then a click while dashing' };
const tutorial = new Tutorial(world, () => (touch.active ? TOUCH_WORDS : KEY_WORDS));
const learn = (part: Part) => {
  match.practice();
  if (part === 'advanced') tutorial.begin(ADVANCED);
  else tutorial.begin(BASICS, part === 'chase' ? CHASE_LESSON : 0);
  for (const view of views) view.animator.ready();
  slowmo = 0;
};
const rematch = () => {
  if (session) return session.rematch();
  tutorial.stop();
  match.restart();
  slowmo = 0;
};
/** Starts or ends playing as one side of an online match. */
const play = (next: Session | null) => {
  session = next;
  seat = next?.seat ?? 0;
  tutorial.stop();
  slowmo = 0;
  menu.online = next !== null;
  document.body.classList.toggle('online', next !== null);
  hud.names(NAMES, seat);
  // The guest is told how the match stands; everyone else starts it.
  if (seat === 0) match.restart();
};
const enterRoom = (code: string) => {
  room?.close();
  if (session) play(null);
  const mine = isMine(code);
  const card = { version: rulesVersion(world.fighters[0]), key: myKey(), made: mine };
  room = new Room(code, card, connect, {
    status: (status) => lobby.reflect(status),
    paired(host, returning) {
      const now = performance.now();
      const send = (message: Message) => room?.send(message);
      // Someone who reloaded finds the match as they left it.
      if (returning && session instanceof HostSession && host) return session.resume(now);
      play(host ? new HostSession(match, send, now) : new GuestSession(match, send, now));
      lobby.hide();
      menu.hide();
      touch.buzz(80);
    },
    message: (message) => session?.receive(message, performance.now()),
  });
  void room.open();
  showInUrl(code);
  lobby.show(linkTo(code), mine);
  lobby.reflect(room.status);
};
const leaveRoom = () => {
  room?.close();
  room = null;
  showInUrl(null);
  if (session) play(null);
};
const settled = () => {
  const open = menu.open || lobby.open;
  input.enable(!open);
  touch.reset();
  if (open) document.exitPointerLock?.();
  else if (!touch.active) input.capture();
};
const lobby = new Lobby({ onChange: settled, leave: leaveRoom, renew: () => enterRoom(myRoom(true)) });
// Phones freeze a page that is out of sight, and its connections with it.
let hiddenAt = 0;
const refresh = () => {
  if (document.hidden) hiddenAt = performance.now();
  else if (room && !room.alive && performance.now() - hiddenAt > 5000) void room.open();
};
document.addEventListener('visibilitychange', refresh);
addEventListener('online', () => room && !room.alive && void room.open());
setInterval(() => room?.tick(), 500);

const menu = new PauseMenu({
  rematch,
  setMode,
  toggleLock,
  learn,
  invite: () => enterRoom(room?.code ?? myRoom()),
  covered: () => lobby.open || coach.asking,
  leaveMatch: leaveRoom,
  onChange: settled,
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
  },
);
touch.detect();
const coach = new Coach({
  go: () => (tutorial.finished ? rematch() : tutorial.start()),
  skip: () => (tutorial.finished ? learn('advanced') : tutorial.next()),
  answer(yes) {
    if (yes) learn('basics');
    if (!touch.active) input.capture();
  },
});
const invited = roomInUrl();
// Someone following an invitation came to play, not to be asked about lessons.
if (invited) enterRoom(invited);
else coach.welcome();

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


const present = (event: SimEvent) => {
  const { pos, dir, power, who } = event;
  const from = hearFrom(chase.camera, pos);
  switch (event.type) {
    case 'grab':
      touch.buzz(40);
      effects.flash(pos, views[who].energy, 0.6);
      effects.shockwave(pos, dir, views[who].energy, 3);
      sfx.crack(from);
      slowmo = 0.45;
      hud.callout(GRABS[world.fighters[who].grabKind] + ((event.stale ?? 1) < 1 ? ` · STALE ${Math.round(event.stale! * 100)}%` : ''), '#ffd23f');
      break;
    case 'hit':
      if (event.thrown) {
        for (const facing of [new Vector3(0, 1, 0), dir]) effects.shockwave(pos, facing, 0xffd23f, 9);
        effects.sparks(pos, dir, 0xffffff, 40, 30);
        sfx.boom(from);
        slowmo = 0.7;
      }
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
      } else if (world.fighters[1 - who].move === 'launcher') hud.callout('LAUNCH', '#ffd23f');
      else if (world.fighters[1 - who].move === 'sweep') hud.callout('SWEEP', '#ffd23f');
      else if (event.flanked) hud.callout('FLANKED', '#7fe9ff');
      else if (event.counter) hud.callout('COUNTER', '#ff4d6d');
      // Said last, so it is the word that stays.
      if ((event.stale ?? 1) < 1) hud.callout(`STALE ${Math.round(event.stale! * 100)}%`, '#c9ccd4');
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
      if (event.open) hud.callout('OPEN!', '#7fe9ff');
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
    case 'crash':
      touch.buzz(35);
      effects.dust(pos, 18);
      effects.shockwave(pos, dir, 0xffffff, 3 + power * 3);
      chase.shake(0.3 + power * 0.4);
      sfx.slam(power, from);
      break;
    case 'collapse': {
      const { width, depth, height } = CITY[event.building!];
      for (let y = 0; y < height; y += 3) {
        for (const x of [-0.5, 0.5]) effects.dust(pos.clone().add(new Vector3(x * width, y, x * depth * (y % 2 ? 1 : -1))), 14);
      }
      chase.shake(0.8);
      sfx.boom(from);
      slowmo = 0.4;
      hud.callout('DEMOLISHED', '#ffb347');
      break;
    }
    case 'slam':
      // Into the lake: a ring of water, and no cracks.
      if (pos.y < 0.5 && Math.hypot(pos.x - LAKE.x, pos.z - LAKE.z) < LAKE.radius) {
        effects.shockwave(pos.clone().setY(0.1), new Vector3(0, 1, 0), 0x8fd4ff, 8);
        effects.sparks(pos, new Vector3(0, 1, 0), 0xbfe9ff, 30, 14);
        chase.shake(0.3);
        sfx.slam(power, from);
        break;
      }
      effects.dust(pos, 16);
      if (!event.crater) effects.shockwave(pos.clone().setY(pos.y + 0.1), new Vector3(0, 1, 0), 0xffffff, 4 * power);
      else {
        // Cracks only: the ring here is the one that times the next chase.
        // Cracks are painted on the street, so none for a roof.
        if (pos.y < 0.5) effects.crater(pos);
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
      hud.callout(event.turned ? 'COUNTER' : event.escape ? 'ESCAPE' : 'VANISH', '#c9a7ff');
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
      sfx.swing(who, HEAVIES.includes(move), ((MOVES[move].startup - frame) * DT) / GAME_SPEED, from);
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

const announce = ({ type, who }: Cue) => {
  if (type === 'round') {
    for (const view of views) view.animator.atEase();
    const { from, distance } = faceOff();
    chase.cut(FACE_OFF, from + seat * Math.PI, distance, 0.5);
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
/** Angle from the line of the grab, distance and height for each finisher. Held still, so the move reads. */
const GRAB_SHOTS = [
  { angle: 1.57, distance: 8, height: 0 },
  { angle: 0.9, distance: 7, height: 3.6 },
  { angle: 1.57, distance: 8.5, height: 0 },
];
/** Points the camera: circling before a round and after a knockout, behind the player in between. */
const film = (dt: number) => {
  const grabber = match.phase === 'fight' ? world.fighters.findIndex((f) => f.state === 'grab') : -1;
  document.body.classList.toggle('cinema', grabber >= 0);
  if (grabber >= 0) {
    const { grabKind, grabYaw, pos } = world.fighters[grabber];
    const shot = GRAB_SHOTS[grabKind];
    // Once the victim is let go, stay with the spot instead of being dragged after them.
    const held = world.fighters[1 - grabber].state === 'grabbed';
    // A throw leaves the shot; the other two end with the victim at the grabber's feet, so both stay in it.
    const thrown = !held && grabKind === 1;
    const center = thrown ? pos.clone().addScaledVector(forwardOf(grabYaw), 1.5) : views[0].position.clone().lerp(views[1].position, 0.5);
    center.y += 1;
    chase.shot(center, grabYaw + shot.angle, shot.distance, shot.height, dt * 5);
  } else if (match.phase === 'intro') {
    // Swings from the side round to behind the player.
    const t = Math.min(1, match.frame / match.introFrames);
    const { from, distance } = faceOff();
    chase.shot(FACE_OFF, from + (0.4 - from) * easeInOut(t) + seat * Math.PI, distance, 0.5, dt);
  } else if (match.phase !== 'fight' && match.winner >= 0 && slowmo <= 0) {
    const winner = world.fighters[match.winner];
    // From the front and slightly below, drifting round them.
    const drift = match.phase === 'won' ? 0.35 + Math.min(1.2, match.frame * 0.0012) : 0.35;
    chase.shot(centerOf(views[match.winner].position).setY(views[match.winner].position.y + 1.85), winner.yaw + Math.PI + drift, 4.4, -0.75, dt);
  } else chase.update(views[seat].position, views[1 - seat].position, input.locked, world.fighters[seat], dt);
};

/** Plays one step. False while the tutorial holds time still for the player. */
const tick = () => {
  const me = world.fighters[seat];
  const foe = world.fighters[1 - seat];
  const player = input.intent(chase.yaw, chase.slope(me.pos, foe.pos, input.locked));
  if (session) {
    const moved = session.tick(player, performance.now());
    input.flush();
    for (const event of session.takeEvents()) present(event);
    for (const cue of session.takeCues()) announce(cue);
    return moved;
  }
  if (tutorial.active && tutorial.waits(player)) {
    input.flush();
    return false;
  }
  match.step([player, tutorial.active ? tutorial.play(player) : ai.think(foe, me)]);
  input.flush();
  if (tutorial.active) tutorial.watch(world.events, player);
  for (const event of world.events) present(event);
  world.events.length = 0;
  for (const cue of match.cues.splice(0)) announce(cue);
  return true;
};

const commands = () => {
  if (input.take('Tab')) toggleLock();
  for (const [code, mode] of Object.entries(MODES)) {
    if (input.take(code)) setMode(mode);
  }
  if (input.take('Enter')) {
    if (!tutorial.active) rematch();
    else if (!tutorial.briefing) tutorial.next();
    else if (tutorial.finished) rematch();
    else tutorial.start();
  }
};

const away = document.querySelector<HTMLElement>('#away')!;
let previous = performance.now();
let accumulator = 0;
/** The tutorial is waiting for a press. */
let held = false;

renderer.setAnimationLoop((now: number) => {
  resolution.update((now - previous) / 1000);
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (!session && (menu.open || coach.asking || lobby.open)) {
    renderer.render(scene, chase.camera);
    return;
  }
  slowmo = Math.max(0, slowmo - dt);
  const pace = tutorial.active ? tutorial.pace : 1;
  const scale = GAME_SPEED * (slowmo > 0 ? Math.min(0.35, pace) : pace);

  commands();
  chase.turn(input.mouseX, input.mouseY, input.locked);
  input.mouseX = input.mouseY = 0;

  accumulator += dt * scale;
  while (accumulator >= DT) {
    if (!tick()) {
      accumulator = DT;
      held = true;
      break;
    }
    held = false;
    accumulator -= DT;
  }

  const alpha = Math.min(1, accumulator / DT);
  const frozen = world.hitstop > 0 || held;
  session?.settle(dt);
  world.fighters.forEach((f, i) => {
    views[i].animator.victorious = i === match.winner && slowmo <= 0;
    const struck = f.state === 'hit' || f.state === 'launched' || f.state === 'blockstun' || f.state === 'stagger' || f.state === 'ko';
    // Animation holds still during hitstop so the contact pose registers.
    // Online, corrections are eased into rather than jumped to.
    const offset = session?.offsets[i];
    if (offset) f.prevPos.add(offset);
    if (offset) f.pos.add(offset);
    views[i].update(f, floorAt(world.city, f.pos.x, f.pos.z, f.pos.y + 0.1), frozen ? 1 : alpha, frozen ? 0.0001 : dt * scale, world.hitstop > 0 && struck, effects);
    if (offset) f.prevPos.sub(offset);
    if (offset) f.pos.sub(offset);
    if (views[i].stepped) sfx.step(Math.min(1, f.vel.length() / 16), hearFrom(chase.camera, f.pos));
  });
  world.fighters.forEach((f, i) => views[i].follow(f, views[1 - i], dt * scale));
  effects.update(dt * (frozen ? 0.3 : scale));
  film(dt);
  city.update(world.city, chase.camera.position, views.map((view) => view.position.clone().setY(view.position.y + 1)), dt * scale);
  // The shadow covers the area around the player only, which keeps it sharp and cheap.
  sun.target.position.copy(views[seat].position).setY(0);
  sun.position.copy(sun.target.position).add(sunOffset);
  hud.update(match, seat, dt);
  away.hidden = !session?.waiting(performance.now());
  coach.update(tutorial, !touch.active);
  touch.prompt(!tutorial.active ? hud.prompt : tutorial.briefing ? [] : tutorial.step.keys);
  touch.offerRematch(match.phase === 'won');
  clearView(chase.camera.position);
  renderer.render(scene, chase.camera);
});

if (import.meta.env.DEV) Object.assign(window, { game: { online: () => ({ session, room }), tutorial, match, world, ai, input, chase, views, renderer, scene, sfx } });
