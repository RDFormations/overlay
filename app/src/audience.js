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
// Ordre à l'écran, toutes sortes comprises. Celles sans réglage ici arrivent avec leur propre présentation (push).
const ORDER = ['raid', 'shout', 'map', 'sub', 'bits', 'message', 'emote', 'music', 'streak', 'duel', 'badge', 'follow'];
const LOOK = { color: 'theme', place: 'cam', sound: 'aucun', volume: 50 };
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
    this.banned = new Set(); // pas de pseudo banni dans « Dernier follow »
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
    this.setLast('follow', list.find((f) => !this.banned.has(String(f.user_login).toLowerCase())));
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
  // Pseudos des bandeaux « Dernier follow » et « Dernier sub »
  setLast(kind, f) {
    const L = (this.hub.settings.data.last ||= {});
    const login = String(f?.user_login || '').toLowerCase();
    if (!login || L[kind]?.login === login) return;
    L[kind] = { name: f.user_name || f.user_login, login };
    this.hub.settings.save?.();
    this.hub.changed();
  }
  onSub(n) {
    const [name, login] = n.type === 'sub' ? [n.user, n.login] : n.to ? [n.to, n.toLogin] : [];
    if (name) this.setLast('sub', { user_name: name, user_login: login || name });
  }
  // Présente la chaîne d'un streamer : après un raid, ou depuis la page Live
  async shout(login, { name = '', auto = false } = {}) {
    const c = this.hub.settings.data.shout;
    const who = String(login || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/^@/, '').split(/[/?]/)[0];
    if (!/^\w{2,25}$/.test(who)) throw new Error('Écris le pseudo Twitch de la chaîne.');
    let card = null;
    if (this.api.connected) {
      try { card = await this.api.channelCard(who); if (!card && !auto) throw new Error(`La chaîne ${who} est introuvable sur Twitch.`); } catch (e) { if (!auto && /introuvable/.test(e.message)) throw e; }
    }
    if (this.banned.has(who)) return;
    this.push({ kind: 'shout', name: card?.name || name || who, login: who, img: card?.img || '', seconds: c.seconds, link: `twitch.tv/${who}`, view: { title: '{pseudo}', text: card?.game ? `Dernier live : ${card.game}` : 'Va voir sa chaîne', place: 'centre' } });
  }
  // Autres présentations (récompenses, duels, badges, moments de jeu).
  // { kind, name, view: { title, text, place }, seconds, exp?, onShow?, onDrop? + données propres à la sorte }
  push(x) {
    this.queue.push({ detail: '', login: '', wait: !this.testing, ...x, view: { ...LOOK, ...x.view }, at: this.now() });
    if (this.queue.length > 60) this.drop((q) => q === this.queue.find((y) => y.view)); // vague : la plus vieille saute
    this.tick();
  }
  drop(test) {
    const out = this.queue.filter(test);
    this.queue = this.queue.filter((x) => !out.includes(x));
    for (const x of out) x.onDrop?.();
  }
  // Subs, cadeaux, raids et bits : reçus par le chat, sans compte connecté
  onNotice(n) {
    const kind = n.type === 'gift' ? 'sub' : n.type;
    if (kind === 'follow' || !Object.hasOwn(ALERTS, kind)) return;
    const shout = this.hub.settings.data.shout;
    if (kind === 'raid' && n.login && shout?.on && (n.count || 0) >= shout.min) this.shout(n.login, { name: n.user, auto: true }).catch(() => {});
    const c = this.cfg(kind);
    if (!c.on || (c.min && (n.count || 0) < c.min)) return;
    this.queue.push({ name: n.user, login: (n.login || '').toLowerCase(), at: this.now(), kind, detail: n.text });
    this.tick();
  }
  // Viewer banni ou exclu : son pseudo ne passe pas à l'écran
  forget(login) {
    if (!login) return;
    this.banned.add(login);
    const L = this.hub.settings.data.last || {};
    for (const k of ['follow', 'sub']) if (L[k]?.login === login) { L[k] = null; this.hub.changed(); }
    this.drop((x) => x.login === login);
    if (this.current?.login === login) { this.current = null; this.hub.changed(); }
  }
  test(kind) {
    if (!Object.hasOwn(ALERTS, kind)) throw new Error('Alerte inconnue');
    this.current = null;
    this.show({ kind, name: 'Pseudo (exemple)', detail: EXAMPLES[kind] });
  }
  tick() {
    const now = this.now();
    if (this.hub.regie?.solo && !this.current) { this.drop((x) => x.exp < now); return; } // Navigateur, Full cam : on garde pour après
    if (this.current && now < this.current.until + GAP) return;
    this.queue = this.queue.filter((x) => x.view || this.cfg(x.kind).on);
    this.drop((x) => x.exp < now); // plus d'actualité
    if (!this.queue.length) return;
    const g = this.hub.gsi.game;
    const inRound = g?.roundPhase === 'live' && g.mapPhase !== 'warmup' && !g.spectating;
    const ready = this.queue.filter((x) => !((x.view ? x.wait : this.cfg(x.kind).wait) && inRound && now - x.at < MAX_WAIT));
    // Raids, subs, bits, puis follows. Une vague de follows fait une seule alerte.
    const next = ORDER.map((k) => ready.find((x) => x.kind === k)).find(Boolean);
    if (!next) return;
    const follows = ready.filter((x) => x.kind === 'follow');
    if (next.kind === 'follow' && follows.length > GROUP) {
      this.queue = this.queue.filter((x) => !follows.includes(x));
      return this.show({ ...next, name: `${next.name} + ${follows.length - 1} autres` });
    }
    this.queue.splice(this.queue.indexOf(next), 1);
    this.show(next);
  }
  show({ name, kind, detail = '', login = '', seconds, onShow, onDrop, wait, exp, ...more }) {
    const now = this.now();
    const ms = (seconds ?? this.cfg(kind).seconds) * 1000;
    this.current = { ...more, id: `${now}-${++this.n}`, name, kind, detail, login, at: now, until: now + ms };
    onShow?.();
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
