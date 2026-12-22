import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readZip, applyFiles, isProtected, parseVersion } from '../src/update.js';
import { loadConfig } from '../src/config.js';
import { Settings } from '../src/settings.js';

// ZIP construit comme GitHub (un dossier racine), avec Python (deflate)
function makeZip(path, entries) {
  const py = `import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)\nfor k,v in json.loads(sys.argv[2]).items(): z.writestr(k,v)\nz.close()`;
  execFileSync('python3', ['-c', py, path, JSON.stringify(entries)]);
}

test('mise à jour : ne touche jamais la configuration, ne supprime rien, garde une copie', async () => {
  const root = await mkdtemp(join(tmpdir(), 'maj-'));
  await mkdir(join(root, 'app', 'data'), { recursive: true });
  await mkdir(join(root, 'app', 'src'), { recursive: true });
  await writeFile(join(root, 'app', 'config.json'), '{"twitchChannel":"moi","faceitApiKey":"secret"}');
  await writeFile(join(root, 'app', 'data', 'settings.json'), '{"queue":"faceit"}');
  await writeFile(join(root, 'app', 'src', 'server.js'), 'ancien');
  await writeFile(join(root, 'app', 'src', 'mon-fichier.js'), 'à moi');
  await writeFile(join(root, 'Lancer.bat'), 'pareil');
  const zip = join(root, 'u.zip');
  makeZip(zip, {
    'RDFormations-overlay-abc/app/src/server.js': 'nouveau',
    'RDFormations-overlay-abc/app/src/neuf.js': 'neuf',
    'RDFormations-overlay-abc/Lancer.bat': 'pareil',
    'RDFormations-overlay-abc/app/config.json': '{"piege":true}',
    'RDFormations-overlay-abc/app/data/settings.json': '{"piege":true}',
    'RDFormations-overlay-abc/../evade.txt': 'non',
  });
  const files = readZip(await readFile(zip));
  const out = await applyFiles(files, { root, backupDir: join(root, 'app', 'data', 'backups', 'maj-test') });
  assert.equal(await readFile(join(root, 'app', 'config.json'), 'utf8'), '{"twitchChannel":"moi","faceitApiKey":"secret"}');
  assert.equal(await readFile(join(root, 'app', 'data', 'settings.json'), 'utf8'), '{"queue":"faceit"}');
  assert.equal(await readFile(join(root, 'app', 'src', 'server.js'), 'utf8'), 'nouveau');
  assert.equal(await readFile(join(root, 'app', 'src', 'neuf.js'), 'utf8'), 'neuf');
  assert.equal(await readFile(join(root, 'app', 'src', 'mon-fichier.js'), 'utf8'), 'à moi'); // rien de supprimé
  assert.ok(!existsSync(join(root, '..', 'evade.txt')));
  assert.equal(out.same, 1); // Lancer.bat identique : pas réécrit
  const b = join(root, 'app', 'data', 'backups', 'maj-test');
  assert.equal(await readFile(join(b, 'config.json'), 'utf8'), '{"twitchChannel":"moi","faceitApiKey":"secret"}');
  assert.equal(await readFile(join(b, 'remplaces', 'app', 'src', 'server.js'), 'utf8'), 'ancien');
  assert.ok((await readdir(b)).includes('settings.json'));
  await rm(root, { recursive: true, force: true });
});

test('écriture impossible en cours de route : la version d’avant est remise', async () => {
  const root = await mkdtemp(join(tmpdir(), 'maj-ko-'));
  await mkdir(join(root, 'app', 'bloque'), { recursive: true });
  await writeFile(join(root, 'app', 'a.js'), 'ancien');
  await writeFile(join(root, 'app', 'fichier'), 'x');
  const f = (rel) => ({ name: `d/${rel}`, data: Buffer.from('nouveau') });
  // « app/fichier » est un fichier : impossible d'écrire dedans
  await assert.rejects(applyFiles([f('app/a.js'), f('app/neuf.js'), f('app/fichier/b.js')], { root }), /version d’avant/);
  assert.equal(await readFile(join(root, 'app', 'a.js'), 'utf8'), 'ancien');
  assert.ok(!existsSync(join(root, 'app', 'neuf.js')));
  await rm(root, { recursive: true, force: true });
});

test('version lue dans le ZIP de GitHub', () => {
  const sha = 'a'.repeat(40);
  assert.deepEqual(parseVersion(`${sha}\n2026-01-01T00:00:00Z\nTitre "cité"\n`), { sha, date: '2026-01-01T00:00:00Z', message: 'Titre "cité"' });
  assert.equal(parseVersion('$Format:%H$\n'), null);
});

test('fichiers protégés', () => {
  for (const p of ['app/config.json', 'app/data/settings.json', 'app/data/backups/x', 'app/public/preview-bg.jpg']) assert.ok(isProtected(p), p);
  assert.ok(!isProtected('app/src/server.js'));
});

test('vieux réglages : les nouveaux champs prennent leur défaut, les anciens restent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cfg-'));
  await writeFile(join(dir, 'config.json'), '{"twitchChannel":"moi","obs":{"password":"x"}}');
  const c = loadConfig(join(dir, 'config.json'));
  assert.equal(c.twitchChannel, 'moi');
  assert.equal(c.obs.password, 'x');
  assert.equal(c.tunnel.mode, 'aucun');
  assert.equal(c.update.branch, 'main');
  await writeFile(join(dir, 'settings.json'), '{"queue":"faceit","modules":{"chat":false}}');
  const s = new Settings(join(dir, 'settings.json')).data;
  assert.equal(s.queue, 'faceit');
  assert.equal(s.modules.chat, false);
  assert.equal(s.modules.liveFade, true);
  assert.equal(s.scenes.brbTitle, 'Je reviens');
  await rm(dir, { recursive: true, force: true });
});
