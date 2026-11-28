// The isle world: a sparse voxel map grown from a seed, with the crystals to fetch.

import { WORLD } from './config.js';
import { createRng } from './rng.js';

const cellKey = (x, y, z) => `${x},${y},${z}`;

export class World {
  constructor(seed) {
    this.seed = seed | 0;
    this.blocks = new Map();
    this.surfaces = [];
    this.undersides = [];
    this.isles = [];
    this.rng = createRng(this.seed);
    this.totalCrystals = 0;
    this.spawn = { x: 0.5, y: WORLD.spawnY + 4, z: 0.5 };
    this.grow();
  }

  get(x, y, z) {
    return this.blocks.get(cellKey(x, y, z)) ?? null;
  }

  solid(x, y, z) {
    return this.blocks.has(cellKey(x, y, z));
  }

  set(x, y, z, kind) {
    if (kind) this.blocks.set(cellKey(x, y, z), kind);
    else this.blocks.delete(cellKey(x, y, z));
  }

  get crystalCount() {
    let n = 0;
    for (const kind of this.blocks.values()) if (kind === 'crystal') n++;
    return n;
  }

  /** First solid cell whose cube overlaps the given box, or null. */
  firstSolid(x0, y0, z0, x1, y1, z1) {
    const ax = Math.floor(x0 + 1e-4);
    const bx = Math.floor(x1 - 1e-4);
    const ay = Math.floor(y0 + 1e-4);
    const by = Math.floor(y1 - 1e-4);
    const az = Math.floor(z0 + 1e-4);
    const bz = Math.floor(z1 - 1e-4);
    for (let y = ay; y <= by; y++)
      for (let z = az; z <= bz; z++)
        for (let x = ax; x <= bx; x++)
          if (this.blocks.has(cellKey(x, y, z))) return { x, y, z };
    return null;
  }

  /** Throw the isles away and grow a new set from the same seed. */
  reset(seed = this.seed) {
    this.seed = seed | 0;
    this.blocks.clear();
    this.surfaces = [];
    this.undersides = [];
    this.isles = [];
    this.crystals = [];
    this.totalCrystals = 0;
    this.spawnIsle = null;
    this.rng = createRng(this.seed);
    this.spawn = { x: 0.5, y: WORLD.spawnY + 4, z: 0.5 };
    this.grow();
  }

  grow() {
    const rng = this.rng;
    for (let i = 0; i < WORLD.islands; i++) {
      const ring = i === 0 ? 0 : Math.floor((i - 1) / 2) + 1;
      const angle = i * 2.4 + rng.range(-0.3, 0.3);
      const dist = ring === 0 ? 0 : ring * 9 + rng.range(-1, 3);
      const cx = Math.round(Math.cos(angle) * dist);
      const cz = Math.round(Math.sin(angle) * dist);
      const cy = i === 0 ? WORLD.spawnY : Math.round(9 + Math.sin(i * 1.9) * 10 + rng.range(-3, 3));
      const rx = i === 0 ? 9 : rng.int(4, 7);
      const rz = i === 0 ? 8 : rng.int(4, 7);
      this.buildIsle(cx, cy, cz, rx, rz, i === 0);
    }
    this.buildRafts();
    this.placeCrystals();
    this.spawn = { x: 0.5, y: this.spawnGround() + 0.1, z: 0.5 };
  }

  buildIsle(cx, cy, cz, rx, rz, home) {
    const rng = this.rng;
    const isle = { cx, cy, cz, rx, rz, home };
    this.isles.push(isle);
    const dome = home ? 3 : 2 + rng.int(0, 1);
    const taper = home ? 3 : 3 + rng.int(0, 2);

    for (let x = -rx; x <= rx; x++) {
      for (let z = -rz; z <= rz; z++) {
        const q = (x * x) / (rx * rx) + (z * z) / (rz * rz);
        if (q > 1) continue;
        const top = cy + Math.round((1 - q) * dome);
        const bottom = cy - Math.round((1 - q) * taper);
        for (let y = bottom; y <= top; y++) this.set(cx + x, y, cz + z, 'stone');
        this.set(cx + x, top, cz + z, 'grass');
        this.set(cx + x, bottom, cz + z, 'grass');
        this.surfaces.push({ x: cx + x, y: top, z: cz + z, isle });
        this.undersides.push({ x: cx + x, y: bottom, z: cz + z, isle });
      }
    }
    if (home) {
      this.spawn = { x: cx + 0.5, y: 0, z: cz + 0.5 };
      this.spawnIsle = isle;
    } else if (rng() < 0.8) {
      this.plantTree(isle, rng);
    }
  }

  plantTree(isle, rng) {
    const { cx, cy, cz, rx, rz } = isle;
    const tx = cx + rng.int(-Math.max(1, rx - 3), Math.max(1, rx - 3));
    const tz = cz + rng.int(-Math.max(1, rz - 3), Math.max(1, rz - 3));
    let ground = cy + 4;
    while (ground > cy - 4 && !this.solid(tx, ground, tz)) ground--;
    if (!this.solid(tx, ground, tz)) return;
    const trunk = rng.int(2, 4);
    for (let i = 1; i <= trunk; i++) this.set(tx, ground + i, tz, 'wood');
    const crown = ground + trunk + 1;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = -1; dy <= 1; dy++) {
          if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
          if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
          if (!this.solid(tx + dx, crown + dy, tz + dz)) this.set(tx + dx, crown + dy, tz + dz, 'leaves');
        }
  }

  buildRafts() {
    const rng = this.rng;
    for (let i = 0; i < 3; i++) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(10, 20);
      const cx = Math.round(Math.cos(angle) * dist);
      const cz = Math.round(Math.sin(angle) * dist);
      const cy = rng.int(0, 20);
      for (let x = -2; x <= 2; x++)
        for (let z = -1; z <= 1; z++)
          if (Math.abs(x) + Math.abs(z) <= 3) this.set(cx + x, cy, cz + z, 'cloud');
      this.surfaces.push({ x: cx, y: cy, z: cz, isle: null });
      this.undersides.push({ x: cx, y: cy, z: cz, isle: null });
    }
  }

  /** Crystals sit above island tops and hang below undersides: some need a flip. */
  placeCrystals() {
    const rng = this.rng;
    const chosen = [];
    const free = (p) => !this.solid(p.x, p.y + 1, p.z) && !this.solid(p.x, p.y + 2, p.z);
    const far = (p) => chosen.every((c) => Math.abs(c.x - p.x) + Math.abs(c.y - p.y) + Math.abs(c.z - p.z) > 5);
    const nearSpawn = (p) => Math.abs(p.x - this.spawn.x) + Math.abs(p.z - this.spawn.z) < 4;

    const tops = rng.shuffle(this.surfaces.filter((p) => free(p) && !nearSpawn(p)));
    const bottoms = rng.shuffle(this.undersides.slice());

    const add = (p, dy) => {
      const spot = { x: p.x, y: p.y + dy, z: p.z };
      if (this.solid(spot.x, spot.y, spot.z)) return false;
      this.set(spot.x, spot.y, spot.z, 'crystal');
      chosen.push(spot);
      return true;
    };

    let i = 0;
    while (chosen.length < WORLD.crystals - 4 && i < tops.length) {
      if (far(tops[i])) add(tops[i], 1);
      i++;
    }
    i = 0;
    const wanted = WORLD.crystals;
    while (chosen.length < wanted && i < bottoms.length) {
      if (far(bottoms[i])) add(bottoms[i], -1);
      i++;
    }
    this.totalCrystals = chosen.length;
    this.crystals = chosen;
  }

  spawnGround() {
    const { x, z } = this.spawn;
    for (let y = WORLD.spawnY + 8; y > WORLD.voidLow; y--) {
      if (this.solid(Math.floor(x), y, Math.floor(z))) return y + 1;
    }
    return WORLD.spawnY + 4;
  }
}

export { cellKey };
