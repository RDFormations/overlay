// Empreinte des pages servies : si elle change après un redémarrage, les pages déjà ouvertes
// (sources Navigateur de Streamlabs / OBS comprises) se rechargent toutes seules.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './config.js';

export function buildId(dirs = [join(ROOT, 'public'), join(ROOT, 'shared')]) {
  const h = createHash('sha1');
  for (const d of dirs) for (const f of readdirSync(d, { recursive: true }).map(String).sort()) {
    if (/\.(js|css|html)$/.test(f)) h.update(f).update(readFileSync(join(d, f)));
  }
  return h.digest('hex').slice(0, 12);
}
