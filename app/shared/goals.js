// Objectifs à l'écran : abonnés, follows, rang Premier. Une valeur inconnue n'est jamais affichée.
export const GOALS = [
  { id: 'subs', title: 'Objectif subs', label: 'Subs' },
  { id: 'follows', title: 'Objectif follows', label: 'Follows' },
  { id: 'premier', title: 'Objectif Premier', label: 'Rang Premier' },
];
export function cleanGoal(cur, n) {
  const int = (v, def) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(0, Math.min(1_000_000, x)) : def; };
  return {
    ...cur,
    ...('on' in n && { on: !!n.on }),
    ...('title' in n && { title: String(n.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 28) }),
    ...('target' in n && { target: int(n.target, cur.target) }),
    ...('from' in n && { from: int(n.from, cur.from) }),
    ...('place' in n && { place: n.place === 'tour' ? 'tour' : 'plus' }),
    ...('account' in n && { account: String(n.account ?? '').slice(0, 20) }),
  };
}
// values : { subs, follows, premier }, null = inconnu
export function goalList(goals, values) {
  return GOALS.map((g) => {
    const c = goals?.[g.id] || {};
    const value = values[g.id] ?? null;
    const from = c.from < c.target ? c.from : 0;
    return {
      id: g.id, place: c.place === 'tour' ? 'tour' : 'plus', title: c.title || g.title, value, target: c.target, from,
      shown: !!c.on && c.target > 0 && value != null,
      done: value != null && c.target > 0 && value >= c.target,
      pct: value == null || !c.target ? 0 : Math.max(0, Math.min(100, Math.floor(((value - from) / (c.target - from)) * 100))),
    };
  });
}
