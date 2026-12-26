// Envoi en direct vers les sources de l'overlay, par WebSocket.
// Un navigateur n'ouvre que 6 connexions SSE à la fois vers une même adresse, et toutes les sources
// de Streamlabs ou OBS partagent cette limite : au-delà, tout reste bloqué. WebSocket n'a pas ce problème.
// Le contenu est le même texte que /events. Le serveur parle, la page écoute.
import { createHash } from 'node:crypto';

const MAX_WAITING = 8_000_000; // page figée : on coupe, elle se reconnecte

export function frame(text, op = 1) {
  const data = Buffer.from(text);
  const n = data.length;
  const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  if (n >= 126) {
    head[0] = 0x80 | op;
    head[1] = n < 65536 ? 126 : 127;
    if (n < 65536) head.writeUInt16BE(n, 2); else head.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([head, data]);
}

// Renvoie { write(texte) }, ou null si la demande n'est pas valable
export function acceptSocket(req, socket, onClose) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return null; }
  const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(0);
  let open = true;
  const end = () => { if (open) { open = false; onClose(); } socket.destroy(); };
  socket.on('close', end);
  socket.on('error', end);
  socket.on('data', (b) => { if ((b[0] & 15) === 8) { try { socket.write(frame('', 8)); } catch {} end(); } });
  return {
    write(text) {
      if (!open) return;
      if (socket.writableLength > MAX_WAITING) return end();
      socket.write(frame(text));
    },
  };
}
