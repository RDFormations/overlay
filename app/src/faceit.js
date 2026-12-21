// API Faceit Data v4. Les player_stats sont des strings : on lit les clés présentes, on n'en invente pas.
const BASE = 'https://open.faceit.com/data/v4';

export class Faceit {
  constructor(apiKey, fetchImpl = fetch) {
    this.key = apiKey;
    this.fetch = fetchImpl;
    this.idCache = new Map();
  }
  async get(path) {
    if (!this.key) throw new Error('Faceit : pas de clé API');
    const r = await this.fetch(BASE + path, {
      headers: { Authorization: `Bearer ${this.key}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Faceit ${r.status}`);
    return r.json();
  }
  async player(nickname) {
    const p = await this.get(`/players?nickname=${encodeURIComponent(nickname)}&game=cs2`);
    if (p?.player_id) this.idCache.set(nickname.toLowerCase(), p.player_id);
    return p;
  }
  history(playerId, limit = 20) {
    return this.get(`/players/${playerId}/history?game=cs2&offset=0&limit=${limit}`);
  }
  matchStats(matchId) {
    return this.get(`/matches/${encodeURIComponent(matchId)}/stats`);
  }
}

export function normalizePlayer(p) {
  const g = p?.games?.cs2;
  if (!g) return null;
  return { playerId: p.player_id, nickname: p.nickname, elo: g.faceit_elo ?? null, level: g.skill_level ?? null, region: g.region ?? null };
}

// Victoire du joueur dans un item de /history ?
export function historyOutcome(item, playerId) {
  const teams = item?.teams || {};
  let mine = null;
  for (const [faction, t] of Object.entries(teams)) {
    if ((t.players || []).some((pl) => pl.player_id === playerId)) mine = faction;
  }
  const winner = item?.results?.winner;
  if (!mine || !winner) return null;
  return winner === mine ? 'W' : 'L';
}

// Session : W/L comptés sur /history depuis startedAt.
export function sessionCount(history, playerId, startedAt) {
  const since = startedAt ? Date.parse(startedAt) / 1000 : Infinity;
  let wins = 0;
  let losses = 0;
  for (const it of history?.items || []) {
    if ((it.finished_at ?? 0) < since) continue;
    const o = historyOutcome(it, playerId);
    if (o === 'W') wins++;
    else if (o === 'L') losses++;
  }
  return { wins, losses };
}

const COLS = [
  ['K', 'Kills'],
  ['D', 'Deaths'],
  ['A', 'Assists'],
  ['K/D', 'K/D Ratio'],
  ['HS %', 'Headshots %'],
  ['MVP', 'MVPs'],
];

export function faceitScoreboard(stats, myPlayerId) {
  const r = stats?.rounds?.[0];
  if (!r) return null;
  const present = COLS.filter(([, key]) => r.teams?.some((t) => t.players?.some((p) => p.player_stats && key in p.player_stats)));
  const num = (v) => (v == null || v === '' ? null : Number(v));
  const teams = (r.teams || []).map((t) => ({
    score: num(t.team_stats?.['Final Score']),
    players: (t.players || [])
      .map((p) => ({ name: p.nickname, isMe: p.player_id === myPlayerId, values: present.map(([, key]) => num(p.player_stats?.[key])) }))
      .sort((a, b) => (b.values[0] ?? 0) - (a.values[0] ?? 0)),
  }));
  teams.sort((a, b) => (b.players.some((p) => p.isMe) ? 1 : 0) - (a.players.some((p) => p.isMe) ? 1 : 0));
  const mine = teams[0]?.score;
  const theirs = teams[1]?.score;
  return {
    source: 'faceit',
    matchId: r.match_id,
    map: r.round_stats?.Map || null,
    score: mine != null && theirs != null ? [mine, theirs] : null,
    won: mine != null && theirs != null ? mine > theirs : null,
    columns: present.map(([label]) => label),
    teams,
    readyAt: new Date().toISOString(),
  };
}
