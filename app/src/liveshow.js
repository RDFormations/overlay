// Le live en cours : compte à rebours du Prélive, résumé et remerciements de l'écran de Fin.
// Tout vient de données déjà reçues (Leetify, Faceit, chat). Rien n'est estimé.
import { sessionCount } from './faceit.js';

const H = 3_600_000;
export const BOTS = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'sery_bot', 'soundalerts']);
const MAX_CHATTERS = 300;
const MAX_EVENTS = 100;

export class LiveShow {
  constructor(hub, now = Date.now()) {
    this.hub = hub;
    this.gifts = new Set(); // cadeaux groupés déjà annoncés
    this.n = 0;
    this.begin('app', now);
  }
  get d() { return this.hub.settings.data.live; }
  save() { this.hub.settings.save(); this.hub.changed(); }

  // Nouveau live si le dernier est fini ou trop vieux. Un simple redémarrage de l'appli garde le live.
  // Le Prélive remplace un début « par défaut » (lancement de l'appli).
  begin(by, now = Date.now()) {
    const d = this.d;
    const from = Date.parse(d.startedAt) || 0;
    if (from && !d.endedAt && now - from < 12 * H && !(by === 'prelive' && d.by === 'app')) return;
    // Prélive juste après le lancement de l'appli : ce qui est déjà arrivé reste dans le fil
    const events = by === 'prelive' && d.by === 'app' && !d.endedAt && now - from < 12 * H ? d.events : [];
    Object.assign(d, { startedAt: new Date(now).toISOString(), endedAt: null, by, chatters: {}, events, records: {} });
    this.hub.settings.save();
    this.hub.emit('feed');
  }
  // Scène affichée par la régie, le panneau ou à la main dans OBS / Streamlabs
  onScene(id) {
    if (id === 'prelive') {
      this.begin('prelive');
      const min = this.hub.settings.data.scenes.preliveMinutes;
      if (min && !(Date.parse(this.d.preliveAt) > Date.now())) return this.countdown(min);
    } else if (id === 'fin') {
      this.d.endedAt = new Date().toISOString();
      this.d.preliveAt = null;
      this.hub.refreshAll();
    }
    this.save();
  }
  countdown(minutes, now = Date.now()) {
    const m = Math.max(0, Math.min(180, Number(minutes) || 0));
    this.d.preliveAt = m ? new Date(now + m * 60_000).toISOString() : null;
    this.d.preliveMs = m * 60_000;
    this.save();
  }
  // ---------- Fil des événements (page Live) ----------
  // thank : à remercier (coche « Vu »). Les événements de game sont seulement informatifs.
  event({ type, user = '', login = '', text, message = '', thank = true, url = '', editUrl = '' }) {
    const e = { id: `${Date.now().toString(36)}-${++this.n}`, ts: Date.now(), type, user, login: login.toLowerCase(), text, message: message.slice(0, 300), done: !thank, thank, ...(url && { url, editUrl }) };
    this.d.events = [...this.d.events, e].slice(-MAX_EVENTS);
    this.hub.settings.save();
    this.hub.emit('feed');
  }
  onNotice(n) {
    this.hub.audience?.onSub?.(n);
    if (n.giftId) this.gifts.add(n.giftId);
    if (n.partOf && this.gifts.has(n.partOf)) return; // déjà compté dans « offre 5 abonnements »
    this.event(n);
    this.hub.audience?.onNotice(n);
  }
  markDone(id, done = true) {
    for (const e of this.d.events) if (e.thank && (id === 'all' || e.id === id)) e.done = !!done;
    this.hub.settings.save();
    this.hub.emit('feed');
  }
  onChat(m) {
    const who = { user: m.displayName, login: m.user, message: m.text };
    if (m.bits) {
      const text = `envoie ${m.bits} bit${m.bits > 1 ? 's' : ''}`;
      this.event({ ...who, type: 'bits', text });
      this.hub.audience?.onNotice({ type: 'bits', user: m.displayName, login: m.user, count: m.bits, text });
    }
    else if (m.reward) this.event({ ...who, type: 'reward', text: 'utilise une récompense de la chaîne' });
    if (m.isFirstMessage && m.role !== 'streamer') this.event({ ...who, type: 'first', text: 'écrit pour la première fois' });
    if (m.role === 'streamer' || BOTS.has(m.user)) return;
    const c = this.d.chatters;
    const known = Object.hasOwn(c, m.user);
    if (!known && Object.keys(c).length >= MAX_CHATTERS) return;
    c[m.user] = { name: m.displayName, n: (known ? c[m.user].n : 0) + 1 };
    if (!known) this.hub.settings.save();
  }
  // Un seul message supprimé : il ne compte plus. Si c'était le seul, le viewer sort du générique et des « premiers messages ».
  unsay(login) {
    const c = login && Object.hasOwn(this.d.chatters, login) ? this.d.chatters[login] : null;
    if (!c || --c.n > 0) return;
    delete this.d.chatters[login];
    this.d.events = this.d.events.filter((e) => !(e.type === 'first' && e.login === login));
    this.hub.settings.save();
    this.hub.emit('feed');
  }
  // Viewer banni, exclu ou chat vidé : pas de remerciement
  forget(user) {
    if (!user) return;
    const u = user.toLowerCase();
    delete this.d.chatters[u];
    this.d.events = this.d.events.filter((e) => e.login !== u);
    this.hub.emit('feed');
  }
  snapshot() {
    const d = this.d;
    const from = Date.parse(d.startedAt);
    const seen = new Set();
    const games = Object.values(this.hub.premierByAccount)
      .flatMap((p) => p?.matchesForMaps || [])
      .filter((m) => Date.parse(m.finishedAt) >= from && !seen.has(m.id) && seen.add(m.id))
      .sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt));
    const notes = games.map((m) => m.me?.leetifyRating).filter((x) => x != null);
    const f = this.hub.faceit;
    const fc = f?.history ? sessionCount(f.history, f.playerId, d.startedAt) : { wins: 0, losses: 0 };
    return {
      startedAt: d.startedAt,
      by: d.by,
      preliveAt: d.preliveAt || null,
      preliveMs: d.preliveMs || 0,
      premier: {
        wins: games.filter((m) => m.outcome === 'win').length,
        losses: games.filter((m) => m.outcome === 'loss').length,
        leetifyAvg: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null,
        games: games.slice(-6).map((m) => ({ map: m.map, score: m.score, outcome: m.outcome, kda: m.me?.kills != null ? [m.me.kills, m.me.deaths, m.me.assists] : null, leetify: m.me?.leetifyRating ?? null })),
      },
      faceit: fc,
      records: d.records || {},
      chatters: Object.values(d.chatters).sort((a, b) => b.n - a.n).slice(0, 80).map((x) => x.name),
    };
  }
}
