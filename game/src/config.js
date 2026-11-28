// Skyfall Isles: all tuning numbers, block kinds and colours in one place.
// Distances are in blocks, times in seconds, and the mood is a late dusk.

export const TITLE = 'Skyfall Isles';
export const TAGLINE = 'Seven shattered isles hang over nothing. Up is yours to choose.';
export const DEFAULT_SEED = 7;
export const STEP = 1 / 60;

/** One run: three lives, five minutes, ten crystals to bring home. */
export const RUN = {
  lives: 3,
  seconds: 300,
  gravity: 26,
  jump: 9.1,
  flipLock: 0.35,
  terminal: 26,
};

export const PLAYER = { half: 0.3, height: 1.7, eye: 1.46, speed: 5.4, reach: 6.5 };

export const WORLD = {
  islands: 7,
  spread: 26,
  spawnY: 7,
  crystals: 10,
  chunk: 16,
  voidLow: -16,
  voidHigh: 46,
};

export const PALETTE = {
  skyTop: '#241d3d',
  skyMid: '#6d4f74',
  skyLow: '#f0a17a',
  fog: '#6b5273',
  moss: '#7cab58',
  stone: '#7b7683',
  bark: '#8a5c3d',
  frond: '#4d8b5f',
  crystal: '#a8f4ff',
  cloud: '#f1e6ef',
  glow: '#d8b4ff',
};

/** Block kinds: `solid` blocks always stop a walker, `shade` tints a face. */
export const BLOCKS = {
  grass: { label: 'Moss', color: PALETTE.moss },
  stone: { label: 'Stone', color: PALETTE.stone },
  wood: { label: 'Bark', color: PALETTE.bark },
  leaves: { label: 'Frond', color: PALETTE.frond },
  crystal: { label: 'Sky-crystal', color: PALETTE.crystal },
  cloud: { label: 'Cloud', color: PALETTE.cloud },
};

/** What the player carries, unlimited, in hotbar order (keys 1 to 3). */
export const HOTBAR = ['stone', 'wood', 'cloud'];

/** Face brightness: the top catches the dusk light, undersides stay cool. */
export const FACE_SHADE = { top: 1, bottom: 0.62, x: 0.85, z: 0.72 };
