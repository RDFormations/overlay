// Sauvegarde / restauration des scènes Streamlabs Desktop.
// Deux copies à chaque sauvegarde, dans app/data/backups/streamlabs-AAAAMMJJ-HHMMSS/ :
//  - SceneCollections/ : copie exacte des fichiers de Streamlabs (%APPDATA%\slobs-client\SceneCollections),
//    c'est elle qu'on remet en place pour restaurer ;
//  - api-snapshot.json : la collection active lue par l'API (scènes, sources, réglages), lisible à l'œil.
import { cp, rm, mkdir, readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import net from 'node:net';
import { ROOT } from '../config.js';

export const backupDir = () => process.env.OVERLAY_BACKUP_DIR || join(ROOT, 'data', 'backups');
export const slobsDir = () => (process.env.APPDATA ? join(process.env.APPDATA, 'slobs-client', 'SceneCollections') : null);

const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

async function apiSnapshot(sl) {
  const call = (m, r, a) => sl.call(m, r, a);
  const collection = await call('activeCollection', 'SceneCollectionsService').catch(() => null);
  const scenes = sl.getScenes ? await sl.getScenes() : (await call('getScenes', 'ScenesService')) || [];
  const sources = (await call('getSources', 'SourcesService')) || [];
  const out = { collection: collection?.name || null, scenes: [], sources: [] };
  for (const s of scenes) {
    const items = (await call('getItems', s.resourceId || `Scene["${s.id}"]`).catch(() => [])) || [];
    out.scenes.push({ id: s.id, name: s.name, items: items.map((i) => ({ sourceId: i.sourceId, name: i.name, visible: i.visible, transform: i.transform })) });
  }
  for (const s of sources) {
    const settings = await call('getSettings', s.resourceId || `Source["${s.id}"]`).catch(() => null);
    out.sources.push({ id: s.id, name: s.name, type: s.type, settings });
  }
  return out;
}

export async function backupStreamlabs({ sl, label = 'manuel' } = {}) {
  const name = `streamlabs-${stamp()}-${label.replace(/[^a-z0-9-]/gi, '')}`;
  const dir = join(backupDir(), name);
  const src = slobsDir();
  if (!(src && existsSync(src)) && !sl?.connected) throw new Error('Rien à sauvegarder : Streamlabs n’est pas ouvert et ses fichiers sont introuvables.');
  await mkdir(dir, { recursive: true });
  const done = [];
  if (src && existsSync(src)) {
    await cp(src, join(dir, 'SceneCollections'), { recursive: true });
    done.push('fichiers des collections de scènes');
  }
  if (sl?.connected) {
    try {
      await writeFile(join(dir, 'api-snapshot.json'), JSON.stringify(await apiSnapshot(sl), null, 2));
      done.push('instantané de la collection active');
    } catch (e) {
      // Limite de Streamlabs : les fichiers copiés suffisent à restaurer. Sans eux, pas de sauvegarde.
      if (!e.limited || !done.length) { await rm(dir, { recursive: true, force: true }); throw e; }
    }
  }
  if (!done.length) throw new Error('Rien à sauvegarder : Streamlabs n’est pas ouvert et ses fichiers sont introuvables.');
  await writeFile(join(dir, 'info.json'), JSON.stringify({ date: new Date().toISOString(), label, contents: done }, null, 2));
  return { name, contents: done };
}

export async function listBackups() {
  if (!existsSync(backupDir())) return [];
  const out = [];
  for (const name of await readdir(backupDir())) {
    if (!name.startsWith('streamlabs-')) continue;
    const dir = join(backupDir(), name);
    let info = {};
    try { info = JSON.parse(await readFile(join(dir, 'info.json'), 'utf8')); } catch { info = { date: (await stat(dir)).mtime.toISOString() }; }
    out.push({ name, date: info.date, label: info.label || '', contents: info.contents || [], restorable: existsSync(join(dir, 'SceneCollections')) });
  }
  return out.sort((a, b) => (a.name < b.name ? 1 : -1));
}

// Streamlabs écoute-t-il encore ? (il réécrirait ses fichiers en se fermant)
export async function streamlabsRunning(port = 59650) {
  return (await Promise.all(['127.0.0.1', '::1'].map((h) => answers(h, port)))).some(Boolean);
}
function answers(host, port) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
    s.setTimeout(1500, () => { s.destroy(); resolve(false); });
  });
}

export async function restoreStreamlabs(name, port) {
  if (!/^streamlabs-[\w-]+$/.test(name)) throw new Error('sauvegarde inconnue');
  const from = join(backupDir(), name, 'SceneCollections');
  const to = slobsDir();
  if (!existsSync(from)) throw new Error('Cette sauvegarde ne contient pas les fichiers de Streamlabs (seulement un instantané).');
  if (!to) throw new Error('Dossier de Streamlabs introuvable (Windows seulement).');
  if ((await streamlabsRunning()) || (port && port !== 59650 && (await streamlabsRunning(port)))) throw new Error('Ferme complètement Streamlabs Desktop avant de restaurer, sinon il réécrit ses fichiers en se fermant.');
  const safety = existsSync(to) ? await backupStreamlabs({ label: 'avant-restauration' }) : null;
  await cp(from, to, { recursive: true, force: true });
  return { restored: name, safety: safety?.name || null };
}
