// Viewers, follows et nombre de subs de la chaîne, lus sur Twitch avec le compte connecté.
// Les alertes (follow, sub, raid, bits) passent une par une à l'écran, et attendent la fin du round si le streamer le veut.
const STREAM_MS = 30_000;   // Twitch ne met pas ce nombre à jour plus vite
const FOLLOW_MS = 10_000;
const SUBS_MS = 60_000;
const ERROR_MS = 60_000;
const GAP = 800;            // entre deux alertes
const MAX_WAIT = 150_000;   // Deathmatch : le « round » ne finit jamais
const GROUP = 4;            // au-delà, une seule alerte pour tous

// Alerte → réglage, de la plus urgente à la moins urgente
export const ALERTS = { raid: 'raidAlert', sub: 'subAlert', bits: 'bitsAlert', follow: 'follow' };
const EXAMPLES = { raid: 'lance un raid avec 24 viewers', sub: 'se réabonne : 7 mois', bits: 'envoie 100 bits', follow: '' };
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
    ...('min' in cur && { min: 'min' in n ? int(n.min, 1, 100_000, cur.min) : cur.min }), // raid : viewers, bits : bits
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
    this.subs = null;      // null = pas encore reçu, ou pas le droit
    this.subsError = '';
    this.error = '';
    this.seen = null;      // null = premier passage : on ne salue pas les anciens
    this.queue = [];       // { name, at, kind, detail, login }
    this.current = null;   // { id, name, kind, detail, until }
    this.n = 0;
  }
  cfg(kind) { return this.hub.settings.data[ALERTS[kind]]; }

  start() {
    const loop = (fn, ms) => {
      const run = async () => {
        let next = ms;
        try { await fn(); } catch (e) { next = ERROR_MS; if (fn === follows) this.setError(e); else if (fn === subs) this.setSubs(this.subs, e); else this.setViewers(null); }
        setTimeout(run, next).unref();
      };
      run();
    };
    const follows = () => this.checkFollows();
    const subs = () => this.checkSubs();
    loop(() => this.checkStream(), STREAM_MS);
    loop(subs, SUBS_MS);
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
  setSubs(n, e) {
    const t = !e ? '' : e.status === 401 || e.status === 403 ? 'Twitch refuse le nombre de subs : connecte le compte de la chaîne.' : 'Subs : Twitch ne répond pas. Nouvel essai dans 1 minute.';
    if (n === this.subs && t === this.subsError) return;
    this.subs = n;
    this.subsError = t;
    this.hub.changed();
  }
  async checkSubs() {
    if (!this.api.connected || !this.api.canSubs) return this.setSubs(null);
    this.setSubs(await this.api.subs());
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
    if (this.cfg('follow').on) this.queue.push(...fresh.map((f, i) => ({ name: names[i], login: (f.user_login || '').toLowerCase(), at: this.now(), kind: 'follow' })));
    this.tick();
  }
  // Subs, cadeaux, raids et bits : reçus par le chat, sans compte connecté
  onNotice(n) {
    const kind = n.type === 'gift' ? 'sub' : n.type;
    if (kind === 'follow' || !Object.hasOwn(ALERTS, kind)) return;
    const c = this.cfg(kind);
    if (!c.on || (c.min && (n.count || 0) < c.min)) return;
    this.queue.push({ name: n.user, login: (n.login || '').toLowerCase(), at: this.now(), kind, detail: n.text });
    this.tick();
  }
  // Viewer banni ou exclu : son pseudo ne passe pas à l'écran
  forget(login) {
    if (!login) return;
    this.queue = this.queue.filter((x) => x.login !== login);
    if (this.current?.login === login) { this.current = null; this.hub.changed(); }
  }
  test(kind) {
    if (!Object.hasOwn(ALERTS, kind)) throw new Error('Alerte inconnue');
    this.current = null;
    this.show({ kind, name: 'Pseudo (exemple)', detail: EXAMPLES[kind] });
  }
  tick() {
    const now = this.now();
    if (this.current && now < this.current.until + GAP) return;
    this.queue = this.queue.filter((x) => this.cfg(x.kind).on);
    if (!this.queue.length) return;
    const g = this.hub.gsi.game;
    const inRound = g?.roundPhase === 'live' && !g.spectating;
    const ready = this.queue.filter((x) => !(this.cfg(x.kind).wait && inRound && now - x.at < MAX_WAIT));
    // Raids, subs, bits, puis follows. Une vague de follows fait une seule alerte.
    const next = Object.keys(ALERTS).map((k) => ready.find((x) => x.kind === k)).find(Boolean);
    if (!next) return;
    if (next.kind === 'follow' && ready.length > GROUP) {
      this.queue = this.queue.filter((x) => !ready.includes(x));
      return this.show({ ...next, name: `${next.name} + ${ready.length - 1} autres` });
    }
    this.queue.splice(this.queue.indexOf(next), 1);
    this.show(next);
  }
  show({ name, kind, detail = '', login = '' }) {
    const now = this.now();
    const ms = this.cfg(kind).seconds * 1000;
    this.current = { id: `${now}-${++this.n}`, name, kind, detail, login, at: now, until: now + ms };
    this.hub.changed();
    setTimeout(() => this.hub.changed(), ms + 50).unref?.();
  }
  snapshot() {
    return {
      viewers: this.viewers, followers: this.followers, error: this.error, connected: this.api.connected, canFollows: this.api.canFollows,
      subs: this.subs, subsError: this.subsError, canSubs: this.api.canSubs,
      alerts: Object.fromEntries(Object.keys(ALERTS).map((k) => [k, { ...this.cfg(k) }])),
      follow: this.current && this.current.until > this.now() ? this.current : null,
    };
  }
}
