// A small self-test for ?test=1: it drives the real game code and prints what held.

import * as THREE from 'three';
import { PLAYER, STEP, WORLD } from './config.js';

const wait = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export async function run(ctx) {
  const { world, view, player, state, begin, restart, mine, build, tick } = ctx;
  const lines = [];
  const check = (name, ok, extra = '') => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  window.addEventListener('error', (event) => lines.push(`FAIL runtime error — ${event.message}`));

  await wait();
  check('webgl context', !!view.renderer.getContext(), `${view.renderer.getContext()?.constructor?.name ?? 'none'}`);
  check('seeded isles generated', world.blocks.size > 400 && world.isles.length >= 7, `${world.blocks.size} blocks, ${world.isles.length} isles`);
  check('crystals placed', world.totalCrystals >= 8, `${world.totalCrystals} crystals`);

  begin(false);
  await wait();

  // walk forward for half a second
  const start = { ...player.pos };
  for (let i = 0; i < 30; i++) player.update(STEP, { forward: 1, strafe: 0 }, false);
  const moved = Math.hypot(player.pos.x - start.x, player.pos.z - start.z);
  check('walking moves the player', moved > 0.5, `${moved.toFixed(2)} blocks`);

  // aim at a block two blocks ahead and break it
  view.follow(player, 1);
  const dir = view.camera.getWorldDirection(new THREE.Vector3());
  const eye = view.camera.position;
  const cell = { x: Math.floor(eye.x + dir.x * 2), y: Math.floor(eye.y + dir.y * 2), z: Math.floor(eye.z + dir.z * 2) };
  world.set(cell.x, cell.y, cell.z, 'stone');
  view.refresh(cell.x, cell.y, cell.z);
  await wait();
  check('a block can be placed in the world', world.solid(cell.x, cell.y, cell.z));
  mine();
  check('mining removes the aimed block', !world.solid(cell.x, cell.y, cell.z));

  // build a wall ahead and place one block onto it
  const wall = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const spot = { x: Math.floor(eye.x + dir.x * 4) + dx, y: Math.floor(eye.y + dir.y * 4) + dy, z: Math.floor(eye.z + dir.z * 4) };
      world.set(spot.x, spot.y, spot.z, 'stone');
      wall.push(spot);
    }
  view.refresh(wall[4].x, wall[4].y, wall[4].z);
  await wait();
  const before = world.blocks.size;
  build();
  check('right click builds a block', world.blocks.size === before + 1, `${before} -> ${world.blocks.size}`);

  // flip gravity below an isle and land on its underside
  const hang = world.undersides.find((p) => !world.solid(p.x, p.y - 1, p.z) && !world.solid(p.x, p.y - 2, p.z));
  player.gravity = -1;
  player.pos = { x: hang.x + 0.5, y: hang.y - PLAYER.height - 4, z: hang.z + 0.5 };
  player.vel = { x: 0, y: 0, z: 0 };
  player.onGround = false;
  check('flip inverts gravity', player.flip() === true && player.gravity > 0);
  for (let i = 0; i < 240 && !player.onGround; i++) player.update(STEP, { forward: 0, strafe: 0 }, false);
  check('falls upward onto an underside', player.onGround && player.pos.y > hang.y - 5, `y ${player.pos.y.toFixed(2)} vs ${hang.y}`);

  // collect a crystal by touching it
  const crystal = world.crystals.find((c) => world.get(c.x, c.y, c.z) === 'crystal');
  state.crystals = 0;
  player.gravity = -1;
  player.pos = { x: crystal.x + 0.5, y: crystal.y, z: crystal.z + 0.5 };
  player.vel = { x: 0, y: 0, z: 0 };
  tick(STEP);
  check('crystal collected', state.crystals === 1 && !world.solid(crystal.x, crystal.y, crystal.z), `${state.crystals} counted`);

  // fall into the void and lose a life
  const lives = player.lives;
  player.pos.y = WORLD.voidLow - 3;
  tick(STEP);
  check('void costs a life', player.lives === lives - 1, `${lives} -> ${player.lives}`);

  // restart
  restart();
  check('restart begins a fresh run', state.phase === 'play' && state.crystals === 0 && player.lives === 3 && world.totalCrystals === 10);

  // offline check
  const remote = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith(location.origin) && !name.startsWith('data:'));
  const total = performance.getEntriesByType('resource').length;
  check('zero network requests', remote.length === 0, `${total} local files, ${remote.length} remote`);

  const text = lines.join('\n');
  const panel = document.createElement('pre');
  panel.id = 'selftest';
  panel.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#000;color:#9f9;font-size:13px;padding:8px;margin:0';
  panel.textContent = text;
  document.body.append(panel);
  document.title = `SELFTEST ${lines.filter((l) => l.startsWith('FAIL')).length} fail`;
  console.log(text);
}
