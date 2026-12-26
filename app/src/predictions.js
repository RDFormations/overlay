// Prédictions Twitch : une par map, avec les points de chaîne des viewers.
// Règle : au moindre doute (égalité, game quittée, résultat inconnu), on rembourse ou on demande au streamer.
// La prédiction en cours est gardée dans les réglages : un redémarrage de l'appli ne la perd pas.
import { TwitchError } from './twitch-api.js';

const MODES = { competitive: 13, scrimcomp2v2: 9 }; // rounds à gagner pour finir la map
const LEFT_MS = 15 * 60_000; // map quittée : le temps de revenir après un crash
const RETRY = [10_000, 30_000, 60_000, 300_000];
const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const RESULT = { win: 'gagnée', loss: 'perdue' };

export function cleanPrediction(cur, n) {
  const line = (k, max, def) => (k in n ? String(n[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || def : cur[k]);
  const sec = Math.round(Number(n.seconds));
  let [win, lose] = [line('win', 25, 'Oui'), line('lose', 25, 'Non')];
  if (win.toLowerCase() === lose.toLowerCase()) [win, lose] = ['Oui', 'Non']; // il faut deux réponses différentes
  return {
    ...cur,
    on: 'on' in n ? !!n.on : cur.on,
    title: line('title', 45, 'Victoire sur {map} ?'),
    win,
    lose,
    seconds: 'seconds' in n && Number.isFinite(sec) ? Math.max(30, Math.min(600, sec)) : cur.seconds,
  };
}

export class Predictions {
  constructor({ hub, api, now = Date.now }) {
    this.hub = hub;
    this.api = api;
    this.now = now;
    this.busy = false;
    this.tried = '';     // map déjà tentée : une seule demande par game
    this.failed = 0;     // essais ratés de suite
    this.retryAt = 0;
    this.last = null;    // { ok, text }
  }
  get cfg() { return this.hub.settings.data.predictions; }
  get cur() { return this.cfg.current; }
  set(cur) { this.cfg.current = cur; this.hub.settings.save(); this.hub.changed(); }
  say(ok, text, event = true) {
    this.last = { ok, text };
    if (event) this.hub.live.event({ type: 'prediction', text, thank: false });
    this.hub.changed();
  }

  start() { setInterval(() => this.tick(), 5000).unref(); }

  // Appelé à chaque état reçu de CS2
  onGame() {
    const g = this.hub.gsi.game;
    if (!g?.map) { this.tried = ''; return; }
    const early = g.mapPhase === 'warmup' || (g.mapPhase === 'live' && (g.roundsPlayed ?? 0) === 0);
    const p = this.cur;
    if (p && !p.result) {
      const other = p.map !== g.map || (g.mapPhase !== 'gameover' && (g.roundsPlayed ?? 0) < p.rounds);
      if (other) { this.tried = ''; return this.cancel('la game a été quittée'); }
      if (p.leftAt || g.roundsPlayed > p.rounds) { p.leftAt = 0; p.rounds = Math.max(p.rounds, g.roundsPlayed ?? 0); this.hub.settings.save(); }
    }
    if (g.mapPhase === 'gameover') { this.tried = ''; return; }
    if (!early) return;
    // La game d'avant attend encore ta réponse : on rembourse, la nouvelle map passe
    if (p?.result === 'ask') return this.cancel('le résultat n’a pas été confirmé');
    if (p || !this.cfg.on || this.busy || this.tried === g.map || !(g.mode in MODES)) return;
    if (!this.api.connected || !this.api.canPredict || this.hub.audience.viewers == null) return; // seulement en live
    this.open(g);
  }
  // Ouverture à la main (page Live) : mêmes règles, mais on dit pourquoi ça ne marche pas
  openNow() {
    const g = this.hub.gsi.game;
    if (this.cur) throw new Error('Une prédiction est déjà en cours.');
    if (this.busy) throw new Error('Une demande est déjà en cours.');
    if (!this.api.connected) throw new Error('Connecte ton compte Twitch : Configuration, étape 1.');
    if (!this.api.canPredict) throw new Error('Il manque un droit : reconnecte ton compte Twitch, Configuration, étape 1.');
    if (!g?.map || g.mapPhase === 'gameover') throw new Error('Pas de map en cours.');
    if (!(g.mode in MODES)) throw new Error('Seulement en Premier, Compétitif, Faceit ou Wingman.');
    return this.open(g);
  }
  async open(g) {
    this.busy = true;
    this.tried = g.map;
    const c = this.cfg;
    const title = c.title.replaceAll('{map}', mapName(g.map)).slice(0, 45);
    // Avec un délai, les viewers voient la question plus tard : on leur laisse le même temps
    const seconds = Math.min(1800, c.seconds + (this.hub.delay.effective || 0));
    const asked = this.now();
    try {
      let p;
      try {
        p = await this.api.createPrediction({ title, outcomes: [c.win, c.lose], seconds });
      } catch (e) {
        if (e.status === 403 || e.status === 401) throw e;
        // Réponse perdue en route : la prédiction existe peut-être déjà, on la reprend
        p = await this.api.lastPrediction().catch(() => null);
        if (!p || !['ACTIVE', 'LOCKED'].includes(p.status)) throw e;
        if (p.title !== title || Date.parse(p.created_at) < asked - 60_000) throw new TwitchError(409, '');
      }
      const id = (name) => p.outcomes.find((o) => o.title === name)?.id;
      this.failed = 0;
      this.set({ id: p.id, title, map: g.map, mode: g.mode, win: id(c.win), lose: id(c.lose), rounds: g.roundsPlayed ?? 0, closeAt: asked + seconds * 1000, leftAt: 0, result: null, at: 0 });
      this.say(true, `Prédiction ouverte : ${title}`);
    } catch (e) {
      const why = e.status === 409 ? 'une autre est déjà en cours sur ta chaîne.'
        : e.status === 403 || e.status === 401 ? 'Twitch refuse. Les prédictions sont réservées aux chaînes affiliées ou partenaires, avec le compte de la chaîne.'
        : 'Twitch n’a pas accepté. Tu peux réessayer depuis la page Live.';
      this.say(false, `Pas de prédiction : ${why}`);
    } finally { this.busy = false; this.hub.changed(); }
  }

  onGameover() {
    const p = this.cur;
    const g = this.hub.gsi.game;
    if (!p || p.result || p.map !== g?.map) return;
    const res = this.hub.gsi.mapResult();
    if (res === 'tie') return this.cancel('égalité');
    // Abandon ou map arrêtée avant la fin : le score ne dit pas sûrement qui gagne
    const best = Math.max(g.score?.ct ?? 0, g.score?.t ?? 0);
    if (!res || best < (MODES[p.mode] ?? 13)) {
      this.set({ ...p, result: 'ask' });
      return this.say(false, 'La game s’est arrêtée avant la fin : choisis le résultat de la prédiction dans la page Live');
    }
    this.finish(res);
  }
  // result : win, loss ou cancel. Avec un délai, on attend que les viewers aient vu la fin.
  finish(result, { now = false, why = '' } = {}) {
    if (!this.cur) return;
    this.failed = 0;
    this.retryAt = 0;
    this.set({ ...this.cur, result, why, at: now ? 0 : this.now() + (this.hub.delay.effective || 0) * 1000 });
    return this.tick();
  }
  cancel(why) { return this.finish('cancel', { now: true, why }); }
  // Boutons de la page Live
  decide(result) {
    if (!this.cur) throw new Error('Pas de prédiction en cours.');
    if (!['win', 'loss', 'cancel'].includes(result)) throw new Error('Choix inconnu.');
    return this.finish(result, { now: true, why: 'à ta demande' });
  }

  async tick() {
    const p = this.cur;
    const now = this.now();
    if (!p || this.busy) return;
    if (!p.result) {
      if (this.hub.gsi.game?.map) return;
      if (!p.leftAt) { p.leftAt = now; this.hub.settings.save(); return; }
      if (now - p.leftAt > LEFT_MS) return this.cancel('la game a été quittée');
      return;
    }
    if (p.result === 'ask' || now < p.at || now < this.retryAt) return;
    this.busy = true;
    try {
      const outcome = p.result === 'win' ? p.win : p.result === 'loss' ? p.lose : '';
      await this.api.endPrediction({ id: p.id, outcome });
      this.done(p);
    } catch (e) {
      // Déjà terminée sur Twitch (à la main, ou remboursée au bout de 24 h) : plus rien à faire
      const real = e.status >= 400 && e.status < 500 ? await this.api.lastPrediction(p.id).catch(() => undefined) : undefined;
      if (real === null || (real && !['ACTIVE', 'LOCKED'].includes(real.status)) || now - p.closeAt > 25 * 3_600_000) { // Twitch rembourse seul après 24 h
        this.set(null);
        this.say(true, 'La prédiction était déjà terminée sur Twitch');
      } else {
        this.retryAt = this.now() + RETRY[Math.min(this.failed++, RETRY.length - 1)];
        this.say(false, 'Twitch n’a pas terminé la prédiction. Nouvel essai tout seul ; tu peux aussi la terminer sur Twitch.', this.failed === 1);
      }
    } finally { this.busy = false; this.hub.changed(); }
  }
  done(p) {
    this.failed = 0;
    this.set(null);
    this.say(true, p.result === 'cancel' ? `Prédiction annulée, points rendus : ${p.why}` : `Prédiction terminée : map ${RESULT[p.result]}, points distribués`);
  }
  snapshot() {
    const { current, ...cfg } = this.cfg;
    return {
      ...cfg, connected: this.api.connected, ready: !!this.api.canPredict, busy: this.busy, last: this.last,
      current: current && { title: current.title, map: current.map, closeAt: current.closeAt, result: current.result, at: current.at },
    };
  }
}
