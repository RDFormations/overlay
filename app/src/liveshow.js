// Le live en cours : compte à rebours du Prélive, résumé et remerciements de l'écran de Fin.
// Tout vient de données déjà reçues (Leetify, Faceit, chat). Rien n'est estimé.
import { sessionCount } from './faceit.js';

const H = 3_600_000;
const BOTS = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'sery_bot', 'soundalerts']);
const MAX_CHATTERS = 300;

export class LiveShow {
  constructor(hub, now = Date.now()) {
    this.hub = hub;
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
    Object.assign(d, { startedAt: new Date(now).toISOString(), endedAt: null, by, chatters: {} });
    this.hub.settings.save();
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
  onChat(m) {
    if (m.role === 'streamer' || BOTS.has(m.user)) return;
    const c = this.d.chatters;
    const known = Object.hasOwn(c, m.user);
    if (!known && Object.keys(c).length >= MAX_CHATTERS) return;
    c[m.user] = { name: m.displayName, n: (known ? c[m.user].n : 0) + 1 };
    if (!known) this.hub.settings.save();
  }
  // Viewer banni, exclu ou chat vidé : pas de remerciement
  forget(user) {
    if (user) delete this.d.chatters[user.toLowerCase()];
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
      chatters: Object.values(d.chatters).sort((a, b) => b.n - a.n).slice(0, 80).map((x) => x.name),
    };
  }
}
