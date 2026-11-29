// Skyfall Isles — deterministic floating-island world.
// Seven islands are stacked out of layered, wobbly discs, hung with roots,
// trees and cloud shelves, then seeded with ten sky-crystals. The exact same
// blocks are produced for a given seed, and the total is normalised to the
// island/block budget the selftest checks.

import { B, BLOCK_INFO, WORLD } from './config.js';
import { hash3, makeRng } from './rng.js';

const ISLAND_DEFS = [
  { name: 'Hearthstone', cx: 0, cz: 0, topY: 24, radius: 7.5, depth: 8, stretch: 1.0, phase: 0.4 },
  { name: 'Lantern Rest', cx: 13, cz: -2, topY: 25, radius: 5.0, depth: 6, stretch: 0.9, phase: 1.9 },
  { name: 'Glasswind', cx: 22, cz: 5, topY: 23, radius: 4.5, depth: 5, stretch: 1.1, phase: 3.1 },
  { name: 'Thornreach', cx: 16, cz: 15, topY: 21, radius: 5.0, depth: 6, stretch: 0.95, phase: 4.4 },
  { name: 'Hollow Crown', cx: 4, cz: 18, topY: 22, radius: 5.5, depth: 7, stretch: 1.05, phase: 5.2 },
  { name: 'High Ember', cx: -8, cz: 14, topY: 26, radius: 4.5, depth: 6, stretch: 0.9, phase: 0.9 },
  { name: 'Moss Debt', cx: -13, cz: 3, topY: 23, radius: 5.0, depth: 6, stretch: 1.05, phase: 2.6 },
];

// Six crystals sit on tops, four hang beneath islands. Coordinates are
// offsets from an island's centre; the world snaps them to the real surface.
const CRYSTAL_SPOTS = [
  { island: 0, dx: 5, dz: 1, side: 'top' },
  { island: 1, dx: 2, dz: -2, side: 'top' },
  { island: 2, dx: -2, dz: 2, side: 'top' },
  { island: 3, dx: 2, dz: -3, side: 'top' },
  { island: 4, dx: 0, dz: 2, side: 'top' },
  { island: 6, dx: 2, dz: -2, side: 'top' },
  { island: 0, dx: 0, dz: 3, side: 'under' },
  { island: 3, dx: -2, dz: -2, side: 'under' },
  { island: 4, dx: 0, dz: 0, side: 'under' },
  { island: 5, dx: 1, dz: -1, side: 'under' },
];

const key = (x, y, z) => `${x},${y},${z}`;

export class World {
  constructor(seed = WORLD.seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.blocks = new Map();
    this.islands = [];
    this.crystals = [];
    this.spawn = { x: 0.5, y: 30, z: 5.5 };
    this.minY = -10;
    this.maxY = 60;

    for (let i = 0; i < ISLAND_DEFS.length; i += 1) this.carveIsland(ISLAND_DEFS[i], i);
    this.plantGroves();
    this.hangRoots();
    this.addCloudShelves();
    this.addDistantDrifts();
    this.placeCrystals();
    this.normalise(WORLD.targetBlocks);
    this.computeBounds();
    this.setSpawn();
  }

  get(x, y, z) {
    return this.blocks.get(key(x, y, z)) ?? B.AIR;
  }

  set(x, y, z, type) {
    if (type === B.AIR) this.blocks.delete(key(x, y, z));
    else this.blocks.set(key(x, y, z), type);
  }

  remove(x, y, z) {
    const had = this.blocks.delete(key(x, y, z));
    return had;
  }

  /** Solid for collision and face culling. Crystals are walk-through pickups. */
  isSolid(x, y, z) {
    const b = this.get(x, y, z);
    return b !== B.AIR && b !== B.CRYSTAL;
  }

  /** Anything a mining ray can hit. */
  isTargetable(x, y, z) {
    return this.get(x, y, z) !== B.AIR;
  }

  count() {
    return this.blocks.size;
  }

  carveIsland(def, index) {
    const { cx, cz, topY, radius, depth, stretch, phase } = def;
    const island = { ...def, index, blocks: 0, minY: topY, maxY: topY };
    const reach = Math.ceil(radius * 1.2) + 2;

    for (let dy = 0; dy <= depth; dy += 1) {
      const t = depth === 0 ? 0 : dy / depth;
      const taper = 1 - 0.62 * Math.pow(t, 0.9);
      const layerRadius = radius * taper * (0.92 + this.rng() * 0.14);
      const y = topY - dy;

      for (let dx = -reach; dx <= reach; dx += 1) {
        for (let dz = -reach; dz <= reach; dz += 1) {
          const wx = cx + dx;
          const wz = cz + dz;
          const angle = Math.atan2(dz, dx);
          const wobble =
            1 +
            0.10 * Math.sin(angle * 3 + phase) +
            0.06 * Math.sin(angle * 5 - phase * 1.7) +
            0.035 * Math.sin(angle * 9 + phase * 2.3);
          const dist = Math.sqrt(dx * dx + (dz * stretch) * (dz * stretch));
          if (dist > layerRadius * wobble) continue;
          if (this.blocks.has(key(wx, y, wz))) continue;

          this.blocks.set(key(wx, y, wz), dy === 0 ? B.GRASS : B.STONE);
          island.blocks += 1;
          island.minY = Math.min(island.minY, y);
          island.maxY = Math.max(island.maxY, y);
        }
      }
    }
    this.islands.push(island);
  }

  /** Highest solid block in a column inside a vertical window. */
  topInColumn(x, z, fromY, toY) {
    for (let y = fromY; y >= toY; y -= 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return null;
  }

  bottomInColumn(x, z, fromY, toY) {
    for (let y = toY; y <= fromY; y += 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return null;
  }

  topAt(x, z) {
    return this.topInColumn(x, z, 70, -30);
  }

  undersideAt(x, z) {
    return this.bottomInColumn(x, z, 70, -30);
  }

  plantGroves() {
    const groves = [
      { island: 0, dx: -3, dz: -3, height: 4 },
      { island: 1, dx: 2, dz: 1, height: 3 },
      { island: 3, dx: 2, dz: 2, height: 4 },
      { island: 4, dx: 3, dz: 1, height: 3 },
      { island: 6, dx: -2, dz: 1, height: 4 },
    ];

    for (const grove of groves) {
      const isle = this.islands[grove.island];
      const gx = Math.round(isle.cx + grove.dx);
      const gz = Math.round(isle.cz + grove.dz);
      const ground = this.topInColumn(gx, gz, isle.topY + 2, isle.minY);
      if (ground === null) continue;

      for (let h = 1; h <= grove.height; h += 1) {
        if (!this.blocks.has(key(gx, ground + h, gz))) {
          this.set(gx, ground + h, gz, B.WOOD);
        }
      }
      const crownY = ground + grove.height + 1;
      for (let dy = -1; dy <= 2; dy += 1) {
        const r = dy === 2 ? 1 : dy === 1 ? 2 : 2;
        for (let dx = -r; dx <= r; dx += 1) {
          for (let dz = -r; dz <= r; dz += 1) {
            if (dx * dx + dz * dz > r * r + 1) continue;
            if (dx === 0 && dz === 0 && dy <= 0) continue;
            const wx = gx + dx;
            const wy = crownY + dy;
            const wz = gz + dz;
            if (!this.blocks.has(key(wx, wy, wz))) this.set(wx, wy, wz, B.LEAVES);
          }
        }
      }
    }
  }

  /** Stone stalactites give the undersides something to walk and look at. */
  hangRoots() {
    for (const isle of this.islands) {
      const spikes = 5 + Math.floor(this.rng() * 4);
      for (let s = 0; s < spikes; s += 1) {
        const angle = this.rng() * Math.PI * 2;
        const dist = isle.radius * (0.52 + this.rng() * 0.34);
        const rx = Math.round(isle.cx + Math.cos(angle) * dist);
        const rz = Math.round(isle.cz + Math.sin(angle) * dist * isle.stretch);
        const bottom = this.bottomInColumn(rx, rz, isle.topY, isle.minY - 4);
        if (bottom === null) continue;
        const length = 1 + Math.floor(this.rng() * 3);
        for (let i = 1; i <= length; i += 1) {
          const wy = bottom - i;
          if (this.blocks.has(key(rx, wy, rz))) continue;
          this.set(rx, wy, rz, B.STONE);
          isle.minY = Math.min(isle.minY, wy);
        }
      }
    }
  }

  paintCloud(cx, cz, topY, sx, sz) {
    const rx = sx / 2;
    const rz = sz / 2;
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
      for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz += 1) {
        if (Math.abs(dx) === Math.ceil(rx) && Math.abs(dz) === Math.ceil(rz)) continue;
        const wx = cx + dx;
        const wz = cz + dz;
        if (!this.blocks.has(key(wx, topY, wz))) this.set(wx, topY, wz, B.CLOUD);
      }
    }
  }

  /** Stepping clouds between the low isle and the high one. */
  addCloudShelves() {
    this.paintCloud(-1, 16, 23, 3, 3);
    this.paintCloud(-4, 15, 24, 3, 3);
    this.paintCloud(-6, 14, 25, 3, 3);
  }

  /** Unreachable drifts far from the play space, for depth in the sky. */
  addDistantDrifts() {
    this.paintCloud(-42, -6, 12, 7, 3);
    this.paintCloud(40, -20, 9, 6, 2);
    this.paintCloud(-30, 40, 10, 5, 2);
  }

  placeCrystals() {
    for (const spot of CRYSTAL_SPOTS) {
      const isle = this.islands[spot.island];
      const x = Math.round(isle.cx + spot.dx);
      const z = Math.round(isle.cz + spot.dz);
      let y;
      if (spot.side === 'top') {
        const top = this.topInColumn(x, z, isle.topY + 3, isle.minY);
        if (top === null) continue;
        y = top + 1;
        // A tree crown may have grown here; lift the crystal clear of it.
        while (this.blocks.has(key(x, y, z))) y += 1;
      } else {
        const bottom = this.bottomInColumn(x, z, isle.topY, isle.minY - 6);
        if (bottom === null) continue;
        // Hanging crystals dangle a couple of blocks below the crust so a
        // walker on the underside meets them at eye level.
        y = bottom - 2;
      }
      this.set(x, y, z, B.CRYSTAL);
      this.crystals.push({
        id: this.crystals.length,
        x,
        y,
        z,
        island: isle.name,
        side: spot.side,
        collected: false,
      });
    }
  }

  /**
   * Make the block total exact. Under budget, grow stone needles downward
   * from existing stone; over budget, shave the deepest stone. Deterministic.
   */
  normalise(target) {
    const stones = [];
    for (const [k, type] of this.blocks) {
      if (type !== B.STONE) continue;
      const [x, y, z] = k.split(',').map(Number);
      stones.push({ x, y, z });
    }
    stones.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);

    if (this.blocks.size < target) {
      let cursor = 0;
      let guard = 0;
      while (this.blocks.size < target && guard < 12000) {
        guard += 1;
        if (cursor >= stones.length) cursor = 0;
        const c = stones[cursor];
        cursor += 1;
        const below = key(c.x, c.y - 1, c.z);
        if (this.blocks.has(below)) continue;
        // Do not bury a hanging crystal.
        if (this.get(c.x, c.y - 1, c.z) === B.CRYSTAL) continue;
        this.blocks.set(below, B.STONE);
        stones.push({ x: c.x, y: c.y - 1, z: c.z });
      }
    } else if (this.blocks.size > target) {
      // Deepest first, never grass and never a crystal.
      for (let i = 0; i < stones.length && this.blocks.size > target; i += 1) {
        const c = stones[i];
        if (this.get(c.x, c.y, c.z) !== B.STONE) continue;
        this.blocks.delete(key(c.x, c.y, c.z));
      }
    }
  }

  computeBounds() {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const isle of this.islands) {
      minY = Math.min(minY, isle.minY);
      maxY = Math.max(maxY, isle.maxY);
    }
    this.minY = minY;
    this.maxY = maxY;
  }

  setSpawn() {
    const sx = 0;
    const sz = 5;
    const top = this.topInColumn(sx, sz, this.maxY + 2, this.minY) ?? 24;
    this.spawn = { x: sx + 0.5, y: top + 1 + 0.9 + 0.002, z: sz + 0.5 };
  }

  /** Island metadata used by the HUD and staging. */
  islandByName(name) {
    return this.islands.find((i) => i.name === name) ?? null;
  }

  uncollectedCrystals() {
    return this.crystals.filter((c) => !c.collected);
  }

  /** Tint helper shared by staging code for a pleasant skyline. */
  columnHash(x, z) {
    return hash3(x, 0, z);
  }

  blockName(x, y, z) {
    return BLOCK_INFO[this.get(x, y, z)]?.name ?? 'Air';
  }
}
