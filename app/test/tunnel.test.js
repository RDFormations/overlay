import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Tunnel, cleanUrl } from '../src/tunnel.js';

const exe = fileURLToPath(new URL('./fixtures/fake-cloudflared.cjs', import.meta.url));
const skip = process.platform === 'win32';
const until = async (t, pred) => { while (!pred(t.status())) await once(t, 'change'); };

test('cleanUrl', () => {
  assert.equal(cleanUrl('nightbot.exemple.fr/'), 'https://nightbot.exemple.fr');
  assert.equal(cleanUrl(''), '');
});

test('tunnel rapide : récupère l’adresse trycloudflare', { skip }, async () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'rapide', exe } }, publicPort: 4178 });
  await until(t, (s) => s.state === 'on' && s.url);
  assert.equal(t.status().url, 'https://abc-def-ghi.trycloudflare.com');
  t.stop();
});

test('tunnel fixe : token par variable d’env, jamais dans le statut', { skip }, async () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: 'bon-token', url: 'nightbot.exemple.fr' } }, publicPort: 4178 });
  await until(t, (s) => s.state === 'on');
  assert.equal(t.status().url, 'https://nightbot.exemple.fr');
  assert.ok(!JSON.stringify(t.status()).includes('bon-token'));
  t.stop();
  const bad = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: 'mauvais' } }, publicPort: 4178 });
  await until(bad, (s) => s.state === 'error');
  assert.match(bad.status().error, /token/);
  bad.stop();
});

test('démo : pas de tunnel', () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'rapide', exe } }, publicPort: 4178, demo: true });
  assert.equal(t.status().mode, 'aucun');
});
