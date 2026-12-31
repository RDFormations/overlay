// Régie : choisit la situation (jeu, fin de map, menu, bureau, privé, BRB) et pousse la scène
// vers OBS et/ou Streamlabs. Tout est coupable : interrupteur général, pause, chaque règle, chaque logiciel.
import { EventEmitter } from 'node:events';
import { SceneAudio } from './audio.js';

export const IGNORE_DEFAULT = ['obs64', 'obs32', 'obs', 'streamlabs obs', 'streamlabs desktop', 'streamlabs'];

export function decideSituation({ app, primary, idleSec, game, regie }) {
  const rule = (id) => regie.rules.find((r) => r.id === id);
  const brb = rule('brb');
  if (brb?.enabled && idleSec * 1000 >= brb.delayMs) return 'brb';
  if (!app) return null;
  if (regie.primaryOnly && primary === false) return null;
  const ignore = regie.ignoreApps || IGNORE_DEFAULT;
  if (ignore.includes(app)) return null;
  if (app === 'cs2') {
    if (game?.mapPhase === 'gameover') return 'endmap';
    if (!game || !game.map || game.activity === 'menu') return 'menu';
    return 'game';
  }
  if (regie.whitelist.includes(app)) return 'desktop';
  return 'private'; // privée OU inconnue : on ne montre rien par défaut
}

// Transition : l'overlay couvre l'écran (cover), la scène change dessous, puis il la découvre (open).
// L'écran est couvert en 710 ms (public/trans.css). On ne découvre qu'une fois la scène vraiment changée
// et chargée : une capture ou une source lente ne se voit pas.
export const COVER_MS = 800;
export const SETTLE_MS = 350;
const SETTLE_RELOAD = 700; // BRB : sa source se recharge à l'affichage
export const TRANSITIONS = ['bandes', 'volets', 'aucune'];
const LOOK = { game: 'jeu', endmap: 'jeu', menu: 'jeu' }; // même écran : pas de transition entre elles
const look = (id) => LOOK[id] || id;
const SOLO = ['web', 'cam']; // l'overlay n'y montre pas les alertes

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Regie extends EventEmitter {
  constructor({ settings, foreground, gsi, obs, streamlabs }) {
    super();
    this.settings = settings;
    this.fg = foreground;
    this.gsi = gsi;
    this.targets = { obs, streamlabs };
    this.desired = null;
    this.since = 0;
    this.applied = null;
    this.lastSet = { obs: null, streamlabs: null };
    this.seen = { obs: false, streamlabs: false };
    this.log = [];
    this.transition = null; // { id, at, to, cut, phase }
    this.shown = null;
    this.seq = 0;
    this.n = 0;
    this.audio = new SceneAudio({ settings, sl: streamlabs, log: (t) => this.addLog(t) });
    this.syncTargets();
    for (const [k, t] of Object.entries(this.targets)) {
      t.on('sceneChanged', (name) => this.onExternalScene(k, name));
      t.on('status', () => this.emit('change'));
    }
    streamlabs.on('status', () => this.audioOnConnect());
    setInterval(() => this.tick(), 250).unref();
  }
  get r() {
    return this.settings.data.regie;
  }
  syncTargets() {
    for (const k of ['obs', 'streamlabs']) {
      if (this.r[k]) this.targets[k].start();
      else this.targets[k].stop();
    }
  }
  // Streamlabs vient de se connecter : on règle le son de la scène déjà affichée
  audioOnConnect() {
    const t = this.targets.streamlabs;
    if (!t.connected) { this.audioSeen = false; return; }
    if (this.audioSeen || !t.currentName) return;
    this.audioSeen = true;
    this.audio.enter(this.r.rules.find((x) => x.streamlabs === t.currentName)?.id || null);
  }
  // Navigateur ou Full cam à l'écran : les alertes attendent
  get solo() { return SOLO.includes(this.shown) && ['obs', 'streamlabs'].some((k) => this.r[k] && this.targets[k].connected); }
  get active() {
    const r = this.r;
    if (!r.enabled || r.manualHold) return false;
    if (r.pausedUntil && Date.parse(r.pausedUntil) > Date.now()) return false;
    return true;
  }
  addLog(text) {
    const t = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.log.unshift({ t, text });
    this.log.length = Math.min(this.log.length, 40);
    this.emit('change');
  }
  // Scène tenue à la main (Prélive, Fin) déjà affichée quand le logiciel se connecte :
  // l'auto attend, sinon elle la quitterait à la première fenêtre ouverte.
  checkManualScene(k) {
    const t = this.targets[k];
    const name = k === 'obs' ? t.current : t.currentName;
    if (!t.connected) { this.seen[k] = false; return; }
    if (this.seen[k] || !name) return;
    this.seen[k] = true;
    if (this.lastSet[k]) return; // simple reconnexion
    const rule = this.manualRule(k, name);
    if (!rule) return;
    this.applied = this.shown = rule.id;
    if (this.r.enabled && !this.r.manualHold) { this.r.manualHold = true; this.settings.save(); this.addLog(`Scène ${name} affichée : auto en pause`); }
    this.emit('scene', rule.id);
  }
  manualRule(k, name) { return this.r.rules.find((x) => x.manual && x[k] === name); }
  tick() {
    const r = this.r;
    this.checkManualScene('obs');
    this.checkManualScene('streamlabs');
    if (r.pausedUntil && Date.parse(r.pausedUntil) <= Date.now()) {
      r.pausedUntil = null;
      this.settings.save();
      this.addLog('Pause terminée, auto reprise');
    }
    const s = decideSituation({ app: this.fg.app, primary: this.fg.primary, idleSec: this.fg.idle, game: this.gsi.game, regie: r });
    if (s !== this.desired) {
      this.desired = s;
      this.since = Date.now();
      this.emit('change');
    }
    if (!s || !this.active || s === this.applied) return;
    const rule = r.rules.find((x) => x.id === s);
    if (!rule?.enabled) return;
    const delay = s === 'brb' ? 0 : rule.delayMs; // BRB : le délai est déjà l'inactivité
    if (Date.now() - this.since < delay) return;
    this.apply(rule, `auto · ${this.fg.app || '—'}`);
  }
  // Lance l'animation. cut : l'écran est couvert d'un coup (la scène change tout de suite).
  startTransition(to, cut = false) {
    this.transition = { id: `${Date.now()}-${++this.n}`, at: Date.now(), to, cut, phase: 'cover' };
    this.emit('transition');
  }
  get covered() { return this.transition?.phase === 'cover'; }
  open() {
    if (!this.covered) return;
    this.transition = { ...this.transition, phase: 'open' };
    this.emit('transition');
  }
  // Bouton « Voir l'animation »
  async testTransition() {
    this.startTransition('game');
    const { id } = this.transition;
    await wait(COVER_MS + SETTLE_MS);
    if (this.transition.id === id) this.open();
  }
  changesScene(rule) {
    if (this.settings.data.transition === 'aucune' || look(this.shown) === look(rule.id)) return false;
    return ['obs', 'streamlabs'].some((k) => {
      const t = this.targets[k];
      return this.r[k] && t.connected && rule[k] && (k === 'obs' ? t.current : t.currentName) !== rule[k];
    });
  }
  async apply(rule, why) {
    this.applied = rule.id;
    const mine = ++this.seq;
    if (this.changesScene(rule)) {
      // Vers Privé, jamais d'attente : ton écran doit disparaître tout de suite.
      const cut = rule.id === 'private';
      this.startTransition(rule.id, cut);
      if (rule.streamlabs) this.audio.enter(rule.id, { cutOnly: true }); // le son part avant l'image
      if (!cut) {
        await wait(COVER_MS);
        if (this.seq !== mine) return; // une autre scène a été demandée entre-temps
      }
    }
    this.shown = rule.id;
    if (rule.manual) this.emit('scene', rule.id);
    const names = [];
    for (const k of ['obs', 'streamlabs']) {
      if (!this.r[k]) continue;
      const name = rule[k];
      if (!name) continue;
      const t = this.targets[k];
      if (!t.connected) continue;
      this.lastSet[k] = { name, at: Date.now() };
      try {
        await t.setScene(name);
        names.push(`${k === 'obs' ? 'OBS' : 'Streamlabs'} → ${name}`);
      } catch (e) {
        this.addLog(`${k === 'obs' ? 'OBS' : 'Streamlabs'} : ${e.message}`);
      }
    }
    if (rule.streamlabs) this.audio.enter(rule.id);
    this.addLog(`${rule.label} (${why})${names.length ? ' · ' + names.join(' · ') : ' · aucun logiciel connecté'}`);
    if (!this.covered) return;
    // BRB, et toutes les scènes hors jeu en économie de GPU : la page se recharge, on reste couvert le temps qu'il faut
    const reload = rule.id === 'brb' || (this.settings.data.eco?.on && look(rule.id) !== look('game'));
    await wait(reload ? SETTLE_RELOAD : SETTLE_MS);
    if (this.seq === mine) this.open();
  }
  // Un changement de scène qu'on n'a pas fait = le streamer a la main.
  onExternalScene(k, name) {
    const mine = this.lastSet[k];
    if (mine && mine.name === name && Date.now() - mine.at < 3000) return;
    this.seq++; // annule un changement automatique en attente
    this.open();
    this.shown = this.r.rules.find((x) => x[k] === name)?.id || null;
    if (k === 'streamlabs') this.audio.enter(this.shown);
    const manual = this.manualRule(k, name);
    if (manual) { this.applied = manual.id; this.emit('scene', manual.id); }
    if (!this.r.enabled || this.r.manualHold) return;
    this.r.manualHold = true;
    this.settings.save();
    this.addLog(`Scène changée à la main (${name}) : auto en pause`);
  }
  // Depuis control.html
  manualScene(ruleId) {
    const rule = this.r.rules.find((x) => x.id === ruleId);
    if (!rule) return;
    if (this.r.enabled) this.r.manualHold = true;
    this.settings.save();
    this.apply(rule, 'à la main');
  }
  resume() {
    this.r.manualHold = false;
    this.r.pausedUntil = null;
    this.applied = null;
    this.settings.save();
    this.addLog('Auto reprise');
  }
  status() {
    const t = (k) => {
      const x = this.targets[k];
      return {
        enabled: !!this.r[k],
        connected: !!x.connected,
        error: x.lastError || null,
        current: k === 'obs' ? x.current : x.currentName,
        scenes: k === 'obs' ? x.scenes : x.scenes.map((s) => s.name),
      };
    };
    return {
      ...this.r,
      active: this.active,
      desired: this.desired,
      applied: this.applied,
      foreground: { app: this.fg.app, primary: this.fg.primary, idle: this.fg.idle, available: this.fg.available },
      obsStatus: t('obs'),
      streamlabsStatus: t('streamlabs'),
      log: this.log,
    };
  }
}
