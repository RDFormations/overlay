// Jeux du chat : l'overlay lit le chat et compte lui-même. Nightbot n'intervient pas.
// Règle : rien ne s'affiche pendant un round live. Tout se joue au freezetime, en fin de round,
// en fin de map ou au menu.
import { EventEmitter } from 'node:events';
import { seasonId, isSeason, monthName } from '../shared/season.js';

const MIXED = { crosshair: 8000, form: 8000, session: 8000, last: 8000, scoreboard: 12000, top: 8000, fiche: 15000 };
// Valeurs par défaut, réglables dans le panneau (settings.chatGames.pointsRules).
export const RULES = { map: 3, round: 1, participation: 0, streakEvery: 3, streakBonus: 2 };
const COOLDOWN = { crosshair: 15000, form: 15000, session: 10000, last: 15000, scoreboard: 30000, top: 30000, fiche: 30000 };

export class ChatGames extends EventEmitter {
  constructor({ settings, gsi }) {
    super();
    this.settings = settings;
    this.gsi = gsi;
    this.mapProno = { open: false, votes: new Map(), result: null };
    this.roundProno = { open: false, votes: new Map(), result: null };
    this.mvp = { open: false, until: 0, votes: new Map(), names: [] };
    this.vote = { open: false, until: 0, votes: new Map() };
    this.questions = [];   // { id, user, text }
    this.defis = [];
    this.shownQuestion = null;
    this.activeDefi = null;
    this.trigger = null;   // { module, until }
    this.rain = null;      // { emotes:[{id,code}], until }
    this.recentEmotes = [];
    this.lastTrigger = {};
    this.delaySec = () => 0; // délai du stream (branché par hub.js)
    this.inLive = () => false; // un live est en cours ? (branché par hub.js)
    this.now = Date.now;
    this.names = new Map(); // login → pseudo affiché, vu dans le chat

    gsi.on('warmup', () => this.openMapProno());
    gsi.on('freezetime', (g) => {
      if ((g.roundsPlayed ?? 0) === 0 && !this.mapProno.open && this.cfg.mapProno && !this.mapProno.locked) this.openMapProno();
      // Avec un délai, le round est fini avant que les viewers voient le freezetime : pas de prono de round
      if (this.cfg.roundProno && !this.delaySec()) this.roundProno = { open: true, votes: new Map(), result: null };
      this.emit('change');
    });
    gsi.on('roundLive', (g) => {
      if (this.mapProno.open && (g.roundsPlayed ?? 0) >= 0) {
        this.mapProno.open = false;
        this.mapProno.locked = true;
        this.mapProno.lateUntil = Date.now() + this.delaySec() * 1000; // les viewers sont en retard : leurs votes aussi
      }
      this.roundProno.open = false;
      this.emit('change');
    });
    gsi.on('roundOver', ({ kills }) => this.onRoundOver(kills));
    gsi.on('gameover', () => this.onGameover());
    gsi.on('activity', (a) => { if (a === 'menu') this.resetMap(); });
    setInterval(() => this.tick(), 500).unref();
  }
  get cfg() {
    return this.settings.data.chatGames;
  }
  get liveRound() {
    return this.gsi.game?.roundPhase === 'live';
  }
  resetMap() {
    this.mapProno = { open: false, votes: new Map(), result: null, locked: false };
    this.roundProno = { open: false, votes: new Map(), result: null };
    this.emit('change');
  }
  openMapProno() {
    if (!this.cfg.mapProno) return;
    this.mapProno = { open: true, votes: new Map(), result: null, locked: false };
    this.emit('change');
  }
  get rules() {
    return { ...RULES, ...(this.cfg.pointsRules || {}) };
  }
  // Points des pronos. `points` garde le total par pseudo (en minuscules) ;
  // `players` garde le reste : pseudo affiché, pronos justes / joués, série en cours.
  player(login) {
    const P = (this.cfg.players ||= {});
    return (P[login] ||= { name: login, right: 0, played: 0, streak: 0, best: 0 });
  }
  // Règle les pronos d'une manche. `votes` : Map(login → vote). Renvoie le détail des gains.
  settle(votes, isRight, base) {
    const r = this.rules;
    const pts = (this.cfg.points ||= {});
    let winners = 0;
    let streaks = 0;
    for (const [login, v] of votes) {
      const p = this.player(login);
      if (this.names.has(login)) p.name = this.names.get(login);
      p.played++;
      let gain = r.participation;
      if (isRight(v)) {
        winners++;
        p.right++;
        p.streak++;
        p.best = Math.max(p.best, p.streak);
        gain += base;
        this.emit('right', login, p.name);
        if (r.streakEvery > 0 && r.streakBonus > 0 && p.streak % r.streakEvery === 0) { gain += r.streakBonus; streaks++; }
      } else p.streak = 0;
      if (gain) pts[login] = (pts[login] || 0) + gain;
    }
    this.settings.save();
    return { winners, total: votes.size, pts: base, streaks };
  }
  onRoundOver(kills) {
    if (this.roundProno.votes.size) {
      const right = Math.min(kills ?? 0, 3);
      const res = this.settle(this.roundProno.votes, (v) => v === right, this.rules.round);
      this.roundProno.result = { kills: right, ...res, until: Date.now() + 3000 };
    }
    this.roundProno.open = false;
    if (this.cfg.emoteRain && kills >= 4) {
      this.rainArmed = Date.now() + 3000;
      this.startRain();
    }
    this.emit('change');
  }
  startRain() {
    const since = Date.now() - 10_000;
    const emotes = this.recentEmotes.filter((e) => e.at >= since).map(({ id, code }) => ({ id, code })).slice(-40);
    this.rain = { emotes, until: Date.now() + 3000 };
  }
  onGameover() {
    const res = this.gsi.mapResult();
    if (this.mapProno.votes.size && res && res !== 'tie') {
      const want = res === 'win' ? 'w' : 'l';
      const r = this.settle(this.mapProno.votes, (v) => v === want, this.rules.map);
      this.mapProno.result = { outcome: res, ...r, until: Date.now() + 8000 };
    }
    this.mapProno.open = false;
    this.mapProno.lateUntil = 0;
    this.emit('change');
  }
  // Appelé quand le scoreboard de fin de map est prêt
  openMvp(names) {
    this.mvp = { open: true, until: Date.now() + 30_000 + this.delaySec() * 1000, votes: new Map(), names: names.map((n) => n.toLowerCase()), display: names };
    this.emit('change');
  }
  openMapVote(seconds = 60) {
    this.vote = { open: true, until: Date.now() + (seconds + this.delaySec()) * 1000, votes: new Map() };
    this.emit('change');
  }
  closeMapVote() {
    this.vote.open = false;
    this.emit('change');
  }
  tick() {
    this.seasonTick();
    let ch = false;
    if (this.trigger && this.trigger.until < Date.now()) { this.trigger = null; ch = true; }
    if (this.rain && this.rain.until < Date.now()) { this.rain = null; ch = true; }
    if (this.mvp.open && this.mvp.until < Date.now()) { this.mvp.open = false; this.mvp.closedAt = Date.now(); ch = true; }
    if (this.vote.open && this.vote.until < Date.now()) { this.vote.open = false; ch = true; }
    if (this.mapProno.result && this.mapProno.result.until < Date.now()) { this.mapProno.result = null; ch = true; }
    if (this.roundProno.result && this.roundProno.result.until < Date.now()) { this.roundProno.result = null; ch = true; }
    if (ch) this.emit('change');
  }
  showModule(module, force = false, item) {
    if (!force) {
      if (!this.cfg.mixedModules) return false;
      if (this.liveRound) return false; // rien pendant un round
      const last = this.lastTrigger[module] || 0;
      if (Date.now() - last < (COOLDOWN[module] || 10_000)) return false;
    }
    this.lastTrigger[module] = Date.now();
    this.trigger = { module, until: Date.now() + (MIXED[module] || 8000), ...(item && { item }) };
    this.emit('change');
    return true;
  }
  onMessage(msg) {
    const user = msg.user.toLowerCase();
    if (msg.displayName) { this.names.set(user, msg.displayName); if (this.names.size > 5000) this.names.delete(this.names.keys().next().value); }
    if (msg.emotes?.length) {
      const at = Date.now();
      for (const e of msg.emotes) this.recentEmotes.push({ ...e, at });
      if (this.recentEmotes.length > 200) this.recentEmotes.splice(0, this.recentEmotes.length - 200);
      if (this.rain && this.rain.emotes.length < 60) this.rain.emotes.push(...msg.emotes.map(({ id, code }) => ({ id, code })));
    }
    const t = msg.text.trim();
    if (!t.startsWith('!')) return;
    const [cmdRaw, ...rest] = t.slice(1).split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const arg = rest.join(' ').trim();
    let ch = false;
    if ((cmd === 'w' || cmd === 'l') && (this.mapProno.open || Date.now() < (this.mapProno.lateUntil || 0))) { this.mapProno.votes.set(user, cmd); ch = true; }
    else if (/^[0-3]$/.test(cmd) && this.roundProno.open) { this.roundProno.votes.set(user, Number(cmd)); ch = true; }
    else if (cmd === 'mvp' && this.mvp.open && arg) {
      const n = arg.toLowerCase().replace(/^@/, '');
      if (this.mvp.names.includes(n)) { this.mvp.votes.set(user, n); ch = true; }
    } else if (cmd === 'vote' && this.vote.open && arg) {
      const m = arg.toLowerCase().replace(/^de_/, '');
      if (this.cfg.mapPool.includes(m)) { this.vote.votes.set(user, m); ch = true; }
    } else if (cmd === 'q' && arg) {
      if (this.questions.length < 50 && !this.questions.some((q) => q.user === msg.displayName)) {
        this.questions.push({ id: msg.id, login: user, user: msg.displayName, text: arg.slice(0, 140) });
        ch = true;
      }
    } else if (cmd === 'defi' && arg) {
      if (this.defis.length < 50 && !this.defis.some((q) => q.user === msg.displayName)) {
        this.defis.push({ id: msg.id, login: user, user: msg.displayName, text: arg.slice(0, 80) });
        ch = true;
      }
    } else if (cmd in MIXED) {
      this.emit('mixed', cmd);
    }
    if (ch) this.emit('change');
  }
  // Message supprimé, viewer banni ou chat vidé : sa question et son défi partent, même déjà affichés
  forget({ id, user }) {
    if (!id && !user) return; // chat vidé : la file du streamer reste
    const keep = (x) => (id ? x.id !== id : x.login !== user);
    this.questions = this.questions.filter(keep);
    this.defis = this.defis.filter(keep);
    if (this.shownQuestion && !keep(this.shownQuestion)) this.shownQuestion = null;
    if (this.activeDefi && !keep(this.activeDefi)) this.activeDefi = null;
    this.emit('change');
  }
  // Pour control.html
  moderate(kind, id, action) {
    const list = kind === 'q' ? this.questions : this.defis;
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [item] = list.splice(i, 1);
    if (action === 'show') {
      if (kind === 'q') this.shownQuestion = item;
      else this.activeDefi = item;
    }
    this.emit('change');
  }
  clearShown(kind) {
    if (kind === 'q') this.shownQuestion = null;
    else this.activeDefi = null;
    this.emit('change');
  }
  // Nouveau mois : le podium est gardé, le classement copié, puis les points repartent de zéro.
  // Jamais pendant un live, une game ou un prono.
  seasonTick() {
    const se = this.cfg.season;
    if (!se?.on || this.now() < (this.seasonRetry || 0)) return;
    const id = seasonId(this.now());
    if (!isSeason(se.id)) { se.id = id; this.settings.save(); return this.emit('change'); }
    if (id <= se.id || this.gsi.game?.map || this.mapProno.open || this.inLive()) return;
    const old = se.id;
    const board = this.leaderboard();
    try {
      if (board.length) this.settings.snapshot?.(`saison-${old}`, { saison: old, points: this.cfg.points, players: this.cfg.players || {} });
    } catch (e) { // pas de copie, pas de remise à zéro
      this.seasonRetry = this.now() + 10 * 60_000;
      console.error(`[saison] copie du classement impossible, points gardés : ${e.message}`);
      return;
    }
    if (board.length) {
      se.last = { id: old, players: board.length, top: board.slice(0, 3).map(({ user, pts }) => ({ user, pts })) };
      this.cfg.points = {};
      this.cfg.players = {};
      this.emit('season', { id: old, month: monthName(old), best: board[0] });
    }
    se.id = id;
    this.settings.save();
    this.emit('change');
  }
  setSeason(on) {
    const se = this.cfg.season;
    if (on && !se.on) se.id = seasonId(this.now()); // pas de remise à zéro surprise en rallumant
    se.on = !!on;
  }
  // Podium de l'écran de Fin : le mois en cours, ou celui d'avant si personne n'a encore de point
  podium() {
    const se = this.cfg.season || {};
    const top = this.top(3).filter((x) => x.pts > 0);
    if (top.length) return { id: se.on ? se.id : '', top };
    return se.on && se.last ? { id: se.last.id, top: se.last.top } : null;
  }
  resetPoints() {
    // Copie du classement avant de l'effacer : data/backups/reglages/points-….json
    if (Object.keys(this.cfg.points || {}).length) this.settings.snapshot?.('points', { points: this.cfg.points, players: this.cfg.players || {} });
    this.cfg.points = {};
    this.cfg.players = {};
    this.settings.save();
    this.emit('change');
  }
  adjustPoints(user, delta) {
    const login = String(user || '').trim().toLowerCase().replace(/^@/, '').slice(0, 40);
    const d = Math.round(Number(delta));
    if (!login || !Number.isFinite(d) || !d) return;
    const pts = (this.cfg.points ||= {});
    pts[login] = Math.max(0, (pts[login] || 0) + d);
    this.player(login);
    this.settings.save();
    this.emit('change');
  }
  removePlayer(user) {
    const login = String(user || '').toLowerCase();
    delete this.cfg.points[login];
    if (this.cfg.players) delete this.cfg.players[login];
    this.settings.save();
    this.emit('change');
  }
  // Classement complet : points décroissants, puis plus de pronos justes, puis ordre alphabétique.
  leaderboard() {
    const P = this.cfg.players || {};
    return Object.entries(this.cfg.points || {})
      .map(([login, pts]) => {
        const p = P[login] || {};
        return { login, user: p.name || login, pts, right: p.right || 0, played: p.played || 0, streak: p.streak || 0, best: p.best || 0 };
      })
      .sort((a, b) => b.pts - a.pts || b.right - a.right || a.login.localeCompare(b.login))
      .map((x, i) => ({ rank: i + 1, ...x }));
  }
  top(n = 5) {
    return this.leaderboard().slice(0, n).map(({ user, pts }) => ({ user, pts }));
  }
  snapshot() {
    const count = (votes, keys) => {
      const c = Object.fromEntries(keys.map((k) => [k, 0]));
      for (const v of votes.values()) if (v in c) c[v]++;
      return c;
    };
    return {
      mapProno: { open: this.mapProno.open, counts: count(this.mapProno.votes, ['w', 'l']), total: this.mapProno.votes.size, result: this.mapProno.result },
      roundProno: { open: this.roundProno.open, counts: count(this.roundProno.votes, [0, 1, 2, 3]), total: this.roundProno.votes.size, result: this.roundProno.result },
      mvp: { open: this.mvp.open, until: this.mvp.until, counts: count(this.mvp.votes, this.mvp.names), names: this.mvp.display || [] },
      vote: { open: this.vote.open, until: this.vote.until, counts: count(this.vote.votes, this.cfg.mapPool), total: this.vote.votes.size },
      top: this.top(),
      season: this.cfg.season,
      podium: this.podium(),
      board: this.leaderboard().slice(0, 50),
      players: Object.keys(this.cfg.points || {}).length,
      question: this.shownQuestion,
      defi: this.activeDefi,
      questions: this.questions,
      defis: this.defis,
      trigger: this.trigger,
      rain: this.rain,
    };
  }
}
