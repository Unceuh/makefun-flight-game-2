// Hand-in program for Nusantara Sky Courier (best flight game bounty).
// Copies the playable game and its screenshots to the output directory and
// writes the dossier the judge reads, using the kit's own dossier builder.
// The game itself is static canvas JavaScript under game/ — no build step,
// no network — so the dossier is the whole hand-in beside the screenshots.

import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (const part of ['game', 'screenshots']) {
  const from = join(here, part);
  if (!existsSync(from)) {
    console.error(`main.ts: missing ${part}/ beside main.ts`);
    process.exit(1);
  }
  mkdirSync(join(out, part), { recursive: true });
  cpSync(from, join(out, part), { recursive: true });
}

// The gate's own caps: dossier text 160 KiB, at most 4 screenshots of
// 256 KiB, game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`dossier.json written (${dossier.length} bytes)`);
