// StarDrift: The Kepler Verge — a complete space exploration game for the
// make.fun "best space exploration game" bounty. This program hands the game
// in: it copies the static game/ folder and the screenshots/ folder from
// beside this file into the output directory, then builds the dossier.json
// the judge reads, using the vendored make.fun library and the scorer's caps.
//
// The game itself is plain static files (game/index.html and its ES module):
// fly a small ship through a procedurally generated star system, scan eight
// planets, land to recover their artifacts, manage fuel, and keep a log of
// everything found. No network, no libraries.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, as published in the kit's starter.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('handed in StarDrift: dossier written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('dossier refused:', err.message);
  process.exitCode = 1;
}
