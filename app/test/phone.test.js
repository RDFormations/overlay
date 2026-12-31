import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { request } from 'node:http';
import { Phone, isPrivate, phoneAddresses } from '../src/phone.js';

const PORT = 41790 + Math.floor(Math.random() * 100);
const call = (method, path, { body, headers = {} } = {}) => new Promise((res, rej) => {
  const r = request({ host: '127.0.0.1', port: PORT, method, path, headers: { Host: `127.0.0.1:${PORT}`, ...(method === 'POST' && { Origin: `http://127.0.0.1:${PORT}` }), ...headers } }, (x) => {
    let t = ''; const done = () => res({ status: x.statusCode, text: t, headers: x.headers });
    x.on('data', (c) => { t += c; if (path === '/events' && /event: chat\n.*\n\n/.test(t)) { r.destroy(); done(); } }); x.on('end', done);
  });
  r.on('error', (e) => { if (path !== '/events') rej(e); }); r.end(body && JSON.stringify(body));
});
function make() {
  const did = []; const t = { now: 1000 };
  const act = (n) => (b) => { did.push([n, b]); };
  const regie = { enabled: true, applied: 'game', rules: [{ id: 'game' }, { id: 'brb' }, { id: 'menu' }], obsStatus: { enabled: true, connected: true, error: 'SECRET-OBS' }, streamlabsStatus: {}, foreground: { app: 'SECRET-APP' } };
  const hub = Object.assign(new EventEmitter(), {
    state: () => ({ accounts: [{ steam64: 'SECRET-STEAM' }], manual: 'SECRET', twitchChannel: 'x', audience: { viewers: 12 }, games: { questions: [{ id: 'q1', user: 'Lou', text: 'ça va ?' }] }, rewards: { pending: [{ id: 'r1', kind: 'message', user: 'Kyo', text: 'yo' }] }, live: { startedAt: 1 } }),
    regie: { status: () => regie }, settings: { data: { live: { events: [{ id: 'e', type: 'sub', user: 'Mila', text: 'x', login: 'SECRET-LOGIN', editUrl: 'SECRET-URL' }] } } }, chatLog: [{ id: '1', user: 'SECRET-USER', displayName: 'Mila', text: 'yo', emotes: [] }],
  });
  const actions = Object.fromEntries(['regie', 'clipNow', 'showModule', 'eventDone', 'moderate', 'rewardDecide', 'clearShown', 'configSave', 'settings', 'audioSet', 'audioCut'].map((n) => [n, act(n)]));
  actions.audio = () => ({ connected: true, error: '', overlayTrack: 'Alertes', cut: { SECRET: 1 }, tracks: [{ id: 'm', name: 'Micro', key: 'Micro', muted: false, volume: 0.8, here: true, x: 'SECRET' }, { id: 'z', name: 'Autre', key: 'Autre', muted: true, volume: 1, here: false }] });
  let saved; const p = new Phone({ hub, actions, config: { port: PORT }, save: async (c) => { saved = c; }, now: () => t.now });
  return { p, did, t, saved: () => saved };
}

test('réseau privé seulement', () => {
  for (const ip of ['192.168.1.4', '10.0.0.2', '172.20.1.1', '::ffff:192.168.0.9', '127.0.0.1']) assert.equal(isPrivate(ip), true, ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '192.169.1.1', '10.0.0', '', undefined, '2001:db8::1']) assert.equal(isPrivate(ip), false, String(ip));
  const v4 = (address) => [{ family: 'IPv4', internal: false, address }];
  assert.deepEqual(phoneAddresses({ 'vEthernet (WSL)': v4('172.20.0.1'), 'Wi-Fi': v4('192.168.0.10'), Net: v4('8.8.8.8') }), ['192.168.0.10', '172.20.0.1']);
});
test('téléphone : coupé au départ, code obligatoire, seulement les actions prévues, rien de secret', async () => {
  const s = make(); assert.equal(s.p.status().running, false);
  try {
    const st = await s.p.set({ on: true }); assert.equal(st.running, true); assert.match(s.saved().code, /^\d{8}$/); assert.equal(JSON.stringify(st).includes(s.saved().code), false);
    assert.equal((await call('GET', '/')).status, 200);
    for (const path of ['/state.json', '/control.html', '/setup.html', '/config.json', '/../config.json', '/api/settings', '/nightbot/rank']) assert.equal((await call('GET', path)).status, 404, path);
    assert.equal((await call('GET', '/events')).status, 401); assert.equal((await call('POST', '/do/scene', { body: { scene: 'brb' } })).status, 401);
    assert.equal((await call('POST', '/login', { body: { code: '1' } })).status, 401);
    const ok = await call('POST', '/login', { body: { code: s.saved().code.replace(/(\d{4})/, '$1 ') } }); assert.equal(ok.status, 200);
    const set = ok.headers['set-cookie'][0]; assert.match(set, /HttpOnly; SameSite=Strict/); assert.equal(set.includes(s.saved().code), false);
    const headers = { Cookie: set.split(';')[0] };
    assert.equal((await call('POST', '/do/scene', { headers, body: { scene: 'brb', enabled: false, whitelist: ['x'] } })).status, 200); assert.deepEqual(s.did.pop(), ['regie', { scene: 'brb' }]);
    assert.equal((await call('POST', '/do/scene', { headers, body: { scene: 'x' } })).status, 400);
    await call('POST', '/do/ask', { headers, body: { kind: 'reward', id: 'r1', ok: true } }); assert.deepEqual(s.did.pop(), ['rewardDecide', { id: 'r1', ok: true }]);
    const snd = await call('POST', '/do/sound', { headers }); assert.doesNotMatch(snd.text, /SECRET/);
    assert.deepEqual(JSON.parse(snd.text).sound.tracks, [{ id: 'm', name: 'Micro', muted: false, byScene: false, volume: 0.8 }]);
    await call('POST', '/do/track', { headers, body: { id: 'm', muted: true, x: 1 } }); assert.deepEqual(s.did.pop(), ['audioSet', { id: 'm', muted: true }]);
    await call('POST', '/do/track', { headers, body: { id: 'm', volume: 0.3 } }); assert.deepEqual(s.did.pop(), ['audioSet', { id: 'm', volume: 0.3 }]);
    for (const body of [{ id: 'm' }, { id: 'm', muted: 'oui' }, { id: 'm', volume: 'x' }]) assert.equal((await call('POST', '/do/track', { headers, body })).status, 400);
    for (const n of ['audioCut', 'configSave', 'settings', 'constructor', 'ping']) assert.equal((await call('POST', `/do/${n}`, { headers })).status, 404, n);
    assert.deepEqual(s.did, []);
    const ev = (await call('GET', '/events', { headers })).text; assert.match(ev, /"viewers":12/); assert.match(ev, /"q1"/); assert.match(ev, /Mila/); assert.doesNotMatch(ev, /SECRET/);
    assert.equal((await call('GET', '/', { headers: { Host: `mechant.example:${PORT}` } })).status, 403);
    assert.equal((await call('POST', '/do/clip', { headers: { ...headers, Origin: 'http://mechant.example' } })).status, 403);
    await s.p.set({ code: true }); assert.equal((await call('POST', '/do/clip', { headers })).status, 401); // ancien accès mort
    await s.p.set({ on: false }); await assert.rejects(call('GET', '/'));
  } finally { await s.p.stop(); }
});
test('téléphone : 5 codes faux = 5 minutes d’attente, même avec le bon code', async () => {
  const s = make();
  try {
    await s.p.set({ on: true });
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/login', { body: { code: '1' } })).status, 401);
    assert.equal((await call('POST', '/login', { body: { code: s.p.c.code } })).status, 429);
    s.t.now += 5 * 60_000 + 1; assert.equal((await call('POST', '/login', { body: { code: s.p.c.code } })).status, 200);
  } finally { await s.p.stop(); }
});
