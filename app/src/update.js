// Mise à jour depuis GitHub, lancée depuis la page Configuration.
// Règle d'or : on ne touche JAMAIS à la configuration du streamer.
//  - fichiers protégés (jamais écrits) : app/config.json, tout app/data/ (réglages, comptes, sauvegardes),
//    app/public/preview-bg.jpg ;
//  - aucun fichier n'est supprimé ; un fichier identique n'est pas réécrit ;
//  - avant d'écrire quoi que ce soit, copie de config.json, de app/data/*.json et des fichiers remplacés
//    dans app/data/backups/maj-AAAAMMJJ-HHMMSS/.
// Les nouveaux réglages arrivent avec leurs valeurs par défaut (fusion au chargement), sans écraser les tiens.
import { readFile, writeFile, mkdir, copyFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, normalize, sep } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { ROOT } from './config.js';

export const INSTALL_ROOT = join(ROOT, '..'); // dossier qui contient Installer.bat et app/
const VERSION_FILE = () => join(ROOT, 'data', 'installed.json');

export function isProtected(rel) {
  const p = rel.replace(/\\/g, '/');
  return p === 'app/config.json' || p.startsWith('app/data/') || p === 'app/data' || p === 'app/public/preview-bg.jpg' || p.startsWith('.git/') || p.startsWith('app/node_modules/');
}

// ---------- lecture d'un ZIP (sans outil externe) ----------
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('archive ZIP illisible');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('archive ZIP abîmée');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? inflateRawSync(raw) : null;
    if (!data) throw new Error(`compression non gérée (${method}) pour ${name}`);
    files.push({ name, data });
  }
  return files;
}

// GitHub met tout dans un dossier « proprietaire-depot-sha/ » : on l'enlève
export function stripTop(files) {
  const tops = new Set(files.map((f) => f.name.split('/')[0]));
  const one = tops.size === 1 ? [...tops][0] + '/' : '';
  return files.map((f) => ({ ...f, rel: one && f.name.startsWith(one) ? f.name.slice(one.length) : f.name }));
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

// Applique les fichiers sur le dossier d'installation. Renvoie ce qui a été fait.
export async function applyFiles(files, { root = INSTALL_ROOT, backupDir } = {}) {
  const bdir = backupDir || join(root, 'app', 'data', 'backups', `maj-${stamp()}`);
  await mkdir(join(bdir, 'remplaces'), { recursive: true });
  // 1. copie de la configuration, quoi qu'il arrive
  const cfg = join(root, 'app', 'config.json');
  if (existsSync(cfg)) await copyFile(cfg, join(bdir, 'config.json'));
  const data = join(root, 'app', 'data');
  if (existsSync(data)) for (const f of await readdir(data)) if (f.endsWith('.json')) await copyFile(join(data, f), join(bdir, f));
  // 2. fichiers du ZIP
  const done = [];
  const out = { written: [], same: 0, skipped: [], backup: bdir };
  for (const f of stripTop(files)) {
    const rel = normalize(f.rel);
    if (!f.rel || rel.startsWith('..') || rel.includes(`${sep}..${sep}`) || /^[a-z]:|^[\\/]/i.test(f.rel)) { out.skipped.push(f.rel); continue; }
    if (isProtected(f.rel)) { out.skipped.push(f.rel); continue; }
    const dest = join(root, rel);
    const exists = existsSync(dest);
    if (exists) {
      const cur = await readFile(dest);
      if (cur.equals(f.data)) { out.same++; continue; }
      const b = join(bdir, 'remplaces', rel);
      await mkdir(dirname(b), { recursive: true });
      await writeFile(b, cur);
    }
    try {
      done.push({ dest, saved: exists ? join(bdir, 'remplaces', rel) : null });
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, f.data);
    } catch (e) {
      // Fichier bloqué, disque plein… : on remet tout comme avant, jamais une moitié de version
      const failed = [];
      for (const d of done.reverse()) {
        try { if (d.saved) await copyFile(d.saved, d.dest); else if (existsSync(d.dest)) await rm(d.dest); } catch { failed.push(d.dest); }
      }
      if (failed.length) throw new Error(`${f.rel} ne peut pas être écrit (${e.code || e.message}). À remettre à la main depuis ${bdir} : ${failed.join(', ')}`);
      throw new Error(`${f.rel} ne peut pas être écrit (${e.code || e.message}). La version d’avant a été remise en place.`);
    }
    out.written.push(f.rel);
  }
  return out;
}

// ---------- GitHub ----------
function gh(url, token, timeout = 60_000) {
  const headers = { 'User-Agent': 'overlay-cs2-maj', Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
}
const explain = (r, token) => {
  if (r.status === 404) return token ? 'Dépôt introuvable avec ce jeton GitHub.' : 'Dépôt introuvable : s’il est privé, ajoute un jeton GitHub en lecture seule (champ ci-dessous).';
  if (r.status === 401) return 'Jeton GitHub refusé.';
  if (r.status === 403) return 'GitHub limite les vérifications : réessaie dans quelques minutes.';
  return `GitHub répond ${r.status}`;
};

// GitHub remplit app/version.txt dans chaque ZIP (export-subst) : commit, date, titre.
export function parseVersion(txt) {
  const [sha, date, message] = txt.split(/\r?\n/);
  return /^[0-9a-f]{40}$/.test(sha) ? { sha, date, message: (message || '').slice(0, 120) } : null;
}
// Copie de travail git (développement) : pas de mise à jour automatique ni de bandeau
export const isGitCopy = () => existsSync(join(INSTALL_ROOT, '.git'));

export async function installedVersion() {
  try { const v = parseVersion(await readFile(join(ROOT, 'version.txt'), 'utf8')); if (v) return v; } catch {}
  try { return JSON.parse(await readFile(VERSION_FILE(), 'utf8')); } catch { return null; }
}

export async function checkUpdate({ repo, branch, token, timeout }) {
  const r = await gh(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`, token, timeout);
  if (!r.ok) throw new Error(explain(r, token));
  const c = await r.json();
  const installed = await installedVersion();
  return {
    installed,
    latest: { sha: c.sha, date: c.commit?.committer?.date || null, message: (c.commit?.message || '').split('\n')[0].slice(0, 120) },
    upToDate: installed?.sha === c.sha,
  };
}

export async function runUpdate({ repo, branch, token }) {
  const { latest } = await checkUpdate({ repo, branch, token });
  const r = await gh(`https://api.github.com/repos/${repo}/zipball/${latest.sha}`, token);
  if (!r.ok) throw new Error(explain(r, token));
  const files = readZip(Buffer.from(await r.arrayBuffer()));
  if (!files.some((f) => /\/app\/src\/server\.js$/.test(f.name))) throw new Error('Archive inattendue : mise à jour annulée, rien n’a été modifié.');
  const out = await applyFiles(files);
  await mkdir(dirname(VERSION_FILE()), { recursive: true });
  await writeFile(VERSION_FILE(), JSON.stringify({ sha: latest.sha, date: latest.date, message: latest.message, installedAt: new Date().toISOString() }, null, 2));
  return { ...out, latest };
}

// Au lancement, si l'option est cochée. N'empêche jamais l'appli de démarrer.
export async function autoUpdate(opts) {
  if (isGitCopy()) return false;
  try {
    const c = await checkUpdate({ ...opts, timeout: 6000 });
    if (c.upToDate) return false;
    console.log(`[maj] Nouvelle version : ${c.latest.message}. Installation…`);
    const r = await runUpdate(opts);
    console.log(`[maj] C'est à jour (${r.written.length} fichiers). Copie de sécurité : ${r.backup}`);
    return true;
  } catch (e) {
    console.warn(`[maj] Pas de mise à jour cette fois : ${e.message}`);
    return false;
  }
}
