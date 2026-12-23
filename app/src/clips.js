// Clip Twitch automatique quand le streamer fait 3, 4 ou 5 kills dans le même round.
// Un seul clip par action : on attend la fin du round, sa mort, ou 8 s sans nouveau kill.
// Twitch garde les 85 s avant l'appel et environ 5 s après. Un clip dure 60 s au maximum.
import { TwitchError } from './twitch-api.js';

const QUIET = 8000;   // sans nouveau kill
const AFTER = 4000;   // après la fin du round, la mort ou l'ace
const TAIL = 5;       // secondes que Twitch ajoute après l'appel
const LEAD = 6;       // secondes gardées avant le premier kill
const NO_ROUNDS = new Set(['deathmatch', 'gungameprogressive', 'gungametrbomb']);
export const killName = (n) => (n >= 5 ? 'ACE' : `${n}K`);
export const clipSeconds = (firstKill, at) => Math.max(15, Math.min(60, Math.round((at - firstKill) / 1000 + LEAD + TAIL)));
const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const safe = (u) => (/^https:\/\/([\w-]+\.)?twitch\.tv\//.test(u || '') ? u : '');
const WHY = {
  403: 'Ta chaîne n’autorise pas ce compte à créer des clips. Vérifie le réglage des clips sur Twitch.',
  404: 'Pas de clip : tu n’es pas en live sur Twitch.',
};

export class Clips {
  constructor({ hub, api, wait = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); }) }) {
    this.hub = hub;
    this.api = api;
    this.wait = wait;
    this.kills = null; // null = pas encore vu ce round
    this.times = [];
    this.busy = 0;
    this.last = null;  // { ok, text }
    api.on('change', () => hub.changed());
  }
  get cfg() { return this.hub.settings.data.clips; }

  // Appelé à chaque état reçu de CS2
  onGame(now = Date.now()) {
    const gsi = this.hub.gsi;
    const g = gsi.game;
    if (!g?.map || g.mapPhase === 'warmup' || NO_ROUNDS.has(g.mode)) return this.reset(null);
    const n = gsi.ownRoundKills;
    if (this.kills == null) { this.kills = n; return; } // appli lancée en plein round : on ne devine pas
    if (n < this.kills) this.reset(n); // nouveau round
    if (n > this.kills) {
      for (let i = this.kills; i < n; i++) this.times.push(now);
      this.kills = n;
      if (this.cfg.on && n >= this.cfg.min) this.arm(n >= 5 ? AFTER : QUIET, now);
    }
    const over = g.roundPhase === 'over' || g.mapPhase === 'gameover' || g.spectating || g.me?.health === 0;
    if (over && this.armed && !this.armed.over) { this.armed.over = true; this.arm(Math.min(AFTER, this.armed.at - now), now); }
  }
  reset(n) {
    if (this.armed) this.finish(); // le round suivant commence : on clippe tout de suite
    this.kills = n;
    this.times = [];
  }
  arm(ms, now) {
    clearTimeout(this.armed?.timer);
    const wait = Math.max(0, ms);
    this.armed = { ...this.armed, kills: this.kills, first: this.times[0], map: this.hub.gsi.game.map, at: now + wait, timer: setTimeout(() => this.finish(), wait) };
    this.armed.timer.unref?.();
  }
  finish() {
    const a = this.armed;
    clearTimeout(a.timer);
    this.armed = null;
    this.job = this.make({ title: `${killName(a.kills)} sur ${mapName(a.map)}`, duration: clipSeconds(a.first, Date.now()) });
  }
  manual() {
    if (!this.hub.demo && !this.api.connected) throw new Error('Connecte d’abord ton compte dans Configuration → Twitch.');
    const map = this.hub.gsi.game?.map;
    this.job = this.make({ title: map ? `Clip sur ${mapName(map)}` : 'Clip du live', duration: 30 });
  }

  async make({ title, duration }) {
    const event = (text, extra = {}) => this.hub.live.event({ type: 'clip', text, thank: false, ...extra });
    if (this.hub.demo) return event(`${title} (exemple, aucun clip créé)`);
    if (!this.api.connected) return this.done(false, 'Pas de clip : compte Twitch pas connecté.');
    this.busy++;
    this.hub.changed();
    try {
      // Délai du stream : Twitch reçoit l'action plus tard, le clip attend autant
      const late = this.hub.delay.effective;
      if (late) await this.wait(late * 1000);
      let c;
      try { c = await this.api.createClip({ title, duration }); } catch (e) {
        if (e instanceof TwitchError && e.status < 500 && e.status !== 429) throw e;
        await this.wait(3000); // coupure passagère : un seul nouvel essai
        c = await this.api.createClip({ title, duration });
      }
      const url = safe(await this.api.clipUrl(c.id));
      if (!url) throw new Error(`Twitch n’a pas confirmé le clip « ${title} ».`);
      event(title, { url, editUrl: safe(c.editUrl) });
      this.done(true, `Dernier clip : ${title}`);
    } catch (e) {
      const text = WHY[e.status] || (e instanceof TwitchError || /^Twitch/.test(e.message) ? e.message : 'Pas de clip : Twitch est injoignable.');
      if (e.status !== 404) event(`Clip raté (${title}) : ${text}`);
      this.done(false, text);
    } finally { this.busy--; this.hub.changed(); }
  }
  done(ok, text) { this.last = { ok, text }; this.hub.changed(); }
  snapshot() {
    return { on: this.cfg.on, min: this.cfg.min, connected: this.api.connected, busy: this.busy > 0, last: this.last, error: this.api.error };
  }
}
