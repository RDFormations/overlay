import test from 'node:test';
import assert from 'node:assert/strict';
import { Spotify } from '../src/spotify.js';
import { nightbotReply } from '../shared/nightbot.js';

const line = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');

test('Spotify : titre, accents, pochette, pause et changement de titre', () => {
  const s = new Spotify();
  s.onLine(line({ open: true, playing: true, title: 'Été', artist: 'Zoé', duration: 200000, position: 1000, at: 5 }), 10);
  s.onLine(line({ open: true, playing: true, title: 'Été', artist: 'Zoé', cover: PNG }), 20);
  let t = s.snapshot();
  assert.deepEqual([t.title, t.artist, t.since, t.playing, t.cover?.length], ['Été', 'Zoé', 10, true, 12]);
  assert.equal(s.cover.type, 'image/png');
  s.onLine(line({ open: true, playing: false, title: 'Été', artist: 'Zoé' }), 30);
  t = s.snapshot();
  assert.deepEqual([t.playing, t.since, !!t.cover], [false, 10, true]);
  s.onLine(line({ open: true, playing: true, title: 'Autre', artist: 'X', cover: Buffer.from('<svg>').toString('base64') }), 40);
  t = s.snapshot();
  assert.deepEqual([t.title, t.since, t.cover], ['Autre', 40, null]); // jamais l'ancienne pochette, ni un autre format
  s.onLine('pas du json');
  assert.equal(s.snapshot().title, 'Autre');
  s.onLine(line({ open: false }));
  assert.equal(s.snapshot(), null);
});

test('!song', () => {
  assert.equal(nightbotReply('song', {}, { spotify: { title: 'Été', artist: 'Zoé', playing: true } }), 'En ce moment : Été · Zoé');
  assert.match(nightbotReply('song', {}, { spotify: { title: 'Été', artist: 'Zoé', playing: false } }), /Pas de musique/);
  assert.match(nightbotReply('song', {}, { spotify: null }), /Pas de musique/);
});
