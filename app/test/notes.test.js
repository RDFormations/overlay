import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startNotes, unread, versionBefore } from '../src/notes.js';
import { NOTES, notesSince } from '../shared/patchnotes.js';

const v = (c, date) => ({ sha: c.repeat(40), date, message: 'x' });
const fresh = () => ({ from: null, version: null, read: true });

test('nouveautés : tout depuis la version installée, même après plusieurs mises à jour', () => {
  const A = v('a', '2026-12-22T18:57:33+00:00'), B = v('b', '2026-12-24T21:07:50+00:00'), C = v('c', '2026-12-27T00:00:00Z');
  const n = fresh();
  startNotes(n, B, A); assert.equal(n.from.sha, A.sha); assert.equal(unread(n), notesSince(A.date).length);
  assert.ok(!notesSince(A.date).some((x) => x.at === '2026-12-22T18:57:33Z')); // celle qu'il avait déjà
  startNotes(n, C, B); assert.equal(n.from.sha, A.sha); // pas encore lues : on repart de la plus vieille
  n.read = true; assert.equal(unread(n), 0); assert.equal(startNotes(n, C, B), false);
  const D = v('d', '2027-01-05T00:00:00Z'); startNotes(n, D, C); assert.equal(n.from.sha, C.sha); assert.equal(n.read, true); // rien d'écrit depuis
});
test('nouveautés : première installation ou copie git = rien à annoncer', () => {
  const n = fresh(); startNotes(n, v('a', '2026-12-26T07:00:00Z'), null); assert.equal(unread(n), 0);
  const g = fresh(); assert.equal(startNotes(g, null, null), false); assert.equal(unread(g), 0);
});
test('nouveautés : version d’avant lue dans la copie de la dernière mise à jour', () => {
  const d = mkdtempSync(join(tmpdir(), 'notes-'));
  assert.equal(versionBefore(join(d, 'rien')), null);
  const put = (name, sha) => { mkdirSync(join(d, name, 'remplaces', 'app'), { recursive: true }); writeFileSync(join(d, name, 'remplaces', 'app', 'version.txt'), `${sha}\n2026-12-22T18:57:33+00:00\nTitre\n`); };
  put('maj-20261222-100000', 'a'.repeat(40)); put('maj-20261226-100000', 'b'.repeat(40)); mkdirSync(join(d, 'autre'));
  assert.equal(versionBefore(d).sha, 'b'.repeat(40)); rmSync(d, { recursive: true });
});
test('nouveautés : dates dans l’ordre, liens vers une page qui existe', () => {
  for (let i = 1; i < NOTES.length; i++) assert.ok(Date.parse(NOTES[i - 1].at) > Date.parse(NOTES[i].at));
  for (const [t, txt, to] of NOTES.flatMap((n) => [...(n.todo || []), ...n.items])) {
    assert.ok(t && txt); if (!to) continue;
    const [page, id] = to.slice(1).split('#');
    const html = readFileSync(new URL(`../public/${page}`, import.meta.url), 'utf8');
    if (id) assert.ok(html.includes(`id="${id}"`), to);
  }
});
