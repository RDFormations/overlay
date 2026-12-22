// Adresse de l'API « Contrôle à distance » de Streamlabs Desktop : hôte + port.
export const SL_HOST = '127.0.0.1';
export const SL_PORT = 59650;
const PATH = '/api/websocket';
export const SL_URL = `ws://${SL_HOST}:${SL_PORT}${PATH}`;

export function splitStreamlabsUrl(url) {
  try {
    const u = new URL(url || SL_URL);
    return { host: u.hostname, port: Number(u.port) || (u.protocol === 'wss:' ? 443 : 80) };
  } catch {
    return { host: SL_HOST, port: SL_PORT };
  }
}

// Accepte « 192.168.1.20 », « 192.168.1.20:59650 » ou une adresse complète collée. Le port écrit dans l'adresse gagne.
export function buildStreamlabsUrl(host, port) {
  const raw = String(host ?? '').trim().slice(0, 300) || SL_HOST;
  const hasScheme = /^[a-z]+:\/\//i.test(raw);
  let u;
  try { u = new URL((hasScheme ? raw : `ws://${raw}`).replace(/^http/i, 'ws')); } catch { throw new Error(`Adresse de Streamlabs invalide : ${raw}. Exemple : 127.0.0.1`); }
  if (!/^wss?:$/.test(u.protocol) || !u.hostname || u.username || u.password) throw new Error(`Adresse de Streamlabs invalide : ${raw}. Exemple : 127.0.0.1`);
  if (!u.port) {
    const p = String(port ?? '').trim() === '' ? SL_PORT : Number(port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) throw new Error('Port de Streamlabs invalide : un nombre entre 1 et 65535 (59650 par défaut).');
    u.port = String(p);
  }
  return `${u.protocol}//${u.host}${u.pathname === '/' ? PATH : u.pathname}`;
}
export const isLocal = (host) => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
