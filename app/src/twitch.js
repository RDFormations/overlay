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
    bits: Number(tags.bits) || 0,
    rewardId: tags['custom-reward-id'] || '',
    reward: !!tags['custom-reward-id'], // récompense de points de chaîne avec un message
  };
}

const PLAN = { Prime: 'Prime', 1000: 'niveau 1', 2000: 'niveau 2', 3000: 'niveau 3' };
// Subs, cadeaux, raids et séries, envoyés par Twitch dans le chat. Les follows n'y sont pas :
// Twitch ne les donne qu'à une appli connectée au compte du streamer.
export function parseUsernotice(line) {
  const m = /^@(\S+) :\S+ USERNOTICE #\S+(?: :(.*))?$/.exec(line);
  if (!m) return null;
  const t = parseTags(m[1]);
  const p = (k) => t[`msg-param-${k}`];
  const n = (k) => Number(p(k)) || 0;
  const plan = PLAN[p('sub-plan')] || '';
  const anon = t.login === 'ananonymousgifter';
  const ev = { login: t.login, user: anon ? 'Anonyme' : t['display-name'] || t.login, message: m[2] || '' };
  const s = (x) => (x > 1 ? 's' : '');
  switch (t['msg-id']) {
    case 'sub': return { ...ev, type: 'sub', text: `s’abonne${plan ? ` (${plan})` : ''}` };
    case 'resub': return { ...ev, type: 'sub', text: `se réabonne : ${n('cumulative-months')} mois${plan ? ` (${plan})` : ''}` };
    case 'giftpaidupgrade': case 'anongiftpaidupgrade': case 'primepaidupgrade': return { ...ev, type: 'sub', text: 'continue son abonnement' };
    case 'submysterygift': { const c = n('mass-gift-count') || 1; return { ...ev, type: 'gift', giftId: p('community-gift-id') || p('origin-id'), text: `offre ${c} abonnement${s(c)}` }; }
    case 'subgift': return { ...ev, type: 'gift', to: p('recipient-display-name') || p('recipient-user-name') || '', toLogin: p('recipient-user-name') || '', partOf: p('community-gift-id') || p('origin-id'), text: `offre un abonnement à ${p('recipient-display-name') || p('recipient-user-name') || 'un viewer'}` };
    case 'raid': { const c = n('viewerCount'); return { ...ev, user: p('displayName') || ev.user, type: 'raid', count: c, text: `lance un raid avec ${c} viewer${s(c)}` }; }
    case 'viewermilestone': return p('category') === 'watch-streak' ? { ...ev, type: 'streak', text: `suit ${n('value')} lives d’affilée` } : null;
    default: return null;
  }
}

// Message supprimé (CLEARMSG), viewer exclu ou banni (CLEARCHAT + pseudo), chat vidé (CLEARCHAT seul).
// Lecture stricte : un viewer qui écrit « CLEARCHAT » dans son message ne doit rien effacer.
export function parseClear(line) {
  const m = /^(?:@(\S+) )?:tmi\.twitch\.tv (CLEARCHAT|CLEARMSG) #\S+(?: :(.*))?$/.exec(line);
  if (!m) return null;
  const t = parseTags(m[1] || '');
  if (m[2] === 'CLEARMSG') return t['target-msg-id'] ? { id: t['target-msg-id'], user: (t.login || '').toLowerCase() } : null;
  return { user: (m[3] || '').trim().toLowerCase() || null };
}

export class TwitchChat extends EventEmitter {
  constructor(channel) {
    super();
    this.channel = (channel || '').toLowerCase().replace(/^#/, '');
    this.connected = false;
    this.backoff = 1000;
    if (this.channel) this.connect();
  }
  // Bouton « Relancer » : nouvelle connexion tout de suite
  restart() {
    clearTimeout(this.rt);
    const old = this.ws;
    this.ws = null;
    this.backoff = 1000;
    this.connected = false;
    this.emit('status', false);
    try { old?.close(); } catch {}
    this.connect();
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
      if (this.ws !== ws) return; // ancienne connexion, remplacée par restart()
      for (const line of String(ev.data).split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        if (/ 366 /.test(line)) { this.connected = true; this.backoff = 1000; this.emit('status', true); continue; }
        const clear = parseClear(line);
        if (clear) { this.emit('clear', clear); continue; }
        const notice = parseUsernotice(line);
        if (notice) { this.emit('notice', notice); continue; }
        const msg = parsePrivmsg(line);
        if (msg) this.emit('message', msg);
      }
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.connected = false;
      this.emit('status', false);
      this.retry();
    });
    ws.addEventListener('error', () => {});
  }
  retry() {
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.connect(), this.backoff);
    this.rt.unref();
    this.backoff = Math.min(this.backoff * 2, 60_000);
  }
}
