// Badges de fidélité à côté du pseudo : pronos justes et lives suivis. Gardés d'une saison à l'autre.
// Un live compte quand le viewer écrit pendant un vrai live (Twitch le dit, ou Prélive lancé), une fois par jour.
import { BOTS } from './liveshow.js';

const MAX = 3000;
// La journée change à 6 h du matin : un live de nuit compte pour une seule fois
const day = (now) => { const d = new Date(now - 6 * 3600_000); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export class Loyalty {
  constructor({ hub, now = Date.now }) {
    this.hub = hub;
    this.now = now;
    const d = this.d;
    if (!d.people) { // premier lancement : les pronos justes de la saison en cours comptent déjà
      d.people = {};
      for (const [login, p] of Object.entries(hub.settings.data.chatGames.players || {})) if (p.right) d.people[login] = { name: p.name || login, right: p.right, lives: 0, at: this.now() };
    }
  }
  get d() { return this.hub.settings.data.loyalty; }
  get(login, name) {
    const P = this.d.people;
    if (!Object.hasOwn(P, login)) {
      const all = Object.keys(P);
      if (all.length >= MAX) delete P[all.reduce((a, b) => (P[a].right + P[a].lives * 3 < P[b].right + P[b].lives * 3 ? a : b))]; // le moins actif
      P[login] = { name: name || login, right: 0, lives: 0, at: this.now() };
    }
    if (name) P[login].name = name;
    return P[login];
  }
  isLive() {
    const l = this.hub.settings.data.live;
    return this.hub.audience.viewers != null || (l.by === 'prelive' && !l.endedAt && this.now() - Date.parse(l.startedAt) < 12 * 3600_000);
  }
  onChat(m) {
    const login = m.user.toLowerCase();
    if (!this.d.on || m.role === 'streamer' || BOTS.has(login) || String(m.id).startsWith('test-') || !this.isLive()) return;
    const today = day(this.now());
    if (Object.hasOwn(this.d.people, login) && this.d.people[login].day === today) return;
    const p = this.get(login, m.displayName);
    p.day = today;
    p.at = this.now();
    this.add(p, login, 'lives', `Présent à ${this.d.lives} lives`);
  }
  // Prono juste (src/chatgames.js)
  onRight(login, name) { if (this.d.on) this.add(this.get(login, name), login, 'right', `${this.d.right} pronos justes`); }
  add(p, login, key, text) {
    p[key]++;
    if (p[key] === this.d[key] && this.d.alert) this.hub.audience.push({ kind: 'badge', badge: key, name: p.name, login, view: { title: '{pseudo}', text: `Badge : ${text.toLowerCase()}`, place: 'cam' }, seconds: 6 });
    this.hub.settings.save();
  }
  // Badges d'un pseudo, pour le chat de l'overlay
  badges(login) {
    const P = this.d.people;
    if (!this.d.on || !Object.hasOwn(P, login)) return [];
    return ['right', 'lives'].filter((k) => P[login][k] >= this.d[k]);
  }
  snapshot() {
    const list = Object.values(this.d.people);
    return { right: list.filter((p) => p.right >= this.d.right).length, lives: list.filter((p) => p.lives >= this.d.lives).length, people: list.length };
  }
}
