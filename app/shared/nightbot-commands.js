// Les commandes à mettre dans Nightbot : même liste pour la page Réglages et pour l'envoi automatique.
export const NB = [
  ['crosshair', 15], ['res', 15], ['sens', 15], ['dpi', 15], ['viewmodel', 15], ['config', 30],
  ['rank', 10, 'acc'], ['elo', 10], ['leetify', 15, 'acc'], ['last', 15], ['recap', 15], ['fiche', 30], ['song', 10], ['steam', 15], ['faceit', 15], ['playlist', 15], ['form', 15, 'acc'], ['session', 10],
  ['map', 10], ['kda', 10], ['scoreboard', 30], ['queue', 10],
  ['aim', 20], ['edpi', 20], ['winrate', 30], ['mapstats', 20, 'map'],
  ['points', 5, 'user'], ['top', 30], ['duels', 20],
];
export const STATIC = [
  ['hltv', '!addcom -cd=30 !hltv Pas de rating HLTV ici : Leetify et Faceit ne le donnent pas. Le rating Leetify, lui, est dans !leetify'],
  ['prono', "!addcom -cd=30 !prono Prono de map : tape !w (victoire) ou !l (défaite). Ouvert jusqu'à la fin du 1er freezetime, résultat en fin de map. Bon prono = des points : !points et !top."],
  ['pronoround', '!addcom -cd=30 !pronoround Pendant le freezetime, tape !0 !1 !2 ou !3 : combien de kills ce round ? Réponse à la fin du round. Bon prono = des points : !points.'],
  ['defi', '!addcom -cd=60 !defi Propose un défi : !defi <ton idée>. Un modo valide ou pas. Pas de défi chelou.'],
  ['q', "!addcom -cd=60 !q Pose ta question : !q <question>. Elle passe entre deux games si un modo la valide."],
];
export function nbText(cmd, cd, arg, host) {
  const h = host || 'https://PUBLIC_HOST';
  const q = arg === 'user' ? '?user=$(user)&q=$(querystring)' : arg ? `?${arg}=$(querystring)` : '';
  return `!addcom -cd=${cd} !${cmd} $(urlfetch ${h}/nightbot/${cmd}${q})`;
}
export const nbMessage = (text) => text.replace(/^!addcom (?:-\S+ )*!\S+ /, '');

// [{ name, coolDown, message }] pour l'API Nightbot. banners : bandeaux du streamer qui ont une commande et une réponse (was = ancien texte envoyé).
export function commandList(host, banners = []) {
  const parse = (text) => ({ name: /(![^\s=]+) /.exec(text.slice(7))[1], coolDown: Number(/-cd=(\d+)/.exec(text)[1]), message: nbMessage(text) });
  const out = [
    ...NB.map(([cmd, cd, arg]) => parse(nbText(cmd, cd, arg, host))),
    ...['main', 'smurf'].map((a) => ({ name: `!${a}`, coolDown: 15, message: `$(urlfetch ${host}/nightbot/rank?acc=${a})` })),
    ...STATIC.map(([, text]) => parse(text)),
  ];
  for (const b of banners) if (b.command && b.reply && !out.some((c) => c.name.toLowerCase() === b.command.toLowerCase())) out.push({ name: b.command, coolDown: 15, message: b.reply, was: b.sent });
  return out;
}
