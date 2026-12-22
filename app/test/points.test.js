import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ChatGames } from '../src/chatgames.js';
import { defaultSettings } from '../src/settings.js';
import { nightbotReply } from '../shared/nightbot.js';

function setup(rules) {
  const data = defaultSettings();
  if (rules) Object.assign(data.chatGames.pointsRules, rules);
  let saves = 0;
  const settings = { data, save: () => saves++ };
  const gsi = new EventEmitter();
  gsi.game = { roundPhase: 'freezetime' };
  gsi.mapResult = () => 'win';
  const g = new ChatGames({ settings, gsi });
  const say = (name, text) => g.onMessage({ id: Math.random().toString(), user: name.toLowerCase(), displayName: name, text });
  return { g, gsi, data, say, saves: () => saves };
}

test('prono de map : barème, pseudo affiché, stats', () => {
  const { g, gsi, data, say } = setup();
  gsi.emit('warmup');
  say('Mila', '!w'); say('Kyo', '!l'); say('Lou', '!w');
  gsi.emit('gameover');
  assert.deepEqual(data.chatGames.points, { mila: 3, lou: 3 });
  assert.equal(data.chatGames.players.kyo.played, 1);
  const r = g.snapshot().mapProno.result;
  assert.equal(r.winners, 2); assert.equal(r.total, 3); assert.equal(r.pts, 3);
  assert.equal(g.leaderboard()[0].user, 'Lou'); // égalité : même justes → ordre alphabétique
  assert.equal(g.snapshot().top.length, 2);
});

test('prono de round + bonus de série, raté = série remise à zéro', () => {
  const { g, gsi, data, say } = setup({ round: 1, streakEvery: 2, streakBonus: 5 });
  const round = (kills, votes) => { gsi.emit('freezetime', { roundsPlayed: 3 }); for (const [n, v] of votes) say(n, v); gsi.emit('roundOver', { kills }); };
  round(2, [['Mila', '!2'], ['Kyo', '!2']]);
  round(5, [['Mila', '!3'], ['Kyo', '!0']]); // 5 kills compte comme 3+
  assert.equal(data.chatGames.points.mila, 1 + 1 + 5);
  assert.equal(data.chatGames.points.kyo, 1);
  assert.equal(data.chatGames.players.kyo.streak, 0);
  assert.equal(g.snapshot().roundProno.result.streaks, 1);
  round(1, [['Mila', '!1']]);
  assert.equal(data.chatGames.players.mila.best, 3);
});

test('points pour avoir joué, ajustements manuels, reset', () => {
  const { g, gsi, data, say } = setup({ participation: 1 });
  gsi.emit('freezetime', { roundsPlayed: 2 });
  say('Dune', '!0');
  gsi.emit('roundOver', { kills: 1 });
  assert.equal(data.chatGames.points.dune, 1);
  g.adjustPoints('@Dune', 10);
  g.adjustPoints('dune', -50);
  assert.equal(data.chatGames.points.dune, 0); // jamais négatif
  g.adjustPoints('Nouveau', 4);
  assert.equal(g.leaderboard()[0].login, 'nouveau');
  g.removePlayer('nouveau');
  assert.equal(data.chatGames.points.nouveau, undefined);
  g.resetPoints();
  assert.deepEqual(data.chatGames.points, {});
  assert.deepEqual(data.chatGames.players, {});
});

test('anciens points (+1 par prono) restent lisibles', () => {
  const { g, data } = setup();
  data.chatGames.points = { vieux: 7 };
  delete data.chatGames.players;
  assert.deepEqual(g.leaderboard()[0], { rank: 1, login: 'vieux', user: 'vieux', pts: 7, right: 0, played: 0, streak: 0, best: 0 });
});

test('Nightbot !points et !top : texte court, jamais de JSON', () => {
  const pronos = [
    { rank: 1, login: 'mila', user: 'Mila', pts: 14, right: 6, played: 8, streak: 2, best: 3 },
    { rank: 2, login: 'kyo', user: 'Kyo', pts: 1, right: 1, played: 3, streak: 0, best: 1 },
  ];
  const s = { pronos };
  assert.equal(nightbotReply('points', { user: 'Mila' }, s), 'Mila : 14 pts · 1er sur 2 · 6/8 pronos justes · série de 2');
  assert.equal(nightbotReply('points', { user: 'Mila', q: '@kyo' }, s), 'Kyo : 1 pt · 2e sur 2 · 1/3 pronos justes');
  assert.match(nightbotReply('points', { user: 'Zed' }, s), /^Zed : 0 point/);
  assert.match(nightbotReply('points', { user: 'Mila', q: 'zed' }, s), /pas encore/);
  assert.equal(nightbotReply('top', {}, s), 'Top pronos : 1. Mila 14 · 2. Kyo 1');
  assert.match(nightbotReply('top', {}, { pronos: [] }), /Personne/);
  const many = { pronos: Array.from({ length: 300 }, (_, i) => ({ rank: i + 1, login: 'x' + i, user: 'x'.repeat(25) + i, pts: 1 })) };
  assert.ok(nightbotReply('top', {}, many).length < 400);
});
