// API publique Leetify v3. Les métriques gardent leur nom et l'échelle affichée sur leetify.com.
// Seul calcul local : ADR = total_damage / rounds_count (affiché comme ADR, pas comme métrique Leetify).
import { matchFiche } from './fiche.js';

const BASE = 'https://api-public.cs-prod.leetify.com';

export class Leetify {
  constructor(apiKey, fetchImpl = fetch) {
    this.key = apiKey;
    this.fetch = fetchImpl;
  }
  async get(path) {
    const headers = { Accept: 'application/json' };
    if (this.key) headers.Authorization = `Bearer ${this.key}`;
    const r = await this.fetch(BASE + path, { headers, signal: AbortSignal.timeout(10_000) });
    if (r.status === 404) return null;
    if (r.status === 401) throw new Error('Leetify refuse la clé API : vérifie-la dans Configuration, étape 3.');
    if (r.status === 429) throw new Error('Leetify demande d’attendre un peu avant de recommencer.');
    if (!r.ok) throw new Error(`Leetify ${r.status}`);
    return r.json();
  }
  profile(steam64) {
    return this.get(`/v3/profile?steam64_id=${encodeURIComponent(steam64)}`);
  }
  matches(steam64) {
    return this.get(`/v3/profile/matches?steam64_id=${encodeURIComponent(steam64)}`);
  }
}

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const OUT = { win: 'W', loss: 'L', tie: 'T' };

// leetify_rating arrive en fraction (-0.098) ; leetify.com affiche la même note en points (-9.8).
// Une série dont aucune note ne dépasse 1 est en fraction ; sinon elle est déjà en points, on n'y touche pas.
export function ratingReader(rows) {
  const xs = (rows || []).map((r) => r?.leetify_rating).filter((x) => typeof x === 'number');
  const k = xs.some((x) => Math.abs(x) > 1) ? 1 : 100;
  return (r) => (typeof r?.leetify_rating === 'number' ? Math.round(r.leetify_rating * k * 100) / 100 : null);
}

export const matchList = (x) => (Array.isArray(x) ? x : x?.matches || []);

// profile + matches → bloc « premier » du state.json
// others : [{ profile, matches, steam64 }], comptes dont les games comptent aussi (forme, moyenne, dernières games).
// Le rang, le winrate et les notes du profil restent ceux du compte : on ne recalcule pas les notes de Leetify.
export function normalizePremier(profile, matches, steam64, others = []) {
  if (!profile) return null;
  const all = [{ profile, matches, steam64 }, ...others.filter((o) => o.profile)];
  const when = (m) => Date.parse(m.finished_at) || 0;
  // Chaque note est lue avec l'échelle de son propre compte
  const merged = (rows) => (all.length > 1 ? rows.sort((a, b) => when(b.m) - when(a.m)) : rows);
  const recentRows = merged(all.flatMap((o) => { const read = ratingReader(o.profile.recent_matches); return (o.profile.recent_matches || []).filter((m) => m.data_source === 'matchmaking').map((m) => ({ m, note: read(m) })); })).slice(0, 10);
  const recent = recentRows.map((r) => r.m);
  const form = recent.map((m) => OUT[m.outcome] || '?');
  const ratings = recentRows.map((r) => r.note).filter((x) => x != null);
  const list = merged(all.flatMap((o) => matchList(o.matches).map((m) => ({ m, o }))));
  const mm = list.filter((x) => x.m.data_source === 'matchmaking');
  const rating = profile.ranks?.premier ?? (profile.recent_matches || []).filter((m) => m.data_source === 'matchmaking').slice(0, 10).find((m) => typeof m.rank === 'number')?.rank ?? null;
  const r = profile.rating || {};
  const fiche = (src) => {
    const x = list.find((y) => y.m.data_source === src);
    return x ? matchFiche(x.m, x.o.steam64, matchSummary(x.m, x.o.steam64), x.o.profile.stats) : null;
  };
  return {
    rating,
    form,
    wins: form.filter((x) => x === 'W').length,
    losses: form.filter((x) => x === 'L').length,
    leetifyAvg: round1(avg(ratings)),
    privacy: profile.privacy_mode || null,
    winrate: typeof profile.winrate === 'number' ? profile.winrate : null,
    totalMatches: profile.total_matches ?? null,
    ratings: {
      aim: r.aim ?? null,
      positioning: r.positioning ?? null,
      utility: r.utility ?? null,
    },
    lastMatch: mm[0] ? matchSummary(mm[0].m, mm[0].o.steam64) : null,
    fiche: fiche('matchmaking'),
    ficheFaceit: fiche('faceit'),
    recentMaps: recentRows.map(({ m, note }) => ({ map: m.map_name, outcome: OUT[m.outcome] || '?', leetify: note })),
    matchesForMaps: mm.slice(0, 30).map((x) => matchSummary(x.m, x.o.steam64)),
    matchesFaceit: list.filter((x) => x.m.data_source === 'faceit').slice(0, 30).map((x) => matchSummary(x.m, x.o.steam64)),
  };
}

export function matchSummary(m, steam64) {
  const me = (m.stats || []).find((s) => s.steam64_id === steam64) || null;
  const scores = (m.team_scores || []).map((t) => t.score);
  let mine = null;
  let theirs = null;
  if (me && typeof me.rounds_won === 'number') {
    mine = me.rounds_won;
    theirs = me.rounds_lost ?? null;
  } else if (scores.length === 2) {
    [mine, theirs] = scores;
  }
  const outcome = mine == null || theirs == null ? null : mine > theirs ? 'win' : mine < theirs ? 'loss' : 'tie';
  return {
    id: m.id,
    finishedAt: m.finished_at || null,
    map: m.map_name || null,
    dataSource: m.data_source || null,
    score: mine == null ? null : [mine, theirs],
    outcome,
    me: me
      ? {
          kills: me.total_kills ?? null,
          deaths: me.total_deaths ?? null,
          assists: me.total_assists ?? null,
          adr: me.total_damage != null && me.rounds_count ? round1(me.total_damage / me.rounds_count) : null,
          leetifyRating: ratingReader(m.stats)(me),
        }
      : null,
  };
}

// Un match Leetify → scoreboard. Les équipes ne sont pas dans stats[] :
// on regroupe par rounds_won (même équipe = même nombre de rounds gagnés).
export function leetifyScoreboard(m, steam64) {
  const stats = m.stats || [];
  const note = ratingReader(stats);
  const me = stats.find((s) => s.steam64_id === steam64);
  const row = (s) => ({
    name: s.name,
    isMe: s.steam64_id === steam64,
    values: [
      s.total_kills ?? null,
      s.total_deaths ?? null,
      s.total_assists ?? null,
      s.total_damage != null && s.rounds_count ? Math.round(s.total_damage / s.rounds_count) : null,
      note(s),
    ],
  });
  const byWon = new Map();
  for (const s of stats) {
    const k = s.rounds_won ?? 'x';
    if (!byWon.has(k)) byWon.set(k, []);
    byWon.get(k).push(s);
  }
  let teams;
  if (byWon.size === 2) {
    teams = [...byWon.entries()].map(([won, ps]) => ({ score: typeof won === 'number' ? won : null, players: ps.sort((a, b) => (b.total_kills ?? 0) - (a.total_kills ?? 0)).map(row) }));
    if (me) teams.sort((a, b) => (b.players.some((p) => p.isMe) ? 1 : 0) - (a.players.some((p) => p.isMe) ? 1 : 0));
  } else {
    teams = [{ score: null, players: stats.slice().sort((a, b) => (b.total_kills ?? 0) - (a.total_kills ?? 0)).map(row) }];
  }
  const sum = matchSummary(m, steam64);
  return {
    source: 'leetify',
    matchId: m.id,
    map: m.map_name || null,
    score: sum.score,
    won: sum.outcome === 'win' ? true : sum.outcome === 'loss' ? false : null,
    columns: ['K', 'D', 'A', 'ADR', 'Leetify'],
    teams,
    readyAt: new Date().toISOString(),
  };
}
