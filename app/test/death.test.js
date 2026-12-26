import test from 'node:test';
import assert from 'node:assert/strict';
import { Gsi } from '../src/gsi.js';

const p = ({ phase = 'live', kills = 0, health = 100, spec = false, mode = 'competitive', map = 'live' }) => ({
  provider: { steamid: '1' }, map: { name: 'de_nuke', mode, phase: map, round: 3, team_ct: { score: 1 }, team_t: { score: 2 } }, round: { phase },
  player: spec ? { steamid: '2', name: 'X', activity: 'playing' } : { steamid: '1', team: 'CT', activity: 'playing', state: { health, round_kills: kills, round_killhs: 0 }, match_stats: { kills, deaths: 0, assists: 0, mvps: 0, score: 0 } },
});
const run = (...list) => { const g = new Gsi(); const out = []; g.on('death', (d) => out.push(d.kills)); for (const x of list) g.handle(p(x)); return out; };

test('mort : une fois par round, avec les kills du round', () => {
  assert.deepEqual(run({ phase: 'freezetime' }, {}, { kills: 2 }, { kills: 2, health: 0 }, { spec: true }, { spec: true }), [2]);
  assert.deepEqual(run({}, { kills: 1 }, { spec: true }), [1]);
  assert.deepEqual(run({}, { health: 0 }, { phase: 'freezetime' }, {}, { kills: 3 }, { kills: 3, health: 0 }), [0, 3]);
});
test('mort : rien en Deathmatch, à l’échauffement, après le round, ni en arrivant en spectateur', () => {
  assert.deepEqual(run({ mode: 'deathmatch' }, { mode: 'deathmatch', health: 0 }), []);
  assert.deepEqual(run({ map: 'warmup' }, { map: 'warmup', health: 0 }), []);
  assert.deepEqual(run({ phase: 'over' }, { phase: 'over', health: 0 }), []);
  assert.deepEqual(run({ spec: true }, { spec: true }), []);
});
