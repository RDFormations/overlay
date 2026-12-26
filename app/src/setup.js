// Page Configuration (setup.html) : lecture / écriture de config.json depuis le navigateur.
// Les secrets (clés, jetons, mots de passe) ne repartent JAMAIS vers le navigateur :
// la page reçoit seulement « rempli / vide ». Un champ secret laissé vide garde l'ancienne valeur.
import { extractToken, BAD_TOKEN } from './tunnel.js';
import { readFile, writeFile, readdir, stat, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ROOT } from './config.js';
import { findCloudflared } from './tunnel.js';
import { backupFile } from './filebackup.js';
import { SL_URL, buildStreamlabsUrl, splitStreamlabsUrl, ownAddresses } from './regie/streamlabs-url.js';

export const CONFIG_FILE = () => process.env.OVERLAY_CONFIG_FILE || join(ROOT, 'config.json');
export const REGLAGES_BACKUP_DIR = () => join(dirname(CONFIG_FILE()), 'data', 'backups', 'reglages');

async function readRaw() {
  const f = CONFIG_FILE();
  const base = JSON.parse(await readFile(join(ROOT, 'config.example.json'), 'utf8'));
  if (!existsSync(f)) return base;
  let txt;
  try {
    txt = (await readFile(f, 'utf8')).replace(/^\uFEFF/, '');
    return { ...base, ...JSON.parse(txt) };
  } catch (e) {
    // Jamais remplacer un config.json qu'on n'arrive pas à lire : on s'arrête et on le dit.
    const copy = txt != null ? backupFile(f, REGLAGES_BACKUP_DIR(), 'config-illisible') : null;
    throw new Error(`config.json est illisible (${e.message.slice(0, 80)}). Rien n'a été enregistré.${copy ? ` Une copie est dans ${copy}.` : ''} Corrige le fichier ou renomme-le, puis recommence.`);
  }
}

const isSet = (v) => typeof v === 'string' && v.trim() !== '' && !/^change-moi/.test(v);

export async function publicConfig() {
  const c = await readRaw();
  return {
    twitchChannel: c.twitchChannel || '',
    streamerName: c.streamerName || '',
    cs2CfgDir: /XXXXXXXX/.test(c.cs2CfgDir || '') ? '' : c.cs2CfgDir || '',
    cs2GsiDir: c.cs2GsiDir || '',
    faceitApiKey: isSet(c.faceitApiKey),
    leetifyApiKey: isSet(c.leetifyApiKey),
    gsiToken: isSet(c.gsiToken),
    obs: { url: c.obs?.url || 'ws://127.0.0.1:4455', password: isSet(c.obs?.password) },
    streamlabs: { url: c.streamlabs?.url || SL_URL, ...splitStreamlabsUrl(c.streamlabs?.url), token: isSet(c.streamlabs?.token) },
    ownAddresses: ownAddresses(),
    tunnel: { mode: c.tunnel?.mode || 'aucun', url: c.tunnel?.url || '', token: isSet(c.tunnel?.token), exe: c.tunnel?.exe || '' },
    port: c.port || 4177,
    publicPort: c.publicPort || 4178,
    update: { repo: c.update?.repo || 'RDFormations/overlay', branch: c.update?.branch || 'main', token: isSet(c.update?.token), auto: !!c.update?.auto },
    platform: process.platform,
    configExists: existsSync(CONFIG_FILE()),
  };
}

const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const cleanUrl = (u) => {
  const s = str(u).replace(/\/+$/, '');
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

// patch = champs à changer ; patch.clear = liste de secrets à vider (ex. ["faceitApiKey", "obs.password"])
// Une écriture à la fois : les jetons Twitch se renouvellent tout seuls pendant que la page peut enregistrer.
let queue = Promise.resolve();
export function saveConfig(patch = {}, opts = {}) {
  const run = queue.then(() => writeConfig(patch, opts));
  queue = run.catch(() => {});
  return run;
}
// opts.twitch, opts.nightbot, opts.spotify, opts.phone : jetons et code, écrits par le serveur seulement (jamais depuis la page), sans copie de sauvegarde à chaque renouvellement
async function writeConfig(patch, { twitch, nightbot, spotify, phone } = {}) {
  const c = await readRaw();
  c.obs = { ...(c.obs || {}) };
  c.streamlabs = { ...(c.streamlabs || {}) };
  c.tunnel = { mode: 'aucun', token: '', url: '', exe: '', ...(c.tunnel || {}) };
  c.update = { repo: 'RDFormations/overlay', branch: 'main', token: '', ...(c.update || {}) };
  const port = (v, def) => { const n = Number(v); return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : def; };
  if ('port' in patch) c.port = port(patch.port, c.port || 4177);
  if ('publicPort' in patch) c.publicPort = port(patch.publicPort, c.publicPort || 4178);
  if (c.port === c.publicPort) throw new Error('Les deux ports doivent être différents.');
  const plain = { twitchChannel: (v) => str(v, 40).toLowerCase().replace(/^#/, ''), streamerName: (v) => str(v, 40), cs2CfgDir: str, cs2GsiDir: str };
  for (const [k, f] of Object.entries(plain)) if (k in patch) c[k] = f(patch[k]);
  // Secrets : seulement si une nouvelle valeur est tapée
  const secret = (obj, key, v, transform = (x) => str(x, 4000)) => { if (typeof v === 'string' && v.trim()) obj[key] = transform(v); };
  secret(c, 'faceitApiKey', patch.faceitApiKey);
  secret(c, 'leetifyApiKey', patch.leetifyApiKey);
  if (patch.obs) {
    if ('url' in patch.obs) c.obs.url = str(patch.obs.url) || 'ws://127.0.0.1:4455';
    secret(c.obs, 'password', patch.obs.password);
  }
  if (patch.streamlabs) {
    const { host, port: slPort } = patch.streamlabs;
    if (host !== undefined || slPort !== undefined) {
      const cur = splitStreamlabsUrl(c.streamlabs.url);
      const next = buildStreamlabsUrl(host ?? cur.host, slPort ?? cur.port);
      const n = splitStreamlabsUrl(next);
      // rien changé : on garde l'adresse telle quelle (chemin personnalisé compris)
      if (!c.streamlabs.url || n.host !== cur.host || n.port !== cur.port) c.streamlabs.url = next;
    }
    secret(c.streamlabs, 'token', patch.streamlabs.token);
  }
  if (patch.tunnel) {
    if (['aucun', 'rapide', 'fixe'].includes(patch.tunnel.mode)) c.tunnel.mode = patch.tunnel.mode;
    if ('url' in patch.tunnel) c.tunnel.url = cleanUrl(patch.tunnel.url);
    if ('exe' in patch.tunnel) c.tunnel.exe = str(patch.tunnel.exe);
    // On accepte toute la commande copiée depuis Cloudflare : on n'en garde que le token (eyJ…).
    // Token faux ou coupé : on refuse, l'ancien reste.
    secret(c.tunnel, 'token', patch.tunnel.token, (v) => { const t = extractToken(v); if (!t) throw new Error(BAD_TOKEN); return t; });
  }
  if (patch.update) {
    if ('repo' in patch.update && /^[\w.-]+\/[\w.-]+$/.test(str(patch.update.repo))) c.update.repo = str(patch.update.repo);
    if ('branch' in patch.update && /^[\w./-]+$/.test(str(patch.update.branch))) c.update.branch = str(patch.update.branch);
    if ('auto' in patch.update) c.update.auto = !!patch.update.auto;
    secret(c.update, 'token', patch.update.token);
  }
  for (const path of Array.isArray(patch.clear) ? patch.clear : []) {
    const [a, b] = String(path).split('.');
    if (b && c[a] && ['obs', 'streamlabs', 'tunnel', 'update'].includes(a) && ['password', 'token'].includes(b)) c[a][b] = '';
    else if (['faceitApiKey', 'leetifyApiKey'].includes(a)) c[a] = '';
  }
  if (twitch) c.twitch = { clientId: twitch.clientId || '', accessToken: twitch.accessToken || '', refreshToken: twitch.refreshToken || '' };
  if (nightbot) c.nightbot = Object.fromEntries(['clientId', 'clientSecret', 'accessToken', 'refreshToken'].map((k) => [k, nightbot[k] || '']));
  if (spotify) c.spotify = Object.fromEntries(['clientId', 'accessToken', 'refreshToken'].map((k) => [k, spotify[k] || '']));
  if (phone) c.phone = { on: !!phone.on, port: phone.port, code: phone.code, key: phone.key };
  if (!isSet(c.gsiToken)) c.gsiToken = randomBytes(16).toString('hex');
  const f = CONFIG_FILE();
  const out = JSON.stringify(c, null, 2);
  const before = existsSync(f) ? await readFile(f, 'utf8') : null;
  if (before !== out) {
    if (before != null && !twitch && !nightbot && !spotify && !phone) backupFile(f, REGLAGES_BACKUP_DIR(), 'config'); // copie avant chaque changement
    await writeFile(f + '.tmp', out);
    await rename(f + '.tmp', f);
  }
  return c;
}

// ---------- Détection de Steam / CS2 (Windows) ----------
const run = (cmd, args, timeout = 10_000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout)));
});

export async function detectCs2() {
  if (process.platform !== 'win32') throw new Error('Détection automatique : Windows seulement.');
  const reg = await run('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath']);
  let steam = (reg.match(/SteamPath\s+REG_SZ\s+(.+)/) || [])[1]?.trim().replace(/\//g, '\\');
  if (!steam) steam = join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam');
  const libs = [steam];
  try {
    const vdf = await readFile(join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.push(m[1].replace(/\\\\/g, '\\'));
  } catch {}
  let gsiDir = '';
  for (const l of libs) {
    const d = join(l, 'steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'csgo', 'cfg');
    if (existsSync(d)) { gsiDir = d; break; }
  }
  let cfgDir = '';
  let newest = 0;
  try {
    for (const id of await readdir(join(steam, 'userdata'))) {
      const d = join(steam, 'userdata', id, '730', 'local', 'cfg');
      if (!existsSync(d)) continue;
      const t = (await stat(d)).mtimeMs;
      if (t > newest) { newest = t; cfgDir = d.replace(/\\/g, '/'); }
    }
  } catch {}
  return { steam, gsiDir, cfgDir };
}

export async function writeGsi() {
  const c = await readRaw();
  if (!c.cs2GsiDir || !existsSync(c.cs2GsiDir)) throw new Error('Dossier cfg de CS2 inconnu : clique d’abord « Détecter automatiquement ».');
  if (!isSet(c.gsiToken)) throw new Error('Enregistre d’abord la configuration (le mot de passe GSI est créé à ce moment-là).');
  const tpl = await readFile(join(ROOT, 'cs2', 'gamestate_integration_overlay.cfg'), 'utf8');
  const out = tpl.replace(/"token"\s+"[^"]*"/, `"token" "${c.gsiToken}"`).replace(/127\.0\.0\.1:4177/, `127.0.0.1:${c.port || 4177}`);
  await writeFile(join(c.cs2GsiDir, 'gamestate_integration_overlay.cfg'), out);
  return { file: join(c.cs2GsiDir, 'gamestate_integration_overlay.cfg') };
}

// ---------- cloudflared ----------
export async function installCloudflared() {
  if (process.platform !== 'win32') throw new Error('Installation automatique : Windows seulement. Télécharge cloudflared sur GitHub.');
  const found = () => { const p = findCloudflared(); return p !== 'cloudflared' ? p : ''; };
  let exe = found();
  if (!exe) {
    const ok = await run('winget', ['install', '-e', '--id', 'Cloudflare.cloudflared', '--accept-source-agreements', '--accept-package-agreements', '--silent'], 300_000);
    if (!ok && !found()) throw new Error('winget n’a pas pu installer cloudflared. Utilise le bouton « Télécharger cloudflared ».');
    exe = found();
  }
  if (!exe) throw new Error('cloudflared installé mais introuvable : redémarre le PC, puis réessaie.');
  await saveConfig({ tunnel: { exe } });
  return { exe };
}
