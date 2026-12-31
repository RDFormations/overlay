// Réglages simples : un chemin, un type, des limites, une valeur de départ. La page envoie { chemin: valeur },
// le serveur ne prend que les chemins de cette liste. Dans la page : <input data-opt="duel.stake">.
const bool = (def) => ({ type: 'bool', def });
const int = (def, min, max) => ({ type: 'int', def, min, max });
const pick = (def, list) => ({ type: 'pick', def, list });
const text = (def, max) => ({ type: 'text', def, max }); // vide = valeur de départ

export const OPTIONS = {
  // Économie de GPU : décorations figées en jeu, sources Streamlabs allégées (mode « eco » de streamlabs-setup.js)
  'eco.on': bool(true),
  // Scène Navigateur
  'web.chat': bool(false), 'web.browser': pick('chrome', ['chrome', 'edge', 'firefox', 'opera', 'brave']),
  // Bandeaux en plus, à tour de rôle avec Discord
  'banner.follow': bool(true), 'banner.followText': text('Dernier follow', 30),
  'banner.sub': bool(true), 'banner.subText': text('Dernier sub', 30),
  'banner.streak': bool(true),
  // Présentation de la chaîne d'un raideur
  'shout.on': bool(true), 'shout.min': int(1, 1, 100_000), 'shout.seconds': int(12, 5, 30),
  // Récompenses en points de chaîne. Coupées au départ : elles se créent sur Twitch quand on les active
  'rewards.message.on': bool(false), 'rewards.message.title': text('Message à l’écran', 45), 'rewards.message.cost': int(500, 1, 1_000_000),
  'rewards.message.cooldown': int(60, 0, 3600), 'rewards.message.seconds': int(10, 4, 30), 'rewards.message.check': bool(true),
  'rewards.emote.on': bool(false), 'rewards.emote.title': text('Emote géante', 45), 'rewards.emote.cost': int(200, 1, 1_000_000),
  'rewards.emote.cooldown': int(30, 0, 3600), 'rewards.emote.seconds': int(6, 3, 20),
  'rewards.music.on': bool(false), 'rewards.music.title': text('Choisir une musique', 45), 'rewards.music.cost': int(1000, 1, 1_000_000),
  'rewards.music.cooldown': int(120, 0, 3600), 'rewards.music.check': bool(false), 'rewards.music.minutes': int(7, 1, 20), 'rewards.music.explicit': bool(true),
  // Duel de pronos
  'duel.on': bool(true), 'duel.stake': int(5, 1, 1000), 'duel.max': int(50, 1, 10_000),
  // Badges de fidélité
  'loyalty.on': bool(true), 'loyalty.right': int(10, 1, 1000), 'loyalty.lives': int(5, 1, 1000), 'loyalty.alert': bool(true),
  // Moments de jeu
  'moments.map': bool(true), 'moments.streak': bool(true), 'moments.streakMin': int(3, 2, 20), 'moments.records': bool(true),
};
export function cleanOption(path, v) {
  const o = OPTIONS[path];
  if (o.type === 'bool') return !!v;
  if (o.type === 'pick') return o.list.includes(v) ? v : o.def;
  if (o.type === 'int') { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== '' ? Math.max(o.min, Math.min(o.max, n)) : o.def; }
  return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, o.max) || o.def;
}
const walk = (data, path, make) => {
  const keys = path.split('.');
  const last = keys.pop();
  let o = data;
  for (const k of keys) { if (o[k] == null) { if (!make) return [{}, last]; o[k] = {}; } o = o[k]; }
  return [o, last];
};
export const setOption = (data, path, v) => { const [o, k] = walk(data, path, true); o[k] = v; };
// { chemin: valeur } pour la page
export const optionValues = (data) => Object.fromEntries(Object.keys(OPTIONS).map((p) => { const [o, k] = walk(data, p); return [p, o[k] ?? OPTIONS[p].def]; }));
export function withDefaults(data) {
  for (const [p, o] of Object.entries(OPTIONS)) { const [x, k] = walk(data, p, true); if (x[k] === undefined) x[k] = o.def; }
  return data;
}
