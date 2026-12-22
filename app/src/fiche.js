// Fiche de la dernière game : les stats du match (API Leetify), comparées aux moyennes du profil Leetify.
// Rien n'est inventé : un champ absent n'est pas affiché. Leetify ne donne PAS de note d'aim ou
// d'utility par match, seulement pour le profil : les notes restent donc à part (premier.ratings).
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

// [groupe, libellé, champ du match, facteur, champ du profil, unité, décimales, plus bas = mieux]
// Le match donne des fractions et des secondes, le profil des % et des ms : même unité à l'affichage.
const ROWS = [
  ['aim', 'Placement du viseur', 'preaim', 1, 'preaim', '°', 1, true],
  ['aim', 'Temps de réaction', 'reaction_time', 1000, 'reaction_time_ms', ' ms', 0, true],
  ['aim', 'Précision, ennemi vu', 'accuracy_enemy_spotted', 100, 'accuracy_enemy_spotted', ' %', 0, false],
  ['aim', 'Précision tête', 'accuracy_head', 100, 'accuracy_head', ' %', 0, false],
  ['aim', 'Précision en spray', 'spray_accuracy', 100, 'spray_accuracy', ' %', 0, false],
  ['aim', 'Contre-strafe réussi', 'counter_strafing_shots_good_ratio', 100, 'counter_strafing_good_shots_ratio', ' %', 0, false],
  ['utility', 'Dégâts par HE', 'he_foes_damage_avg', 1, 'he_foes_damage_avg', '', 1, false],
  ['utility', 'Durée des flashs', 'flashbang_hit_foe_avg_duration', 1, 'flashbang_hit_foe_avg_duration', ' s', 1, false],
  ['utility', 'Utility perdue à la mort', 'utility_on_death_avg', 1, 'utility_on_death_avg', ' $', 0, true],
];
const COUNTS = [
  ['flashbang_thrown', 'flash lancée', 'flashs lancées'],
  ['flashbang_hit_foe', 'ennemi flashé', 'ennemis flashés'],
  ['flashbang_leading_to_kill', 'flash → kill', 'flashs → kill'],
  ['smoke_thrown', 'smoke', 'smokes'],
  ['molotov_thrown', 'molotov', 'molotovs'],
  ['he_thrown', 'HE', 'HE'],
];

export function matchFiche(m, steam64, summary, usual = {}) {
  const me = (m?.stats || []).find((s) => s.steam64_id === steam64);
  if (!me) return null;
  const rows = ROWS.map(([group, label, key, k, ukey, unit, dec, lower]) => {
    const raw = num(me[key]);
    if (raw == null) return null;
    const value = raw * k;
    const u = num(usual?.[ukey]);
    // écart avec l'habitude, positif = mieux ; sert à la longueur de la barre
    const gap = u ? ((lower ? u - value : value - u) / Math.abs(u)) : null;
    return { group, label, unit, dec, value: Number(value.toFixed(dec)), usual: u == null ? null : Number(u.toFixed(dec)), gap: gap == null ? null : Math.max(-1, Math.min(1, Number(gap.toFixed(3)))) };
  }).filter(Boolean);
  if (!rows.length) return null;
  const compared = rows.filter((r) => r.gap != null);
  const best = compared.reduce((a, r) => (r.gap > 0.01 && (!a || r.gap > a.gap) ? r : a), null);
  return {
    ...summary,
    rows,
    counts: COUNTS.map(([key, one, many]) => (num(me[key]) == null ? null : { n: me[key], label: me[key] > 1 ? many : one })).filter(Boolean),
    multi: [5, 4, 3, 2].map((n) => ({ n, times: num(me[`multi${n}k`]) || 0 })).filter((x) => x.times),
    better: compared.filter((r) => r.gap > 0).length,
    compared: compared.length,
    best: best?.label || null,
  };
}
