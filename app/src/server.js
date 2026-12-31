// Serveur local. 127.0.0.1:4177 = overlay, control, state.json, GSI, SSE.
// 127.0.0.1:4178 = seulement /nightbot/*, à exposer en HTTPS (tunnel) pour Nightbot.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { loadConfig, ROOT } from './config.js';
import { Settings } from './settings.js';
import { Hub } from './hub.js';
import { nightbotReply, COMMANDS } from '../shared/nightbot.js';
import { startDemo } from './demo.js';
import { ALERTS, cleanAlert } from './audience.js';
import { cleanPrediction } from './predictions.js';
import { initNotes, notesStatus } from './notes.js';
import { acceptSocket } from './push.js';
import { GOALS, cleanGoal } from '../shared/goals.js';
import { parsePlaylist, playlistTitle } from './playlist.js';
import { THEMES, STYLES, PALETTES, customColors, styleId } from '../shared/themes.js';
import { OPTIONS, cleanOption, setOption } from '../shared/options.js';
import { Phone } from './phone.js';
import { examples } from './examples.js';
import { MAX_BANNERS, cleanBanner, isTaken } from '../shared/banners.js';
import { Tunnel } from './tunnel.js';
import { NightbotApi } from './nightbot-api.js';
import { splitStreamlabsUrl } from './regie/streamlabs-url.js';
import { resolveConnection, testConnection } from './regie/streamlabs-connect.js';
import { TRANSITIONS } from './regie/engine.js';
import { runStreamlabsSetup, withStreamlabs, MODES } from './regie/streamlabs-setup.js';
import { backupStreamlabs, listBackups, restoreStreamlabs } from './regie/streamlabs-backup.js';
import { publicConfig, saveConfig, detectCs2, writeGsi, installCloudflared } from './setup.js';
import { checkUpdate, runUpdate, installedVersion, isGitCopy } from './update.js';
import { buildId } from './build.js';
import { systemStatus, setAutostart, desktopShortcut } from './system.js';

const supervised = process.env.OVERLAY_SUPERVISED === '1';
// Redémarre le serveur (main.js le relance) une fois la réponse envoyée
function restartSoon() {
  if (!supervised) return false;
  setTimeout(() => { tunnel.stop(); process.exit(3); }, 400);
  return true;
}

const demo = process.argv.includes('--demo');
const config = loadConfig();
const settings = new Settings(demo ? join(ROOT, 'data', 'settings.demo.json') : undefined);
const hub = new Hub({ config, settings, demo, saveTwitch: (twitch) => saveConfig({}, { twitch }), saveSpotify: (spotify) => saveConfig({}, { spotify }) });
if (demo) startDemo(hub);
const nightbotApi = new NightbotApi({ config: demo ? {} : config, port: config.port, save: (nightbot) => saveConfig({}, { nightbot }) });
hub.nightbot = nightbotApi;
nightbotApi.on('change', () => hub.changed());
if (nightbotApi.connected) nightbotApi.look().catch(() => {});
const tunnel = new Tunnel({ config, publicPort: config.publicPort, demo });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };

function send(res, code, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
const json = (res, obj, code = 200) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

async function body(req, limit = 512 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('trop gros');
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function serveStatic(res, rel) {
  const shared = rel.startsWith('/shared/');
  const base = join(ROOT, shared ? 'shared' : 'public');
  const file = normalize(join(base, decodeURIComponent(shared ? rel.slice(7) : rel)));
  if (!file.startsWith(base + sep)) return send(res, 403, 'interdit');
  try {
    const data = await readFile(file);
    send(res, 200, data, TYPES[extname(file)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
  } catch {
    send(res, 404, 'introuvable');
  }
}

function nightbot(res, url) {
  const m = /^\/nightbot\/([a-z]+)(\.json)?$/.exec(url.pathname);
  if (!m || !COMMANDS.includes(m[1])) return send(res, 404, 'Commande inconnue.');
  const q = Object.fromEntries(url.searchParams);
  const text = nightbotReply(m[1], q, hub.delay.delayedState());
  if (m[2]) return json(res, { text });
  return send(res, 200, text);
}

// Les pages d'un autre site ne doivent pas pouvoir piloter le serveur local.
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try {
    const u = new URL(o);
    return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && Number(u.port) === config.port;
  } catch {
    return false;
  }
}

// Avant une action sur Streamlabs : teste ce que le streamer vient de saisir, puis l'enregistre
// et l'applique tout de suite (pas de redémarrage). Si le test échoue, rien n'est enregistré.
async function useConnection(b) {
  const conn = resolveConnection(b, config.streamlabs);
  await testConnection(conn);
  if (conn.url === config.streamlabs.url && conn.token === config.streamlabs.token) return;
  if (!demo) await saveConfig({ streamlabs: { host: conn.url, port: conn.port, token: conn.token } });
  config.streamlabs = { ...config.streamlabs, url: conn.url, token: conn.token };
  hub.regie.targets.streamlabs.reconfigure(conn);
}

if (!demo) await initNotes(settings).catch((e) => console.error(`[nouveautés] ${e.message}`));
const clients = new Set();
const feed = () => `event: feed\ndata: ${JSON.stringify(settings.data.live.events)}\n\n`;
const BUILD = buildId();

// Nouvelle version sur GitHub ? Au lancement puis toutes les 2 h : le panneau affiche un bandeau.
let updateInfo = { available: false, latest: null };
function setUpdateInfo(c) {
  updateInfo = { available: !c.upToDate, latest: c.latest };
  broadcast('update', updateInfo);
}
async function lookForUpdate() {
  try { setUpdateInfo(await checkUpdate(config.update)); } catch {} // pas d'Internet : on réessaiera
}
if (!demo && !isGitCopy()) {
  setTimeout(lookForUpdate, 3000).unref();
  setInterval(lookForUpdate, 2 * 3600_000).unref();
}
let updating = false;
hub.on('change', () => broadcast('state', hub.state()));
hub.on('feed', () => { for (const c of clients) if (c.wantsFeed) c.write(feed()); });
hub.on('regie', () => broadcast('regie', hub.regie.status()));
let sentUrl = '';
tunnel.on('change', (t) => {
  broadcast('tunnel', t);
  // Adresse temporaire changée : les commandes déjà dans Nightbot suivent
  if (t.state === 'on' && t.url && t.url !== sentUrl) { sentUrl = t.url; nightbotApi.moved(t.url); }
});
// Onglet chat : seulement vers les pages qui le demandent (?chat=1), pas vers l'overlay
hub.on('chatlog', (ev) => {
  const msg = `event: chat\ndata: ${JSON.stringify(ev)}\n\n`;
  for (const c of clients) if (c.wantsChat) c.write(msg);
});
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) c.write(msg);
}
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20_000).unref();

const actions = {
  async tunnelCheck() { await tunnel.check(); },
  // Relance une connexion, ou toutes celles qui sont réglées (« tout »)
  relaunch(b) {
    const one = (k) => (k === 'tunnel' ? tunnel.restart(loadConfig().tunnel) : hub.relaunch(k));
    if (b.what !== 'tout') return one(b.what);
    let done = 0;
    for (const k of ['tunnel', 'chat', 'obs', 'streamlabs', 'spotify']) { try { one(k); done++; } catch {} } // pas réglée : on passe
    if (!done) throw new Error('Aucune connexion à relancer.');
  },
  // ----- page Configuration
  async configGet() { return { config: { ...(await publicConfig()), browser: settings.data.web.browser }, demo, supervised, tunnel: tunnel.status() }; },
  async configSave(b) {
    if (demo) throw new Error('Mode démo : la configuration ne s’enregistre pas. Lance « Overlay CS2 » (pas Demo.bat).');
    const c = await saveConfig(b);
    // Port changé : le fichier GSI de CS2 doit viser le nouveau port
    if (c.port !== config.port && c.cs2GsiDir) await writeGsi().catch(() => {});
    return { saved: true, restarting: restartSoon() };
  },
  async restart() { return { restarting: restartSoon() }; },
  // ----- compte Twitch (clips). Les jetons ne repartent jamais vers la page.
  twitchStatus() { return { twitch: hub.twitchApi.status() }; },
  async twitchConnect(b) {
    if (demo) throw new Error('Pas de connexion Twitch en mode démo.');
    return { twitch: await hub.twitchApi.connect(b.clientId) };
  },
  async twitchDisconnect() { await hub.twitchApi.disconnect(); return { twitch: hub.twitchApi.status() }; },
  // ----- compte Nightbot : envoi des commandes
  async nightbotStatus(b) { if (b.look && nightbotApi.connected) await nightbotApi.look().catch(() => {}); return { nightbot: nightbotApi.status() }; },
  nightbotConnect(b) {
    if (demo) throw new Error('Pas de connexion Nightbot en mode démo.');
    return nightbotApi.connect(b);
  },
  // ----- compte Spotify : récompense « Choisir une musique »
  spotifyStatus() { return { spotify: hub.spotifyApi.status() }; },
  spotifyConnect(b) {
    if (demo) throw new Error('Pas de connexion Spotify en mode démo.');
    return hub.spotifyApi.connect(b);
  },
  async spotifyDisconnect() { await hub.spotifyApi.disconnect(); return { spotify: hub.spotifyApi.status() }; },
  // ----- page Live sur téléphone
  phoneStatus() { return { phone: phone.status() }; },
  phoneCode() { return { code: phone.c.code }; }, // seulement pour cette page, sur le PC
  async phoneSet(b) { return { phone: await phone.set(b) }; },
  // ----- réglages simples (shared/options.js)
  options(b) {
    for (const [path, v] of Object.entries(b)) if (Object.hasOwn(OPTIONS, path)) setOption(settings.data, path, cleanOption(path, v));
    settings.save();
    hub.changed();
  },
  async shout(b) { await hub.audience.shout(b.login); },
  async rewardDecide(b) { await hub.rewards.decide(String(b.id), !!b.ok); },
  momentTest(b) { examples(hub, String(b.kind)); },
  async nightbotDisconnect() { await nightbotApi.disconnect(); return { nightbot: nightbotApi.status() }; },
  async nightbotJoin() { await nightbotApi.join(); return { nightbot: nightbotApi.status() }; },
  async nightbotSync(b) {
    const result = await nightbotApi.sync({ host: tunnel.status().url || b.host, banners: settings.data.banner.items });
    // On retient le texte envoyé : s'il change ici, l'appli saura que la commande est la sienne
    for (const x of settings.data.banner.items) if (x.reply && x.command && !result.kept.includes(x.command)) x.sent = x.reply;
    settings.save();
    return { result, nightbot: nightbotApi.status() };
  },
  showRecap() { if (!hub.recap.last) throw new Error('Pas encore de récap : il se fait pendant ta prochaine game'); hub.showRecap(); },
  // ----- nouveautés après une mise à jour
  notesGet() { return { notes: notesStatus(settings.data.notes) }; },
  notesRead() { settings.data.notes.read = true; settings.save(); hub.changed(); },
  alertTest(b) { hub.audience.test(String(b.kind)); },
  // ----- prédiction Twitch (page Live)
  async predictionOpen() { if (demo) throw new Error('Pas de prédiction en mode démo.'); await hub.predictions.openNow(); return { predictions: hub.predictions.snapshot() }; },
  async predictionEnd(b) { await hub.predictions.decide(String(b.result)); return { predictions: hub.predictions.snapshot() }; },
  async playlistSet(b) {
    const url = String(b.url || '').trim() ? parsePlaylist(b.url) : '';
    settings.data.playlist = { url, title: url && !demo ? await playlistTitle(url) : '' };
    settings.save();
    hub.changed();
    return { playlist: settings.data.playlist };
  },
  clipNow() { hub.clips.manual(); },
  // ----- système et mises à jour
  async systemGet() { return { system: systemStatus(), version: await installedVersion() }; },
  async autostart(b) { return { system: await setAutostart(!!b.on) }; },
  async desktopShortcut() { return desktopShortcut(); },
  async updateCheck() {
    const c = await checkUpdate(config.update);
    if (!demo) setUpdateInfo(c);
    return c;
  },
  async updateRun() {
    if (demo) throw new Error('Pas de mise à jour en mode démo.');
    if (updating) throw new Error('Une mise à jour est déjà en cours.');
    updating = true;
    let out;
    try { out = await runUpdate(config.update); } finally { updating = false; }
    console.log(`[maj] ${out.written.length} fichier(s) mis à jour, ${out.same} identique(s). Copie de sécurité : ${out.backup}`);
    return { written: out.written.length, same: out.same, backup: out.backup, latest: out.latest, restarting: restartSoon() };
  },
  async detectCs2() { return detectCs2(); },
  async writeGsi() { return writeGsi(); },
  async installCloudflared() { return installCloudflared(); },
  // ----- Streamlabs : sauvegarde, scènes, restauration
  async slBackups() { return { backups: await listBackups() }; },
  async slBackup(b) {
    let note = '';
    try { await useConnection(b); } catch (e) { note = `${e.message} Seuls les fichiers de Streamlabs ont été copiés.`; }
    const client = hub.regie.targets.streamlabs;
    if (!note) return withStreamlabs({ config, client }, (sl) => backupStreamlabs({ sl, label: 'manuel' }));
    try { return { ...(await backupStreamlabs({ label: 'manuel' })), note }; } catch { throw new Error(note.replace(/ Seuls les.*$/, '')); }
  },
  // Teste l'adresse, le port et le jeton écrits dans la page, sans rien enregistrer ni modifier
  async slTest(b) { return testConnection(resolveConnection(b, config.streamlabs)); },
  async slRestore(b) { return restoreStreamlabs(String(b.name || ''), splitStreamlabsUrl(config.streamlabs.url).port); },
  // ----- pistes audio de Streamlabs (src/regie/audio.js)
  async audio() { return hub.regie.audio.state(); },
  async audioSet(b) { await hub.regie.audio.set({ id: String(b.id), muted: b.muted, volume: b.volume === undefined ? undefined : Number(b.volume) }); },
  async audioCut(b) { await hub.regie.audio.setCut({ scene: String(b.scene), track: String(b.track || ''), cut: !!b.cut }); },
  async audioOn(b) { await hub.regie.audio.toggle(b.on); },
  async setupStreamlabs(b) {
    const mode = MODES.includes(b.mode) ? b.mode : 'completer';
    await useConnection(b);
    const out = await runStreamlabsSetup({ config, settings: settings.data, client: hub.regie.targets.streamlabs, mode });
    for (const id of out.muted || []) hub.regie.audio.hold(id, false); // coupé pour de bon, pas pour une scène
    if (mode === 'audio') hub.regie.audio.refresh();
    console.log(`[streamlabs] ${mode} (sauvegarde ${out.backup}) :\n  ${out.report.join('\n  ')}${out.warn.length ? '\n  ' + out.warn.join('\n  ') : ''}`);
    return out;
  },

  async settings(b) {
    // Patch des champs que control.html a le droit de changer
    const s = settings.data;
    if (STYLES.some((t) => t.id === b.style)) s.style = b.style;
    if (THEMES.some((t) => t.id === b.theme)) s.theme = b.theme;
    if (b.palette && PALETTES[s.style]?.some((p) => p.id === b.palette)) { if (s.style === 'origine') s.theme = b.palette; s.palettes = { ...s.palettes, [s.style]: b.palette }; }
    if (b.palette === 'perso') s.palettes = { ...s.palettes, [s.style]: 'perso' };
    if (b.customColors && typeof b.customColors === 'object') {
      const st = styleId(s.style);
      s.customColors = { ...s.customColors, [st]: b.customColors.reset ? customColors(st) : customColors(st, { ...s.customColors?.[st], ...b.customColors }) };
      s.palettes = { ...s.palettes, [st]: 'perso' };
    }
    if (TRANSITIONS.includes(b.transition)) s.transition = b.transition;
    if (typeof b.streamerMode === 'boolean') s.streamerMode = b.streamerMode;
    if (b.queue === 'premier' || b.queue === 'faceit') s.queue = b.queue;
    if (b.activeAccountId && s.accounts.some((a) => a.id === b.activeAccountId)) s.activeAccountId = b.activeAccountId;
    if (Array.isArray(b.accounts)) {
      s.accounts = b.accounts.slice(0, 6).map((a, i) => ({
        id: String(a.id || `compte${i + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || `compte${i + 1}`,
        label: String(a.label || 'Compte').slice(0, 20),
        steam64: /^\d{17}$/.test(a.steam64 || '') ? a.steam64 : '',
        faceitNickname: String(a.faceitNickname || '').slice(0, 40),
      }));
      if (!s.accounts.some((a) => a.id === s.activeAccountId)) s.activeAccountId = s.accounts[0]?.id;
    }
    if (b.modules) for (const k of ['chat', 'cam', 'stats', 'fiche', 'spotify', 'liveFade', 'viewers', 'recap', 'youtube', 'deathKills']) if (k in b.modules) s.modules[k] = !!b.modules[k];
    if (b.scenes) for (const k of ['priveTitle', 'priveSub', 'brbTitle', 'brbSub', 'preliveTitle', 'preliveSub', 'finTitle', 'finSub', 'finNext']) if (k in b.scenes) s.scenes[k] = String(b.scenes[k] ?? '').slice(0, 60);
    if (b.scenes && 'preliveMinutes' in b.scenes) s.scenes.preliveMinutes = Math.max(0, Math.min(180, Math.round(Number(b.scenes.preliveMinutes) || 0)));
    if (b.banner && typeof b.banner === 'object') {
      const n = b.banner;
      const int = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
      if ('on' in n) s.banner.on = !!n.on;
      if ('every' in n) s.banner.every = int(n.every, 0, 60);
      if ('seconds' in n) s.banner.seconds = int(n.seconds, 5, 60);
      const items = s.banner.items;
      if (n.add) {
        if (items.length >= MAX_BANNERS) throw new Error(`${MAX_BANNERS} bandeaux au maximum`);
        items.push(cleanBanner({ id: `b${Date.now().toString(36)}` }));
      }
      if (n.remove) s.banner.items = items.filter((x) => x.id !== n.remove);
      if (n.item) {
        const i = items.findIndex((x) => x.id === n.item.id);
        if (i < 0) throw new Error('Ce bandeau n’existe plus');
        const next = cleanBanner({ ...items[i], ...n.item, sent: items[i].sent });
        if (next.reply && isTaken(next.command)) throw new Error(`${next.command} est déjà une commande de l’appli : choisis un autre nom, ou laisse la réponse vide`);
        items[i] = next;
      }
    }
    if (b.modules && ('spotify' in b.modules || 'youtube' in b.modules)) hub.setMusic();
    if ('autoAccount' in b) { s.autoAccount = !!b.autoAccount; hub._seenSteam = null; }
    if ('mergeAccounts' in b) { s.mergeAccounts = !!b.mergeAccounts; hub.buildPremier(); }
    if (b.modules && 'spotifySeconds' in b.modules) s.modules.spotifySeconds = Math.max(0, Math.min(120, Math.round(Number(b.modules.spotifySeconds) || 0))); // 0 = tout le morceau
    if (b.modules && 'firstDelay' in b.modules) s.modules.firstDelay = Math.max(0, Math.min(15, Math.round(Number(b.modules.firstDelay) || 0))); // 0 = tout de suite
    if (b.modules && 'chatSeconds' in b.modules) s.modules.chatSeconds = Math.max(0, Math.min(3600, Math.round(Number(b.modules.chatSeconds) || 0))); // 0 = ils restent
    if (b.modules && 'liveOpacity' in b.modules) s.modules.liveOpacity = Math.max(0.15, Math.min(1, Number(b.modules.liveOpacity) || 0.5));
    if (b.manual) {
      if ('dpi' in b.manual) s.manual.dpi = Number(b.manual.dpi) > 0 ? Math.round(Number(b.manual.dpi)) : null;
      if ('aspectLabel' in b.manual) s.manual.aspectLabel = String(b.manual.aspectLabel).slice(0, 30);
      if ('monitor' in b.manual) s.manual.monitor = String(b.manual.monitor).slice(0, 20);
      if ('crosshairShareCode' in b.manual) {
        const c = String(b.manual.crosshairShareCode).trim();
        s.manual.crosshairShareCode = /^CS[A-Za-z0-9]{42}$/.test(c) ? c : '';
      }
    }
    if (b.chatGames) for (const k of ['mapProno', 'roundProno', 'emoteRain', 'mixedModules']) if (k in b.chatGames) s.chatGames[k] = !!b.chatGames[k];
    if (b.chatGames?.pointsRules && typeof b.chatGames.pointsRules === 'object') {
      const lim = { map: 100, round: 100, participation: 10, streakEvery: 20, streakBonus: 100 };
      for (const [k, max] of Object.entries(lim)) {
        if (!(k in b.chatGames.pointsRules)) continue;
        const n = Math.round(Number(b.chatGames.pointsRules[k]));
        s.chatGames.pointsRules[k] = Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
      }
    }
    for (const k of Object.values(ALERTS)) if (b[k] && typeof b[k] === 'object') s[k] = cleanAlert(s[k], b[k]);
    if (b.goals && typeof b.goals === 'object') {
      for (const { id } of GOALS) if (b.goals[id] && typeof b.goals[id] === 'object') s.goals[id] = cleanGoal(s.goals[id], b.goals[id]);
      if ('every' in b.goals) s.goals.every = Math.max(5, Math.min(120, Math.round(Number(b.goals.every) || 15)));
      if (GOALS.some((g) => g.id === b.goals.fromNow)) { // « Partir d'ici »
        const v = hub.goals().list.find((g) => g.id === b.goals.fromNow).value;
        if (v == null) throw new Error('Valeur pas encore connue');
        s.goals[b.goals.fromNow].from = v;
      }
    }
    if (b.predictions && typeof b.predictions === 'object') s.predictions = cleanPrediction(s.predictions, b.predictions);
    if (b.chatGames && 'season' in b.chatGames) hub.games.setSeason(!!b.chatGames.season);
    if (b.clips) {
      if ('on' in b.clips) s.clips.on = !!b.clips.on;
      if ([3, 4, 5].includes(Number(b.clips.min))) s.clips.min = Number(b.clips.min);
    }
    if (Array.isArray(b.chatGames?.mapPool)) s.chatGames.mapPool = b.chatGames.mapPool.map((x) => String(x).toLowerCase().replace(/^de_/, '').slice(0, 20)).slice(0, 12);
    settings.save();
    if (b.accounts) hub._seenSteam = null;
    if (b.activeAccountId || b.accounts) hub.refreshAll();
    hub.changed();
  },
  async setDelay(b) { await hub.delay.set(b.seconds); return { delay: hub.delay.status() }; },
  eventDone(b) { hub.live.markDone(String(b.id), b.done !== false); },
  testTransition() { hub.regie.testTransition(); },
  prelive(b) { hub.live.countdown(b.minutes); }, // 0 = retirer le compte à rebours
  restartStream() { hub.delay.restart(); },
  async refresh() { return hub.checkStats(); },
  async sessionOpen() { await hub.openSession(); },
  sessionClose() { hub.closeSession(); },
  regie(b) {
    const r = settings.data.regie;
    if ('enabled' in b) { r.enabled = !!b.enabled; if (r.enabled) { r.manualHold = false; hub.regie.applied = null; } hub.regie.addLog(r.enabled ? 'Régie activée' : 'Régie coupée'); }
    if ('obs' in b) r.obs = !!b.obs;
    if ('streamlabs' in b) r.streamlabs = !!b.streamlabs;
    if ('primaryOnly' in b) r.primaryOnly = !!b.primaryOnly;
    if (b.pause) { r.pausedUntil = new Date(Date.now() + Number(b.pause) * 60_000).toISOString(); hub.regie.addLog(`Pause ${b.pause} min`); }
    if (b.resume) hub.regie.resume();
    if (b.scene) hub.regie.manualScene(b.scene);
    if (Array.isArray(b.rules)) {
      for (const nr of b.rules) {
        const rule = r.rules.find((x) => x.id === nr.id);
        if (!rule) continue;
        if ('enabled' in nr) rule.enabled = !!nr.enabled;
        if ('obs' in nr) rule.obs = String(nr.obs).slice(0, 60);
        if ('streamlabs' in nr) rule.streamlabs = String(nr.streamlabs).slice(0, 60);
        if ('delayMs' in nr) rule.delayMs = Math.max(0, Math.min(3_600_000, Number(nr.delayMs) || 0));
      }
    }
    const list = (x) => x.map((a) => String(a).toLowerCase().replace(/\.exe$/, '').trim()).filter(Boolean).slice(0, 60);
    if (Array.isArray(b.whitelist)) r.whitelist = list(b.whitelist);
    if (Array.isArray(b.privateApps)) r.privateApps = list(b.privateApps);
    if (Array.isArray(b.ignoreApps)) r.ignoreApps = list(b.ignoreApps);
    if (b.simulate !== undefined) hub.fg.simulate(String(b.simulate).toLowerCase() || null);
    settings.save();
    hub.regie.syncTargets();
    hub.changed('regie');
  },
  testMessage(b) {
    const text = String(b.text || '').trim().slice(0, 200);
    if (!text) return;
    const role = ['viewer', 'sub', 'vip', 'mod', 'streamer'].includes(b.role) ? b.role : 'viewer';
    const name = b.name ? String(b.name).slice(0, 25) : 'test';
    hub.onChat({ id: `test-${Date.now()}-${Math.random()}`, user: name.toLowerCase(), displayName: name, color: null, role, badges: [], text, emotes: [], isFirstMessage: b.first === true });
  },
  showModule(b) { hub.games.showModule(String(b.module), true, b.item ? String(b.item) : undefined); },
  showScoreboard() { if (hub.lastScoreboard) { hub.scoreboardUntil = Date.now() + 12_000; setTimeout(() => hub.changed(), 12_100); hub.changed(); } },
  moderate(b) { hub.games.moderate(b.kind === 'q' ? 'q' : 'defi', b.id, b.action === 'show' ? 'show' : 'drop'); },
  clearShown(b) { hub.games.clearShown(b.kind === 'q' ? 'q' : 'defi'); },
  mapVote(b) { if (b.open) hub.games.openMapVote(Number(b.seconds) || 60); else hub.games.closeMapVote(); },
  resetPoints() { hub.games.resetPoints(); },
  adjustPoints(b) { hub.games.adjustPoints(b.user, b.delta); },
  removePlayer(b) { hub.games.removePlayer(b.user); },
  demo(b) { hub.demoControl?.(b); },
};

const phone = new Phone({ hub, actions, config: demo ? { port: config.phone.port } : config.phone, save: demo ? undefined : (p) => saveConfig({}, { phone: p }), build: BUILD });
if (phone.c.on) phone.start().then(() => console.log(phone.error ? `Téléphone : ${phone.error}` : `Téléphone : page Live ouverte sur le port ${phone.c.port} (code dans Configuration → Téléphone)`));

const onMain = async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (req.method === 'POST' && url.pathname === '/gsi') {
      const b = await body(req);
      if (config.gsiToken && b?.auth?.token !== config.gsiToken) return send(res, 401, 'token');
      hub.gsi.handle(b);
      return send(res, 200, 'ok');
    }
    if (req.method === 'GET' && url.pathname === '/state.json') return json(res, hub.state());
    if (req.method === 'GET' && url.pathname === '/spotify/cover') {
      const c = hub.spotify.cover;
      return c ? send(res, 200, c.data, c.type, { 'Cache-Control': 'no-store' }) : send(res, 404, 'Pas de pochette');
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: build\ndata: ${BUILD}\n\n`);
      res.write(`event: state\ndata: ${JSON.stringify(hub.state())}\n\n`);
      if (url.searchParams.get('regie')) {
        res.write(`event: regie\ndata: ${JSON.stringify(hub.regie.status())}\n\n`);
        res.write(`event: update\ndata: ${JSON.stringify(updateInfo)}\n\n`);
        res.write(`event: tunnel\ndata: ${JSON.stringify(tunnel.status())}\n\n`);
      }
      if (url.searchParams.get('feed')) { res.wantsFeed = true; res.write(feed()); }
      if (url.searchParams.get('chat')) {
        res.wantsChat = true;
        res.write(`event: chat\ndata: ${JSON.stringify({ type: 'history', list: hub.chatLog })}\n\n`);
      }
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/oauth/nightbot') {
      await nightbotApi.callback(Object.fromEntries(url.searchParams));
      return send(res, 302, '', 'text/plain', { Location: `http://127.0.0.1:${config.port}/setup.html#nbAccount`, 'Referrer-Policy': 'no-referrer' });
    }
    if (req.method === 'GET' && url.pathname === '/oauth/spotify') {
      await hub.spotifyApi.callback(Object.fromEntries(url.searchParams));
      return send(res, 302, '', 'text/plain', { Location: `http://127.0.0.1:${config.port}/setup.html#spotify`, 'Referrer-Policy': 'no-referrer' });
    }
    if (url.pathname.startsWith('/nightbot/')) return nightbot(res, url);
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      if (!sameOrigin(req)) return send(res, 403, 'origine refusée');
      const name = url.pathname.slice(5);
      const fn = actions[name];
      if (!fn) return send(res, 404, 'action inconnue');
      try {
        const out = await fn(await body(req));
        return json(res, { ok: true, ...(out && typeof out === 'object' ? out : {}) });
      } catch (e) {
        return json(res, { ok: false, error: e.message }, 400);
      }
    }
    if (req.method === 'GET') {
      if (url.pathname === '/') return send(res, 302, '', 'text/plain', { Location: !demo && !config.twitchChannel ? '/setup.html' : '/live.html' });
      return serveStatic(res, url.pathname);
    }
    send(res, 405, 'méthode');
  } catch (e) {
    console.error(`[http] ${req.method} ${url.pathname} : ${e.message}`);
    send(res, 500, 'erreur');
  }
};
const main = createServer(onMain);
// Sources de l'overlay (public/link.js). ?animation=1 : la source commune de l'animation entre les scènes.
const onUpgrade = (req, socket) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname !== '/live' || !req.headers.origin || !sameOrigin(req)) return socket.destroy();
  const anim = url.searchParams.has('animation');
  const c = acceptSocket(req, socket, () => {
    clients.delete(c);
    if (anim) { hub.animations--; hub.changed(); }
  });
  if (!c) return;
  clients.add(c);
  if (anim) { hub.animations++; hub.changed(); }
  c.write(`event: build\ndata: ${BUILD}\n\n`);
  c.write(`event: state\ndata: ${JSON.stringify(hub.state())}\n\n`);
};
main.on('upgrade', onUpgrade);

const onPub = (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname.startsWith('/nightbot/')) return nightbot(res, url);
  send(res, 404, 'Rien ici.');
};
const pub = createServer(onPub);

main.listen(config.port, '127.0.0.1', () => {
  console.log(`Overlay  : http://127.0.0.1:${config.port}/overlay.html`);
  console.log(`Live     : http://127.0.0.1:${config.port}/live.html`);
  console.log(`Réglages : http://127.0.0.1:${config.port}/control.html`);
  console.log(`Aperçu   : http://127.0.0.1:${config.port}/preview.html`);
  if (demo) console.log('Mode DÉMO : valeurs fictives (exemple), aucune API appelée.');
});
pub.listen(config.publicPort, '127.0.0.1', () => {
  console.log(`Nightbot : http://127.0.0.1:${config.publicPort}/nightbot/rank  (à exposer en HTTPS, voir README)`);
});

for (const [srv, port] of [[main, config.port], [pub, config.publicPort]]) {
  srv.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`\nLe port ${port} est déjà pris : l'overlay tourne sans doute déjà dans une autre fenêtre. Ferme-la, puis relance.`);
    else console.error(e);
    process.exit(1);
  });
}

// Même chose en IPv6, toujours sur ce PC seulement. Facultatif : sans IPv6, l'appli tourne quand même.
for (const [fn, port] of [[onMain, config.port], [onPub, config.publicPort]]) {
  const v6 = createServer(fn);
  if (fn === onMain) v6.on('upgrade', onUpgrade);
  v6.on('error', (e) => { if (!['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(e.code)) console.warn(`IPv6 indisponible sur le port ${port} (${e.code}) : utilise 127.0.0.1.`); });
  v6.listen({ port, host: '::1', ipv6Only: true });
}

process.on('SIGINT', () => { hub.fg.close(); hub.spotify.close(); tunnel.stop(); process.exit(0); });
