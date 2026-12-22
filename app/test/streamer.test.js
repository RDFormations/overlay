import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { redact } from '../public/streamer.js';

test('mode streamer : les messages perdent IP, adresses, chemins et Steam64, pas le reste', () => {
  for (const [t, secrets] of [
    ['Rien ne répond sur 192.168.1.20:59650. Vérifie', ['192.168', '59650']],
    ['Streamlabs répond sur [2001:db8::20]:59650, mais', ['2001', 'db8']],
    ['adresses 2001:db8:1:2:3:4:5:6 et fe80::1%12 et ::1', ['2001', 'fe80', '%12', '::1']],
    ['Copie : C:\\Users\\Jean Dupont\\overlay\\app\\data', ['Jean', 'Dupont', 'data']],
    ['Trouvé : /home/jean/x', ['jean']],
    ['Tunnel en ligne : https://abc-def.trycloudflare.com · joignable', ['abc-def', 'trycloudflare']],
    ['hôte nightbot.exemple.fr refusé', ['exemple.fr']],
    ['CS2 tourne sur un autre compte (76561198000000001)', ['7656']],
    ['injoignable sur ws://pc-salon:59650/api/websocket', ['pc-salon', 'api']],
  ]) for (const s of secrets) assert.ok(!redact(t).includes(s), `${s} dans ${redact(t)}`);
  for (const t of ['Sauvegarde faite : streamlabs-20261222-144157-manuel', 'OK  « Jeu » créée (Capture CS2, overlay)', 'à 14:30:12', 'essaie 127.0.0.1.', 'Délai : 1 min 30 s', 'Comptes enregistrés']) assert.equal(redact(t), t);
  assert.match(redact('Tunnel : https://a.fr · joignable'), /joignable$/);
});

test('pages : chaque script se lit sans erreur de syntaxe', () => {
  const dir = new URL('../public/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(new URL(f, dir)), encoding: 'utf8' });
    assert.equal(r.status, 0, `${f} : ${r.stderr}`);
  }
});
