// Hand in Skyfall Isles. The game beside this file is plain static files:
// game/index.html plus its ES modules, with three.js vendored as
// game/vendor/three.min.js, so a desktop browser plays it offline.
// This program copies game/ and screenshots/ to /output and writes
// /output/dossier.json, the source-and-screenshots summary the judge reads.
// MAKEFUN_OUTPUT_DIR stands in for /output outside the grader:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(output, { recursive: true });
cpSync(join(root, 'game'), join(output, 'game'), { recursive: true });

mkdirSync(join(output, 'screenshots'), { recursive: true });
const shots = join(root, 'screenshots');
if (existsSync(shots)) cpSync(shots, join(output, 'screenshots'), { recursive: true });

// The gate's caps: 160 KiB of dossier text, four screenshots of at most
// 256 KiB each, and game/ within 993 files and 48 MiB with short paths.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(output, 'dossier.json'), buildDossier(output, caps));
