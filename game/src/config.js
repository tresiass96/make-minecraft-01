// Skyfall Isles — shared constants and the block palette.
// Every block type is original to this game; nothing here is drawn from
// another voxel game's art or names.

export const SEED = 7;

// Block ids. Air is 0 so a missing voxel is simply air.
export const B = Object.freeze({
  AIR: 0,
  GRASS: 1,
  STONE: 2,
  WOOD: 3,
  LEAVES: 4,
  CRYSTAL: 5,
  CLOUD: 6,
});

// Palette used by the mesher. Each entry has a face colour and a side colour
// so grass reads as green on top and dark earth on its cliff faces.
export const BLOCK_INFO = Object.freeze({
  [B.GRASS]: {
    name: 'Sod',
    top: [0.32, 0.58, 0.31],
    side: [0.35, 0.27, 0.20],
    bottom: [0.36, 0.28, 0.22],
    placeable: true,
  },
  [B.STONE]: {
    name: 'Slate',
    top: [0.50, 0.51, 0.58],
    side: [0.45, 0.46, 0.54],
    bottom: [0.45, 0.46, 0.56],
    placeable: true,
  },
  [B.WOOD]: {
    name: 'Timber',
    top: [0.62, 0.47, 0.28],
    side: [0.38, 0.26, 0.17],
    bottom: [0.33, 0.23, 0.16],
    placeable: true,
  },
  [B.LEAVES]: {
    name: 'Canopy',
    top: [0.24, 0.52, 0.34],
    side: [0.18, 0.43, 0.28],
    bottom: [0.15, 0.36, 0.24],
    placeable: false,
  },
  [B.CRYSTAL]: {
    name: 'Sky-crystal',
    top: [0.32, 0.90, 1.0],
    side: [0.22, 0.80, 0.96],
    bottom: [0.28, 0.86, 1.0],
    placeable: false,
  },
  [B.CLOUD]: {
    name: 'Cloud',
    top: [0.96, 0.94, 0.99],
    side: [0.86, 0.85, 0.95],
    bottom: [0.72, 0.71, 0.86],
    placeable: false,
  },
});

// Keys 1–3 cycle these three buildable blocks.
export const PLACEABLE = Object.freeze([B.GRASS, B.STONE, B.WOOD]);

export const WORLD = Object.freeze({
  targetBlocks: 3190,
  islandCount: 7,
  crystalCount: 10,
  seed: SEED,
  voidY: -26,
  ceilingY: 86,
});

export const PLAYER = Object.freeze({
  halfWidth: 0.3,
  halfHeight: 0.9,
  eyeOffset: 0.72,
  walkSpeed: 5.4,
  airControl: 5.0,
  jumpSpeed: 8.6,
  gravity: 27,
  maxFall: 34,
  mouseSensitivity: 0.0023,
  pitchLimit: 1.48,
});

export const GAME = Object.freeze({
  timeLimit: 300,
  lives: 3,
  reach: 6.5,
  collectRadius: 1.8,
});

export const UI = Object.freeze({
  timerWarn: 45,
});
