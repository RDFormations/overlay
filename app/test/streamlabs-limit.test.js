import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fakeStreamlabsWs } from './fixtures/fake-streamlabs-ws.js';
import { Streamlabs } from '../src/regie/streamlabs.js';
import { resolveConnection, testConnection } from '../src/regie/streamlabs-connect.js';
import { runStreamlabsSetup } from '../src/regie/streamlabs-setup.js';
import { backupStreamlabs } from '../src/regie/streamlabs-backup.js';
import { defaultSettings } from '../src/settings.js';

const conn = (f) => ({ url: `ws://127.0.0.1:${f.port}/api/websocket`, token: 'bon' });
const until = async (fn) => { for (let i = 0; i < 150 && !fn(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(fn()); };
const count = (f, m) => f.calls.filter((x) => x === m).length;
const dir = mkdtempSync(join(tmpdir(), 'ovl-lim-'));
process.env.OVERLAY_BACKUP_DIR = join(dir, 'bk');
process.env.APPDATA = '';

test('parcours complet : régie, tests, création, changements de scène avec un seul getScenes', async () => {
  const f = await fakeStreamlabsWs({ limit: 1 });
  const sl = new Streamlabs(conn(f));
  try {
    for (let i = 0; i < 5; i++) await testConnection(resolveConnection({}, conn(f)));
    assert.equal(count(f, 'getScenes'), 0);
    sl.start();
    await until(() => sl.connected && sl.scenes[0]?.id);
    const out = await runStreamlabsSetup({ config: { port: 4177, streamlabs: conn(f) }, settings: defaultSettings(), client: sl, mode: 'completer' });
    assert.equal(out.report.length, 9);
    for (const s of ['BRB', 'Bureau', 'Jeu', 'Privé']) { await sl.setScene(s); assert.equal(sl.currentName, s); }
    assert.equal(count(f, 'getScenes'), 1);
  } finally { sl.stop(); f.close(); }
});

test('limite atteinte : la régie reste connectée, garde les noms, ne redemande pas en boucle', async () => {
  const f = await fakeStreamlabsWs({ limit: 0 });
  const sl = new Streamlabs(conn(f));
  try {
    sl.start();
    await until(() => sl.connected && sl.scenes.length === 2);
    await assert.rejects(sl.setScene('Jeu'), /Attends une minute/);
    await assert.rejects(sl.setScene('Jeu'), /Attends une minute/);
    assert.ok(sl.connected);
    assert.equal(count(f, 'getScenes'), 1);
    assert.equal(count(f, 'auth'), 1);
    // compléter : refusé avant toute modification
    await assert.rejects(runStreamlabsSetup({ config: { port: 4177, streamlabs: conn(f) }, settings: defaultSettings(), client: sl, mode: 'completer' }), /Attends une minute/);
    assert.equal(count(f, 'createScene'), 0);
  } finally { sl.stop(); f.close(); }
});

test('limite atteinte : « nouvelle collection » marche quand même si les fichiers sont copiés', async () => {
  const f = await fakeStreamlabsWs({ limit: 0 });
  process.env.APPDATA = dir;
  mkdirSync(join(dir, 'slobs-client', 'SceneCollections'), { recursive: true });
  writeFileSync(join(dir, 'slobs-client', 'SceneCollections', 'manifest.json'), '{}');
  try {
    const out = await runStreamlabsSetup({ config: { port: 4177, streamlabs: conn(f) }, settings: defaultSettings(), mode: 'nouvelle' });
    assert.equal(out.report.length, 10);
    assert.deepEqual(f.st.scenes.map((s) => s.name), ['Jeu', 'Fin de map', 'Bureau', 'Privé', 'BRB', 'Prélive', 'Fin', 'Navigateur', 'Full cam']);
    assert.equal(f.st.scenes.find((s) => s.id === f.st.active).name, 'Jeu');
  } finally { process.env.APPDATA = ''; f.close(); }
});

test('scène refaite sous le même nom : identifiant relu, puis changement de scène', async () => {
  const f = await fakeStreamlabsWs();
  const sl = new Streamlabs(conn(f));
  try {
    sl.start();
    await until(() => sl.connected && sl.scenes[0]?.id);
    f.st.scenes[0] = { id: '77', name: 'Jeu' };
    await sl.setScene('Jeu');
    assert.equal(f.st.active, '77');
  } finally { sl.stop(); f.close(); }
});
