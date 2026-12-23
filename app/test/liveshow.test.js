import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveShow } from '../src/liveshow.js';
import { Regie, COVER_MS } from '../src/regie/engine.js';
import { defaultSettings } from '../src/settings.js';
import { EventEmitter } from 'node:events';

const fakeHub = () => ({ settings: { data: defaultSettings(), save() {} }, changed() {}, emit() {}, refreshAll() {}, premierByAccount: {}, faceit: null });
const T = Date.parse('2026-01-10T20:00:00Z');
const iso = (min) => new Date(T + min * 60_000).toISOString();

test('résumé : seulement les games de ce live, sans doublon', () => {
  const hub = fakeHub();
  const l = new LiveShow(hub, T);
  const g = (id, min, outcome, r) => ({ id, finishedAt: iso(min), map: 'de_nuke', score: [13, 5], outcome, me: { kills: 20, deaths: 10, assists: 3, leetifyRating: r } });
  hub.premierByAccount = { main: { matchesForMaps: [g('b', 90, 'loss', -2), g('a', 40, 'win', 4), g('hier', -600, 'win', 9)] }, smurf: { matchesForMaps: [g('a', 40, 'win', 4)] } };
  const p = l.snapshot().premier;
  assert.deepEqual([p.wins, p.losses, p.leetifyAvg, p.games.length, p.games[0].outcome], [1, 1, 1, 2, 'win']);
});

test('live : un redémarrage le garde, la Fin ou 12 h en ouvrent un nouveau, le Prélive remplace le lancement', () => {
  const hub = fakeHub();
  const l = new LiveShow(hub, T);
  l.onChat({ user: 'mila', displayName: 'Mila', role: 'viewer' });
  new LiveShow(hub, T + 3_600_000);
  assert.equal(l.d.startedAt, iso(0));
  l.begin('prelive', T + 7_200_000);
  assert.equal(l.d.startedAt, iso(120));
  assert.deepEqual(l.d.chatters, {});
  l.begin('prelive', T + 7_300_000); // retour sur Prélive en plein live
  assert.equal(l.d.startedAt, iso(120));
  l.onScene('fin');
  l.begin('app', T + 7_400_000);
  assert.notEqual(l.d.startedAt, iso(120));
});

test('merci : ni les bots, ni le streamer, ni les bannis ; les plus actifs d’abord', () => {
  const l = new LiveShow(fakeHub(), T);
  const say = (user, role = 'viewer') => l.onChat({ user, displayName: user.toUpperCase(), role });
  ['kyo', 'mila', 'mila', 'troll', 'nightbot', '__proto__'].forEach((u) => say(u));
  say('moi', 'streamer');
  l.forget('Troll');
  assert.deepEqual(l.snapshot().chatters.slice(0, 2), ['MILA', 'KYO']);
  assert.ok(!l.snapshot().chatters.some((x) => /TROLL|NIGHTBOT|MOI/.test(x)));
});

test('compte à rebours : lancé par la scène, pas relancé s’il tourne', () => {
  const l = new LiveShow(fakeHub());
  l.onScene('prelive');
  const at = l.d.preliveAt;
  assert.ok(Math.abs(Date.parse(at) - Date.now() - 600_000) < 2000);
  l.onScene('prelive');
  assert.equal(l.d.preliveAt, at);
  l.countdown(0);
  assert.equal(l.d.preliveAt, null);
});

test('régie : déjà sur Prélive à la connexion → l’auto attend ; Reprendre la relance', async () => {
  const settings = { data: defaultSettings(), save() {} };
  Object.assign(settings.data.regie, { enabled: true, streamlabs: true });
  const target = () => Object.assign(new EventEmitter(), { start() {}, stop() {}, sets: [], async setScene(n) { this.sets.push(n); }, scenes: [], connected: false });
  const obs = target(); const streamlabs = target();
  const r = new Regie({ settings, foreground: { app: 'cs2', primary: true, idle: 0 }, gsi: { game: { map: 'de_nuke' } }, obs, streamlabs });
  const seen = [];
  r.on('scene', (id) => seen.push(id));
  streamlabs.connected = true; streamlabs.currentName = 'Prélive';
  r.tick(); r.tick();
  assert.deepEqual(streamlabs.sets, []);
  assert.equal(settings.data.regie.manualHold, true);
  assert.deepEqual(seen, ['prelive']);
  r.resume(); r.tick();
  await new Promise((ok) => setTimeout(ok, COVER_MS + 50));
  assert.deepEqual(streamlabs.sets, ['Jeu']);
  r.onExternalScene('streamlabs', 'Fin');
  assert.deepEqual(seen, ['prelive', 'fin']);
  assert.equal(settings.data.regie.manualHold, true);
});
