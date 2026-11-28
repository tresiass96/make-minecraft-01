// Keyboard, mouse and pointer lock: looking around, breaking and placing blocks.

import { PLAYER } from './config.js';

const LOOK = 0.0022;

/** March along the view ray and return the first solid cell and the empty cell before it. */
export function raycast(camera, world, reach = PLAYER.reach) {
  const dir = camera.getWorldDirection(camera.__dir ?? (camera.__dir = camera.position.clone()));
  const origin = camera.position;
  const step = 0.05;
  let prev = null;
  for (let t = step; t <= reach; t += step) {
    const x = Math.floor(origin.x + dir.x * t);
    const y = Math.floor(origin.y + dir.y * t);
    const z = Math.floor(origin.z + dir.z * t);
    if (world.solid(x, y, z)) return { hit: { x, y, z }, prev, distance: t };
    prev = { x, y, z };
  }
  return null;
}

export class Controls {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.keys = new Set();
    this.flipQueued = false;
    this.jumpQueued = false;
    this.hotbarQueued = -1;
    this.locked = false;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      if (event.code === 'KeyF') this.flipQueued = true;
      if (event.code === 'Space') {
        this.jumpQueued = true;
        event.preventDefault();
      }
      if (event.code.startsWith('Digit')) {
        const index = Number(event.code.slice(5)) - 1;
        if (index >= 0 && index < 3) this.hotbarQueued = index;
      }
      if (event.code === 'KeyR') this.hooks.onRestart?.();
    });

    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.hooks.onLockChange?.(this.locked);
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.locked) {
        if (this.hooks.onLockRequest?.() !== false) this.canvas.requestPointerLock();
        return;
      }
      if (event.button === 0) this.hooks.onBreak?.();
      if (event.button === 2) this.hooks.onPlace?.();
    });

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      const way = this.hooks.flipped?.() ? -1 : 1;
      this.hooks.onLook?.(event.movementX * LOOK * way, event.movementY * LOOK * way);
    });
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Drain the one-shot actions, so none fires twice for a single key press. */
  takeQueued() {
    const out = { flip: this.flipQueued, jump: this.jumpQueued, hotbar: this.hotbarQueued };
    this.flipQueued = false;
    this.jumpQueued = false;
    this.hotbarQueued = -1;
    return out;
  }

  move() {
    const ahead = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const side = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    return { forward: ahead, strafe: side };
  }

  get jumping() {
    return this.keys.has('Space');
  }
}
