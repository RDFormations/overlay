// Viewers et follows de la chaîne, lus sur Twitch avec le compte connecté.
// Les follows passent un par un à l'écran, et attendent la fin du round si le streamer le veut.
const STREAM_MS = 30_000;   // Twitch ne met pas ce nombre à jour plus vite
const FOLLOW_MS = 10_000;
const ERROR_MS = 60_000;
const GAP = 800;            // entre deux alertes
const MAX_WAIT = 150_000;   // Deathmatch : le « round » ne finit jamais
const GROUP = 4;            // au-delà, une seule alerte pour tous

export const ALERT_SOUNDS = ['aucun', 'ding', 'arcade', 'grave'];
export const ALERT_COLORS = ['theme', 'violet', 'rose', 'rouge', 'vert', 'bleu'];
export const ALERT_PLACES = ['cam', 'centre'];
export function cleanAlert(cur, n) {
  const line = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const int = (v, min, max, def) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : def; };
  const one = (k, list) => (list.includes(n[k]) ? n[k] : cur[k]);
  return {
    on: 'on' in n ? !!n.on : cur.on,
    wait: 'wait' in n ? !!n.wait : cur.wait,
    title: 'title' in n ? line(n.title) || '{pseudo}' : cur.title,
    text: 'text' in n ? line(n.text) : cur.text,
    seconds: 'seconds' in n ? int(n.seconds, 3, 20, cur.seconds) : cur.seconds,
    volume: 'volume' in n ? int(n.volume, 0, 100, cur.volume) : cur.volume,
    sound: one('sound', ALERT_SOUNDS), color: one('color', ALERT_COLORS), place: one('place', ALERT_PLACES),
  };
}

export class Audience {
  constructor({ hub, api, now = Date.now }) {
    this.hub = hub;
    this.api = api;
    this.now = now;
    this.viewers = null;   // null = pas en live, ou inconnu
    this.followers = null;
    this.error = '';
    this.seen = null;      // null = premier passage : on ne salue pas les anciens
    this.queue = [];       // { name, at }
    this.current = null;   // { id, name, until }
    this.n = 0;
  }
  get cfg() { return this.hub.settings.data.follow; }

  start() {
    const loop = (fn, ms) => {
      const run = async () => {
        let next = ms;
        try { await fn(); } catch (e) { next = ERROR_MS; if (fn === follows) this.setError(e); else this.setViewers(null); }
        setTimeout(run, next).unref();
      };
      run();
    };
    const follows = () => this.checkFollows();
    loop(() => this.checkStream(), STREAM_MS);
    loop(follows, FOLLOW_MS);
    setInterval(() => this.tick(), 500).unref();
  }
  setViewers(v) { if (v !== this.viewers) { this.viewers = v; this.hub.changed(); } }
  setError(e) {
    const t = e?.status === 401 || e?.status === 403 ? 'Twitch refuse la liste des follows : connecte le compte de la chaîne.' : 'Follows : Twitch ne répond pas. Nouvel essai dans 1 minute.';
    if (t !== this.error) { this.error = t; this.hub.changed(); }
  }
  async checkStream() {
    if (!this.api.connected) return this.setViewers(null);
    this.setViewers(await this.api.viewers());
  }
  async checkFollows() {
    if (!this.api.connected || !this.api.canFollows) { this.seen = null; this.followers = null; this.error = ''; return; }
    const { total, list } = await this.api.followers();
    const changed = total !== this.followers || this.error;
    this.followers = total;
    this.error = total > 0 && !list.length ? 'Twitch ne donne pas la liste des follows : connecte le compte de la chaîne.' : '';
    if (changed) this.hub.changed();
    const at = (f) => Date.parse(f.followed_at) || 0;
    const first = !this.seen;
    if (first) { this.seen = new Set(); this.since = Math.max(0, ...list.map(at)); }
    // Quelqu'un qui part fait remonter un vieux follow dans la liste : on regarde aussi la date
    const fresh = list.filter((f) => !this.seen.has(f.user_id) && !first && at(f) >= this.since).sort((a, b) => at(a) - at(b));
    for (const f of list) this.seen.add(f.user_id);
    if (!fresh.length) return;
    const names = fresh.map((f) => f.user_name || f.user_login);
    if (fresh.length > 10) this.hub.live.event({ type: 'follow', user: names[0], text: `et ${names.length - 1} autres suivent la chaîne` });
    else for (const f of fresh) this.hub.live.event({ type: 'follow', user: f.user_name || f.user_login, login: f.user_login || '', text: 'suit la chaîne' });
    if (this.cfg.on) this.queue.push(...names.map((name) => ({ name, at: this.now() })));
    this.tick();
  }
  test() {
    this.current = null;
    this.show('Pseudo (exemple)');
  }
  tick() {
    const now = this.now();
    if (this.current && now < this.current.until + GAP) return;
    if (!this.cfg.on) this.queue = [];
    if (!this.queue.length) return;
    const g = this.hub.gsi.game;
    if (this.cfg.wait && g?.roundPhase === 'live' && !g.spectating && now - this.queue[0].at < MAX_WAIT) return;
    if (this.queue.length > GROUP) {
      const all = this.queue.splice(0);
      return this.show(`${all[0].name} + ${all.length - 1} autres`);
    }
    this.show(this.queue.shift().name);
  }
  show(name) {
    const now = this.now();
    this.current = { id: `${now}-${++this.n}`, name, at: now, until: now + this.cfg.seconds * 1000 };
    this.hub.changed();
    setTimeout(() => this.hub.changed(), this.cfg.seconds * 1000 + 50).unref?.();
  }
  snapshot() {
    return {
      viewers: this.viewers, followers: this.followers, error: this.error, connected: this.api.connected, canFollows: this.api.canFollows,
      alert: { ...this.cfg }, follow: this.current && this.current.until > this.now() ? this.current : null,
    };
  }
}
