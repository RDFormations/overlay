import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeStreamlabsWs } from './fixtures/fake-streamlabs-ws.js';
import { resolveConnection, testConnection } from '../src/regie/streamlabs-connect.js';
import { streamlabsRunning } from '../src/regie/streamlabs-backup.js';
import { Streamlabs } from '../src/regie/streamlabs.js';

const APP = fileURLToPath(new URL('..', import.meta.url));
function cli(input, start) {
  const dir = mkdtempSync(join(tmpdir(), 'ovl-cli-'));
  const cfg = join(dir, 'config.json');
  if (start) writeFileSync(cfg, JSON.stringify(start));
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['src/setup-streamlabs.js', '--mode', 'sauvegarde'], { cwd: APP, env: { ...process.env, OVERLAY_CONFIG_FILE: cfg, OVERLAY_BACKUP_DIR: join(dir, 'bk'), APPDATA: '' } });
    let out = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out, cfg, dir, read: () => JSON.parse(readFileSync(cfg, 'utf8')) }));
    p.stdin.end(input);
  });
}

test('script : demande adresse, port, jeton ; recommence si faux ; enregistre', async () => {
  const f = await fakeStreamlabsWs({ token: 'MonJetonSecret' });
  try {
    const r = await cli(`\n${f.port}\nfaux\n\n\nMonJetonSecret\n`, { twitchChannel: 'moi', streamlabs: { url: 'ws://127.0.0.1:59650/api/websocket', token: '' } });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Adresse \(URL ou IP\) \[127\.0\.0\.1\]/);
    assert.match(r.out, /refuse la connexion/);
    assert.ok(!r.out.includes('MonJetonSecret'));
    assert.deepEqual(r.read().streamlabs, { url: `ws://127.0.0.1:${f.port}/api/websocket`, token: 'MonJetonSecret' });
    assert.equal(r.read().twitchChannel, 'moi');
    assert.equal(readdirSync(join(r.dir, 'bk')).length, 1);
  } finally { f.close(); }
});

test('script : Entrée garde tout ; annuler ne change rien', async () => {
  const f = await fakeStreamlabsWs();
  const start = { streamlabs: { url: `ws://127.0.0.1:${f.port}/api/websocket`, token: 'bon' } };
  try {
    const [ok, stop] = await Promise.all([cli('\n\n\n', start), cli('127.0.0.1\n', start)]);
    assert.equal(ok.code, 0, ok.out);
    assert.deepEqual(ok.read(), start);
    assert.equal(stop.code, 1);
    assert.match(stop.out, /Annulé/);
    assert.deepEqual(stop.read(), start);
    assert.ok(!existsSync(join(stop.dir, 'bk')));
  } finally { f.close(); }
});

test('script : « ::1 » est une adresse, le port est bien demandé', async () => {
  const r = await cli('::1\n1\nx\n', {});
  assert.match(r.out, /Port \[59650\]/);
  assert.match(r.out, /Rien ne répond sur \[::1\]:1\./);
  assert.ok(!/essaie 127/.test(r.out));
});

test('script et test de connexion en IPv6', async (t) => {
  let f;
  try { f = await fakeStreamlabsWs({ host: '::1' }); } catch { return t.skip('pas d’IPv6 sur cette machine'); }
  try {
    const r = await cli(`::1\n${f.port}\nbon\n`, {});
    assert.equal(r.code, 0, r.out);
    assert.equal(r.read().streamlabs.url, `ws://[::1]:${f.port}/api/websocket`);
    assert.equal(await streamlabsRunning(f.port), true);
  } finally { f.close(); }
});

test('connexion : champs vides = valeurs enregistrées, messages clairs', async () => {
  const saved = { url: 'ws://127.0.0.1:59650/perso', token: 'x' };
  assert.deepEqual(resolveConnection({ host: '', port: '', token: '' }, saved), { url: saved.url, host: '127.0.0.1', port: 59650, token: 'x' });
  await assert.rejects(testConnection({ host: 'a', port: 1, url: 'ws://a:1', token: '' }), /manque le jeton/);
  await assert.rejects(testConnection(resolveConnection({ port: 1, token: 'x' })), /Rien ne répond sur 127\.0\.0\.1:1\./);
});

test('changer de connexion sans relancer l’appli', async () => {
  const [a, b] = await Promise.all([fakeStreamlabsWs(), fakeStreamlabsWs({ token: 'deux' })]);
  const url = (f) => `ws://127.0.0.1:${f.port}/api/websocket`;
  const sl = new Streamlabs({ url: url(a), token: 'bon' });
  const up = async () => { for (let i = 0; i < 100 && !sl.connected; i++) await new Promise((r) => setTimeout(r, 20)); return sl.connected; };
  try {
    sl.start(); assert.ok(await up());
    sl.reconfigure({ url: url(b), token: 'deux' });
    assert.ok(await up());
    await new Promise((r) => setTimeout(r, 200)); // la fermeture de l'ancienne ne doit pas couper la nouvelle
    assert.ok(sl.connected);
    assert.ok(b.calls.includes('auth'));
  } finally { sl.stop(); a.close(); b.close(); }
});
