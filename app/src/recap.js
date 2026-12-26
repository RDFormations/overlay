// Récap de la game fait par l'appli, prêt dès la fin de map, sans attendre Leetify.
// Tout vient de ce que CS2 envoie sur le streamer (GSI), round par round. CS2 n'envoie rien sur les
// autres joueurs, ni les dégâts : pas de tableau complet ni d'ADR ici, ils arrivent avec Leetify.
const SKIP = new Set(['warmup']);
const WEAPON = { ak47: 'AK-47', m4a1: 'M4A4', m4a1_silencer: 'M4A1-S', awp: 'AWP', deagle: 'Deagle', usp_silencer: 'USP-S', hkp2000: 'P2000', glock: 'Glock', p250: 'P250', fiveseven: 'Five-SeveN', tec9: 'Tec-9', cz75a: 'CZ75', elite: 'Dual Berettas', revolver: 'R8', galilar: 'Galil', famas: 'FAMAS', aug: 'AUG', sg556: 'SG 553', ssg08: 'Scout', scar20: 'SCAR-20', g3sg1: 'G3SG1', mac10: 'MAC-10', mp9: 'MP9', mp7: 'MP7', mp5sd: 'MP5-SD', ump45: 'UMP-45', p90: 'P90', bizon: 'Bizon', nova: 'Nova', xm1014: 'XM1014', mag7: 'MAG-7', sawedoff: 'Sawed-Off', m249: 'M249', negev: 'Negev' };
const ZERO = { kills: 0, deaths: 0, assists: 0, mvps: 0, score: 0 };

export class Recap {
  constructor() { this.cur = null; this.last = null; }

  onGame(gsi, now = Date.now()) {
    const g = gsi.game;
    if (!g?.map || SKIP.has(g.mapPhase)) { this.cur = null; return; }
    if (g.mapPhase === 'gameover') {
      if (!this.cur) return;
      if (!this.cur.done) {
        this.update(gsi);
        const r = this.cur.r;
        const mine = (s) => (r.side === 'T' ? s.t : s.ct);
        if (r.won == null && g.score && r.score && r.side) r.won = mine(g.score) > mine(r.score);
        this.close(g.me);
        this.cur.done = now;
      }
      this.last = this.build(g); // refait si CS2 corrige les totaux juste après
      return;
    }
    const total = g.score ? g.score.ct + g.score.t : 0;
    const c = this.cur;
    if (!c || c.done || c.map !== g.map || total < c.total) this.cur = { map: g.map, mode: g.mode, startedAt: now, from: total, rounds: [], weapons: {}, r: null };
    this.cur.total = total;
    const r = this.cur.r;
    const next = r && ((g.roundPhase === 'freezetime' && r.phase !== 'freezetime') || (g.roundPhase === 'live' && r.phase === 'over'));
    if (next) this.close(g.me);
    if (!this.cur.r) this.open(g, gsi);
    this.update(gsi);
  }
  open(g, gsi) {
    const me = g.me || ZERO;
    // Appli lancée en plein round : les kills déjà faits dans ce round comptent
    const already = g.roundPhase === 'live' && !this.cur.rounds.length ? gsi.ownRoundKills || 0 : 0;
    this.cur.r = { n: this.cur.from + this.cur.rounds.length + 1, base: { ...me, kills: me.kills - already }, score: g.score, side: g.playerTeam, phase: null, kills: 0, hs: 0, won: null, died: false };
  }
  update(gsi) {
    const g = gsi.game;
    const r = this.cur.r;
    r.phase = g.roundPhase;
    if (g.spectating) r.died = true;
    else if (g.me) {
      r.side = g.playerTeam || r.side;
      const k = Math.max(0, g.me.kills - r.base.kills);
      if (k > r.kills && g.activeWeapon) { const w = WEAPON[g.activeWeapon.replace(/^weapon_/, '')]; if (w) this.cur.weapons[w] = (this.cur.weapons[w] || 0) + k - r.kills; }
      r.kills = Math.max(r.kills, k);
      r.hs = Math.max(r.hs, gsi.ownRoundHs || 0);
      if (g.me.health === 0) r.died = true;
    }
    if (g.roundPhase === 'over' && g.winTeam && r.side) r.won = g.winTeam === r.side;
  }
  close(me) {
    const { r } = this.cur;
    if (!r) return;
    const m = me || r.base;
    r.kills = Math.max(r.kills, m.kills - r.base.kills);
    r.hs = Math.min(r.hs, r.kills);
    r.deaths = Math.max(0, m.deaths - r.base.deaths);
    if (r.deaths) r.died = true;
    this.cur.rounds.push(r);
    this.cur.r = null;
  }
  build(g) {
    const c = this.cur;
    const me = g.me || ZERO;
    if (!me.kills && !me.deaths && !me.assists) return null;
    const score = g.score ? (g.playerTeam === 'T' ? [g.score.t, g.score.ct] : [g.score.ct, g.score.t]) : null;
    const rs = c.rounds;
    const full = c.from === 0 && !!score && rs.length === score[0] + score[1]; // tous les rounds suivis
    const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
    const side = (s) => {
      const l = rs.filter((r) => r.side === s);
      return l.length ? { rounds: l.length, won: l.filter((r) => r.won).length, kills: sum(l, 'kills'), deaths: l.filter((r) => r.died).length } : null;
    };
    const best = rs.reduce((a, r) => (r.kills > (a?.kills || 0) ? r : a), null);
    const seen = sum(rs, 'kills');
    return {
      id: `recap-${c.done}`, map: c.map, mode: c.mode, startedAt: new Date(c.startedAt).toISOString(), endedAt: new Date(c.done).toISOString(),
      score, outcome: !score ? null : score[0] > score[1] ? 'win' : score[0] < score[1] ? 'loss' : 'tie',
      me: { kills: me.kills, deaths: me.deaths, assists: me.assists, mvps: me.mvps, score: me.score },
      full, from: rs[0]?.n || 1,
      kd: me.deaths ? me.kills / me.deaths : null,
      hsPct: seen && seen === me.kills ? Math.round((100 * sum(rs, 'hs')) / seen) : null,
      perRound: full ? me.kills / rs.length : null,
      survived: full ? Math.round((100 * rs.filter((r) => !r.died).length) / rs.length) : null,
      withKill: full ? Math.round((100 * rs.filter((r) => r.kills).length) / rs.length) : null,
      multi: [5, 4, 3, 2].map((n) => ({ n, times: rs.filter((r) => (n === 5 ? r.kills >= 5 : r.kills === n)).length })).filter((x) => x.times),
      sides: { CT: side('CT'), T: side('T') },
      best: best ? { n: best.n, kills: best.kills } : null,
      weapons: Object.entries(c.weapons).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, kills]) => ({ name, kills })),
      rounds: rs.map(({ n, kills, won, died, side: s }) => ({ n, kills, won, died, side: s })),
    };
  }
}
