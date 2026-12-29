// Relie tout : GSI, APIs, fichiers CS2, chat, jeux, régie → state.json + flux SSE vers les pages.
import { EventEmitter } from 'node:events';
import { Gsi } from './gsi.js';
import { Leetify, normalizePremier, leetifyScoreboard, matchList } from './leetify.js';
import { Faceit, normalizePlayer, sessionCount, faceitScoreboard, historyOutcome } from './faceit.js';
import { Cs2Config } from './cs2config.js';
import { TwitchChat } from './twitch.js';
import { ChatGames } from './chatgames.js';
import { Spotify } from './spotify.js';
import { TwitchApi } from './twitch-api.js';
import { Clips } from './clips.js';
import { Recap } from './recap.js';
import { Audience } from './audience.js';
import { Predictions } from './predictions.js';
import { LiveShow } from './liveshow.js';
import { Rewards } from './rewards.js';
import { SpotifyApi } from './spotify-api.js';
import { Duels } from './duels.js';
import { Loyalty } from './loyalty.js';
import { Moments } from './moments.js';
import { optionValues } from '../shared/options.js';
import { StreamDelay } from './delay.js';
import { unread } from './notes.js';
import { goalList } from '../shared/goals.js';
import { ofMonth } from '../shared/season.js';
import { themeId, styleId, paletteId, customColors } from '../shared/themes.js';
import { Foreground } from './regie/foreground.js';
import { Obs } from './regie/obs.js';
import { Streamlabs } from './regie/streamlabs.js';
import { Regie } from './regie/engine.js';

const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const OUT = { W: 'win', L: 'loss' };

// Attente avant la prochaine vérification du tableau. Limite de Leetify : 60 demandes par minute, 10 000 par jour.
export function boardWait(ms) {
  const min = ms / 60_000;
  return min < 30 ? 30_000 : min < 60 ? 60_000 : min < 180 ? 5 * 60_000 : 0; // 0 = on arrête
}

export class Hub extends EventEmitter {
  constructor({ config, settings, demo = false, saveTwitch, saveSpotify }) {
    super();
    this.config = config;
    this.settings = settings;
    this.demo = demo;
    this.gsi = new Gsi();
    this.leetify = new Leetify(config.leetifyApiKey);
    this.faceitApi = new Faceit(config.faceitApiKey);
    this.cs2 = new Cs2Config(demo ? '' : config.cs2CfgDir);
    this.games = new ChatGames({ settings, gsi: this.gsi });
    this.fg = new Foreground();
    this.spotify = new Spotify();
    this.spotify.on('change', () => this.changed());
    this.setMusic();
    this.regie = new Regie({ settings, foreground: this.fg, gsi: this.gsi, obs: new Obs(config.obs), streamlabs: new Streamlabs(config.streamlabs) });
    this.delay = new StreamDelay({
      settings,
      obs: this.regie.targets.obs,
      capture: () => { const { chat, ...st } = this.state(); return { ...st, pronos: this.games.leaderboard() }; },
    });
    this.games.delaySec = () => this.delay.effective;
    this.games.inLive = () => this.inLive();
    this.games.on('season', ({ id, best }) => this.live.event({ type: 'game', text: `Nouvelle saison de pronos : les points repartent de zéro. Saison ${ofMonth(id)} gagnée par ${best.user} (${best.pts} pts)`, thank: false }));
    this.delay.on('change', () => this.changed());
    this.chat = [];
    this.held = []; // premiers messages en attente, pas encore montrés
    this.chatLog = []; // historique plus long pour l'onglet chat du panneau (pas envoyé à l'overlay)
    this.premierByAccount = {};
    this.leetifyRaw = {}; // compte → { profile, matches, steam64 }, tel que reçu
    this.recap = new Recap();
    this.recapUntil = 0;
    this.readyBoard = null; // tableau reçu pendant une autre game : montré au calme
    this.faceit = null;
    this.lastScoreboard = null;
    this.scoreboardUntil = 0;
    this.pendingScoreboard = null; // { since, tries }
    this.toast = null;
    this.errors = {};
    this.chatStatus = false;
    this.animations = 0; // sources « Animation » ouvertes dans OBS ou Streamlabs
    this.live = new LiveShow(this);
    this.twitchApi = new TwitchApi({ config: demo ? {} : config, save: saveTwitch });
    this.clips = new Clips({ hub: this, api: this.twitchApi });
    this.audience = new Audience({ hub: this, api: this.twitchApi });
    this.predictions = new Predictions({ hub: this, api: this.twitchApi });
    this.spotifyApi = new SpotifyApi({ config: demo ? {} : config, port: config.port, save: saveSpotify });
    this.spotifyApi.on('change', () => this.changed());
    this.rewards = new Rewards({ hub: this, api: this.twitchApi, spotify: this.spotifyApi });
    this.duels = new Duels({ hub: this });
    this.loyalty = new Loyalty({ hub: this });
    this.moments = new Moments({ hub: this });
    this.games.on('right', (login, name) => this.loyalty.onRight(login, name));
    if (!demo) { this.twitchApi.start(); this.audience.start(); this.predictions.start(); this.rewards.start(); }
    else setInterval(() => this.audience.tick(), 500).unref();

    if (!demo && config.twitchChannel) {
      this.twitch = new TwitchChat(config.twitchChannel);
      this.twitch.on('message', (m) => this.onChat(m));
      this.twitch.on('notice', (n) => this.live.onNotice(n));
      this.twitch.on('status', (ok) => { this.chatStatus = ok; this.changed(); });
      this.twitch.on('clear', (c) => this.onClear(c));
    }

    this.gsi.on('change', () => { this.watchAccount(); this.recap.onGame(this.gsi); this.watchMap(); this.clips.onGame(); if (!demo) this.predictions.onGame(); this.showReadyBoard(); this.changed(); });
    this.gsi.on('roundOver', ({ kills, hs }) => {
      if (kills >= 3) { this.toast = { kills, hs, until: Date.now() + 2500 }; setTimeout(() => this.changed(), 2600).unref(); }
    });
    this.gsi.on('death', ({ kills, hs }) => {
      if (this.settings.data.modules.deathKills === false) return;
      this.toast = { death: true, kills, hs, until: Date.now() + 5000 };
      setTimeout(() => this.changed(), 5100).unref();
    });
    this.gsi.on('gameover', () => { this.onGameover(); if (!demo) this.predictions.onGameover(); });
    this.gsi.on('activity', (a) => { if (a === 'menu' && !this.demo) this.refreshAll(); });
    this.cs2.on('change', () => this.changed());
    this.games.on('change', () => this.changed());
    this.games.on('mixed', (cmd) => this.onMixed(cmd));
    this.regie.on('transition', () => this.emit('change')); // tout de suite : la scène change 0,7 s après
    this.regie.on('scene', (id) => this.live.onScene(id));
    this.regie.on('change', () => this.changed('regie'));

    if (!demo) {
      this.refreshAll();
      setInterval(() => this.refreshAll(), 10 * 60_000).unref();
    }
  }

  changed(kind = 'state') {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.emit('change'), 80);
    if (kind === 'regie') this.emit('regie');
  }

  setMusic() {
    const m = this.settings.data.modules;
    if (!this.demo) this.spotify.set(m.spotify !== false, !!m.youtube);
  }

  // ---------- Bouton « Relancer » ----------
  // Renvoie une erreur claire si la connexion est coupée ou pas réglée
  relaunch(what) {
    const r = this.settings.data.regie;
    const T = this.regie.targets;
    const need = (ok, msg) => { if (!ok) throw new Error(msg); };
    need(!this.demo, 'Rien à relancer en mode démo.');
    if (what === 'chat') { need(this.twitch, 'Chaîne Twitch pas réglée : Configuration, étape 1.'); this.twitch.restart(); }
    else if (what === 'obs') { need(r.obs, 'OBS n’est pas piloté : Réglages → Régie automatique.'); T.obs.restart(); }
    else if (what === 'streamlabs') { need(r.streamlabs, 'Streamlabs n’est pas piloté : Réglages → Régie automatique.'); T.streamlabs.reconfigure({ url: T.streamlabs.url, token: T.streamlabs.token }); }
    else if (what === 'spotify') { need(this.spotify.wanted, 'La musique est coupée : Réglages → Bandeau et musique.'); this.spotify.restart(); }
    else throw new Error('Connexion inconnue.');
    this.changed('regie');
  }

  // ---------- Chat ----------
  onChat(m) {
    m = { ...m, ts: Date.now() };
    this.toOverlay(m);
    const entry = { ...m };
    this.chatLog.push(entry);
    if (this.chatLog.length > 200) this.chatLog.splice(0, this.chatLog.length - 200);
    this.emit('chatlog', { type: 'msg', m: entry });
    this.games.onMessage(m);
    this.duels.onMessage(m);
    this.loyalty.onChat(m);
    this.rewards.onChat(m);
    this.live.onChat(m);
    this.changed();
  }
  // Montre le message dans l'overlay. Le tout premier message d'un viewer attend quelques secondes :
  // si Nightbot ou un modo le supprime entre-temps, il n'apparaît jamais.
  toOverlay(m) {
    const wait = (this.settings.data.modules.firstDelay ?? 3) * 1000;
    const isNew = m.isFirstMessage && m.role === 'viewer';
    if (wait > 0 && (isNew || this.held.some((h) => h.user === m.user))) { // la suite de ses messages attend aussi, dans l'ordre
      this.held.push(m);
      setTimeout(() => {
        if (!this.held.includes(m)) return;
        this.held = this.held.filter((h) => h !== m);
        this.pushChat({ ...m, ts: Date.now() });
        this.changed();
      }, wait).unref();
      return;
    }
    this.pushChat(m);
  }
  pushChat(m) {
    this.chat.push(m);
    if (this.chat.length > 30) this.chat.splice(0, this.chat.length - 30);
  }
  // { id, user } : un message supprimé. { user } : viewer exclu ou banni. { user: null } : chat vidé.
  onClear({ id, user }) {
    const gone = (m) => (id ? m.id === id : !user || m.user.toLowerCase() === user);
    this.chat = this.chat.filter((m) => !gone(m));
    this.held = this.held.filter((m) => !gone(m));
    for (const m of this.chatLog) if (gone(m)) m.deleted = true;
    this.games.forget({ id, user });
    // Message effacé qui venait d'une récompense : il ne passe pas en grand non plus
    if (!id || this.chatLog.some((m) => m.id === id && m.rewardId)) { this.rewards.forget(user); if (id) this.audience.drop((x) => x.login === user && x.kind === 'message'); }
    if (!id) this.duels.forget(user);
    if (id) this.live.unsay(user);
    else this.live.forget(user);
    if (!id) this.audience?.forget(user);
    this.emit('chatlog', id ? { type: 'delete', id } : { type: 'clear', user });
    this.changed();
  }
  onMixed(cmd) {
    if (cmd === 'scoreboard' && !this.lastScoreboard) return;
    if (cmd === 'scoreboard' && this.gsi.game?.map && this.gsi.game.mapPhase !== 'gameover') return; // après la game seulement
    if (cmd === 'fiche' && (!this.fiche() || (this.gsi.game?.map && this.gsi.game.activity !== 'menu' && this.gsi.game.mapPhase !== 'gameover'))) return; // grande fiche : jamais en game
    if (cmd === 'session' && !this.settings.data.faceitSession.open) return;
    this.games.showModule(cmd);
  }

  // Live en cours : Twitch le dit, ou Prélive sans écran de Fin, ou chat actif depuis moins de 30 min
  inLive(now = Date.now()) {
    if (this.audience.viewers != null) return true;
    const d = this.settings.data.live;
    if (d.endedAt) return false;
    if (d.by === 'prelive' && now - Date.parse(d.startedAt) < 12 * 3_600_000) return true;
    return now - (this.chatLog.at(-1)?.ts || 0) < 30 * 60_000;
  }
  goals() {
    const { goals: g, accounts } = this.settings.data;
    const acc = accounts.find((a) => a.id === g.premier.account) || accounts[0];
    return { every: g.every, list: goalList(g, { subs: this.audience.subs, follows: this.audience.followers, premier: this.premierByAccount[acc?.id]?.rating ?? null }) };
  }

  // Fiche de la dernière game du compte actif, dans la file affichée
  fiche() {
    const p = this.premierByAccount[this.settings.activeAccount?.id];
    return (this.settings.data.queue === 'faceit' ? p?.ficheFaceit : p?.fiche) || null;
  }
  // Après le tableau de fin de map : la fiche du même match
  ficheAfterBoard(matchId) {
    if (this.settings.data.modules.fiche === false || this.fiche()?.id !== matchId) return;
    if (this.gsi.game?.roundPhase === 'live') return;
    this.games.showModule('fiche', true);
  }

  // ---------- Données après game ----------
  async refreshAll() {
    if (this.demo) return this.changed();
    await Promise.allSettled([this.refreshPremier(), this.refreshFaceit()]);
    this.changed();
  }
  // ---------- Bouton « Actualiser les stats » ----------
  // Leetify n'a rien pour lancer l'analyse d'une game : on demande seulement s'il l'a reçue. text = réponse à afficher.
  async checkStats(now = Date.now()) {
    if (this.demo) throw new Error('Mode démo : aucune vraie stat à actualiser.');
    if (this._check) return this._check; // deux clics de suite : une seule demande
    const left = Math.ceil((10_000 - (now - (this._checkAt || 0))) / 1000);
    if (left > 0) throw new Error(`Déjà demandé : attends encore ${left} s.`);
    this._checkAt = now;
    const run = async () => {
      const before = this.knownMatchIds();
      const p = this.pendingScoreboard;
      if (!(p && await this.tryBoard(p))) await this.refreshAll();
      const faceit = this.settings.data.queue === 'faceit';
      const err = faceit ? this.errors.faceit : this.errors.leetify;
      if (err) throw new Error(/^Leetify (demande|refuse)/.test(err) ? err : `${faceit ? 'Faceit' : 'Leetify'} ne répond pas pour l’instant. Réessaie dans une minute.`);
      const last = this.premierByAccount[this.settings.activeAccount?.id]?.lastMatch;
      const label = last?.map ? `${mapName(last.map)}${last.score ? ` ${last.score.join('-')}` : ''}` : '';
      if ([...this.knownMatchIds()].some((id) => !before.has(id))) return { found: true, text: faceit || !label ? 'Nouvelle game reçue.' : `Nouvelle game reçue : ${label}.` };
      const w = this.pendingScoreboard;
      if (w) return { found: false, text: `${w.queue === 'faceit' ? 'Faceit' : 'Leetify'} n’a pas encore ta game sur ${mapName(w.map)}. L’appli continue de vérifier toute seule.` };
      return { found: false, text: faceit || !label ? 'Rien de nouveau.' : `Rien de nouveau. Dernière game reçue : ${label}.` };
    };
    this._check = run().finally(() => { this._check = null; });
    return this._check;
  }
  async refreshPremier() {
    for (const acc of this.settings.data.accounts) {
      if (!acc.steam64) continue;
      try {
        const [profile, matches] = await Promise.all([this.leetify.profile(acc.steam64), this.leetify.matches(acc.steam64).catch(() => null)]);
        this.leetifyRaw[acc.id] = { profile, matches: matches ?? this.leetifyRaw[acc.id]?.matches, steam64: acc.steam64 };
        delete this.errors.leetify;
        this.leetifyAt = Date.now();
      } catch (e) {
        this.errors.leetify = e.message;
      }
    }
    this.buildPremier();
  }
  // Le premier compte (le main) compte aussi les games des autres, si c'est activé
  buildPremier() {
    if (this.demo) return;
    const { accounts, mergeAccounts } = this.settings.data;
    const raw = accounts.map((a) => (this.leetifyRaw[a.id]?.steam64 === a.steam64 ? this.leetifyRaw[a.id] : null));
    this.premierByAccount = {};
    accounts.forEach((a, i) => {
      if (raw[i]?.profile) this.premierByAccount[a.id] = normalizePremier(raw[i].profile, raw[i].matches, a.steam64, i === 0 && mergeAccounts ? raw.slice(1).filter(Boolean) : []);
    });
    this.changed();
  }
  // CS2 tourne sur un autre compte réglé dans l'appli : on affiche celui-là.
  // Une seule fois par changement : un choix fait à la main ensuite est gardé.
  watchAccount() {
    const id = this.gsi.gsiSteamid;
    if (this.demo || !id || id === this._seenSteam || this.settings.data.autoAccount === false) return;
    this._seenSteam = id;
    this.cs2.useAccount(id);
    const acc = this.settings.data.accounts.find((a) => a.steam64 === id);
    if (!acc || acc.id === this.settings.data.activeAccountId) return;
    this.settings.data.activeAccountId = acc.id;
    this.settings.save();
    this.live.event({ type: 'game', text: `Compte ${acc.label} détecté : ses stats sont affichées`, thank: false });
    this.faceit = null; // jamais l'ELO de l'autre compte en attendant
    this.refreshAll();
  }
  async refreshFaceit() {
    const acc = this.settings.activeAccount;
    if (!acc?.faceitNickname || !this.config.faceitApiKey) { this.faceit = null; return; }
    try {
      const p = normalizePlayer(await this.faceitApi.player(acc.faceitNickname));
      if (!p) { this.faceit = null; return; }
      const hist = await this.faceitApi.history(p.playerId, 30).catch(() => null);
      const se = this.settings.data.faceitSession;
      const cnt = se.open ? sessionCount(hist, p.playerId, se.startedAt) : { wins: 0, losses: 0 };
      const last = hist?.items?.[0];
      this.faceit = {
        ...p,
        history: hist,
        lastMatch: last
          ? {
              id: last.match_id,
              finishedAt: last.finished_at ? new Date(last.finished_at * 1000).toISOString() : null,
              outcome: OUT[historyOutcome(last, p.playerId)] || null,
              score: null,
              map: null,
            }
          : null,
        session: { ...cnt },
      };
      delete this.errors.faceit;
    } catch (e) {
      this.errors.faceit = e.message;
    }
  }
  async openSession() {
    const se = this.settings.data.faceitSession;
    se.open = true;
    se.startedAt = new Date().toISOString();
    se.startElo = null;
    await this.refreshFaceit();
    se.startElo = this.faceit?.elo ?? null;
    this.settings.save();
    this.changed();
  }
  closeSession() {
    this.settings.data.faceitSession = { open: false, startedAt: null, startElo: null };
    this.settings.save();
    this.changed();
  }

  // ---------- Fin de map ----------
  watchMap() {
    const g = this.gsi.game;
    if (!g) return;
    if (!g.map || g.mapPhase === 'gameover') { this._map = null; return; }
    if (this._map === g.map) return;
    this._map = g.map;
    this.live.event({ type: 'game', text: `Début de game sur ${mapName(g.map)}`, thank: false });
    this.moments.onMap();
  }
  onGameover() {
    const g = this.gsi.game;
    const [a, b] = g.playerTeam === 'T' ? [g.score?.t, g.score?.ct] : [g.score?.ct, g.score?.t];
    this.live.event({ type: 'game', text: `Fin de game sur ${mapName(g.map)}${a != null && b != null ? ` : ${a}-${b}` : ''}`, thank: false });
    this.lastScoreboard = null;
    this.readyBoard = null;
    this.recap.onGame(this.gsi);
    this.moments.onGameover(this.recap.last);
    if (this.recap.last && this.settings.data.modules.recap !== false) this.showRecap();
    const played = this.recap.cur?.startedAt;
    this.pendingScoreboard = { since: Date.now(), queue: this.settings.data.queue, steam64: this.settings.activeAccount?.steam64, map: g.map, after: played || Date.now() - 10 * 60_000, prevIds: this.knownMatchIds() };
    this.pollScoreboard();
  }
  showRecap() {
    this.recapUntil = Date.now() + 20_000;
    setTimeout(() => this.changed(), 20_100).unref();
    this.changed();
  }
  // Match de la game qui vient de finir : pas déjà connu, bonne map, fini après son début
  isNew(p, id, finishedAt, map) {
    return !p.prevIds.has(id) && !(finishedAt && finishedAt < p.after) && !(map && p.map && map !== p.map);
  }
  // Le tableau attend le menu ou une fin de map : jamais au milieu de la game suivante
  showReadyBoard() {
    const sb = this.readyBoard;
    const g = this.gsi.game;
    if (!sb || (g?.map && g.mapPhase !== 'gameover') || Date.now() < this.recapUntil) return;
    this.readyBoard = null;
    this.scoreboardUntil = Date.now() + 12_000;
    this.games.openMvp(sb.teams.flatMap((t) => t.players.map((x) => x.name)));
    setTimeout(() => this.changed(), 12_100).unref();
    setTimeout(() => this.ficheAfterBoard(sb.matchId), 12_600).unref();
    this.changed();
  }
  knownMatchIds() {
    const list = matchList(this.leetifyRaw[this.settings.activeAccount?.id]?.matches);
    const ids = new Set(list.map((m) => m.id));
    for (const it of this.faceit?.history?.items || []) ids.add(it.match_id);
    return ids;
  }
  async pollScoreboard() {
    const p = this.pendingScoreboard;
    if (!p) return;
    const wait = boardWait(Date.now() - p.since);
    if (!wait) { this.pendingScoreboard = null; return; }
    setTimeout(async () => {
      if (this.pendingScoreboard !== p) return; // trouvé par le bouton, ou une autre game a fini entre-temps
      await this.tryBoard(p);
      if (this.pendingScoreboard === p) this.pollScoreboard();
    }, wait).unref();
  }
  // Une vérification. true = tableau trouvé
  async tryBoard(p) {
    try {
      const sb = p.queue === 'faceit' ? await this.findFaceitBoard(p) : await this.findLeetifyBoard(p);
      delete this.errors.scoreboard;
      if (!sb || this.pendingScoreboard !== p) return false;
      this.lastScoreboard = sb;
      this.pendingScoreboard = null;
      this.readyBoard = sb;
      this.live.event({ type: 'game', text: `Tableau de ${mapName(sb.map)} prêt`, thank: false });
      await this.refreshAll();
      this.showReadyBoard();
      return true;
    } catch (e) {
      this.errors.scoreboard = e.message;
      return false;
    }
  }
  async findLeetifyBoard(p) {
    if (!p.steam64) return null;
    const list = matchList(await this.leetify.matches(p.steam64));
    const m = list.find((x) => x.data_source === 'matchmaking' && this.isNew(p, x.id, Date.parse(x.finished_at), x.map_name));
    return m ? leetifyScoreboard(m, p.steam64) : null;
  }
  async findFaceitBoard(p) {
    await this.refreshFaceit();
    const item = this.faceit?.history?.items?.find((x) => this.isNew(p, x.match_id, x.finished_at * 1000));
    if (!item) return null;
    const stats = await this.faceitApi.matchStats(item.match_id);
    return faceitScoreboard(stats, this.faceit.playerId);
  }

  // ---------- state.json ----------
  state() {
    const s = this.settings.data;
    const acc = this.settings.activeAccount;
    const g = this.gsi.game;
    const premier = this.premierByAccount[acc?.id] || null;
    const cfg = this.cs2.data ? { ...this.cs2.data, crosshair: this.cs2.data.crosshair ? { ...this.cs2.data.crosshair, shareCode: s.manual.crosshairShareCode || null } : null } : null;
    const f = this.faceit;
    const se = s.faceitSession;
    const now = Date.now();
    return {
      updatedAt: new Date().toISOString(),
      demo: this.demo,
      streamerName: this.config.streamerName || acc?.label || '',
      queue: s.queue,
      style: styleId(s.style),
      customColors: customColors(styleId(s.style), s.customColors?.[s.style]),
      palette: s.palettes?.[s.style] === 'perso' ? 'perso' : styleId(s.style) === 'origine' ? themeId(s.theme) : paletteId(styleId(s.style), s.palettes?.[s.style]),
      theme: themeId(s.theme),
      streamerMode: !!s.streamerMode,
      delay: this.delay.status(),
      activeAccount: acc ? { id: acc.id, label: acc.label, steam64: acc.steam64 || null, faceitNickname: acc.faceitNickname || null } : null,
      accounts: s.accounts.map((a) => ({ id: a.id, label: a.label, steam64: a.steam64 || null, faceitNickname: a.faceitNickname || null })),
      accountCheck: {
        gsiSteamid: this.gsi.gsiSteamid,
        matchesActive: this.gsi.gsiSteamid && acc?.steam64 ? this.gsi.gsiSteamid === acc.steam64 : null,
      },
      game: g,
      premier,
      premierByAccount: this.premierByAccount,
      faceit: f
        ? {
            elo: f.elo,
            level: f.level,
            region: f.region,
            lastMatch: f.lastMatch,
            session: {
              open: se.open,
              startedAt: se.startedAt,
              startElo: se.startElo,
              wins: se.open ? f.session.wins : 0,
              losses: se.open ? f.session.losses : 0,
              eloDelta: se.open && se.startElo != null && f.elo != null ? f.elo - se.startElo : null,
            },
          }
        : { elo: null, level: null, region: null, lastMatch: null, session: { open: se.open, startedAt: se.startedAt, startElo: se.startElo, wins: 0, losses: 0, eloDelta: null } },
      fiche: this.fiche(),
      lastScoreboard: this.lastScoreboard,
      scoreboardVisible: now < this.scoreboardUntil,
      scoreboardPending: !!this.pendingScoreboard,
      recap: this.recap.last,
      recapAt: this.recapUntil,
      recapVisible: !!this.recap.last && now < this.recapUntil,
      autoAccount: s.autoAccount !== false,
      mergeAccounts: !!s.mergeAccounts,
      config: cfg,
      manual: {
        dpi: s.manual.dpi || null,
        edpi: s.manual.dpi && cfg?.sensitivity != null ? Math.round(s.manual.dpi * cfg.sensitivity) : null,
        aspectLabel: s.manual.aspectLabel || null,
        monitor: s.manual.monitor || null,
        crosshairShareCode: s.manual.crosshairShareCode || null,
      },
      chat: this.chat.slice(-8).map(({ id, ts, user, displayName, color, role, text, emotes }) => ({ id, ts, displayName, color, role, text, emotes, badges: this.loyalty.badges(user.toLowerCase()) })),
      toast: this.toast && this.toast.until > now ? this.toast : null,
      games: this.games.snapshot(),
      modules: s.modules,
      spotify: s.modules.spotify === false && !s.modules.youtube ? null : this.spotify.snapshot(),
      banner: s.banner,
      last: s.last,
      streak: this.moments.streak(),
      options: optionValues(s),
      rewards: this.rewards.snapshot(),
      duels: this.duels.snapshot(),
      loyalty: this.loyalty.snapshot(),
      transition: { style: s.transition, shared: this.animations > 0, ...this.regie.transition },
      scenes: s.scenes,
      live: this.live.snapshot(),
      clips: this.clips.snapshot(),
      audience: this.audience.snapshot(),
      goals: this.goals(),
      goalsConfig: s.goals,
      news: unread(s.notes),
      predictions: this.predictions.snapshot(),
      playlist: s.playlist,
      nightbot: { connected: !!this.nightbot?.connected },
      twitchChannel: this.config.twitchChannel || '',
      settingsWarning: this.settings.warning || '',
      chatGamesConfig: { mapProno: s.chatGames.mapProno, roundProno: s.chatGames.roundProno, emoteRain: s.chatGames.emoteRain, mixedModules: s.chatGames.mixedModules, mapPool: s.chatGames.mapPool, pointsRules: s.chatGames.pointsRules },
      stats: { at: this.leetifyAt || null, waiting: this.pendingScoreboard ? { map: this.pendingScoreboard.map, since: this.pendingScoreboard.since, queue: this.pendingScoreboard.queue } : null, last: premier?.lastMatch ? { map: premier.lastMatch.map, score: premier.lastMatch.score, at: premier.lastMatch.finishedAt } : null },
      sources: {
        gsi: !!g,
        chat: this.demo ? true : this.chatStatus,
        cs2Config: !!this.cs2.data,
        leetify: !this.errors.leetify && Object.keys(this.premierByAccount).length > 0,
        faceit: !!f,
        errors: this.errors,
      },
    };
  }
}
