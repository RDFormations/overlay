import test from 'node:test';
import assert from 'node:assert/strict';
import { TwitchChat } from '../src/twitch.js';
import { Obs } from '../src/regie/obs.js';

class FakeWS extends EventTarget {
  static all = [];
  constructor() { super(); FakeWS.all.push(this); }
  send() {}
  close() { this.closed = true; this.dispatchEvent(new Event('close')); }
  say(data) { this.dispatchEvent(new MessageEvent('message', { data })); }
}
for (const [name, make] of [['chat', () => new TwitchChat('moi')], ['OBS', () => { const o = new Obs({ url: 'ws://x' }); o.start(); return o; }]]) {
  test(`relancer ${name} : une seule nouvelle connexion, l’ancienne est ignorée`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const real = globalThis.WebSocket;
    globalThis.WebSocket = FakeWS; FakeWS.all = [];
    try {
      const c = make();
      c.restart();
      assert.equal(FakeWS.all.length, 2);
      assert.ok(FakeWS.all[0].closed);
      if (name === 'chat') { FakeWS.all[0].say(':x 366 y'); assert.equal(c.connected, false); FakeWS.all[1].say(':x 366 y'); assert.equal(c.connected, true); }
      t.mock.timers.tick(10_000);
      assert.equal(FakeWS.all.length, 2); // l'ancienne ne se reconnecte pas en double
      FakeWS.all[1].close(); t.mock.timers.tick(6000);
      assert.equal(FakeWS.all.length, 3); // la nouvelle, si
    } finally { globalThis.WebSocket = real; }
  });
}
