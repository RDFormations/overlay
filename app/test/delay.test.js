import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { StreamDelay } from '../src/delay.js';
import { ChatGames } from '../src/chatgames.js';
import { defaultSettings } from '../src/settings.js';

class FakeObs extends EventEmitter {
  constructor() { super(); this.connected = true; this.live = false; this.p = { DelayEnable: 'false', DelaySec: '20' }; this.calls = []; this.stopping = 0; }
  async request(type, d) {
    this.calls.push(type);
    if (type === 'GetProfileParameter') return { parameterValue: this.p[d.parameterName] };
    if (type === 'SetProfileParameter') { assert.equal(d.parameterCategory, 'Output'); assert.equal(typeof d.parameterValue, 'string'); if (!this.stuck) this.p[d.parameterName] = d.parameterValue; return {}; }
    if (type === 'GetStreamStatus') { if (this.stopping && --this.stopping === 0) this.live = false; return { outputActive: this.live }; }
    if (type === 'StopStream') { this.stopping = 3; return {}; }
    if (type === 'StartStream') { if (this.failStart) throw new Error('refus'); this.live = true; return {}; }
  }
}
function make(obs = new FakeObs()) {
  const data = defaultSettings();
  const settings = { data, save() {} };
  let n = 0;
  const d = new StreamDelay({ settings, obs, capture: () => ({ n: n++ }), pollMs: 2 });
  return { d, obs, data };
}

test('hors live : ajouter puis retirer le délai règle OBS', async () => {
  const { d, obs, data } = make();
  await d.set(60);
  assert.deepEqual(obs.p, { DelayEnable: 'true', DelaySec: '60' });
  assert.equal(d.needsRestart, false);
  await d.set(0);
  assert.equal(obs.p.DelayEnable, 'false');
  assert.equal(data.delay.seconds, 0);
  assert.equal(data.delay.preset, 60); // la durée choisie est retenue
  await assert.rejects(d.set(901)); await assert.rejects(d.set('abc')); await assert.rejects(d.set(-1));
});

test('en live : rien n’est coupé sans demande, puis relance', async () => {
  const { d, obs } = make();
  obs.live = true;
  await d.set(30);
  assert.equal(d.needsRestart, true);
  assert.ok(!obs.calls.includes('StopStream'));
  d.restart();
  assert.throws(() => d.restart(), /en cours/);
  await d.job;
  assert.equal(obs.live, true);
  assert.equal(d.needsRestart, false);
  assert.ok(obs.calls.indexOf('StopStream') < obs.calls.indexOf('StartStream'));
  await d.set(0); // retiré, mais la vidéo a encore 30 s de retard
  assert.equal(d.effective, 30);
  d.restart(); await d.job;
  assert.equal(d.effective, 0);
});

test('relance ratée ou réglage refusé : dit clairement', async () => {
  const { d, obs, data } = make();
  obs.live = true;
  await d.set(30);
  obs.failStart = true;
  d.restart(); await d.job;
  assert.match(d.status().error, /relance le live à la main/);
  assert.equal(d.restarting, false);
  obs.stuck = true;
  await assert.rejects(d.set(90), /à la main/);
  assert.equal(data.delay.seconds, 30);
});

test('Nightbot : données d’il y a N secondes', async () => {
  const obs = new FakeObs(); obs.connected = false;
  const { d } = make(obs);
  await d.set(10);
  d.history = [];
  const t = 1_000_000;
  for (let i = 0; i <= 20; i++) d.record(t + i * 1000);
  const at20 = d.delayedState(t + 20_000).n;
  assert.equal(at20, JSON.parse(d.history.at(-1).json).n - 10);
  assert.ok(d.history.length <= 12); // l'historique ne grossit pas
});

test('votes : map ouverte plus longtemps, prono de round en pause', () => {
  const data = defaultSettings();
  const gsi = new EventEmitter(); gsi.game = {}; gsi.mapResult = () => 'win';
  const g = new ChatGames({ settings: { data, save() {} }, gsi });
  const say = (n, text) => g.onMessage({ id: n, user: n, displayName: n, text });
  g.delaySec = () => 60;
  gsi.emit('warmup');
  gsi.emit('freezetime', { roundsPlayed: 0 });
  assert.equal(g.roundProno.open, false);
  gsi.emit('roundLive', { roundsPlayed: 0 });
  say('tard', '!w');
  assert.equal(g.mapProno.votes.size, 1);
  g.mapProno.lateUntil = Date.now() - 1;
  say('troptard', '!w');
  assert.equal(g.mapProno.votes.size, 1);
  g.delaySec = () => 0;
  gsi.emit('freezetime', { roundsPlayed: 1 });
  assert.equal(g.roundProno.open, true);
});
