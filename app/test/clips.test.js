import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Clips, clipSeconds } from '../src/clips.js';
import { TwitchApi, TwitchError } from '../src/twitch-api.js';
import { saveConfig, publicConfig } from '../src/setup.js';

const now = () => Promise.resolve();
function setup({ min = 3, create, delay = 0 } = {}) {
  const events = [], made = [], waits = [];
  const api = Object.assign(new EventEmitter(), { connected: true, error: '', createClip: create || (async (c) => { made.push(c); return { id: 'x', editUrl: 'https://www.twitch.tv/moi/clip/x/edit' }; }), clipUrl: async () => 'https://clips.twitch.tv/x' });
  const hub = { settings: { data: { clips: { on: true, min } } }, gsi: { ownRoundKills: 0, game: null }, live: { event: (e) => events.push(e) }, delay: { effective: delay }, changed() {} };
  const c = new Clips({ hub, api, wait: async (ms) => { waits.push(ms); } });
  const see = (kills, g = {}, t) => { hub.gsi.ownRoundKills = kills; hub.gsi.game = { map: 'de_mirage', mode: 'competitive', mapPhase: 'live', roundPhase: 'live', me: { health: 80 }, ...g }; c.onGame(t); };
  return { c, see, events, made, waits, api, hub };
}

test('clip : un seul par action, au 5e kill le titre est ACE', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { c, see, made, events } = setup();
  see(0); see(2); see(3);
  t.mock.timers.tick(5000); see(4);
  t.mock.timers.tick(5000); see(5);
  t.mock.timers.tick(3900); assert.equal(made.length, 0);
  t.mock.timers.tick(200); await c.job;
  assert.deepEqual(made.map((m) => m.title), ['ACE sur Mirage']);
  assert.equal(events[0].url, 'https://clips.twitch.tv/x');
  see(5, { roundPhase: 'over' }); see(0, { roundPhase: 'freezetime' });
  t.mock.timers.tick(20_000);
  assert.equal(made.length, 1);
});

test('clip : fin de round ou mort = plus vite ; seuil, échauffement et deathmatch respectés', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { c, see, made, hub } = setup({ min: 4 });
  see(0); see(3); t.mock.timers.tick(20_000); assert.equal(made.length, 0);
  see(4); see(4, { me: { health: 0 } }); see(4, { spectating: true });
  t.mock.timers.tick(4000); await c.job; assert.equal(made[0].title, '4K sur Mirage');
  for (const g of [{ mapPhase: 'warmup' }, { mode: 'deathmatch' }]) { see(0, g); see(4, g); see(5, g); }
  t.mock.timers.tick(20_000); assert.equal(made.length, 1);
  hub.settings.data.clips.on = false; see(0); see(5); t.mock.timers.tick(20_000); assert.equal(made.length, 1);
});

test('clip : appli lancée en plein round, on ne devine pas les kills d’avant', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { see, made } = setup();
  see(3); t.mock.timers.tick(20_000); assert.equal(made.length, 0);
});

test('clip : durée, délai du stream et erreurs', async () => {
  assert.equal(clipSeconds(0, 5000), 16);
  assert.equal(clipSeconds(0, 1000), 15);
  assert.equal(clipSeconds(0, 80_000), 60);
  const d = setup({ delay: 30 }); d.c.manual(); await d.c.job; assert.equal(d.waits[0], 30_000);
  const off = setup({ create: async () => { throw new TwitchError(404, ''); } }); off.c.manual(); await off.c.job;
  assert.match(off.c.last.text, /pas en live/); assert.equal(off.events.length, 0);
  let n = 0; const flaky = setup({ create: async () => { if (!n++) throw new TwitchError(503, ''); return { id: 'x' }; } }); flaky.c.manual(); await flaky.c.job;
  assert.equal(flaky.c.last.ok, true);
});

const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
test('Twitch : connexion par code, puis renouvellement une seule fois et enregistré', async () => {
  const saved = [], calls = []; let polls = 0, refreshes = 0;
  const api = new TwitchApi({ config: { twitchChannel: 'moi' }, save: async (t) => { saved.push(t); }, wait: now, fetchFn: async (url, o = {}) => {
    calls.push(url); const p = o.body && Object.fromEntries(o.body);
    if (url.endsWith('/device')) return reply(200, { device_code: 'dev', user_code: 'ABCD', verification_uri: 'https://pirate.example/x', interval: 5, expires_in: 1800 });
    if (url.endsWith('/token') && p.device_code) return polls++ ? reply(200, { access_token: 'a1', refresh_token: 'r1' }) : reply(400, { message: 'authorization_pending' });
    if (url.endsWith('/token')) { refreshes++; assert.equal(p.refresh_token, 'r1'); return reply(200, { access_token: 'a2', refresh_token: 'r2' }); }
    if (url.endsWith('/validate')) return reply(200, { login: 'moi', user_id: '42', scopes: ['clips:edit', 'moderator:read:followers'] });
    if (o.headers.Authorization === 'Bearer a1') return reply(401, {});
    return reply(202, { data: [{ id: 'c', edit_url: 'e' }] });
  } });
  await assert.rejects(api.connect('court'), /ID client/);
  const st = await api.connect('a'.repeat(30));
  assert.equal(st.pending.url, 'https://www.twitch.tv/activate'); // jamais un autre site
  await api.job;
  assert.deepEqual([api.connected, api.login, api.pending], [true, 'moi', null]);
  assert.equal(api.canFollows, true); assert.ok(!/a1|r1/.test(JSON.stringify(api.status())));
  await Promise.all([api.createClip({ title: 'x', duration: 20 }), api.createClip({ title: 'y', duration: 20 })]);
  assert.equal(refreshes, 1);
  assert.equal(saved.at(-1).refreshToken, 'r2');
  assert.ok(calls.some((u) => /clips\?broadcaster_id=42&title=x&duration=20\.0$/.test(u)));
});

test('Twitch : jeton refusé = déconnecté ; panne = on garde la connexion', async () => {
  const mk = (status) => new TwitchApi({ config: { twitch: { clientId: 'c', accessToken: 'a', refreshToken: 'r' } }, wait: now, fetchFn: async (u) => reply(u.endsWith('/token') ? status : 401, {}) });
  const dead = mk(400); await assert.rejects(dead.validate(), /Reconnecte/); assert.equal(dead.connected, false);
  const down = mk(503); await assert.rejects(down.validate()); assert.equal(down.connected, true);
});

test('config : jetons gardés, jamais envoyés à la page, jamais acceptés depuis elle', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ovl-clip-'));
  const f = join(dir, 'config.json');
  writeFileSync(f, JSON.stringify({ gsiToken: 'g', faceitApiKey: 'k' }));
  process.env.OVERLAY_CONFIG_FILE = f;
  try {
    const t = { clientId: 'cid', accessToken: 'JETON1', refreshToken: 'JETON2' };
    await Promise.all([saveConfig({}, { twitch: t }), saveConfig({ streamerName: 'R', twitch: { accessToken: 'pirate' } })]);
    const c = JSON.parse(readFileSync(f, 'utf8'));
    assert.deepEqual([c.twitch, c.streamerName, c.faceitApiKey], [t, 'R', 'k']);
    assert.ok(!/JETON|cid/.test(JSON.stringify(await publicConfig())));
    assert.ok(existsSync(f));
  } finally { delete process.env.OVERLAY_CONFIG_FILE; }
});
