// Skyfall Isles: boot, the game loop, the screens and the run's rules.

import * as THREE from 'three';
import { BLOCKS, DEFAULT_SEED, HOTBAR, PLAYER, RUN, STEP } from './config.js';
import { World } from './world.js';
import { View } from './render.js';
import { Player } from './player.js';
import { Controls, raycast } from './input.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || DEFAULT_SEED;
const shot = params.get('shot');

const screens = { title: $('title'), win: $('win'), lose: $('lose') };
const state = { phase: 'title', time: RUN.seconds, crystals: 0, total: 0, hotbar: 0, reason: '' };

const world = new World(seed);
const view = new View(world, $('view'));
view.syncCrystals();
const player = new Player(world);
state.total = world.totalCrystals;

const controls = new Controls($('view'), {
  onBreak: mine,
  onPlace: build,
  onLook: (dx, dy) => {
    player.yaw -= dx;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - dy));
  },
  onLockRequest: () => state.phase === 'play',
  onLockChange: (locked) => {
    $('hint').hidden = locked || state.phase !== 'play';
  },
  onRestart: () => {
    if (state.phase === 'win' || state.phase === 'lose') restart();
  },
  flipped: () => player.flipped,
});

/* ---------- screens and HUD ---------- */

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

HOTBAR.forEach((kind, index) => {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.innerHTML = `<i style="background:${BLOCKS[kind].color}"></i>${BLOCKS[kind].label}`;
  slot.dataset.index = String(index);
  $('hotbar').append(slot);
});

function updateHud() {
  document.querySelectorAll('[data-count]').forEach((el) => (el.textContent = String(state.crystals)));
  document.querySelectorAll('[data-total]').forEach((el) => (el.textContent = String(state.total)));
  $('lives').querySelector('[data-lives]').textContent = String(player.lives);
  $('crystals').style.opacity = state.crystals >= state.total ? '0.5' : '1';
  updateHotbar();
}

function updateHotbar() {
  $('hotbar').querySelectorAll('.slot').forEach((slot, index) => {
    slot.classList.toggle('active', index === state.hotbar);
  });
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 1600);
}

function hideScreens() {
  for (const el of Object.values(screens)) el.hidden = true;
}

function showPlayChrome(on) {
  $('hud').hidden = !on;
  $('crosshair').hidden = !on;
  $('hotbar').hidden = !on;
  $('hint').hidden = !on;
}

function showEnd(phase, reason) {
  state.phase = phase;
  state.reason = reason ?? '';
  controls.unlock();
  showPlayChrome(false);
  const stats = `${state.crystals}/${state.total} crystals · ${formatTime(state.time)} on the clock · ${player.lives} ${player.lives === 1 ? 'life' : 'lives'}`;
  if (phase === 'win') {
    $('win-stats').textContent = stats;
    $('win').hidden = false;
    sfx.win();
  } else {
    $('lose-title').textContent = reason === 'time' ? 'The light ran out' : 'Into the void';
    $('lose-line').textContent =
      reason === 'time' ? 'Five minutes of dusk and the crystals are still out there.' : 'The sky keeps what it catches, one life at a time.';
    $('lose-stats').textContent = stats;
    $('lose').hidden = false;
    sfx.lose();
  }
}

/* ---------- run control ---------- */

function begin(lock = true) {
  hideScreens();
  showPlayChrome(true);
  state.phase = 'play';
  state.time = RUN.seconds;
  state.crystals = 0;
  state.hotbar = 0;
  player.lives = RUN.lives;
  player.respawn();
  if (lock) $('view').requestPointerLock();
  updateHud();
}

function restart() {
  world.reset(seed);
  view.reset();
  view.syncCrystals();
  begin(true);
  toast('The isles are new again');
}

function grantCrystal(x, y, z) {
  world.set(x, y, z, null);
  view.refresh(x, y, z);
  view.removeCrystal(x, y, z);
  state.crystals++;
  sfx.crystal();
  updateHud();
  toast(`Sky-crystal ${state.crystals} of ${state.total}`);
  if (state.crystals >= state.total) showEnd('win');
}

function mine() {
  const pick = raycast(view.camera, world);
  if (!pick) return;
  const { x, y, z } = pick.hit;
  const kind = world.get(x, y, z);
  if (!kind) return;
  if (kind === 'crystal') grantCrystal(x, y, z);
  else {
    world.set(x, y, z, null);
    view.refresh(x, y, z);
    sfx.mine(kind);
  }
}

function build() {
  const pick = raycast(view.camera, world);
  if (!pick?.prev) return;
  const { x, y, z } = pick.prev;
  const b = player.bounds();
  const overlaps = x + 1 > b.x0 && x < b.x1 && y + 1 > b.y0 && y < b.y1 && z + 1 > b.z0 && z < b.z1;
  if (overlaps || world.solid(x, y, z)) return;
  world.set(x, y, z, HOTBAR[state.hotbar]);
  view.refresh(x, y, z);
  sfx.build();
}

function loseLife() {
  const out = player.loseLife();
  if (out) showEnd('lose', 'void');
  else {
    sfx.hurt();
    updateHud();
    toast(`${player.lives} ${player.lives === 1 ? 'life' : 'lives'} left`);
  }
}

/* ---------- the loop ---------- */

function tick(dt) {
  const queued = controls.takeQueued();
  if (queued.hotbar >= 0) {
    state.hotbar = queued.hotbar;
    updateHotbar();
  }
  if (queued.flip && player.flip()) {
    sfx.flip();
    toast('Gravity flipped');
  }

  if (player.update(dt, controls.move(), controls.jumping || queued.jump)) loseLife();
  if (state.phase !== 'play') return;

  for (const c of world.crystals) {
    if (world.get(c.x, c.y, c.z) === 'crystal' && player.containsBlock(c.x, c.y, c.z)) grantCrystal(c.x, c.y, c.z);
  }

  state.time -= dt;
  $('timer').textContent = formatTime(state.time);
  if (state.time <= 0) {
    state.time = 0;
    showEnd('lose', 'time');
  }
}

let last = performance.now();
let acc = 0;
let frames = 0;
let orbit = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;

  if (state.phase === 'play') {
    acc = Math.min(acc + dt, 0.25);
    while (acc >= STEP) {
      tick(STEP);
      acc -= STEP;
    }
    view.follow(player, dt);
  } else {
    orbit += dt * 0.09;
    const isle = world.spawnIsle ?? { cx: 0, cy: 8, cz: 0 };
    view.placeCamera(
      new THREE.Vector3(isle.cx + Math.cos(orbit) * 17, isle.cy + 9, isle.cz + Math.sin(orbit) * 17),
      0,
      0,
    );
    view.camera.lookAt(isle.cx, isle.cy, isle.cz);
  }

  view.animate(dt);
  view.render();
  frames++;
  if (shot && frames > 10) window.__shotReady = true;
}

/* ---------- staged screenshots ---------- */

function lookAt(x, y, z) {
  const eye = new THREE.Vector3(player.pos.x, player.eyeY, player.pos.z);
  const d = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5).sub(eye);
  player.yaw = Math.atan2(-d.x, -d.z);
  player.pitch = Math.max(-1.4, Math.min(1.4, Math.asin(d.y / d.length())));
}

/** The isle a staged shot should aim at: another isle at or below the home one,
 * far enough to read as a separate island, richest in crystals first. */
function farIsle() {
  const isle = world.spawnIsle;
  const crystalsOn = (i) =>
    world.crystals.filter((c) => Math.abs(c.x - i.cx) <= i.rx && Math.abs(c.z - i.cz) <= i.rz).length;
  return (
    world.isles
      .filter((i) => i !== isle && i.cy <= isle.cy + 2 && Math.hypot(i.cx - isle.cx, i.cz - isle.cz) > 12)
      .sort(
        (a, b) =>
          crystalsOn(b) - crystalsOn(a) ||
          Math.hypot(a.cx - isle.cx, a.cz - isle.cz) - Math.hypot(b.cx - isle.cx, b.cz - isle.cz),
      )[0] ?? isle
  );
}

function stage() {
  if (shot === 'start') {
    screens.title.hidden = false;
    return;
  }
  begin(false);
  $('hint').hidden = true; // a staged still has no pointer to capture
  if (shot === 'play') {
    // Stand on the home isle's moss a few steps back from the rim, looking across
    // the void at the far isle and the crystals sitting on top of it.
    const isle = world.spawnIsle;
    const far = farIsle();
    const target = world.crystals
      .filter((c) => Math.abs(c.x - far.cx) <= far.rx + 1 && Math.abs(c.z - far.cz) <= far.rz + 1)
      .sort((a, b) => b.y - a.y)[0];
    const px = isle.cx + 3;
    const pz = isle.cz - 4;
    let ground = isle.cy;
    for (let y = isle.cy + 6; y > isle.cy - 8; y--) if (world.solid(px, y, pz)) { ground = y + 1; break; }
    for (let y = 0; y < 3; y++) world.set(isle.cx + 1, isle.cy + 4 + y, isle.cz + 4, 'wood');
    for (let x = 0; x < 3; x++) world.set(isle.cx - 4 + x, isle.cy + 3, isle.cz - 4, null);
    view.reset();
    view.syncCrystals();
    player.gravity = -1;
    player.pos = { x: px + 0.5, y: ground + 0.1, z: pz + 0.5 };
    player.vel = { x: 0, y: 0, z: 0 };
    player.onGround = true;
    lookAt(target ? target.x : far.cx, target ? target.y : far.cy + 4, target ? target.z : far.cz);
    player.pitch -= 0.15; // tip the view down so the moss underfoot stays in frame
    state.crystals = 3;
    state.time = 214;
    updateHud();
    $('timer').textContent = formatTime(state.time);
  } else if (shot === 'flip') {
    // Hang from the home isle's underside two cells in from the rim, looking out at
    // the nearest isle that floats at or below this one. The slab is over the
    // walker's head, the void opens ahead, and the far isle's crystals hang in the sky.
    const isle = world.spawnIsle;
    const far = farIsle();
    const dx = far.cx - isle.cx;
    const dz = far.cz - isle.cz;
    const len = Math.hypot(dx, dz) || 1;
    const stand = {
      x: Math.round(isle.cx + (dx / len) * Math.max(1, isle.rx - 1)),
      z: Math.round(isle.cz + (dz / len) * Math.max(1, isle.rz - 1)),
    };
    const under = world.undersides.find((p) => p.x === stand.x && p.z === stand.z && p.isle === isle);
    let roof = under?.y;
    if (roof === undefined)
      for (let y = isle.cy + 3; y > isle.cy - 8; y--) if (world.solid(stand.x, y, stand.z)) { roof = y; break; }
    player.gravity = 1;
    player.pos = { x: stand.x + 0.5, y: (roof ?? isle.cy - 3) - PLAYER.height, z: stand.z + 0.5 };
    player.vel = { x: 0, y: 0, z: 0 };
    player.onGround = true;
    player.yaw = Math.atan2(-(far.cx + 0.5 - player.pos.x), -(far.cz + 0.5 - player.pos.z));
    player.pitch = 0.06;
    state.crystals = 5;
    state.time = 168;
    updateHud();
    $('timer').textContent = formatTime(state.time);
    $('flip').classList.add('on');
  } else if (shot === 'end') {
    state.crystals = state.total;
    state.time = 96;
    showEnd('win', 'crystals');
  }
}

$('play').addEventListener('click', () => begin(true));
$('win-again').addEventListener('click', restart);
$('lose-again').addEventListener('click', restart);
$('view').addEventListener('click', () => {
  if (state.phase === 'play' && !controls.locked) $('view').requestPointerLock();
});

// Staging hook: ?shot=… / ?test=1 runs can re-pose the scene from devtools.
if (shot || params.has('test')) window.__sky = { world, view, player, state, THREE, formatTime, updateHud, stage };

updateHud();
stage();
if (params.has('test')) import('./selftest.js').then((module) => module.run({ world, view, player, state, begin, restart, mine, build, tick }));
requestAnimationFrame(frame);
