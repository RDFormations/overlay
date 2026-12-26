// Bandeaux sous la cam : liste réglée par le streamer, affichés à tour de rôle.
// { id, on, title, command ('' = pas de commande), text (ligne du bas sans commande), reply (réponse Nightbot), sent (dernière réponse envoyée à Nightbot) }
import { NB, STATIC } from './nightbot-commands.js';

export const MAX_BANNERS = 8;
// Commandes déjà prises : une réponse perso les remplacerait dans Nightbot
const TAKEN = new Set([...NB, ...STATIC].map(([c]) => c).concat('main', 'smurf', 'w', 'l', '0', '1', '2', '3', 'mvp', 'vote', 'duel', 'accepte', 'refuse'));
export const isTaken = (command) => TAKEN.has(String(command).replace(/^!/, '').toLowerCase());

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanCommand = (v) => { const c = String(v ?? '').replace(/\s+/g, '').replace(/^!+/, '').slice(0, 16); return c && `!${c}`; };
export function cleanBanner(b) {
  return { id: String(b.id), on: b.on !== false, title: line(b.title, 28), command: cleanCommand(b.command), text: line(b.text, 36), reply: line(b.reply, 380), sent: String(b.sent || '') };
}
// Ancien réglage (un seul bandeau Discord) → liste
export function migrateBanners(b) {
  if (Array.isArray(b.items)) return b.items;
  return [cleanBanner({ id: 'b1', title: b.title, command: b.command, reply: b.link ? `Rejoins le Discord : ${b.link}` : '' })];
}

// Bandeaux + objectifs réglés « à tour de rôle avec les bandeaux ». goals : liste de goalList()
// last : { follow, sub } = { name }, et streak = victoires d'affilée. Une ligne inconnue n'est jamais montrée.
export function withGoals(b, goals = [], last = {}, streak = 0) {
  const add = (id, on, title, text) => (on && title ? [{ id, on: true, title, command: '', text }] : []);
  const more = b.on ? [...add('last-follow', b.follow, last?.follow?.name, b.followText), ...add('last-sub', b.sub, last?.sub?.name, b.subText), ...add('streak', b.streak && streak >= 2, `${streak} victoires`, 'D’affilée : série en cours')] : [];
  const tour = goals.filter((g) => g.shown && g.place === 'tour').map((g) => ({ id: `goal-${g.id}`, on: true, title: g.title, goal: g }));
  return tour.length || more.length ? { ...b, on: true, items: [...(b.on ? b.items : []), ...more, ...tour] } : b;
}

// Bandeau à montrer maintenant, ou null. Calé sur l'horloge : le même au même moment dans toutes les scènes.
// Un passage = un bandeau, le suivant au passage d'après. Affiché en continu : il change toutes les « seconds ».
export function currentBanner(b, now, always = false) {
  const list = b?.on ? (b.items || []).filter((x) => x.on && x.title) : [];
  if (!list.length) return null;
  const show = b.seconds * 1000;
  const period = always || !b.every ? show : b.every * 60_000;
  return now % period < show ? list[Math.floor(now / period) % list.length] : null;
}
