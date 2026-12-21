import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupStreamlabs, listBackups, restoreStreamlabs } from '../src/regie/streamlabs-backup.js';

test('sauvegarde puis restauration des fichiers de Streamlabs', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'slbk-'));
  process.env.APPDATA = join(tmp, 'appdata');
  process.env.OVERLAY_BACKUP_DIR = join(tmp, 'backups');
  const sc = join(process.env.APPDATA, 'slobs-client', 'SceneCollections');
  await mkdir(sc, { recursive: true });
  await writeFile(join(sc, 'manifest.json'), '{"v":1}');
  const fake = { connected: true, call: async (m) => (m === 'getScenes' || m === 'getSources' ? [] : m === 'activeCollection' ? { name: 'Ma collection' } : null) };
  const b = await backupStreamlabs({ sl: fake, label: 'test' });
  assert.deepEqual(b.contents.length, 2);
  await writeFile(join(sc, 'manifest.json'), '{"v":2}'); // Streamlabs modifié après la sauvegarde
  const list = await listBackups();
  assert.equal(list[0].name, b.name);
  assert.ok(list[0].restorable);
  const r = await restoreStreamlabs(b.name);
  assert.equal(await readFile(join(sc, 'manifest.json'), 'utf8'), '{"v":1}');
  assert.ok(r.safety); // l'état d'avant restauration est lui-même sauvegardé
  await assert.rejects(restoreStreamlabs('../etc'), /inconnue/);
  delete process.env.OVERLAY_BACKUP_DIR;
  await rm(tmp, { recursive: true, force: true });
});
