// Skyfall Isles — first-person player physics.
// Gravity is a single sign: -1 pulls the walker down, +1 pulls them up so
// they land on an island's underside. Collision is resolved one axis at a
// time against the voxel grid, which makes the flip feel exact and cheap.

import { PLAYER } from './config.js';

const EPS = 0.002;

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.gravitySign = -1;
    this.onGround = false;
    this.yaw = 0;
    this.pitch = 0;
    this.spawn = { ...spawn };
    this.flips = 0;
  }

  get flipped() {
    return this.gravitySign > 0;
  }

  setFlipped(flipped) {
    const was = this.flipped;
    this.gravitySign = flipped ? 1 : -1;
    if (flipped !== was) this.flips += 1;
    this.vel.y = 0;
    this.onGround = false;
  }

  flip() {
    this.gravitySign *= -1;
    this.flips += 1;
    this.vel.y = this.gravitySign * 1.6;
    this.onGround = false;
    return this.flipped;
  }

  reset(spawn = this.spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.gravitySign = -1;
    this.onGround = false;
    this.yaw = 0;
    this.pitch = 0;
  }

  teleport(x, y, z) {
    this.pos = { x, y, z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.onGround = false;
  }

  look(dx, dy) {
    this.yaw += dx * PLAYER.mouseSensitivity;
    this.pitch -= dy * PLAYER.mouseSensitivity;
    const limit = PLAYER.pitchLimit;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  setLook(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = Math.max(-PLAYER.pitchLimit, Math.min(PLAYER.pitchLimit, pitch));
  }

  /** Axis-aligned box, inset a hair so touching a surface is not a collision. */
  box() {
    const w = PLAYER.halfWidth;
    const h = PLAYER.halfHeight;
    return {
      minX: this.pos.x - w + 1e-6,
      maxX: this.pos.x + w - 1e-6,
      minY: this.pos.y - h + 1e-6,
      maxY: this.pos.y + h - 1e-6,
      minZ: this.pos.z - w + 1e-6,
      maxZ: this.pos.z + w - 1e-6,
    };
  }

  solidHits() {
    const b = this.box();
    const hits = [];
    const x0 = Math.floor(b.minX);
    const x1 = Math.floor(b.maxX);
    const y0 = Math.floor(b.minY);
    const y1 = Math.floor(b.maxY);
    const z0 = Math.floor(b.minZ);
    const z1 = Math.floor(b.maxZ);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          if (this.world.isSolid(x, y, z)) hits.push({ x, y, z });
        }
      }
    }
    return hits;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return false;
    this.pos[axis] += amount;
    const hits = this.solidHits();
    if (hits.length === 0) return false;

    if (axis === 'y') {
      if (amount > 0) {
        let lowest = Infinity;
        for (const h of hits) lowest = Math.min(lowest, h.y);
        this.pos.y = lowest - PLAYER.halfHeight - EPS;
      } else {
        let highest = -Infinity;
        for (const h of hits) highest = Math.max(highest, h.y + 1);
        this.pos.y = highest + PLAYER.halfHeight + EPS;
      }
      this.vel.y = 0;
      return true;
    }

    if (amount > 0) {
      let lowest = Infinity;
      for (const h of hits) lowest = Math.min(lowest, h[axis]);
      this.pos[axis] = lowest - PLAYER.halfWidth - EPS;
    } else {
      let highest = -Infinity;
      for (const h of hits) highest = Math.max(highest, h[axis] + 1);
      this.pos[axis] = highest + PLAYER.halfWidth + EPS;
    }
    this.vel[axis] = 0;
    return true;
  }

  update(dt, cmd = {}) {
    const step = Math.min(dt, 0.05);
    if (step <= 0) return;

    const forward = (cmd.forward ? 1 : 0) - (cmd.back ? 1 : 0);
    const strafe = (cmd.right ? 1 : 0) - (cmd.left ? 1 : 0);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);

    let dirX = sin * forward + cos * strafe;
    let dirZ = -cos * forward + sin * strafe;
    const len = Math.hypot(dirX, dirZ);
    if (len > 1e-5) {
      dirX /= len;
      dirZ /= len;
    }

    const speed = PLAYER.walkSpeed;
    if (this.onGround) {
      this.vel.x = dirX * speed;
      this.vel.z = dirZ * speed;
    } else {
      const blend = Math.min(1, PLAYER.airControl * step);
      this.vel.x += (dirX * speed - this.vel.x) * blend;
      this.vel.z += (dirZ * speed - this.vel.z) * blend;
    }

    if (cmd.jump && this.onGround) {
      this.vel.y = -this.gravitySign * PLAYER.jumpSpeed;
      this.onGround = false;
    }

    this.vel.y += this.gravitySign * PLAYER.gravity * step;
    this.vel.y = Math.max(-PLAYER.maxFall, Math.min(PLAYER.maxFall, this.vel.y));

    this.moveAxis('x', this.vel.x * step);
    this.moveAxis('z', this.vel.z * step);

    const verticalMove = this.vel.y * step;
    const wasFallingUp = this.vel.y > 0;
    this.onGround = false;
    const hitY = this.moveAxis('y', verticalMove);
    if (hitY) {
      const landedAlongGravity =
        (this.gravitySign < 0 && !wasFallingUp) || (this.gravitySign > 0 && wasFallingUp);
      if (landedAlongGravity) this.onGround = true;
    }
  }

  /** Forward vector used by mining and placement rays. */
  lookDir() {
    const cp = Math.cos(this.pitch);
    return {
      x: Math.sin(this.yaw) * cp,
      y: -this.gravitySign * Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  eyePosition() {
    return {
      x: this.pos.x,
      y: this.pos.y - this.gravitySign * PLAYER.eyeOffset,
      z: this.pos.z,
    };
  }
}
