import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { SceneAudio, fakeMixer } from '../src/regie/audio.js';
import { Regie } from '../src/regie/engine.js';
import { Audience } from '../src/audience.js';
import { defaultSettings } from '../src/settings.js';

const settings = () => ({ data: defaultSettings(), save() {} });
const muted = async (sl) => (await sl.call('getSources', 'AudioService')).filter((t) => t.muted).map((t) => t.sourceId);
const ALL = ['ex0', 'ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'ex6'];

test('BRB : plus aucun son, puis retour exact à l’état d’avant', async () => {
  const sl = fakeMixer(); const s = settings(); const a = new SceneAudio({ settings: s, sl });
  await a.enter('game'); assert.deepEqual(await muted(sl), ['ex5']); // Jeu : on ne touche à rien
  a.enter('brb', { cutOnly: true }); await a.enter('brb');
  assert.deepEqual(await muted(sl), ALL);
  assert.ok((await a.state()).tracks.find((t) => t.id === 'ex0').byScene);
  await a.enter('game'); assert.deepEqual(await muted(sl), ['ex5']); // coupé par le streamer : reste coupé
  assert.deepEqual(s.data.audio.held, []);
  // BRB demandé puis annulé aussitôt : rien ne reste coupé
  a.enter('brb', { cutOnly: true }); await a.enter('game');
  assert.deepEqual(await muted(sl), ['ex5']);
});

test('appli relancée pendant BRB : le son revient quand même ; option coupée : il revient tout de suite', async () => {
  const sl = fakeMixer(); const s = settings();
  await new SceneAudio({ settings: s, sl }).enter('brb');
  const a = new SceneAudio({ settings: s, sl });
  await a.enter('desktop'); assert.deepEqual(await muted(sl), ['ex5']);
  await a.enter('brb'); await a.toggle(false); assert.deepEqual(await muted(sl), ['ex5']);
});

test('réglage par piste et par scène ; micro remis à la main pendant BRB : la piste reste au streamer', async () => {
  const sl = fakeMixer(); const a = new SceneAudio({ settings: settings(), sl });
  await a.enter('private');
  await a.setCut({ scene: 'private', track: 'Son Discord', cut: false });
  await a.setCut({ scene: 'private', track: 'Micro', cut: true });
  assert.deepEqual(await muted(sl), ['ex0', 'ex5']);
  await a.setCut({ scene: 'private', track: 'Alertes de l’overlay', cut: true });
  assert.deepEqual(await muted(sl), ['ex0', 'ex5', 'ex6']);
  await assert.rejects(a.setCut({ scene: 'constructor', cut: true }), /inconnue/);
  await a.enter('brb'); await a.set({ id: 'ex0', muted: false, volume: 3 });
  const t = (await a.state()).tracks[0];
  assert.deepEqual([t.muted, t.volume], [false, 1]);
  await a.enter('game'); assert.deepEqual(await muted(sl), ['ex5']);
});

test('réglage de départ : chaque scène règle ses pistes toute seule', async () => {
  const sl = fakeMixer(); const a = new SceneAudio({ settings: settings(), sl });
  const want = { prelive: ['ex1', 'ex2', 'ex5'], game: ['ex5'], private: ['ex2', 'ex5'], cam: ['ex1', 'ex5'], web: ['ex1', 'ex5'], brb: ALL, fin: ['ex1', 'ex2', 'ex5'], desktop: ['ex5'] };
  for (const [scene, ids] of Object.entries(want)) { await a.enter(scene); assert.deepEqual(await muted(sl), ids, scene); }
});

test('Streamlabs refuse ou ne répond pas : dit clairement, rien ne casse', async () => {
  const sl = fakeMixer(); const real = sl.call; const logs = [];
  sl.call = (m, r, x) => (m === 'setMuted' && r.includes('ex0') ? Promise.reject(new Error('non')) : real(m, r, x));
  const a = new SceneAudio({ settings: settings(), sl, log: (t) => logs.push(t) });
  await a.enter('brb'); assert.match(logs[0], /Micro/);
  assert.match((await a.state()).error, /Micro/);
  sl.connected = false; await a.enter('game');
  assert.equal((await a.state()).connected, false);
});

test('régie : le changement de scène règle le son ; Full cam : les alertes attendent', async () => {
  const s = settings(); s.data.regie.streamlabs = true; s.data.transition = 'aucune';
  const mix = fakeMixer();
  const sl = Object.assign(new EventEmitter(), mix, { start() {}, stop() {}, scenes: [], currentName: 'Jeu', async setScene(n) { this.currentName = n; } });
  const obs = Object.assign(new EventEmitter(), { start() {}, stop() {}, scenes: [], connected: false });
  const r = new Regie({ settings: s, foreground: { app: null }, gsi: { game: null }, obs, streamlabs: sl });
  const rule = (id) => s.data.regie.rules.find((x) => x.id === id);
  await r.apply(rule('brb'), 't'); await r.audio.queue; assert.deepEqual(await muted(sl), ALL);
  sl.currentName = 'Jeu'; r.onExternalScene('streamlabs', 'Jeu'); await r.audio.queue; // à la main dans Streamlabs
  assert.deepEqual(await muted(sl), ['ex5']);
  await r.apply(rule('cam'), 't'); await r.audio.queue; assert.deepEqual(await muted(sl), ['ex1', 'ex5']); assert.equal(r.solo, true);
  const a = new Audience({ hub: { regie: r, settings: s, gsi: { game: null }, live: { event() {} }, changed() {} }, api: {}, now: () => 1000 });
  a.push({ kind: 'sub', name: 'Nina' }); a.tick(); assert.equal(a.current, null);
  await r.apply(rule('game'), 't'); a.tick(); assert.equal(a.current.name, 'Nina');
});
