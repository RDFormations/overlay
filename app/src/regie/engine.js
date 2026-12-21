// Régie : choisit la situation (jeu, fin de map, menu, bureau, privé, BRB) et pousse la scène
// vers OBS et/ou Streamlabs. Tout est coupable : interrupteur général, pause, chaque règle, chaque logiciel.
import { EventEmitter } from 'node:events';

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
    this.log = [];
    this.syncTargets();
    for (const [k, t] of Object.entries(this.targets)) {
      t.on('sceneChanged', (name) => this.onExternalScene(k, name));
      t.on('status', () => this.emit('change'));
    }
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
  tick() {
    const r = this.r;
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
  async apply(rule, why) {
    this.applied = rule.id;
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
    this.addLog(`${rule.label} (${why})${names.length ? ' · ' + names.join(' · ') : ' · aucun logiciel connecté'}`);
  }
  // Un changement de scène qu'on n'a pas fait = le streamer a la main.
  onExternalScene(k, name) {
    const mine = this.lastSet[k];
    if (mine && mine.name === name && Date.now() - mine.at < 3000) return;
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
