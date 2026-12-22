// Copies de sécurité des fichiers de réglages, avant toute écriture risquée.
// Rien n'est jamais supprimé sauf les plus vieilles copies d'un même fichier (on en garde KEEP).
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const KEEP = 20;
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

// Copie `file` dans `dir` sous le nom <prefixe>-AAAAMMJJ-HHMMSS.json. Renvoie le chemin, ou null.
export function backupFile(file, dir, prefix = basename(file, '.json')) {
  if (!existsSync(file)) return null;
  mkdirSync(dir, { recursive: true });
  let dest = join(dir, `${prefix}-${stamp()}.json`);
  for (let i = 2; existsSync(dest); i++) dest = join(dir, `${prefix}-${stamp()}-${i}.json`);
  copyFileSync(file, dest);
  prune(dir, prefix);
  return dest;
}

export function backupJson(data, dir, prefix) {
  mkdirSync(dir, { recursive: true });
  let dest = join(dir, `${prefix}-${stamp()}.json`);
  for (let i = 2; existsSync(dest); i++) dest = join(dir, `${prefix}-${stamp()}-${i}.json`);
  writeFileSync(dest, JSON.stringify(data, null, 2));
  prune(dir, prefix);
  return dest;
}

function prune(dir, prefix) {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d{8}-\\d{6}(-\\d+)?\\.json$`);
  const mine = readdirSync(dir).filter((f) => re.test(f)).sort();
  for (const f of mine.slice(0, Math.max(0, mine.length - KEEP))) rmSync(join(dir, f));
}
