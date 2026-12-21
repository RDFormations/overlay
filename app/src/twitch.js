// Chat Twitch en lecture seule (connexion anonyme justinfan). Rien n'est envoyé dans le chat.
import { EventEmitter } from 'node:events';

export function parseTags(raw) {
  const tags = {};
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    const k = i < 0 ? part : part.slice(0, i);
    const v = i < 0 ? '' : part.slice(i + 1).replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\');
    tags[k] = v;
  }
  return tags;
}

export function roleFromBadges(badges) {
  const b = badges || '';
  if (/(^|,)broadcaster\//.test(b)) return 'streamer';
  if (/(^|,)moderator\//.test(b)) return 'mod';
  if (/(^|,)vip\//.test(b)) return 'vip';
  if (/(^|,)(subscriber|founder)\//.test(b)) return 'sub';
  return 'viewer';
}

export function parseEmotes(tag, text) {
  if (!tag) return [];
  const chars = Array.from(text);
  const out = [];
  for (const group of tag.split('/')) {
    const [id, ranges] = group.split(':');
    if (!id || !ranges) continue;
    for (const r of ranges.split(',')) {
      const [a, b] = r.split('-').map(Number);
      out.push({ id, code: chars.slice(a, b + 1).join('') });
    }
  }
  return out;
}

export function parsePrivmsg(line) {
  // @tags :user!user@user.tmi.twitch.tv PRIVMSG #chan :message
  const m = /^@(\S+) :([^!]+)!\S+ PRIVMSG #\S+ :(.*)$/.exec(line);
  if (!m) return null;
  const tags = parseTags(m[1]);
  let text = m[3];
  const action = /^\u0001ACTION (.*)\u0001$/.exec(text);
  if (action) text = action[1];
  return {
    id: tags.id || String(Date.now() + Math.random()),
    user: m[2],
    displayName: tags['display-name'] || m[2],
    color: tags.color || null,
    role: roleFromBadges(tags.badges),
    badges: (tags.badges || '').split(',').filter(Boolean),
    text,
    emotes: parseEmotes(tags.emotes, text),
    isFirstMessage: tags['first-msg'] === '1',
  };
}

export class TwitchChat extends EventEmitter {
  constructor(channel) {
    super();
    this.channel = (channel || '').toLowerCase().replace(/^#/, '');
    this.connected = false;
    this.backoff = 1000;
    if (this.channel) this.connect();
  }
  connect() {
    let ws;
    try {
      ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    } catch (e) {
      console.error(`[twitch] ${e.message}`);
      return this.retry();
    }
    this.ws = ws;
    ws.addEventListener('open', () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 80000)}`);
      ws.send(`JOIN #${this.channel}`);
    });
    ws.addEventListener('message', (ev) => {
      for (const line of String(ev.data).split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        if (/ 366 /.test(line)) { this.connected = true; this.backoff = 1000; this.emit('status', true); continue; }
        if (line.includes(' CLEARCHAT ') || line.includes(' CLEARMSG ')) { this.emit('clear', line); continue; }
        const msg = parsePrivmsg(line);
        if (msg) this.emit('message', msg);
      }
    });
    ws.addEventListener('close', () => {
      this.connected = false;
      this.emit('status', false);
      this.retry();
    });
    ws.addEventListener('error', () => {});
  }
  retry() {
    setTimeout(() => this.connect(), this.backoff).unref();
    this.backoff = Math.min(this.backoff * 2, 60_000);
  }
}
