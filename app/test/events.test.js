import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUsernotice, parsePrivmsg } from '../src/twitch.js';
import { LiveShow } from '../src/liveshow.js';
import { defaultSettings } from '../src/settings.js';

const line = (tags, msg) => `@${Object.entries(tags).map(([k, v]) => `${k}=${v}`).join(';')} :tmi.twitch.tv USERNOTICE #chaine${msg ? ` :${msg}` : ''}`;
const hub = () => ({ settings: { data: defaultSettings(), save() {} }, changed() {}, emit() {}, refreshAll() {}, premierByAccount: {} });

test('événements Twitch : sub, resub, raid, série, inconnu', () => {
  const p = (t, m) => parseUsernotice(line({ login: 'zoe', 'display-name': 'Zoé', ...t }, m));
  assert.equal(p({ 'msg-id': 'sub', 'msg-param-sub-plan': 'Prime' }).text, 's’abonne (Prime)');
  const r = p({ 'msg-id': 'resub', 'msg-param-cumulative-months': 7, 'msg-param-sub-plan': 1000 }, 'coucou : toi');
  assert.deepEqual([r.type, r.user, r.text, r.message], ['sub', 'Zoé', 'se réabonne : 7 mois (niveau 1)', 'coucou : toi']);
  assert.equal(p({ 'msg-id': 'raid', 'msg-param-viewerCount': 24 }).text, 'lance un raid avec 24 viewers');
  assert.equal(p({ 'msg-id': 'viewermilestone', 'msg-param-category': 'watch-streak', 'msg-param-value': 5 }).text, 'suit 5 lives d’affilée');
  assert.equal(p({ 'msg-id': 'announcement' }, 'x'), null);
  assert.equal(parseUsernotice('PING :tmi.twitch.tv'), null);
});

test('cadeaux groupés : une seule ligne ; cadeau seul : une ligne', () => {
  const l = new LiveShow(hub());
  const g = (t) => l.onNotice(parseUsernotice(line({ login: 'mila', 'display-name': 'Mila', ...t })));
  g({ 'msg-id': 'submysterygift', 'msg-param-mass-gift-count': 2, 'msg-param-community-gift-id': 'c1' });
  g({ 'msg-id': 'subgift', 'msg-param-community-gift-id': 'c1', 'msg-param-recipient-display-name': 'A' });
  g({ 'msg-id': 'subgift', 'msg-param-community-gift-id': 'c1', 'msg-param-recipient-display-name': 'B' });
  g({ 'msg-id': 'subgift', 'msg-param-recipient-display-name': 'Tom' });
  assert.deepEqual(l.d.events.map((e) => e.text), ['offre 2 abonnements', 'offre un abonnement à Tom']);
});

test('bits, premier message, coche « vu », ban et limite', () => {
  const l = new LiveShow(hub());
  l.onChat(parsePrivmsg('@bits=100;first-msg=1;display-name=Theo :theo!theo@theo.tmi.twitch.tv PRIVMSG #c :Cheer100 gg'));
  assert.deepEqual(l.d.events.map((e) => [e.type, e.done]), [['bits', false], ['first', false]]);
  l.markDone(l.d.events[0].id);
  assert.deepEqual(l.d.events.map((e) => e.done), [true, false]);
  l.event({ type: 'game', text: 'Début', thank: false });
  l.markDone('all', false);
  assert.equal(l.d.events[2].done, true); // une game n'est jamais « à remercier »
  l.forget('Theo');
  assert.deepEqual(l.d.events.map((e) => e.type), ['game']);
  for (let i = 0; i < 130; i++) l.event({ type: 'sub', user: 'x', text: 'y' });
  assert.equal(l.d.events.length, 100);
});
