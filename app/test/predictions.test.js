import test from 'node:test';
import assert from 'node:assert/strict';
import { Predictions, cleanPrediction } from '../src/predictions.js';
import { TwitchApi, TwitchError } from '../src/twitch-api.js';
import { defaultSettings } from '../src/settings.js';

const flush = () => new Promise((r) => setImmediate(r));
function setup({ delay = 0, create, end } = {}) {
  let now = 1e12; const made = [], ended = [], events = [];
  const data = defaultSettings(); data.predictions.on = true;
  const api = {
    connected: true, canPredict: true, last: null,
    createPrediction: async (p) => { made.push(p); if (create) await create(p); return { id: `p${made.length}`, outcomes: p.outcomes.map((title, i) => ({ id: `o${i}`, title })) }; },
    endPrediction: async (p) => { if (end) await end(p); ended.push(p); }, lastPrediction: async () => api.last,
  };
  const hub = { settings: { data, save() {} }, changed() {}, live: { event: (e) => events.push(e.text) }, delay: { effective: delay }, audience: { viewers: 5 }, gsi: { game: null, mapResult: () => hub.res } };
  const p = new Predictions({ hub, api, now: () => now });
  const see = async (g) => { hub.gsi.game = g && { map: 'de_mirage', mode: 'competitive', mapPhase: 'live', roundsPlayed: 0, ...g }; p.onGame(); await flush(); await flush(); };
  const over = async (res, ct, t) => { hub.res = res; await see({ mapPhase: 'gameover', roundsPlayed: ct + t, score: { ct, t } }); p.onGameover(); await flush(); await flush(); };
  const go = async (ms) => { now += ms; await p.tick(); await flush(); };
  return { p, hub, api, made, ended, events, see, over, go, cfg: data.predictions };
}

test('prédiction : une par map, terminée avec le bon résultat', async () => {
  const s = setup();
  await s.see({ mapPhase: 'warmup' }); await s.see({}); await s.see({ roundsPlayed: 5 });
  assert.deepEqual(s.made, [{ title: 'Victoire sur Mirage ?', outcomes: ['Oui', 'Non'], seconds: 120 }]);
  await s.over('win', 13, 7); assert.deepEqual(s.ended, [{ id: 'p1', outcome: 'o0' }]); assert.equal(s.cfg.current, null);
  await s.see(null); await s.see({ mapPhase: 'warmup' }); await s.over('loss', 13, 9); assert.deepEqual(s.ended[1], { id: 'p2', outcome: 'o1' });
});
test('prédiction : seulement en live, avec le droit, en mode à rounds, et au début', async () => {
  for (const f of [(s) => { s.hub.audience.viewers = null; }, (s) => { s.api.canPredict = false; }, (s) => { s.cfg.on = false; }]) { const s = setup(); f(s); await s.see({}); assert.equal(s.made.length, 0); }
  const s = setup(); await s.see({ mode: 'deathmatch' }); await s.see({ roundsPlayed: 3 }); assert.equal(s.made.length, 0);
});
test('prédiction : égalité remboursée, abandon = on demande, puis remboursée si la game suivante commence', async () => {
  const s = setup(); await s.see({}); await s.over('tie', 15, 15); assert.deepEqual(s.ended, [{ id: 'p1', outcome: '' }]);
  await s.see(null); await s.see({}); await s.over('win', 8, 3); assert.equal(s.ended.length, 1); assert.equal(s.cfg.current.result, 'ask');
  s.p.decide('win'); await flush(); assert.deepEqual(s.ended[1], { id: 'p2', outcome: 'o0' });
  await s.see(null); await s.see({}); await s.over('win', 8, 3); await s.see(null); await s.see({ map: 'de_nuke' }); await flush();
  assert.deepEqual(s.ended[2], { id: 'p3', outcome: '' }); await s.see({ map: 'de_nuke' }); assert.equal(s.made.at(-1).title, 'Victoire sur Nuke ?');
});
test('prédiction : crash puis retour = gardée ; partie depuis 15 min ou autre game = remboursée', async () => {
  const s = setup(); await s.see({}); await s.see({ roundsPlayed: 6 });
  await s.see(null); await s.go(0); await s.go(10 * 60_000); await s.see({ roundsPlayed: 7 }); await s.see(null); await s.go(0); await s.go(14 * 60_000); assert.equal(s.ended.length, 0);
  await s.go(2 * 60_000); assert.equal(s.ended[0].outcome, '');
  await s.see({}); await s.see({ roundsPlayed: 9 }); await s.see({ roundsPlayed: 0 }); assert.equal(s.ended.length, 2);
});
test('prédiction : délai du stream respecté, panne réessayée, déjà finie sur Twitch', async () => {
  const s = setup({ delay: 60 }); await s.see({}); assert.equal(s.made[0].seconds, 180);
  await s.over('win', 13, 2); assert.equal(s.ended.length, 0); await s.go(59_000); assert.equal(s.ended.length, 0); await s.go(2000); assert.equal(s.ended.length, 1);
  let n = 0; const d = setup({ end: async () => { if (!n++) throw new TwitchError(503, ''); } });
  await d.see({}); await d.over('win', 13, 2); assert.equal(d.ended.length, 0); await d.go(11_000); assert.equal(d.ended.length, 1);
  const e = setup({ end: async () => { throw new TwitchError(400, ''); } }); await e.see({}); e.api.last = { status: 'RESOLVED' }; await e.over('win', 13, 2); assert.equal(e.cfg.current, null);
});
test('prédiction : chaîne pas affiliée = une seule demande ; réponse perdue = reprise ; celle d’un autre = laissée', async () => {
  const s = setup({ create: async () => { throw new TwitchError(403, ''); } }); await s.see({}); await s.see({}); assert.equal(s.made.length, 1); assert.match(s.events[0], /affiliées ou partenaires/);
  const l = setup({ create: async () => { throw new Error('coupure'); } }); l.api.last = { id: 'x', status: 'ACTIVE', title: 'Victoire sur Mirage ?', created_at: new Date(1e12).toISOString(), outcomes: [{ id: 'a', title: 'Oui' }, { id: 'b', title: 'Non' }] };
  await l.see({}); assert.equal(l.cfg.current.id, 'x');
  const o = setup({ create: async () => { throw new TwitchError(400, ''); } }); o.api.last = { id: 'x', status: 'LOCKED', title: 'Autre', created_at: new Date(1e12).toISOString(), outcomes: [] };
  await o.see({}); assert.equal(o.cfg.current, null); assert.match(o.events[0], /déjà en cours/);
});
test('prédiction : réglages nettoyés', () => {
  const c = cleanPrediction(defaultSettings().predictions, { title: 'x'.repeat(80), win: ' ', lose: 'Oui', seconds: 5 });
  assert.deepEqual([c.title.length, c.win, c.lose, c.seconds], [45, 'Oui', 'Non', 30]);
});
test('prédiction : demandes envoyées à Twitch, jamais pour la chaîne d’un autre', async () => {
  const calls = [];
  const api = new TwitchApi({ config: { twitchChannel: 'moi', twitch: { clientId: 'c', accessToken: 'a', refreshToken: 'r' } }, fetchFn: async (url, o) => {
    calls.push([o.method || 'GET', url, o.body]);
    const b = url.includes('/validate') ? { login: 'moi', user_id: '7', scopes: ['clips:edit', 'channel:manage:predictions'] } : url.includes('subscriptions') ? { total: 18, data: [] } : url.includes('/users') ? { data: [{ id: '99' }] } : { data: [{ id: 'p1', outcomes: [] }] };
    return { status: 200, ok: true, json: async () => b };
  } });
  await api.createPrediction({ title: 'T', outcomes: ['Oui', 'Non'], seconds: 120 });
  assert.deepEqual([api.canPredict, api.canSubs, api.canFollows], [true, false, false]);
  assert.deepEqual(JSON.parse(calls.at(-1)[2]), { broadcaster_id: '7', title: 'T', outcomes: [{ title: 'Oui' }, { title: 'Non' }], prediction_window: 120 });
  await api.endPrediction({ id: 'p1', outcome: 'o' }); assert.deepEqual([calls.at(-1)[0], JSON.parse(calls.at(-1)[2])], ['PATCH', { broadcaster_id: '7', id: 'p1', status: 'RESOLVED', winning_outcome_id: 'o' }]);
  await api.endPrediction({ id: 'p1' }); assert.equal(JSON.parse(calls.at(-1)[2]).status, 'CANCELED');
  assert.equal(await api.subs(), 18);
  api.channel = 'autre'; await assert.rejects(api.subs(), (e) => e.status === 403);
});
