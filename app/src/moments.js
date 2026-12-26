// Moments de jeu : fiche de la map au début, série de victoires, records du live.
// Fiche et série viennent des games de Leetify, complétées par les résultats que l'appli a vus elle-même.
const SAME = 20 * 60_000; // même map finie à moins de 20 min d'écart : c'est la même game
const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const signed = (x) => { const v = Math.round(x * 10) / 10; return v ? (v > 0 ? '+' : '') + v.toFixed(1) : '0.0'; };

// Bilan sur une map, d'après les dernières games connues. null = jamais jouée récemment
export function mapCard(matches, map) {
  const list = (matches || []).filter((m) => m.map === map && m.outcome);
  if (!list.length) return null;
  const notes = list.map((m) => m.me?.leetifyRating).filter((x) => x != null);
  return { map, games: list.length, wins: list.filter((m) => m.outcome === 'win').length, losses: list.filter((m) => m.outcome === 'loss').length, leetify: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null };
}
// Victoires d'affilée jusqu'à maintenant. own : résultats vus par l'appli, pas encore sur Leetify
export function winStreak(matches, own) {
  const known = (matches || []).filter((m) => m.outcome && m.finishedAt).map((m) => ({ at: Date.parse(m.finishedAt), map: m.map, outcome: m.outcome }));
  const extra = (own || []).filter((o) => !known.some((m) => m.map === o.map && Math.abs(m.at - o.at) < SAME));
  let n = 0;
  for (const g of [...known, ...extra].sort((a, b) => b.at - a.at)) { if (g.outcome !== 'win') break; n++; }
  return n;
}

export class Moments {
  constructor({ hub, now = Date.now }) {
    this.hub = hub;
    this.now = now;
    hub.gsi.on('roundOver', ({ kills }) => this.onRound(kills));
  }
  get cfg() { return this.hub.settings.data.moments; }
  get live() { return this.hub.settings.data.live; }
  get ranked() { return this.hub.gsi.game?.mode === 'competitive'; }
  matches() {
    const s = this.hub.settings;
    const p = this.hub.premierByAccount[s.activeAccount?.id];
    return s.data.queue === 'faceit' ? p?.matchesFaceit : p?.matchesForMaps;
  }
  streak() {
    const s = this.hub.settings;
    const acc = s.activeAccount?.id;
    const all = s.data.mergeAccounts && acc === s.data.accounts[0]?.id; // le main compte aussi les games du smurf
    return winStreak(this.matches(), (s.data.results || []).filter((r) => r.queue === s.data.queue && (all || r.account === acc)));
  }
  // Nouvelle map : jamais en revenant dans une game déjà commencée
  onMap() {
    const g = this.hub.gsi.game;
    if (!this.cfg.map || !this.ranked || (g.roundsPlayed ?? 0) > 0) return;
    const c = mapCard(this.matches(), g.map);
    if (c) this.showMap(c);
  }
  showMap(c, note = '') {
    this.hub.audience.push({
      kind: 'map', name: mapName(c.map), exp: this.now() + 90_000, seconds: 10,
      stats: [[`${c.wins}`, `victoire${c.wins > 1 ? 's' : ''}`], [`${c.losses}`, `défaite${c.losses > 1 ? 's' : ''}`], ...(c.leetify == null ? [] : [[signed(c.leetify), 'Leetify moy.']])],
      view: { title: '{pseudo}', text: note || `${c.games > 1 ? `Tes ${c.games} dernières games` : 'Ta dernière game'} sur cette map`, place: 'centre' },
    });
  }
  onGameover(recap) {
    if (!this.ranked) return;
    const s = this.hub.settings;
    const r = this.hub.gsi.mapResult();
    if (r) s.data.results = [...(s.data.results || []), { at: this.now(), map: this.hub.gsi.game.map, outcome: r, queue: s.data.queue, account: s.activeAccount?.id }].slice(-30);
    if (this.cfg.records && recap) this.onGame(recap);
    s.save();
    const n = r === 'win' ? this.streak() : 0;
    if (this.cfg.streak && n >= this.cfg.streakMin) this.showStreak(n);
  }
  showStreak(n, note = 'Série en cours') {
    this.hub.audience.push({ kind: 'streak', name: `${n} victoires`, count: Math.min(n, 12), seconds: 8, view: { title: '{pseudo} d’affilée', text: note, place: 'cam' } });
  }
  // ---------- Records du live ----------
  onRound(kills) {
    if (!this.cfg.records || !this.ranked || !(kills >= 2)) return;
    const R = (this.live.records ||= {});
    if (kills <= (R.round?.kills || 0)) return;
    const g = this.hub.gsi.game;
    R.round = { kills, map: g.map, n: g.score ? g.score.ct + g.score.t : null };
    this.hub.settings.save();
  }
  // Meilleure game : le plus de kills, puis le moins de morts
  onGame({ me, map, score, outcome }) {
    const R = (this.live.records ||= {});
    const b = R.game;
    if (b && (me.kills < b.kills || (me.kills === b.kills && me.deaths >= b.deaths))) return;
    R.game = { kills: me.kills, deaths: me.deaths, assists: me.assists, map, score, outcome };
  }
}
