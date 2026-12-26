import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { currentBanner, cleanBanner, isTaken } from '../shared/banners.js';
import { Settings } from '../src/settings.js';

const it = (id, x = {}) => cleanBanner({ id, title: id, ...x });
test('rotation : un par passage, ou en continu ; sautés si coupés ou vides', () => {
  const b = { on: true, every: 5, seconds: 20, items: [it('a'), it('x', { on: false }), it('y', { title: '' }), it('b')] };
  const M = 60_000;
  assert.deepEqual([0, 5, 10, 15].map((m) => currentBanner(b, m * M + 1000).id), ['a', 'b', 'a', 'b']);
  assert.equal(currentBanner(b, 21_000), null);
  assert.deepEqual([0, 20, 40].map((s) => currentBanner({ ...b, every: 0 }, s * 1000).id), ['a', 'b', 'a']);
  assert.equal(currentBanner(b, 21_000, true).id, 'b');
  assert.equal(currentBanner({ ...b, on: false }, 0), null);
  assert.equal(currentBanner({ ...b, items: [] }, 0), null);
});
test('nettoyage et commandes déjà prises', () => {
  const b = cleanBanner({ id: 1, title: ' a\n b ', command: '!!in sta', reply: 'x'.repeat(500) });
  assert.deepEqual([b.title, b.command, b.reply.length], ['a b', '!insta', 380]);
  assert.equal(cleanBanner({ id: 1, command: '!' }).command, '');
  assert.ok(isTaken('!rank') && isTaken('!W') && !isTaken('!insta'));
});
test('ancien bandeau Discord repris dans la liste ; liste vidée : elle reste vide', () => {
  const load = (banner) => { const f = join(mkdtempSync(join(tmpdir(), 'bn-')), 'settings.json'); writeFileSync(f, JSON.stringify({ banner })); return new Settings(f).data.banner; };
  const b = load({ on: false, title: 'Mon Discord', command: '!dc', every: 10, seconds: 30, link: 'https://discord.gg/exemple' });
  assert.equal(b.items.length, 1);
  assert.deepEqual([b.on, b.every, b.items[0].title, b.items[0].command, b.items[0].reply], [false, 10, 'Mon Discord', '!dc', 'Rejoins le Discord : https://discord.gg/exemple']);
  assert.deepEqual(load({ items: [] }).items, []);
});

test('objectifs à tour de rôle avec les bandeaux, ou en plus', async () => {
  const { withGoals, currentBanner: cur } = await import('../shared/banners.js');
  const { cleanGoal } = await import('../shared/goals.js');
  const b = { on: true, every: 0, seconds: 10, items: [{ id: 'b1', on: true, title: 'Discord' }] };
  const g = (place, shown = true) => ({ id: 'follows', title: 'Follows', shown, place });
  assert.equal(withGoals(b, [g('plus')]), b); assert.equal(withGoals(b, [g('tour', false)]), b);
  const r = withGoals(b, [g('tour')]);
  assert.deepEqual([0, 10_000, 20_000].map((t) => cur(r, t).id), ['b1', 'goal-follows', 'b1']);
  assert.deepEqual(withGoals({ ...b, on: false }, [g('tour')]).items.map((x) => x.id), ['goal-follows']); // bandeaux coupés : l'objectif tourne seul
  assert.equal(b.items.length, 1);
  assert.equal(cleanGoal({}, { place: 'tour' }).place, 'tour'); assert.equal(cleanGoal({}, { place: 'x' }).place, 'plus');
});
