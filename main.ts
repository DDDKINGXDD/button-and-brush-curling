// Hand-in program for Button & Brush.
// Copies the static game and its screenshots to the output directory and
// writes the dossier the judge reads, built by the kit's own library.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The caps this bounty gates on: dossier text, screenshots and game tree.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(repoRoot, dossierCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Button & Brush handed in: game, screenshots and a ${dossier.length}-byte dossier.`);
