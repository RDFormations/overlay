import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ChatGames } from '../src/chatgames.js';
import { defaultSettings } from '../src/settings.js';
import { cleanGoal, goalList } from '../shared/goals.js';
import { ofMonth, seasonId } from '../shared/season.js';
import { nightbotReply } from '../shared/nightbot.js';

function setup() {
  const data = defaultSettings(); const copies = [];
  const settings = { data, save() {}, snapshot: (p, d) => copies.push([p, structuredClone(d)]) };
  const gsi = Object.assign(new EventEmitter(), { game: null, mapResult: () => 'win' });
  const g = new ChatGames({ settings, gsi });
  const at = (y, m, d) => { g.now = () => new Date(y, m - 1, d, 12).getTime(); g.tick(); };
  Object.assign(data.chatGames, { points: { mila: 14, kyo: 11, lou: 6, pab: 1 }, players: { mila: { name: 'Mila', right: 6, played: 8 } } });
  return { g, gsi, copies, cg: data.chatGames, settings, at };
}

test('saison : les points d’avant la mise à jour comptent, puis zéro au nouveau mois, avec copie et podium', () => {
  const s = setup(); const seen = []; s.g.on('season', (e) => seen.push(e));
  s.at(2026, 12, 26); assert.equal(s.cg.season.id, '2026-12'); assert.equal(s.cg.points.mila, 14);
  s.at(2027, 1, 1);
  assert.deepEqual([s.cg.points, s.cg.players, s.cg.season.id], [{}, {}, '2027-01']);
  assert.equal(s.copies[0][0], 'saison-2026-12'); assert.equal(s.copies[0][1].points.mila, 14);
  assert.deepEqual(s.g.podium(), { id: '2026-12', top: [{ user: 'Mila', pts: 14 }, { user: 'kyo', pts: 11 }, { user: 'lou', pts: 6 }] });
  assert.equal(seen[0].best.user, 'Mila');
  s.g.adjustPoints('Zoe', 3); assert.deepEqual(s.g.podium(), { id: '2027-01', top: [{ user: 'zoe', pts: 3 }] });
  s.at(2027, 1, 20); assert.equal(s.copies.length, 1);
});
test('saison : jamais pendant un live ou une game, ni sans copie ; coupée = rien ne bouge', () => {
  const s = setup(); s.at(2026, 12, 26);
  s.g.inLive = () => true; s.at(2027, 1, 1); assert.equal(s.cg.points.mila, 14);
  s.g.inLive = () => false; s.gsi.game = { map: 'de_nuke' }; s.at(2027, 1, 1); assert.equal(s.cg.points.mila, 14);
  s.gsi.game = null; const ok = s.settings.snapshot; s.settings.snapshot = () => { throw new Error('disque plein'); };
  const log = console.error; console.error = () => {}; s.at(2027, 1, 1); console.error = log; assert.equal(s.cg.points.mila, 14);
  s.settings.snapshot = ok; s.g.setSeason(false); s.at(2027, 2, 1); assert.equal(s.cg.points.mila, 14);
  s.g.setSeason(true); s.at(2027, 2, 2); assert.deepEqual([s.cg.points.mila, s.cg.season.id], [14, '2027-02']);
});
test('saison : noms', () => {
  assert.deepEqual([ofMonth('2026-12'), ofMonth('2026-08'), ofMonth('2026-13'), ofMonth('')], ['de décembre', 'd’août', '', '']);
  assert.match(seasonId(), /^\d{4}-\d\d$/);
  assert.equal(nightbotReply('top', {}, { pronos: [{ rank: 1, user: 'Mila', pts: 14 }], games: { season: { on: true, id: '2026-12' } } }), 'Top pronos de décembre : 1. Mila 14');
});
test('objectifs : barre, départ, valeur inconnue cachée, saisie nettoyée', () => {
  const g = defaultSettings().goals;
  g.follows = cleanGoal(g.follows, { on: true, target: '400', from: 300, title: '  Vers   400 ' });
  g.premier = cleanGoal(g.premier, { on: true, target: 20000, from: 25000 });
  g.subs = cleanGoal(g.subs, { on: true, target: -4, from: 'x' });
  const [subs, follows, premier] = goalList(g, { subs: 3, follows: 350, premier: null });
  assert.deepEqual([follows.title, follows.pct, follows.shown, follows.done], ['Vers 400', 50, true, false]);
  assert.deepEqual([premier.shown, premier.pct, subs.shown, subs.target], [false, 0, false, 0]);
  assert.deepEqual(goalList(g, { follows: 401 })[1].pct, 100); assert.equal(goalList(g, { follows: 401 })[1].done, true);
  assert.equal(goalList(g, { follows: 399 })[1].pct, 99); assert.equal(goalList(g, { follows: 250 })[1].pct, 0);
  assert.equal(goalList(g, { premier: 10000 })[2].pct, 50); // départ plus haut que l'objectif : on part de 0
});
