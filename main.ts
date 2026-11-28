// Hand in Skyfall Isles (Node 22, standard library only). The game is the static game/
// directory beside this file: game/index.html plus its ES modules, with three.js vendored
// under game/vendor/, so it opens in a desktop browser and plays with no network request.
// This program copies game/ and screenshots/ to /output and writes /output/dossier.json,
// the summary the judge reads, with the kit's vendored make.fun library. MAKEFUN_OUTPUT_DIR
// stands in for /output outside the grader:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Screenshots were staged with ?shot=start|play|flip|end&seed=7 and captured from that
// running game in headless Chromium; shots.json records the scene each one came from.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps: game/ at most 993 entries and 48 MiB with paths under 1000 bytes,
// 4 screenshots of at most 256 KiB each, and 160 KiB of dossier text.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
