import test from 'node:test';
import assert from 'node:assert/strict';
import { NightbotApi, publicHost } from '../src/nightbot-api.js';
import { commandList } from '../shared/nightbot-commands.js';
import { COMMANDS } from '../shared/nightbot.js';

const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
const H = 'https://neuf.trycloudflare.com';
// Faux Nightbot : garde les commandes en mémoire
function fake(commands = [], { expired = false } = {}) {
  const f = { commands, log: [], refresh: 0, saved: [], limit: 0 };
  let good = expired ? 'neuf' : 'a';
  f.api = new NightbotApi({ config: { nightbot: { clientId: 'i'.repeat(32), clientSecret: 's'.repeat(32), accessToken: 'a', refreshToken: 'r' } }, wait: async () => {}, save: async (t) => { f.saved.push(t); }, fetchFn: async (url, o = {}) => {
    const p = o.body && Object.fromEntries(o.body);
    if (url.endsWith('/oauth2/token')) { f.refresh++; f.token = p; return f.tokenReply || reply(200, { access_token: good, refresh_token: 'r2' }); }
    if (o.headers.Authorization !== `Bearer ${good}`) return reply(401, {});
    f.log.push(`${o.method} ${url.split('/1/')[1]}`);
    if (o.method === 'POST' && f.limit-- > 0) return reply(429, {});
    if (url.endsWith('/channel')) return reply(200, { channel: { displayName: 'Moi', joined: true } });
    if (o.method === 'POST') { f.commands.push({ _id: String(f.commands.length), ...p }); return reply(200, {}); }
    if (o.method === 'PUT') { Object.assign(f.commands.find((c) => url.endsWith(`/${c._id}`)), p); return reply(200, {}); }
    return reply(200, { commands: f.commands });
  } });
  return f;
}

test('liste des commandes : uniques, 400 caractères max, adresses connues', () => {
  const l = commandList(H, [{ command: '!discord', reply: 'Rejoins : https://discord.gg/exemple' }, { command: '!Discord', reply: 'double' }, { command: '!vide', reply: '' }]);
  assert.equal(new Set(l.map((c) => c.name)).size, l.length);
  for (const c of l) {
    assert.match(c.name, /^![a-z]+$/); assert.ok(c.message.length <= 400 && c.message.length > 5, c.name); assert.ok(c.coolDown >= 5);
    assert.ok(!c.message.startsWith('!addcom'));
    const m = /\/nightbot\/([a-z]+)/.exec(c.message); if (m) assert.ok(COMMANDS.includes(m[1]), c.name);
  }
  assert.ok(l.some((c) => c.name === '!discord') && l.some((c) => c.name === '!prono') && !l.some((c) => c.name === '!vide'));
});

test('envoi : ajoute, corrige l’adresse, ne touche pas aux commandes du streamer', async () => {
  const f = fake([
    { _id: 'x1', name: '!rank', message: 'Mon rang : $(urlfetch https://vieux.trycloudflare.com/nightbot/rank?acc=$(querystring))', coolDown: 60 },
    { _id: 'x2', name: '!elo', message: 'mon texte à moi', coolDown: 5 },
    { _id: 'x3', name: '!perso', message: 'https://ailleurs.fr/nightbot/truc' },
  ]);
  const out = await f.api.sync({ host: H });
  assert.deepEqual([out.updated, out.kept], [['!rank'], ['!elo']]);
  assert.equal(f.commands[0].message, `Mon rang : $(urlfetch ${H}/nightbot/rank?acc=$(querystring))`);
  assert.equal(f.commands[0].coolDown, 60);
  assert.equal(f.commands[1].message, 'mon texte à moi');
  assert.equal(f.commands[2].message, 'https://ailleurs.fr/nightbot/truc');
  assert.ok(!f.log.some((l) => l.startsWith('DELETE')));
  const again = await f.api.sync({ host: H });
  assert.deepEqual([again.added, again.updated], [[], []]);
});

test('nouvelle adresse du tunnel : corrige, n’ajoute rien', async () => {
  const f = fake([{ _id: '1', name: '!rank', message: '$(urlfetch https://vieux.trycloudflare.com/nightbot/rank)' }]);
  await f.api.moved(H);
  assert.equal(f.commands.length, 1);
  assert.match(f.commands[0].message, /neuf\.trycloudflare/);
});

test('jeton expiré, trop de demandes, connexion perdue', async () => {
  const f = fake([], { expired: true }); f.limit = 1;
  const out = await f.api.sync({ host: H });
  assert.equal(f.refresh, 1); assert.equal(f.saved.at(-1).refreshToken, 'r2');
  assert.equal(new Set(f.commands.map((c) => c.name)).size, out.added.length);
  const dead = fake([], { expired: true }); dead.tokenReply = reply(400, {});
  await assert.rejects(dead.api.sync({ host: H }), /Reconnecte/); assert.equal(dead.api.connected, false);
  assert.equal(publicHost('http://x.fr'), ''); assert.throws(() => f.api.sync({ host: '' }), /adresse publique/);
});

test('connexion : adresse d’accord, state vérifié, secrets jamais montrés', async () => {
  const f = fake(); f.api.t = { clientId: '', clientSecret: '', accessToken: '', refreshToken: '' };
  assert.throws(() => f.api.connect({ clientId: 'x' }), /ID client/);
  const u = new URL(f.api.connect({ clientId: 'c'.repeat(32), clientSecret: 'z'.repeat(32) }).url);
  assert.equal(u.searchParams.get('redirect_uri'), 'http://localhost:4177/oauth/nightbot');
  assert.ok(!u.href.includes('zzzz'));
  await f.api.callback({ code: 'c', state: 'faux' }); assert.equal(f.api.connected, false); assert.equal(f.refresh, 0);
  await f.api.callback({ code: 'c', state: u.searchParams.get('state') });
  assert.equal(f.api.connected, true); assert.equal(f.api.status().channel.name, 'Moi');
  assert.ok(!/zzzz|cccc|r2/.test(JSON.stringify(f.api.status())));
});

test('réponse de bandeau changée : mise à jour seulement si le texte venait de l’appli', async () => {
  const f = fake([{ _id: '1', name: '!insta', message: 'ancien' }, { _id: '2', name: '!site', message: 'écrit par le streamer' }]);
  const out = await f.api.sync({ host: H, banners: [{ command: '!insta', reply: 'nouveau', sent: 'ancien' }, { command: '!site', reply: 'autre', sent: '' }] });
  assert.deepEqual([out.updated, out.kept], [['!insta'], ['!site']]);
  assert.equal(f.commands[0].message, 'nouveau'); assert.equal(f.commands[1].message, 'écrit par le streamer');
});
