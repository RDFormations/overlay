import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub, boardWait } from '../src/hub.js';
import { Leetify } from '../src/leetify.js';
import { defaultSettings } from '../src/settings.js';

const ID = '76561190000000001';
const match = (id, map, min) => ({ id, map_name: map, data_source: 'matchmaking', finished_at: new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString(), team_scores: [{ score: 13 }, { score: 9 }], stats: [{ steam64_id: ID, name: 'Moi', rounds_won: 13, rounds_lost: 9, rounds_count: 22, total_kills: 20, total_deaths: 10, total_assists: 2, total_damage: 2000, leetify_rating: 0.02 }] });
function setup() {
  const data = defaultSettings(); data.accounts[0].steam64 = ID;
  const x = { list: [match('a', 'de_nuke', 0)], calls: 0, fail: null };
  const get = async (v) => { x.calls++; if (x.fail) throw new Error(x.fail); return v(); };
  const h = Object.assign(Object.create(Hub.prototype), {
    demo: false, config: {}, errors: {}, leetifyRaw: {}, premierByAccount: {}, faceit: null, changed() {}, recapUntil: 0,
    settings: { data, save() {}, get activeAccount() { return data.accounts[0]; } }, gsi: { game: null }, live: { event: (e) => { x.event = e.text; } },
    games: { openMvp() {}, showModule() {} }, leetify: { profile: () => get(() => ({ recent_matches: [], ranks: {} })), matches: () => get(() => x.list) },
  });
  return { h, x };
}

test('actualiser les stats : dit vrai, trouve la nouvelle game et son tableau, sans spammer Leetify', async () => {
  const { h, x } = setup();
  await h.refreshAll();
  let t = 1e12; const go = () => h.checkStats(t += 20_000);
  assert.deepEqual(await go(), { found: false, text: 'Rien de nouveau. Dernière game reçue : Nuke 13-9.' });
  await assert.rejects(h.checkStats(t + 3000), /attends encore 7 s/);
  h.pendingScoreboard = { since: Date.now(), queue: 'premier', steam64: ID, map: 'de_mirage', after: Date.UTC(2026, 0, 1, 12, 20), prevIds: h.knownMatchIds() };
  assert.match((await go()).text, /pas encore ta game sur Mirage/); assert.ok(h.pendingScoreboard);
  x.list = [match('b', 'de_mirage', 50), ...x.list];
  const before = x.calls; const [r, same] = await Promise.all([go(), h.checkStats(t)]); assert.equal(r, same); assert.ok(x.calls - before <= 3);
  assert.deepEqual(r, { found: true, text: 'Nouvelle game reçue : Mirage 13-9.' }); assert.equal(h.pendingScoreboard, null); assert.equal(h.lastScoreboard.matchId, 'b'); assert.match(x.event, /Tableau de Mirage/);
  x.fail = 'Leetify 500'; await assert.rejects(go(), /ne répond pas/); x.fail = 'Leetify demande d’attendre'; await assert.rejects(go(), /attendre/);
  h.demo = true; await assert.rejects(go(), /démo/);
});
test('vérification après une game : 30 s d’abord, puis moins souvent, puis arrêt ; loin sous la limite de Leetify', () => {
  assert.deepEqual([0, 29, 31, 59, 61, 179, 181].map((m) => boardWait(m * 60_000) / 1000), [30, 30, 60, 60, 300, 300, 0]);
});
test('Leetify : clé refusée et trop de demandes expliquées', async () => {
  const l = (status) => new Leetify('k', async () => ({ status, ok: false })).profile(ID);
  await assert.rejects(l(401), /clé API/); await assert.rejects(l(429), /attendre/);
});
