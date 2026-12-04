import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const SCORER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryAssets(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  const gameSrc = join(sourceDir, 'game');
  const gameDst = join(targetDir, 'game');
  cpSync(gameSrc, gameDst, { recursive: true });

  const shotsSrc = join(sourceDir, 'screenshots');
  const shotsDst = join(targetDir, 'screenshots');
  mkdirSync(shotsDst, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDst, { recursive: true });
  }
}

function main(): void {
  copyEntryAssets(REPO_ROOT, OUTPUT_DIR);
  try {
    const dossierJson = buildDossier(OUTPUT_DIR, SCORER_CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierJson);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts dossier check failed: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
