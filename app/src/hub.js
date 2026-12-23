// Relie tout : GSI, APIs, fichiers CS2, chat, jeux, régie → state.json + flux SSE vers les pages.
import { EventEmitter } from 'node:events';
import { Gsi } from './gsi.js';
import { Leetify, normalizePremier, leetifyScoreboard } from './leetify.js';
import { Faceit, normalizePlayer, sessionCount, faceitScoreboard, historyOutcome } from './faceit.js';
import { Cs2Config } from './cs2config.js';
import { TwitchChat } from './twitch.js';
import { ChatGames } from './chatgames.js';
import { Spotify } from './spotify.js';
import { TwitchApi } from './twitch-api.js';
import { Clips } from './clips.js';
import { LiveShow } from './liveshow.js';
import { StreamDelay } from './delay.js';
import { themeId } from '../shared/themes.js';
import { Foreground } from './regie/foreground.js';
import { Obs } from './regie/obs.js';
import { Streamlabs } from './regie/streamlabs.js';
import { Regie } from './regie/engine.js';

const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const OUT = { W: 'win', L: 'loss' };

export class Hub extends EventEmitter {
  constructor({ config, settings, demo = false, saveTwitch }) {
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
    if (!demo) this.spotify.set(settings.data.modules.spotify !== false);
    this.regie = new Regie({ settings, foreground: this.fg, gsi: this.gsi, obs: new Obs(config.obs), streamlabs: new Streamlabs(config.streamlabs) });
    this.delay = new StreamDelay({
      settings,
      obs: this.regie.targets.obs,
      capture: () => { const { chat, ...st } = this.state(); return { ...st, pronos: this.games.leaderboard() }; },
    });
    this.games.delaySec = () => this.delay.effective;
    this.delay.on('change', () => this.changed());
    this.chat = [];
    this.chatLog = []; // historique plus long pour l'onglet chat du panneau (pas envoyé à l'overlay)
    this.premierByAccount = {};
    this.faceit = null;
    this.lastScoreboard = null;
    this.scoreboardUntil = 0;
    this.pendingScoreboard = null; // { since, tries }
    this.toast = null;
    this.errors = {};
    this.chatStatus = false;
    this.live = new LiveShow(this);
    this.twitchApi = new TwitchApi({ config: demo ? {} : config, save: saveTwitch });
    this.clips = new Clips({ hub: this, api: this.twitchApi });
    if (!demo) this.twitchApi.start();

    if (!demo && config.twitchChannel) {
      this.twitch = new TwitchChat(config.twitchChannel);
      this.twitch.on('message', (m) => this.onChat(m));
      this.twitch.on('notice', (n) => this.live.onNotice(n));
      this.twitch.on('status', (ok) => { this.chatStatus = ok; this.changed(); });
      this.twitch.on('clear', (line) => this.onClear(line));
    }

    this.gsi.on('change', () => { this.watchMap(); this.clips.onGame(); this.changed(); });
    this.gsi.on('roundOver', ({ kills, hs }) => {
      if (kills >= 3) { this.toast = { kills, hs, until: Date.now() + 2500 }; setTimeout(() => this.changed(), 2600).unref(); }
    });
    this.gsi.on('gameover', () => this.onGameover());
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
    else if (what === 'spotify') { need(this.spotify.wanted, 'Spotify est coupé : Réglages → Bandeau et musique.'); this.spotify.restart(); }
    else throw new Error('Connexion inconnue.');
    this.changed('regie');
  }

  // ---------- Chat ----------
  onChat(m) {
    m = { ...m, ts: Date.now() };
    this.chat.push(m);
    if (this.chat.length > 30) this.chat.splice(0, this.chat.length - 30);
    const entry = { ...m };
    this.chatLog.push(entry);
    if (this.chatLog.length > 200) this.chatLog.splice(0, this.chatLog.length - 200);
    this.emit('chatlog', { type: 'msg', m: entry });
    this.games.onMessage(m);
    this.live.onChat(m);
    this.changed();
  }
  onClear(line) {
    const id = /target-msg-id=([^; ]+)/.exec(line)?.[1];
    if (id) {
      this.chat = this.chat.filter((m) => m.id !== id);
      for (const m of this.chatLog) if (m.id === id) m.deleted = true;
      this.emit('chatlog', { type: 'delete', id });
    } else {
      const user = / CLEARCHAT #\S+ :(\S+)/.exec(line)?.[1];
      this.chat = user ? this.chat.filter((m) => m.user.toLowerCase() !== user.toLowerCase()) : [];
      this.live.forget(user);
      for (const m of this.chatLog) if (!user || m.user.toLowerCase() === user.toLowerCase()) m.deleted = true;
      this.emit('chatlog', { type: 'clear', user: user || null });
    }
    this.changed();
  }
  onMixed(cmd) {
    if (cmd === 'scoreboard' && !this.lastScoreboard) return;
    if (cmd === 'scoreboard' && this.gsi.game?.map && this.gsi.game.mapPhase !== 'gameover') return; // après la game seulement
    if (cmd === 'fiche' && (!this.fiche() || (this.gsi.game?.map && this.gsi.game.activity !== 'menu' && this.gsi.game.mapPhase !== 'gameover'))) return; // grande fiche : jamais en game
    if (cmd === 'session' && !this.settings.data.faceitSession.open) return;
    this.games.showModule(cmd);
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
  async refreshPremier() {
    for (const acc of this.settings.data.accounts) {
      if (!acc.steam64) continue;
      try {
        const [profile, matches] = await Promise.all([this.leetify.profile(acc.steam64), this.leetify.matches(acc.steam64).catch(() => null)]);
        this.premierByAccount[acc.id] = normalizePremier(profile, matches, acc.steam64);
        this.premierByAccount[acc.id]._matches = matches; // pour le scoreboard
        delete this.errors.leetify;
      } catch (e) {
        this.errors.leetify = e.message;
      }
    }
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
  }
  onGameover() {
    const g = this.gsi.game;
    const [a, b] = g.playerTeam === 'T' ? [g.score?.t, g.score?.ct] : [g.score?.ct, g.score?.t];
    this.live.event({ type: 'game', text: `Fin de game sur ${mapName(g.map)}${a != null && b != null ? ` : ${a}-${b}` : ''}`, thank: false });
    this.lastScoreboard = null;
    this.pendingScoreboard = { since: Date.now(), tries: 0, queue: this.settings.data.queue, prevIds: this.knownMatchIds() };
    this.pollScoreboard();
  }
  knownMatchIds() {
    const acc = this.settings.activeAccount;
    const pm = this.premierByAccount[acc?.id]?._matches;
    const list = Array.isArray(pm) ? pm : pm?.matches || [];
    const ids = new Set(list.map((m) => m.id));
    for (const it of this.faceit?.history?.items || []) ids.add(it.match_id);
    return ids;
  }
  async pollScoreboard() {
    const p = this.pendingScoreboard;
    if (!p) return;
    const delays = [60, 120, 240, 420, 600, 900]; // secondes après gameover
    if (p.tries >= delays.length) { this.pendingScoreboard = null; return; }
    const wait = delays[p.tries] * 1000 - (Date.now() - p.since);
    setTimeout(async () => {
      p.tries++;
      try {
        const sb = p.queue === 'faceit' ? await this.findFaceitBoard(p) : await this.findLeetifyBoard(p);
        if (sb) {
          this.lastScoreboard = sb;
          this.pendingScoreboard = null;
          if (this.gsi.game?.roundPhase !== 'live') this.scoreboardUntil = Date.now() + 12_000;
          this.games.openMvp(sb.teams.flatMap((t) => t.players.map((x) => x.name)));
          setTimeout(() => this.changed(), 12_100).unref();
          this.refreshAll();
          setTimeout(() => this.ficheAfterBoard(sb.matchId), 12_600).unref();
          this.changed();
          return;
        }
      } catch (e) {
        this.errors.scoreboard = e.message;
      }
      this.pollScoreboard();
    }, Math.max(wait, 1000)).unref();
  }
  async findLeetifyBoard(p) {
    const acc = this.settings.activeAccount;
    if (!acc?.steam64) return null;
    const res = await this.leetify.matches(acc.steam64);
    const list = Array.isArray(res) ? res : res?.matches || [];
    const m = list.find((x) => x.data_source === 'matchmaking' && !p.prevIds.has(x.id));
    return m ? leetifyScoreboard(m, acc.steam64) : null;
  }
  async findFaceitBoard(p) {
    await this.refreshFaceit();
    const item = this.faceit?.history?.items?.find((x) => !p.prevIds.has(x.match_id));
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
    const clean = (p) => (p ? (({ _matches, ...rest }) => rest)(p) : null);
    const cfg = this.cs2.data ? { ...this.cs2.data, crosshair: this.cs2.data.crosshair ? { ...this.cs2.data.crosshair, shareCode: s.manual.crosshairShareCode || null } : null } : null;
    const f = this.faceit;
    const se = s.faceitSession;
    const now = Date.now();
    return {
      updatedAt: new Date().toISOString(),
      demo: this.demo,
      streamerName: this.config.streamerName || acc?.label || '',
      queue: s.queue,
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
      premier: clean(premier),
      premierByAccount: Object.fromEntries(Object.entries(this.premierByAccount).map(([k, v]) => [k, clean(v)])),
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
      config: cfg,
      manual: {
        dpi: s.manual.dpi || null,
        edpi: s.manual.dpi && cfg?.sensitivity != null ? Math.round(s.manual.dpi * cfg.sensitivity) : null,
        aspectLabel: s.manual.aspectLabel || null,
        monitor: s.manual.monitor || null,
        crosshairShareCode: s.manual.crosshairShareCode || null,
      },
      chat: this.chat.slice(-8).map(({ id, ts, displayName, color, role, text, emotes }) => ({ id, ts, displayName, color, role, text, emotes })),
      toast: this.toast && this.toast.until > now ? this.toast : null,
      games: this.games.snapshot(),
      modules: s.modules,
      spotify: s.modules.spotify === false ? null : this.spotify.snapshot(),
      banner: s.banner,
      transition: { style: s.transition, ...this.regie.transition },
      scenes: s.scenes,
      live: this.live.snapshot(),
      clips: this.clips.snapshot(),
      nightbot: { connected: !!this.nightbot?.connected },
      twitchChannel: this.config.twitchChannel || '',
      settingsWarning: this.settings.warning || '',
      chatGamesConfig: { mapProno: s.chatGames.mapProno, roundProno: s.chatGames.roundProno, emoteRain: s.chatGames.emoteRain, mixedModules: s.chatGames.mixedModules, mapPool: s.chatGames.mapPool, pointsRules: s.chatGames.pointsRules },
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
