import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildStreamlabsUrl as build, splitStreamlabsUrl as split, SL_URL } from '../src/regie/streamlabs-url.js';
import { saveConfig, publicConfig } from '../src/setup.js';

test('adresse et port Streamlabs : formats acceptés et refusés', () => {
  assert.equal(build('', ''), SL_URL);
  assert.equal(build('127.0.0.1', '6000'), 'ws://127.0.0.1:6000/api/websocket');
  assert.equal(build('192.168.1.20:7000', '59650'), 'ws://192.168.1.20:7000/api/websocket');
  assert.equal(build('ws://pc:7000/autre', ''), 'ws://pc:7000/autre');
  assert.equal(build('http://localhost', 59650), 'ws://localhost:59650/api/websocket');
  for (const [h, p] of [['127.0.0.1', '99999'], ['127.0.0.1', 'abc'], ['pas une adresse', ''], ['ftp://x', '']]) assert.throws(() => build(h, p), /invalide/);
  assert.deepEqual(split(SL_URL), { host: '127.0.0.1', port: 59650 });
});

test('enregistrer : adresse changée, jeton gardé, chemin perso gardé, erreur = rien écrit', async () => {
  const f = join(mkdtempSync(join(tmpdir(), 'ovl-sl-')), 'config.json');
  writeFileSync(f, JSON.stringify({ streamlabs: { url: 'ws://127.0.0.1:59650/perso', token: 'secret' } }));
  process.env.OVERLAY_CONFIG_FILE = f;
  const read = () => JSON.parse(readFileSync(f, 'utf8')).streamlabs;
  try {
    await saveConfig({ streamlabs: { host: '127.0.0.1', port: '59650', token: '' } });
    assert.deepEqual(read(), { url: 'ws://127.0.0.1:59650/perso', token: 'secret' });
    await assert.rejects(saveConfig({ streamlabs: { host: '127.0.0.1', port: '0' } }), /Port/);
    assert.equal(read().url, 'ws://127.0.0.1:59650/perso');
    await saveConfig({ streamlabs: { host: '127.0.0.1', port: '6000', token: '' } });
    assert.deepEqual(read(), { url: 'ws://127.0.0.1:6000/api/websocket', token: 'secret' });
    const pub = await publicConfig();
    assert.equal(pub.streamlabs.port, 6000);
    assert.equal(pub.streamlabs.token, true); // jamais la valeur
  } finally { delete process.env.OVERLAY_CONFIG_FILE; }
});
