// Jeux du chat : l'overlay lit le chat et compte lui-même. Nightbot n'intervient pas.
// Règle : rien ne s'affiche pendant un round live. Tout se joue au freezetime, en fin de round,
// en fin de map ou au menu.
import { EventEmitter } from 'node:events';

const MIXED = { crosshair: 8000, form: 8000, session: 8000, last: 8000, scoreboard: 12000, top: 8000 };
const COOLDOWN = { crosshair: 15000, form: 15000, session: 10000, last: 15000, scoreboard: 30000, top: 30000 };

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

    gsi.on('warmup', () => this.openMapProno());
    gsi.on('freezetime', (g) => {
      if ((g.roundsPlayed ?? 0) === 0 && !this.mapProno.open && this.cfg.mapProno && !this.mapProno.locked) this.openMapProno();
      if (this.cfg.roundProno) this.roundProno = { open: true, votes: new Map(), result: null };
      this.emit('change');
    });
    gsi.on('roundLive', (g) => {
      if (this.mapProno.open && (g.roundsPlayed ?? 0) >= 0) { this.mapProno.open = false; this.mapProno.locked = true; }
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
  addPoints(users) {
    const pts = this.cfg.points;
    for (const u of users) pts[u] = (pts[u] || 0) + 1;
    this.settings.save();
  }
  onRoundOver(kills) {
    if (this.roundProno.votes.size) {
      const right = Math.min(kills ?? 0, 3);
      const winners = [...this.roundProno.votes].filter(([, v]) => v === right).map(([u]) => u);
      this.addPoints(winners);
      this.roundProno.result = { kills: right, winners: winners.length, total: this.roundProno.votes.size, until: Date.now() + 3000 };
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
      const winners = [...this.mapProno.votes].filter(([, v]) => v === want).map(([u]) => u);
      this.addPoints(winners);
      this.mapProno.result = { outcome: res, winners: winners.length, total: this.mapProno.votes.size, until: Date.now() + 8000 };
    }
    this.mapProno.open = false;
    this.emit('change');
  }
  // Appelé quand le scoreboard de fin de map est prêt
  openMvp(names) {
    this.mvp = { open: true, until: Date.now() + 30_000, votes: new Map(), names: names.map((n) => n.toLowerCase()), display: names };
    this.emit('change');
  }
  openMapVote(seconds = 60) {
    this.vote = { open: true, until: Date.now() + seconds * 1000, votes: new Map() };
    this.emit('change');
  }
  closeMapVote() {
    this.vote.open = false;
    this.emit('change');
  }
  tick() {
    let ch = false;
    if (this.trigger && this.trigger.until < Date.now()) { this.trigger = null; ch = true; }
    if (this.rain && this.rain.until < Date.now()) { this.rain = null; ch = true; }
    if (this.mvp.open && this.mvp.until < Date.now()) { this.mvp.open = false; this.mvp.closedAt = Date.now(); ch = true; }
    if (this.vote.open && this.vote.until < Date.now()) { this.vote.open = false; ch = true; }
    if (this.mapProno.result && this.mapProno.result.until < Date.now()) { this.mapProno.result = null; ch = true; }
    if (this.roundProno.result && this.roundProno.result.until < Date.now()) { this.roundProno.result = null; ch = true; }
    if (ch) this.emit('change');
  }
  showModule(module, force = false) {
    if (!force) {
      if (!this.cfg.mixedModules) return false;
      if (this.liveRound) return false; // rien pendant un round
      const last = this.lastTrigger[module] || 0;
      if (Date.now() - last < (COOLDOWN[module] || 10_000)) return false;
    }
    this.lastTrigger[module] = Date.now();
    this.trigger = { module, until: Date.now() + (MIXED[module] || 8000) };
    this.emit('change');
    return true;
  }
  onMessage(msg) {
    const user = msg.user.toLowerCase();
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
    if ((cmd === 'w' || cmd === 'l') && this.mapProno.open) { this.mapProno.votes.set(user, cmd); ch = true; }
    else if (/^[0-3]$/.test(cmd) && this.roundProno.open) { this.roundProno.votes.set(user, Number(cmd)); ch = true; }
    else if (cmd === 'mvp' && this.mvp.open && arg) {
      const n = arg.toLowerCase().replace(/^@/, '');
      if (this.mvp.names.includes(n)) { this.mvp.votes.set(user, n); ch = true; }
    } else if (cmd === 'vote' && this.vote.open && arg) {
      const m = arg.toLowerCase().replace(/^de_/, '');
      if (this.cfg.mapPool.includes(m)) { this.vote.votes.set(user, m); ch = true; }
    } else if (cmd === 'q' && arg) {
      if (this.questions.length < 50 && !this.questions.some((q) => q.user === msg.displayName)) {
        this.questions.push({ id: msg.id, user: msg.displayName, text: arg.slice(0, 140) });
        ch = true;
      }
    } else if (cmd === 'defi' && arg) {
      if (this.defis.length < 50 && !this.defis.some((q) => q.user === msg.displayName)) {
        this.defis.push({ id: msg.id, user: msg.displayName, text: arg.slice(0, 80) });
        ch = true;
      }
    } else if (cmd in MIXED) {
      this.emit('mixed', cmd);
    }
    if (ch) this.emit('change');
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
  resetPoints() {
    this.cfg.points = {};
    this.settings.save();
    this.emit('change');
  }
  top(n = 5) {
    return Object.entries(this.cfg.points).sort((a, b) => b[1] - a[1]).slice(0, n).map(([user, pts]) => ({ user, pts }));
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
      question: this.shownQuestion,
      defi: this.activeDefi,
      questions: this.questions,
      defis: this.defis,
      trigger: this.trigger,
      rain: this.rain,
    };
  }
}
