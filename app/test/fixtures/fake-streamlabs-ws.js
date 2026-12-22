// Faux serveur « Contrôle à distance » de Streamlabs (WebSocket JSON-RPC minimal, sans dépendance).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export async function fakeStreamlabsWs({ token = 'bon', port = 0, host = '127.0.0.1', limit = Infinity } = {}) {
  const calls = [];
  const socks = new Set();
  const st = { scenes: [{ id: '1', name: 'Jeu' }, { id: '2', name: 'Discussion' }], active: '1', col: 'c1', left: limit };
  let n = 10;
  const answer = (method, resource, args = []) => {
    if (method === 'getScenes' && st.left-- <= 0) throw new Error('INVALID_REQUEST Reached the limit of calls for "ScenesService.getScenes" if you need to fetch only the list of scene names then use the getSceneNames() method');
    if (method === 'getSceneNames') return st.scenes.map((s) => s.name);
    if (method === 'createScene') { const s = { id: String(++n), name: args[0] }; st.scenes.push(s); return s; }
    if (method === 'removeScene') { st.scenes = st.scenes.filter((s) => s.id !== args[0]); return true; }
    if (method === 'create') { st.col = 'c2'; st.scenes = [{ id: '9', name: 'Scène' }]; st.active = '9'; return { id: 'c2', name: args[0].name }; }
    if (method === 'activeCollection') return { id: st.col, name: st.col };
    if (method === 'createAndAddSource' || method === 'addSource') return { id: `i${++n}`, sourceId: method === 'addSource' ? args[0] : `s${++n}` };
    if (method === 'makeSceneActive') { if (!st.scenes.some((s) => s.id === args[0])) return false; st.active = args[0]; return true; }
    if (method === 'getScenes') return st.scenes.map((s) => ({ ...s, resourceId: `Scene["${s.id}"]` }));
    if (method === 'activeSceneId') return st.active;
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
        let res;
        try { res = bad ? { error: { message: 'Invalid token' } } : { result: answer(r.method, r.params.resource, r.params.args) }; } catch (e) { res = { error: { message: e.message } }; }
        const out = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: r.id, ...res }));
        k.write(Buffer.concat([out.length < 126 ? Buffer.from([129, out.length]) : Buffer.from([129, 126, out.length >> 8, out.length & 255]), out]));
      }
    });
  });
  await new Promise((r, ko) => { s.once('error', ko); s.listen(port, host, r); });
  return { port: s.address().port, calls, st, close: () => { for (const k of socks) k.destroy(); s.close(); } };
}
