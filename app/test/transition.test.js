import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Regie, COVER_MS } from '../src/regie/engine.js';
import { defaultSettings } from '../src/settings.js';

function setup() {
  const settings = { data: defaultSettings(), save() {} };
  settings.data.regie.obs = true;
  const target = () => Object.assign(new EventEmitter(), { start() {}, stop() {}, sets: [], async setScene(n) { this.sets.push(n); this.current = n; }, scenes: [], connected: false });
  const obs = Object.assign(target(), { connected: true, current: 'Bureau' });
  const r = new Regie({ settings, foreground: { app: null }, gsi: { game: null }, obs, streamlabs: target() });
  const rule = (id) => settings.data.regie.rules.find((x) => x.id === id);
  return { r, obs, rule, settings };
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('transition : la scène change une fois l’écran couvert, rien entre deux scènes identiques', async () => {
  const { r, obs, rule } = setup();
  const p = r.apply(rule('game'), 't');
  assert.equal(r.transition.to, 'game');
  assert.deepEqual(obs.sets, []);
  await p;
  assert.deepEqual(obs.sets, ['Jeu']);
  const id = r.transition.id;
  await r.apply(rule('endmap'), 't');
  assert.deepEqual([obs.sets.at(-1), r.transition.id, r.transition.phase], ['Fin de map', id, 'open']);
});

test('vers Privé : tout de suite, et une scène en attente ne repasse pas par-dessus', async () => {
  const { r, obs, rule } = setup();
  obs.current = 'Jeu';
  const pending = r.apply(rule('desktop'), 't');
  await wait(100);
  r.apply(rule('private'), 't');
  assert.deepEqual(obs.sets, ['Privé']); // sans attendre
  assert.equal(r.transition.cut, true);
  await pending; await wait(COVER_MS);
  assert.deepEqual([obs.sets, r.transition.phase], [['Privé'], 'open']);
});

test('scène changée à la main pendant l’animation : l’auto n’insiste pas', async () => {
  const { r, obs, rule } = setup();
  const pending = r.apply(rule('game'), 't');
  r.onExternalScene('obs', 'BRB');
  assert.equal(r.transition.phase, 'open'); // jamais laissé couvert
  await pending;
  assert.deepEqual(obs.sets, []);
});

test('transition coupée : changement direct', () => {
  const { r, obs, rule, settings } = setup();
  settings.data.transition = 'aucune';
  r.apply(rule('game'), 't');
  assert.deepEqual([obs.sets, r.transition], [['Jeu'], null]);
});

test('on découvre seulement quand la scène a vraiment changé, même lentement ou en erreur', async () => {
  const { r, obs, rule } = setup();
  let done; obs.setScene = () => new Promise((ok, no) => { done = no; });
  const p = r.apply(rule('game'), 't');
  await wait(COVER_MS + 600); assert.equal(r.transition.phase, 'cover');
  done(new Error('refusé')); await p; assert.equal(r.transition.phase, 'open');
});

test('retour à la scène d’avant pendant l’animation : l’écran se découvre', async () => {
  const { r, obs, rule } = setup();
  obs.current = 'Jeu'; r.shown = 'game';
  const a = r.apply(rule('desktop'), 't'); await wait(100);
  await r.apply(rule('game'), 't'); await a;
  assert.deepEqual([obs.current, r.transition.phase], ['Jeu', 'open']);
});
