import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { acceptSocket } from '../src/push.js';

test('liaison directe : petits et gros textes, fermeture', async () => {
  const srv = createServer(); let c, closed;
  const gone = new Promise((r) => { closed = r; });
  srv.on('upgrade', (req, s) => { c = acceptSocket(req, s, closed); for (const n of [5, 300, 70_000]) c.write('é'.repeat(n)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const ws = new WebSocket(`ws://127.0.0.1:${srv.address().port}/live`); const got = [];
  await new Promise((r) => { ws.onmessage = (m) => { got.push(m.data.length); if (got.length === 3) r(); }; });
  assert.deepEqual(got, [5, 300, 70_000]);
  ws.close(); await gone; c.write('après'); srv.closeAllConnections(); srv.close();
});
