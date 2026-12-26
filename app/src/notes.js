// Nouveautés à montrer après une mise à jour : tout ce qui est arrivé depuis la version que le streamer avait
// quand il a lu les nouveautés pour la dernière fois, même s'il a fait plusieurs mises à jour entre-temps.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './config.js';
import { installedVersion, parseVersion } from './update.js';
import { NOTES, notesSince } from '../shared/patchnotes.js';

// Première fois avec cette page : la version d'avant est dans la copie faite par la dernière mise à jour
export function versionBefore(dir = join(ROOT, 'data', 'backups')) {
  let list = [];
  try { list = readdirSync(dir).filter((f) => /^maj-\d{8}-\d{6}$/.test(f)).sort().reverse(); } catch {}
  for (const d of list.slice(0, 1)) {
    try { const v = parseVersion(readFileSync(join(dir, d, 'remplaces', 'app', 'version.txt'), 'utf8')); if (v) return v; } catch {}
    try { const v = JSON.parse(readFileSync(join(dir, d, 'installed.json'), 'utf8')); if (v?.sha && v.date) return v; } catch {}
  }
  return null;
}

const short = (v) => v && { sha: v.sha, date: v.date };
// n = settings.data.notes : { from, version, read }
export function startNotes(n, version, before) {
  if (!version || n.version?.sha === version.sha) return false;
  const old = n.version || short(before);
  if (n.read || !n.from) n.from = old && old.sha !== version.sha ? old : null; // pas encore lu : on garde le départ plus ancien
  n.version = short(version);
  n.read = !n.from || !notesSince(n.from.date).length;
  return true;
}
export async function initNotes(settings) {
  if (startNotes(settings.data.notes, await installedVersion(), versionBefore())) settings.save();
}
export const unread = (n) => (n.read || !n.from ? 0 : notesSince(n.from.date).length);
export const notesStatus = (n) => ({ from: n.from, version: n.version, read: n.read, count: n.from ? notesSince(n.from.date).length : 0, total: NOTES.length });
