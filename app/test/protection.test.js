// Rien ne doit écraser une config existante : fichier illisible, sauvegarde, remise à zéro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Settings } from '../src/settings.js';
import { saveConfig } from '../src/setup.js';
import { ChatGames } from '../src/chatgames.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'ovl-prot-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const backups = (dir) => (existsSync(join(dir, 'backups', 'reglages')) ? readdirSync(join(dir, 'backups', 'reglages')) : []);

test('settings.json illisible : mis de côté avant toute sauvegarde', async () => {
  const dir = tmp();
  const f = join(dir, 'settings.json');
  writeFileSync(f, '{"chatGames": {"points": {"mila": 40}'); // coupé en plein milieu
  const st = new Settings(f);
  assert.match(st.warning, /illisibles/);
  const copies = backups(dir).filter((x) => x.startsWith('settings-illisible-'));
  assert.equal(copies.length, 1);
  assert.equal(readFileSync(join(dir, 'backups', 'reglages', copies[0]), 'utf8'), '{"chatGames": {"points": {"mila": 40}');
  st.save(); await wait(400);
  assert.ok(JSON.parse(readFileSync(f, 'utf8')).chatGames); // le fichier est réparé, l'ancien est gardé à côté
});

test('settings.json lisible (avec BOM du Bloc-notes) : gardé tel quel + copie au lancement', () => {
  const dir = tmp();
  const f = join(dir, 'settings.json');
  writeFileSync(f, '\uFEFF' + JSON.stringify({ chatGames: { points: { mila: 40 } }, scenes: { brbTitle: 'Pause café' } }));
  const st = new Settings(f);
  assert.equal(st.warning, '');
  assert.equal(st.data.chatGames.points.mila, 40);
  assert.equal(st.data.scenes.brbTitle, 'Pause café');
  assert.equal(st.data.chatGames.pointsRules.map, 3); // nouveau réglage ajouté, rien d'enlevé
  assert.equal(backups(dir).filter((x) => /^settings-\d{8}-\d{6}/.test(x)).length, 1);
});

test('config.json illisible : la page Configuration refuse d’enregistrer', async () => {
  const dir = tmp();
  const f = join(dir, 'config.json');
  writeFileSync(f, '{"twitchChannel": "moi", "faceitApiKey": "secret"'); // abîmé
  process.env.OVERLAY_CONFIG_FILE = f;
  try {
    await assert.rejects(saveConfig({ streamerName: 'X' }), /illisible.*Rien n'a été enregistré/s);
    assert.equal(readFileSync(f, 'utf8'), '{"twitchChannel": "moi", "faceitApiKey": "secret"');
    assert.equal(backups(join(dir, 'data')).filter((x) => x.startsWith('config-illisible-')).length, 1);
  } finally { delete process.env.OVERLAY_CONFIG_FILE; }
});

test('config.json : copie avant chaque changement, clés inconnues et secrets gardés', async () => {
  const dir = tmp();
  const f = join(dir, 'config.json');
  writeFileSync(f, JSON.stringify({ twitchChannel: 'moi', faceitApiKey: 'secret', maCle: 'perso' }));
  process.env.OVERLAY_CONFIG_FILE = f;
  try {
    await saveConfig({ streamerName: 'RAYAN', faceitApiKey: '' });
    const c = JSON.parse(readFileSync(f, 'utf8'));
    assert.equal(c.faceitApiKey, 'secret');
    assert.equal(c.maCle, 'perso');
    assert.equal(c.streamerName, 'RAYAN');
    const copies = backups(join(dir, 'data')).filter((x) => /^config-\d{8}/.test(x));
    assert.equal(copies.length, 1);
    assert.equal(JSON.parse(readFileSync(join(dir, 'data', 'backups', 'reglages', copies[0]), 'utf8')).streamerName, undefined);
    await saveConfig({ streamerName: 'RAYAN' }); // rien ne change : pas de nouvelle copie
    assert.equal(backups(join(dir, 'data')).filter((x) => /^config-\d{8}/.test(x)).length, 1);
  } finally { delete process.env.OVERLAY_CONFIG_FILE; }
});

test('remise à zéro des points : classement copié avant', () => {
  const dir = tmp();
  const st = new Settings(join(dir, 'settings.json'));
  st.data.chatGames.points = { mila: 14 };
  const gsi = new EventEmitter();
  const g = new ChatGames({ settings: st, gsi });
  g.resetPoints();
  const copies = backups(dir).filter((x) => x.startsWith('points-'));
  assert.equal(copies.length, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'backups', 'reglages', copies[0]), 'utf8')).points, { mila: 14 });
  assert.deepEqual(st.data.chatGames.points, {});
});
