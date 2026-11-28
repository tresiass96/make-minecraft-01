// The walker: a small box that falls whichever way gravity points, with lives.

import { PLAYER, RUN, WORLD } from './config.js';

const EPS = 1e-3;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Player {
  constructor(world) {
    this.world = world;
    this.lives = RUN.lives;
    this.respawn();
  }

  respawn() {
    const s = this.world.spawn;
    this.pos = { x: s.x, y: s.y + 0.2, z: s.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.gravity = -1;
    this.onGround = false;
    this.flipCooldown = 0;
    this.yaw = this.world.spawnIsle ? Math.atan2(-(this.world.spawnIsle.cx - s.x), -(this.world.spawnIsle.cz - s.z)) + Math.PI : 0;
    this.yaw = 0;
    this.pitch = -0.12;
  }

  get flipped() {
    return this.gravity > 0;
  }

  /** Camera height: near the head, which swaps ends when gravity does. */
  get eyeY() {
    const base = this.flipped ? PLAYER.height - 0.26 : PLAYER.eye;
    return this.pos.y + base;
  }

  bounds() {
    const p = this.pos;
    return {
      x0: p.x - PLAYER.half,
      x1: p.x + PLAYER.half,
      y0: p.y,
      y1: p.y + PLAYER.height,
      z0: p.z - PLAYER.half,
      z1: p.z + PLAYER.half,
    };
  }

  /** Returns true when the flip was allowed. */
  flip() {
    if (this.flipCooldown > 0) return false;
    this.gravity = -this.gravity;
    this.vel.y = 0;
    this.onGround = false;
    this.flipCooldown = RUN.flipLock;
    return true;
  }

  /** move is {forward, strafe} in the range -1..1. */
  update(dt, move, jump) {
    this.flipCooldown = Math.max(0, this.flipCooldown - dt);
    const step = Math.min(dt, 1 / 30);
    const rate = this.onGround ? 16 : 7;
    const wish = this.heading(move.forward, move.strafe);

    this.vel.x += (wish.x * PLAYER.speed - this.vel.x) * Math.min(1, rate * step);
    this.vel.z += (wish.z * PLAYER.speed - this.vel.z) * Math.min(1, rate * step);

    if (jump && this.onGround) {
      this.vel.y = -this.gravity * RUN.jump;
      this.onGround = false;
    }

    this.vel.y = clamp(this.vel.y + RUN.gravity * this.gravity * step, -RUN.terminal, RUN.terminal);

    this.onGround = false;
    this.slide('y', this.vel.y * step);
    this.slide('x', this.vel.x * step);
    this.slide('z', this.vel.z * step);

    return this.voided();
  }

  heading(forward, strafe) {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const x = -sin * forward + cos * strafe;
    const z = -cos * forward - sin * strafe;
    const len = Math.hypot(x, z) || 1;
    return { x: (x / len) * Math.min(1, Math.hypot(forward, strafe)), z: (z / len) * Math.min(1, Math.hypot(forward, strafe)) };
  }

  slide(axis, amount) {
    if (!amount) return;
    this.pos[axis] += amount;
    const b = this.bounds();
    const hit = this.world.firstSolid(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
    if (!hit) return;

    if (axis === 'y') {
      if (amount > 0) {
        this.pos.y = hit.y - PLAYER.height - EPS;
        this.onGround = this.gravity > 0;
      } else {
        this.pos.y = hit.y + 1 + EPS;
        this.onGround = this.gravity < 0;
      }
      this.vel.y = 0;
    } else if (axis === 'x') {
      this.pos.x = amount > 0 ? hit.x - PLAYER.half - EPS : hit.x + 1 + PLAYER.half + EPS;
      this.vel.x = 0;
    } else {
      this.pos.z = amount > 0 ? hit.z - PLAYER.half - EPS : hit.z + 1 + PLAYER.half + EPS;
      this.vel.z = 0;
    }
  }

  voided() {
    return this.pos.y < WORLD.voidLow || this.pos.y > WORLD.voidHigh;
  }

  /** Lose a life; true when that was the last one. */
  loseLife() {
    this.lives--;
    if (this.lives <= 0) return true;
    this.respawn();
    return false;
  }

  containsBlock(x, y, z, pad = 0.45) {
    const b = this.bounds();
    return (
      x + 1 > b.x0 - pad && x < b.x1 + pad &&
      y + 1 > b.y0 - pad && y < b.y1 + pad &&
      z + 1 > b.z0 - pad && z < b.z1 + pad
    );
  }
}
