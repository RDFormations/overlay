import test from 'node:test';
import assert from 'node:assert/strict';
import { Audience, cleanAlert } from '../src/audience.js';
import { parsePlaylist, playlistTitle } from '../src/playlist.js';
import { defaultSettings } from '../src/settings.js';
import { nightbotReply } from '../shared/nightbot.js';
import { Hub } from '../src/hub.js';

const f = (id, min) => ({ user_id: id, user_name: id.toUpperCase(), user_login: id, followed_at: new Date(1e12 + min * 60_000).toISOString() });
function setup(list) {
  const events = []; let now = 1000;
  const api = { connected: true, canFollows: true, data: list, followers: async () => ({ total: api.data.length, list: api.data }) };
  const hub = { settings: { data: defaultSettings() }, gsi: { game: null }, live: { event: (e) => events.push(e) }, changed() {} };
  const a = new Audience({ hub, api, now: () => now });
  return { a, api, hub, events, go: (ms) => { now += ms; a.tick(); } };
}

test('follows : pas les anciens au lancement, un par un, pas deux fois, ni un vieux qui remonte', async () => {
  const s = setup([f('a', 10), f('b', 5)]);
  await s.a.checkFollows(); assert.equal(s.a.current, null);
  s.api.data = [f('d', 12), f('c', 11), f('a', 10), f('vieux', 1)];
  await s.a.checkFollows();
  assert.equal(s.a.current.name, 'C'); s.go(3000); assert.equal(s.a.current.name, 'C'); s.go(4000); assert.equal(s.a.current.name, 'D');
  await s.a.checkFollows(); assert.equal(s.events.length, 2);
  s.go(60_000); assert.equal(s.a.snapshot().follow, null);
});
test('follows : attend la fin du round ; vague = une seule alerte ; coupé = rien à l’écran', async () => {
  const s = setup([]); await s.a.checkFollows();
  s.hub.gsi.game = { roundPhase: 'live' };
  s.api.data = [f('a', 1)]; await s.a.checkFollows(); assert.equal(s.a.current, null);
  s.hub.gsi.game.roundPhase = 'over'; s.go(100); assert.equal(s.a.current.name, 'A');
  s.go(60_000); s.api.data = Array.from({ length: 12 }, (_, i) => f(`v${i}`, 5 + i)); await s.a.checkFollows();
  assert.equal(s.a.current.name, 'V0 + 11 autres'); assert.equal(s.events.length, 2);
  s.hub.settings.data.follow.on = false; s.go(60_000); s.api.data = [f('z', 90)]; await s.a.checkFollows(); assert.match(s.a.current.name, /^V0/); assert.equal(s.events.length, 3);
});
test('alerte : valeurs nettoyées', () => {
  const c = cleanAlert(defaultSettings().follow, { title: '  ', seconds: 999, color: 'url(x)', sound: 'ding', volume: 'x' });
  assert.deepEqual([c.title, c.seconds, c.color, c.sound, c.volume, c.on], ['{pseudo}', 20, 'theme', 'ding', 50, true]);
});
test('playlist YouTube : liens acceptés et refusés, réponse au chat', async () => {
  const L = 'PLabcdefghijklmnop';
  for (const u of [`https://www.youtube.com/playlist?list=${L}&si=x`, `youtube.com/watch?v=abcdefghijk&list=${L}&index=3`, `https://youtu.be/abcdefghijk?list=${L}`]) assert.equal(parsePlaylist(u), `https://www.youtube.com/playlist?list=${L}`);
  assert.equal(parsePlaylist(`https://music.youtube.com/playlist?list=${L}`), `https://music.youtube.com/playlist?list=${L}`);
  assert.equal(parsePlaylist('https://www.youtube.com/watch?v=abcdefghijk&list=RDabcdefghijk'), 'https://www.youtube.com/watch?v=abcdefghijk&list=RDabcdefghijk');
  for (const u of ['', 'https://youtube.com.pirate.fr/playlist?list=' + L, 'https://www.youtube.com/watch?v=abcdefghijk', 'https://www.youtube.com/playlist?list=WL', 'https://www.youtube.com/playlist?list=x"y']) assert.throws(() => parsePlaylist(u));
  assert.equal(await playlistTitle('https://www.youtube.com/x', async () => ({ ok: true, json: async () => ({ title: ' Ma  liste ' }) })), 'Ma liste');
  assert.equal(await playlistTitle('x', async () => { throw new Error('coupé'); }), '');
  assert.equal(nightbotReply('playlist', {}, { playlist: { url: 'U', title: 'T' }, spotify: { playing: true, source: 'navigateur', title: 'Vidéo' } }), "J'écoute « T » : U · En ce moment : Vidéo");
  assert.match(nightbotReply('playlist', {}, { playlist: { url: '' } }), /Pas de playlist/);
});
test('compte : suit CS2 une fois, garde ensuite un choix fait à la main ; tableau : pas une vieille game', () => {
  const data = { ...defaultSettings(), accounts: [{ id: 'main', label: 'Main', steam64: '76561190000000001' }, { id: 'smurf', label: 'Smurf', steam64: '76561190000000002' }] };
  const settings = { data, save() {} };
  Object.defineProperty(settings, 'activeAccount', { get: () => data.accounts.find((a) => a.id === data.activeAccountId) });
  const seen = []; const h = Object.assign(Object.create(Hub.prototype), { demo: false, settings, gsi: { gsiSteamid: '76561190000000002' }, cs2: { useAccount: (x) => seen.push(x) }, live: { event() {} }, refreshAll() {} });
  h.watchAccount(); assert.equal(data.activeAccountId, 'smurf');
  data.activeAccountId = 'main'; h.watchAccount(); assert.equal(data.activeAccountId, 'main');
  h.gsi.gsiSteamid = '76561190000000001'; h.watchAccount(); h.gsi.gsiSteamid = '76561190000000009'; h.watchAccount(); assert.equal(data.activeAccountId, 'main');
  assert.equal(seen.length, 3);
  const p = { prevIds: new Set(['vu']), after: 1000, map: 'de_nuke' };
  assert.deepEqual([h.isNew(p, 'vu', 2000), h.isNew(p, 'x', 500), h.isNew(p, 'x', 2000, 'de_mirage'), h.isNew(p, 'x', 2000, 'de_nuke'), h.isNew(p, 'x', NaN)], [false, false, false, true, true]);
});
test('alerte de sub : passe avant les follows, chacune la sienne, sans compte connecté', () => {
  const s = setup([]);
  s.hub.gsi.game = { roundPhase: 'live' };
  for (const n of ['a', 'b', 'c', 'd', 'e']) s.a.queue.push({ name: n, at: 1000, kind: 'follow' });
  s.a.onNotice({ type: 'sub', user: 'Kyo', text: 'se réabonne : 7 mois' }); s.a.onNotice({ type: 'gift', user: 'Mila', text: 'offre 5 abonnements' });
  assert.equal(s.a.current, null); s.hub.gsi.game.roundPhase = 'over';
  s.go(100); assert.deepEqual([s.a.current.kind, s.a.current.name, s.a.current.detail], ['sub', 'Kyo', 'se réabonne : 7 mois']);
  s.go(9000); assert.equal(s.a.current.name, 'Mila'); s.go(9000); assert.equal(s.a.current.name, 'a + 4 autres');
});
test('raid et bits : raid d’abord, minimum respecté, banni = rien à l’écran', () => {
  const s = setup([]); const d = s.hub.settings.data;
  d.shout.on = false; d.raidAlert.min = 5; d.bitsAlert.min = 100;
  s.hub.gsi.game = { roundPhase: 'live' };
  s.a.onNotice({ type: 'bits', user: 'Lou', login: 'lou', count: 100, text: 'envoie 100 bits' });
  s.a.onNotice({ type: 'bits', user: 'Pab', login: 'pab', count: 99, text: 'envoie 99 bits' });
  s.a.onNotice({ type: 'raid', user: 'Petit', login: 'petit', count: 4, text: 'x' });
  s.a.onNotice({ type: 'raid', user: 'Nina', login: 'nina', count: 24, text: 'lance un raid avec 24 viewers' });
  s.a.onNotice({ type: 'raid', user: 'Troll', login: 'troll', count: 90, text: 'x' });
  s.a.onNotice({ type: 'streak', user: 'Z', text: 'x' }); s.a.onNotice({ type: 'first', user: 'Z', text: 'x' });
  s.a.forget('troll'); assert.equal(s.a.queue.length, 2);
  s.hub.gsi.game.roundPhase = 'over';
  s.go(100); assert.deepEqual([s.a.current.kind, s.a.current.name], ['raid', 'Nina']);
  s.go(13_000); assert.deepEqual([s.a.current.kind, s.a.current.detail], ['bits', 'envoie 100 bits']);
  s.a.forget('lou'); assert.equal(s.a.current, null);
  assert.throws(() => s.a.test('constructor'));
  assert.deepEqual([cleanAlert(d.raidAlert, { min: 0 }).min, 'min' in cleanAlert(d.follow, { min: 3 })], [1, false]);
});
test('subs : inconnus sans le droit, gardés si Twitch tombe', async () => {
  const s = setup([]); s.api.subs = async () => 18;
  await s.a.checkSubs(); assert.equal(s.a.subs, null);
  s.api.canSubs = true; await s.a.checkSubs(); assert.equal(s.a.subs, 18);
  s.a.setSubs(s.a.subs, { status: 503 }); assert.equal(s.a.snapshot().subs, 18); assert.match(s.a.snapshot().subsError, /ne répond pas/);
});
test('liens : seulement le premier compte, jamais le smurf', () => {
  const st = { accounts: [{ id: 'main', steam64: '76561190000000001', faceitNickname: 'Ra yan' }, { id: 'smurf', steam64: '76561190000000002', faceitNickname: 'cache' }], activeAccount: { id: 'smurf' } };
  assert.match(nightbotReply('steam', { acc: 'smurf' }, st), /profiles\/76561190000000001$/); assert.match(nightbotReply('faceit', {}, st), /players\/Ra%20yan$/);
  assert.match(nightbotReply('steam', {}, { accounts: [] }), /pas encore/);
});
