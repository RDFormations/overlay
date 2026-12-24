import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Tunnel, cleanUrl, extractToken } from '../src/tunnel.js';

const exe = fileURLToPath(new URL('./fixtures/fake-cloudflared.cjs', import.meta.url));
const skip = process.platform === 'win32';
const mk = (a) => Buffer.from(JSON.stringify({ a, t: '00000000-0000-4000-8000-000000000000', s: 'ZXhlbXBsZQ==' })).toString('base64');
const GOOD = mk('exemple'); const BAD = mk('refus');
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
  const t = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: GOOD, url: 'nightbot.exemple.fr' } }, publicPort: 4178 });
  await until(t, (s) => s.state === 'on');
  assert.equal(t.status().url, 'https://nightbot.exemple.fr');
  assert.ok(!JSON.stringify(t.status()).includes(GOOD));
  t.stop();
  const bad = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: BAD } }, publicPort: 4178 });
  await until(bad, (s) => s.state === 'error');
  assert.match(bad.status().error, /token/);
  bad.stop();
});

test('démo : pas de tunnel', () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'rapide', exe } }, publicPort: 4178, demo: true });
  assert.equal(t.status().mode, 'aucun');
});

test('relancer : un nouveau cloudflared, l’ancien ne parle plus, config relue', { skip }, async () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: BAD } }, publicPort: 4178 });
  await until(t, (s) => s.state === 'error');
  t.restart({ mode: 'fixe', exe, token: GOOD, url: 'nightbot.exemple.fr' });
  await until(t, (s) => s.state === 'on');
  const first = t.child;
  t.restart({ mode: 'fixe', exe, token: GOOD, url: 'nightbot.exemple.fr' });
  assert.equal(t.status().state, 'starting');
  await until(t, (s) => s.state === 'on');
  assert.notEqual(t.child.pid, first.pid);
  if (first.exitCode == null && first.signalCode == null) await once(first, 'exit');
  assert.equal(t.status().state, 'on'); // l'arrêt de l'ancien ne compte pas comme une panne
  assert.throws(() => t.restart({ mode: 'aucun' }), /étape 6/);
  t.stop();
});

test('token : commande entière, coupé en lignes, sans « = », faux ou incomplet', () => {
  assert.equal(extractToken(GOOD), GOOD);
  assert.equal(extractToken(`cloudflared.exe service install ${GOOD}`), GOOD);
  assert.equal(extractToken(`"${GOOD}"`), GOOD);
  assert.equal(extractToken(`install ${GOOD.slice(0, 40)}\r\n  ${GOOD.slice(40)}`), GOOD);
  for (const a of ['x', 'xx', 'xxx']) assert.equal(extractToken(mk(a).replace(/=+$/, '')), mk(a));
  for (const bad of ['', 'mauvais', GOOD.slice(0, 60), 'eyJhbGciOiJIUzI1NiJ9', '00000000-0000-4000-8000-000000000000']) assert.equal(extractToken(bad), '');
});

test('token faux : message clair, cloudflared pas lancé ; autre panne : la raison, sans token ni IP', { skip }, async () => {
  const t = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: 'eyJcoupe' } }, publicPort: 4178 });
  assert.match(t.status().error, /incomplet ou faux/); assert.equal(t.child, null);
  const p = new Tunnel({ config: { tunnel: { mode: 'fixe', exe, token: mk('panne') } }, publicPort: 4178 });
  await until(p, (s) => s.state === 'error');
  assert.match(p.status().error, /dial tcp .* failed/);
  assert.ok(!p.status().error.includes(mk('panne')) && !p.status().error.includes('203.0.113'));
  p.stop();
});
