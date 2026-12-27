// BotArena hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file to /output (or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json describing them.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

function list(dir: string): { path: string; bytes: number }[] {
  const rows: { path: string; bytes: number }[] = [];
  for (const name of readdirSync(dir, { recursive: true }) as string[]) {
    const p = join(dir, name);
    if (statSync(p).isFile()) rows.push({ path: relative(out, p), bytes: statSync(p).size });
  }
  return rows.sort((a, b) => a.path.localeCompare(b.path));
}
const files = [...list(join(out, 'game')), ...list(join(out, 'screenshots'))];
const dossier = JSON.stringify({
  app: 'BotArena',
  discipline: 'sealed-bid delivery orders, 30 orders x 2 legs, seats swapped',
  bots: ['Sprint', 'Marge', 'Taktik', 'Zufall-fix', 'Taktik v1', 'Taktik v2'],
  screens: ['arena', 'replay', 'leaderboard', 'version comparison', 'developer'],
  determinism: 'same seed + same bots => identical duel log and FNV-1a hash',
  files,
  filesSha256: createHash('sha256').update(JSON.stringify(files)).digest('hex'),
}, null, 2);
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`dossier.json written (${dossier.length} bytes, ${files.length} files)`);
