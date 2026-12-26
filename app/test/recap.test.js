import test from 'node:test';
import assert from 'node:assert/strict';
import { Gsi } from '../src/gsi.js';
import { Recap } from '../src/recap.js';
import { normalizePremier } from '../src/leetify.js';
import { nightbotReply } from '../shared/nightbot.js';

const ME = '76561190000000001';
function game() {
  const gsi = new Gsi(); const rc = new Recap();
  gsi.on('gameover', () => rc.onGame(gsi)); gsi.on('change', () => rc.onGame(gsi));
  const s = { ct: 0, t: 0, k: 0, d: 0, a: 0, team: 'CT' };
  const send = (roundPhase, { rk = 0, hs = 0, win, phase = 'live', hp = 100, spec, weapon = 'weapon_ak47' } = {}) => gsi.handle({
    provider: { steamid: ME }, map: { name: 'de_mirage', mode: 'competitive', phase, round: s.ct + s.t, team_ct: { score: s.ct }, team_t: { score: s.t } },
    round: { phase: roundPhase, ...(win && { win_team: win }) },
    player: spec ? { steamid: 'autre', name: 'x', team: 'CT', activity: 'playing', match_stats: { kills: 99, deaths: 99 } }
      : { steamid: ME, team: s.team, activity: 'playing', state: { health: hp, round_kills: rk, round_killhs: hs }, match_stats: { kills: s.k, deaths: s.d, assists: s.a, mvps: 1, score: 9 }, weapons: { a: { name: weapon, state: 'active' } } },
  });
  const round = ({ kills = 0, hs = 0, die = false, win = 'CT', last = false }) => {
    send('freezetime'); send('live');
    for (let i = 1; i <= kills; i++) { s.k++; send('live', { rk: i, hs: Math.min(i, hs) }); }
    if (die) { s.d++; send('live', { rk: kills, hs, hp: 0 }); send('live', { spec: true }); }
    s[win.toLowerCase()]++;
    send('over', { win, spec: die, rk: kills, hs, phase: last ? 'gameover' : 'live' });
  };
  return { gsi, rc, s, send, round };
}

test('récap : totaux, rounds, côtés, multi-kills, arme, survie', () => {
  const { rc, round, s } = game();
  round({ kills: 3, hs: 2 }); round({ kills: 0, die: true, win: 'T' }); round({ kills: 1, hs: 1, die: true });
  s.team = 'T'; [s.ct, s.t] = [s.t, s.ct]; // mi-temps
  round({ kills: 5, hs: 1, win: 'T', last: true });
  const r = rc.last;
  assert.deepEqual([r.map, r.score, r.outcome, r.full], ['de_mirage', [3, 1], 'win', true]);
  assert.deepEqual([r.me.kills, r.me.deaths, r.kd, r.hsPct, r.survived, r.withKill], [9, 2, 4.5, 44, 50, 75]);
  assert.deepEqual(r.rounds.map((x) => [x.kills, x.won, x.died]), [[3, true, false], [0, false, true], [1, true, true], [5, true, false]]);
  assert.deepEqual(r.multi, [{ n: 5, times: 1 }, { n: 3, times: 1 }]);
  assert.deepEqual(r.sides, { CT: { rounds: 3, won: 2, kills: 4, deaths: 2 }, T: { rounds: 1, won: 1, kills: 5, deaths: 0 } });
  assert.deepEqual(r.weapons, [{ name: 'AK-47', kills: 9 }]);
  assert.match(nightbotReply('recap', {}, { recap: r }), /Mirage 3-1 W · 9\/2\/0 · 44 % HS/);
  assert.match(nightbotReply('last', {}, { recap: r, premier: { lastMatch: { map: 'de_nuke', finishedAt: '2020-01-01T00:00:00Z' } } }), /Mirage/);
  // game suivante : tout repart de zéro
  Object.assign(s, { ct: 0, t: 0, k: 0, d: 0, team: 'CT' }); round({ kills: 1, last: true });
  assert.deepEqual([rc.last.me.kills, rc.last.rounds.length], [1, 1]);
});

test('récap : appli lancée en pleine game, on ne calcule pas ce qu’on n’a pas vu', () => {
  const { rc, round, s } = game();
  Object.assign(s, { ct: 5, t: 4, k: 12, d: 7 });
  round({ kills: 2, hs: 2, last: true });
  const r = rc.last;
  assert.deepEqual([r.full, r.from, r.me.kills, r.hsPct, r.survived, r.perRound], [false, 10, 14, null, null, null]);
});

test('stats du main avec celles du smurf : dans l’ordre des dates, rang et notes du main', () => {
  const m = (id, d, note, map) => ({ id, data_source: 'matchmaking', finished_at: `2026-12-${d}T20:00:00Z`, outcome: 'win', leetify_rating: note, map_name: map });
  const full = (x, who) => ({ ...x, team_scores: [], stats: [{ steam64_id: who, total_kills: 10, total_deaths: 5, total_assists: 1, rounds_won: 13, rounds_lost: 5, leetify_rating: 0.01 }] });
  const a = [m('a2', 20, 0.02, 'de_nuke'), m('a1', 10, 0.04, 'de_mirage')]; const b = [m('b1', 15, 6, 'de_dust2')];
  const main = { recent_matches: a, ranks: { premier: 18000 }, rating: { aim: 70 } }; const smurf = { recent_matches: b, ranks: { premier: 9000 }, rating: { aim: 99 } };
  const other = { profile: smurf, matches: b.map((x) => full(x, 'S')), steam64: 'S' };
  const p = normalizePremier(main, a.map((x) => full(x, 'M')), 'M', [other]);
  assert.deepEqual(p.recentMaps.map((x) => [x.map, x.leetify]), [['de_nuke', 2], ['de_dust2', 6], ['de_mirage', 4]]);
  assert.deepEqual([p.rating, p.ratings.aim, p.leetifyAvg, p.matchesForMaps.length], [18000, 70, 4, 3]);
  assert.equal(p.matchesForMaps[1].me.kills, 10); // la ligne du smurf, pas vide
  assert.equal(normalizePremier(main, [], 'M').recentMaps.length, 2);
});
