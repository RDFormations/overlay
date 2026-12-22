// Faux serveur « Contrôle à distance » de Streamlabs (WebSocket JSON-RPC minimal, sans dépendance).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export async function fakeStreamlabsWs({ token = 'bon', port = 0, host = '127.0.0.1' } = {}) {
  const calls = [];
  const socks = new Set();
  const answer = (method, resource) => {
    if (method === 'getScenes') return [{ id: '1', name: 'Jeu', resourceId: 'Scene["1"]' }, { id: '2', name: 'Discussion', resourceId: 'Scene["2"]' }];
    if (method === 'activeSceneId') return '1';
    if (method === 'getSources' || method === 'getItems' || method === 'collections') return [];
    return true;
  };
  const s = createServer();
  s.on('upgrade', (req, k) => {
    socks.add(k);
    k.on('close', () => socks.delete(k)).on('error', () => {});
    k.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    let buf = Buffer.alloc(0);
    k.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length > 6) {
        let n = buf[1] & 127;
        let o = 2;
        if (n === 126) { n = buf.readUInt16BE(2); o = 4; }
        if (buf.length < o + 4 + n) return;
        const mask = buf.subarray(o, o + 4);
        const data = Buffer.from(buf.subarray(o + 4, o + 4 + n)).map((x, i) => x ^ mask[i % 4]);
        const op = buf[0] & 15;
        buf = buf.subarray(o + 4 + n);
        if (op !== 1) { k.end(); return; }
        const r = JSON.parse(Buffer.from(data));
        calls.push(r.method);
        const bad = r.method === 'auth' && r.params.args[0] !== token;
        const out = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: r.id, ...(bad ? { error: { message: 'Invalid token' } } : { result: answer(r.method, r.params.resource) }) }));
        k.write(Buffer.concat([out.length < 126 ? Buffer.from([129, out.length]) : Buffer.from([129, 126, out.length >> 8, out.length & 255]), out]));
      }
    });
  });
  await new Promise((r, ko) => { s.once('error', ko); s.listen(port, host, r); });
  return { port: s.address().port, calls, close: () => { for (const k of socks) k.destroy(); s.close(); } };
}
