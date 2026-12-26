// Duel de pronos : !duel pseudo [w|l] [mise]. Le perdant donne la mise au gagnant.
// Les deux joueurs prennent un camp opposé sur la prochaine map. Les duels ne sont pas gardés si l'appli s'arrête.
const ASK_MS = 120_000;
const QUIET_MS = 30_000; // pas plus d'un message d'erreur à l'écran par demi-minute
const side = (v) => (v === 'w' ? 'victoire' : 'défaite');
const pts = (n) => `${n} pt${n > 1 ? 's' : ''}`;

export class Duels {
  constructor({ hub, now = Date.now }) {
    this.hub = hub;
    this.now = now;
    this.list = []; // { a, b, side (camp de a), stake, state: 'ask' | 'on' | 'locked', until }
    this.quiet = 0;
    const gsi = hub.gsi;
    gsi.on('roundLive', (g) => { if (g.mapPhase !== 'warmup' && (g.roundsPlayed ?? 0) === 0) this.lock(); });
    gsi.on('gameover', () => this.settle(gsi.mapResult()));
    setInterval(() => this.tick(), 1000).unref();
  }
  get cfg() { return this.hub.settings.data.duel; }
  get games() { return this.hub.games; }
  points(login) { const p = this.games.cfg.points; return Object.hasOwn(p, login) ? p[login] : 0; }
  name(login) { return this.games.names.get(login) || login; }
  of(login) { return this.list.find((d) => d.a === login || d.b === login); }
  say(title, text, name = '') { this.hub.audience.push({ kind: 'duel', name, view: { title, text, place: 'cam' }, seconds: 7 }); }
  no(title, text) { if (this.now() < this.quiet) return; this.quiet = this.now() + QUIET_MS; this.say(title, text); }

  onMessage(m) {
    if (!this.cfg.on || m.role === 'streamer') return;
    const [cmd, ...rest] = m.text.trim().toLowerCase().split(/\s+/);
    const me = m.user.toLowerCase();
    if (cmd === '!duel' && rest.length) return this.ask(me, rest);
    if (cmd === '!accepte') return this.accept(me);
    if (cmd === '!refuse') { const d = this.list.find((x) => x.state === 'ask' && (x.b === me || x.a === me)); if (d) this.remove(d); }
  }
  ask(me, [who, ...opts]) {
    const other = who.replace(/^@/, '').slice(0, 25);
    const n = Number(opts.find((x) => /^\d{1,6}$/.test(x)) || 0);
    const stake = n ? Math.min(n, this.cfg.max) : Math.min(this.cfg.stake, this.cfg.max);
    const w = opts.find((x) => x === 'w' || x === 'l') || this.games.mapProno.votes.get(me) || 'w';
    if (!/^\w+$/.test(other) || other === me || this.of(me)) return;
    if (!this.games.names.has(other)) return this.no('Duel impossible', `${other} n’a pas encore écrit ici`);
    if (this.of(other)) return this.no('Duel impossible', `${this.name(other)} est déjà en duel`);
    for (const x of [me, other]) if (this.points(x) < stake) return this.no('Duel impossible', `${this.name(x)} n’a pas ${pts(stake)}`);
    this.list.push({ a: me, b: other, side: w, stake, state: 'ask', until: this.now() + ASK_MS + this.games.delaySec() * 1000 });
    this.say(`${this.name(me)} défie ${this.name(other)}`, `${pts(stake)} · ${this.name(other)} : !accepte ?`);
    this.hub.changed();
  }
  accept(me) {
    const d = this.list.find((x) => x.state === 'ask' && x.b === me);
    if (!d) return;
    const poor = [d.a, d.b].find((x) => this.points(x) < d.stake);
    if (poor) { this.remove(d); return this.no('Duel annulé', `${this.name(poor)} n’a plus ${pts(d.stake)}`); }
    d.state = 'on';
    // Avec un délai de stream, une réponse envoyée avant le premier round arrive un peu après
    if (this.now() < (this.games.mapProno.lateUntil || 0)) d.state = 'locked';
    this.say(`${this.name(d.a)} contre ${this.name(d.b)}`, `${this.name(d.a)} mise sur la ${side(d.side)} · ${pts(d.stake)}`);
    this.hub.changed();
  }
  // Premier round de la map : plus rien ne change. Un duel d'une game quittée avant la fin passe à celle-ci.
  lock() { for (const d of this.list) if (d.state === 'on') d.state = 'locked'; this.hub.changed(); }
  settle(result) {
    if (result !== 'win' && result !== 'loss') return; // égalité ou inconnu : le duel attend la prochaine map
    for (const d of this.list.filter((x) => x.state === 'locked')) {
      const aWins = (d.side === 'w') === (result === 'win');
      const [win, lose] = aWins ? [d.a, d.b] : [d.b, d.a];
      const n = Math.min(d.stake, this.points(lose));
      this.remove(d);
      if (n > 0) { this.games.adjustPoints(lose, -n); this.games.adjustPoints(win, n); }
      this.say(`${this.name(win)} gagne le duel`, `${pts(n)} pris à ${this.name(lose)}`);
    }
  }
  remove(d) { this.list = this.list.filter((x) => x !== d); this.hub.changed(); }
  forget(login) { const d = login && this.of(login); if (d) this.remove(d); }
  tick() { const n = this.list.length; this.list = this.list.filter((d) => d.state !== 'ask' || this.now() < d.until); if (n !== this.list.length) this.hub.changed(); }
  snapshot() { return { on: this.cfg.on, stake: Math.min(this.cfg.stake, this.cfg.max), list: this.list.map((d) => ({ a: this.name(d.a), b: this.name(d.b), side: d.side, stake: d.stake, state: d.state })) }; }
}
