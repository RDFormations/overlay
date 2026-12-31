// Page Live sur téléphone : http://<adresse du PC>:4179, sur le réseau de la maison, avec un code d'accès.
// Serveur à part, coupé au départ. Il ne sert que la page du téléphone et quelques actions de live :
// ni les réglages, ni la configuration, ni les clés, ni les Steam64. Le tunnel de Nightbot ne mène pas ici.
import { createServer } from 'node:http';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join, extname } from 'node:path';
import { ROOT } from './config.js';

const FILES = { '/': 'tel.html', '/tel.js': 'tel.js', '/tel.css': 'tel.css', '/fonts/barlowcond-700.woff2': 'fonts/barlowcond-700.woff2', '/fonts/barlowcond-800.woff2': 'fonts/barlowcond-800.woff2', '/fonts/barlow-500.woff2': 'fonts/barlow-500.woff2', '/fonts/barlow-600.woff2': 'fonts/barlow-600.woff2' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const TRIES = 5;             // codes faux avant un blocage de 5 min, par appareil
const TRIES_ALL = 40;        // tous appareils confondus
const BLOCK_MS = 5 * 60_000;
const DAYS = 30;
const SHOW = ['fiche', 'last', 'form', 'session', 'top', 'crosshair', 'banner'];

const plain = (a) => String(a || '').replace(/^::ffff:/, '');
// Seulement les adresses d'un réseau privé : jamais une adresse d'Internet
export function isPrivate(ip) {
  const p = plain(ip).split('.').map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  return p[0] === 10 || p[0] === 127 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 169 && p[1] === 254);
}
export const newCode = () => String(randomInt(0, 1e8)).padStart(8, '0');
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Adresses à taper sur le téléphone. Les cartes virtuelles (VPN, WSL, VirtualBox) passent en dernier.
export function phoneAddresses(nets = networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(nets)) for (const a of list || []) {
    if (a.family !== 'IPv4' || a.internal || !isPrivate(a.address) || a.address.startsWith('169.254.')) continue;
    out.push({ ip: a.address, last: /virtual|vethernet|vmware|vbox|hyper-v|wsl|docker|tailscale|hamachi|radmin|vpn|tun|tap/i.test(name) });
  }
  return out.sort((a, b) => a.last - b.last).map((x) => x.ip);
}

// Ce que le téléphone reçoit : le nécessaire, rien d'autre
export function phoneState(s, regie) {
  const g = s.game;
  const inGame = !!g?.map && g.activity !== 'menu';
  const [a, b] = g?.playerTeam === 'T' ? [g?.score?.t, g?.score?.ct] : [g?.score?.ct, g?.score?.t];
  const G = s.games || {};
  const st = [regie.obsStatus, regie.streamlabsStatus];
  return {
    demo: !!s.demo,
    game: { open: !!g, map: inGame ? g.map : null, warmup: g?.mapPhase === 'warmup', score: inGame ? [a ?? 0, b ?? 0] : null, kda: inGame && g.me ? [g.me.kills, g.me.deaths, g.me.assists] : null },
    viewers: s.audience?.viewers ?? null, followers: s.audience?.followers ?? null, subs: s.audience?.subs ?? null,
    song: s.spotify?.playing ? [s.spotify.title, s.spotify.artist].filter(Boolean).join(' · ') : '',
    live: { startedAt: s.live?.startedAt, by: s.live?.by },
    chatOk: !!s.sources?.chat,
    regie: {
      enabled: regie.enabled, hold: !!regie.manualHold, applied: regie.applied, scenes: regie.rules.map((r) => r.id).filter((id) => id !== 'menu'),
      used: st.some((x) => x.enabled), connected: st.some((x) => x.enabled && x.connected),
    },
    asks: [
      ...(s.rewards?.pending || []).map((x) => ({ kind: 'reward', what: { message: 'Message', emote: 'Emote', music: 'Musique' }[x.kind], id: x.id, user: x.user, text: x.text })),
      ...(G.questions || []).map((x) => ({ kind: 'q', what: 'Question', id: x.id, user: x.user, text: x.text })),
      ...(G.defis || []).map((x) => ({ kind: 'defi', what: 'Défi', id: x.id, user: x.user, text: x.text })),
    ],
    shown: { q: G.question ? { user: G.question.user, text: G.question.text } : null, defi: G.defi ? { text: G.defi.text } : null },
  };
}
// Pistes de la scène affichée (toutes si Streamlabs ne dit pas lesquelles)
export function phoneSound(a) {
  const here = a.tracks.filter((t) => t.here);
  return { connected: a.connected, error: a.error || '', tracks: (here.length ? here : a.tracks).map((t) => ({ id: t.id, name: t.key === a.overlayTrack ? t.key : t.name, muted: t.muted, byScene: !!t.byScene, volume: t.volume })) };
}
const msg = (m) => ({ id: m.id, ts: m.ts, name: m.displayName, color: m.color, role: m.role, text: m.text, emotes: m.emotes, first: !!m.isFirstMessage, deleted: !!m.deleted });
const event = (e) => ({ id: e.id, ts: e.ts, type: e.type, user: e.user, text: e.text, message: e.message, thank: e.thank, done: e.done });

export class Phone {
  constructor({ hub, actions, config = {}, save = async () => {}, build = '', now = Date.now }) {
    Object.assign(this, { hub, actions, save, build, now });
    this.c = { on: false, port: 4179, code: '', key: '', ...config };
    this.clients = new Set();
    this.fails = new Map(); // ip → { n, until }
    this.all = { n: 0, until: 0 };
    this.error = '';
    hub.on('change', () => this.push('state', () => this.state()));
    hub.on('regie', () => this.push('state', () => this.state()));
    hub.on('feed', () => this.push('feed', () => this.feed()));
    hub.on('chatlog', (ev) => this.push('chat', () => (ev.type === 'msg' ? { type: 'msg', m: msg(ev.m) } : ev)));
    setInterval(() => { for (const r of this.clients) r.write(': ping\n\n'); }, 20_000).unref();
  }
  state() { return phoneState(this.hub.state(), this.hub.regie.status()); }
  feed() { return this.hub.settings.data.live.events.map(event); }
  push(name, data) {
    if (!this.clients.size) return;
    const t = `event: ${name}\ndata: ${JSON.stringify(data())}\n\n`;
    for (const r of this.clients) r.write(t);
  }
  // Pour la page Configuration, ouverte sur le PC. Le code n'y est pas : il se demande à part.
  status() { return { on: this.c.on, running: !!this.server?.listening, port: this.c.port, code: !!this.c.code, addresses: phoneAddresses(), phones: this.clients.size, error: this.error }; }
  async set({ on, code, port }) {
    const next = { ...this.c };
    if (port !== undefined) { const p = Number(port); if (!Number.isInteger(p) || p < 1024 || p > 65535) throw new Error('Le port doit être entre 1024 et 65535.'); next.port = p; }
    if (code) { next.code = newCode(); next.key = randomBytes(32).toString('hex'); }
    if (on !== undefined) next.on = !!on;
    if (next.on && (!next.code || !next.key)) { next.code = newCode(); next.key = randomBytes(32).toString('hex'); }
    const restart = next.port !== this.c.port || next.on !== !!this.server?.listening;
    this.c = next;
    if (code) this.kick(); // nouveau code : les téléphones déjà connectés sortent
    await this.save(next);
    if (restart) { await this.stop(); if (next.on) await this.start(); }
    return this.status();
  }
  kick() { for (const r of this.clients) r.end(); this.clients.clear(); }
  start() {
    return new Promise((done) => {
      const srv = createServer((req, res) => this.handle(req, res).catch((e) => { console.error(`[téléphone] ${e.message}`); if (!res.headersSent) this.send(res, 500, 'erreur'); }));
      srv.on('error', (e) => { this.error = e.code === 'EADDRINUSE' ? `Le port ${this.c.port} est déjà pris : choisis-en un autre.` : 'Le téléphone ne peut pas se connecter : le port ne s’ouvre pas.'; if (this.server === srv) this.server = null; done(); });
      this.server = srv;
      srv.listen(this.c.port, '0.0.0.0', () => { this.error = ''; done(); });
    });
  }
  async stop() {
    this.kick();
    const s = this.server;
    this.server = null;
    if (s?.listening) await new Promise((r) => { s.close(r); s.closeAllConnections?.(); });
  }

  // ---------- Accès ----------
  token() { return createHmac('sha256', this.c.key).update(this.c.code).digest('hex'); }
  logged(req) {
    const m = /(?:^|;\s*)tel=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
    return !!m && !!this.c.key && same(m[1], this.token());
  }
  // L'adresse tapée doit être celle d'un réseau privé : un site web ne peut pas se faire passer pour la page
  hostOk(req) { const m = /^(\d+\.\d+\.\d+\.\d+):(\d+)$/.exec(req.headers.host || ''); return !!m && isPrivate(m[1]) && Number(m[2]) === this.c.port; }
  blocked(ip) { const f = this.fails.get(ip); return this.all.until > this.now() || (f && f.until > this.now()); }
  failed(ip) {
    if (this.fails.size > 500) this.fails.clear();
    const f = this.fails.get(ip) || { n: 0, until: 0 };
    if (++f.n >= TRIES) { f.n = 0; f.until = this.now() + BLOCK_MS; }
    this.fails.set(ip, f);
    if (++this.all.n >= TRIES_ALL) this.all = { n: 0, until: this.now() + BLOCK_MS };
  }
  send(res, code, body, type = 'text/plain; charset=utf-8', extra = {}) {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...extra });
    res.end(body);
  }
  json(res, code, o, extra) { this.send(res, code, JSON.stringify(o), 'application/json; charset=utf-8', extra); }
  async body(req) {
    let raw = '';
    for await (const c of req) { raw += c; if (raw.length > 4096) throw new Error('trop gros'); }
    try { const o = JSON.parse(raw || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
  }
  async handle(req, res) {
    const ip = plain(req.socket.remoteAddress);
    if (!isPrivate(ip) || !this.hostOk(req)) return this.send(res, 403, 'interdit');
    const path = new URL(req.url, 'http://x').pathname;
    if (req.method === 'GET' && Object.hasOwn(FILES, path)) return this.send(res, 200, await readFile(join(ROOT, 'public', FILES[path])), TYPES[extname(FILES[path])]);
    if (req.method === 'POST') {
      if (req.headers.origin !== `http://${req.headers.host}`) return this.send(res, 403, 'origine refusée');
      const b = await this.body(req);
      if (path === '/login') {
        if (this.blocked(ip)) return this.json(res, 429, { error: 'Trop d’essais. Attends 5 minutes.' });
        if (!this.c.code || !same(String(b.code || '').replace(/\D/g, ''), this.c.code)) { this.failed(ip); return this.json(res, 401, { error: 'Code faux.' }); }
        this.fails.delete(ip);
        return this.json(res, 200, { ok: true }, { 'Set-Cookie': `tel=${this.token()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${DAYS * 86_400}` });
      }
      if (!this.logged(req)) return this.json(res, 401, { error: 'code' });
      if (path === '/logout') return this.json(res, 200, { ok: true }, { 'Set-Cookie': 'tel=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      const name = path.slice(4);
      const act = path.startsWith('/do/') && this.allowed(name, b);
      if (!act) return this.json(res, 404, { error: 'action inconnue' });
      try { const r = await act(); return this.json(res, 200, { ok: true, ...(name === 'stats' && { text: r?.text }), ...(name === 'sound' && { sound: phoneSound(r) }) }); } catch (e) { return this.json(res, 400, { error: e.message }); }
    }
    if (req.method === 'GET' && path === '/events') {
      if (!this.logged(req)) return this.send(res, 401, 'code');
      if (this.clients.size >= 10) return this.send(res, 503, 'trop de téléphones');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      const w = (n, d) => res.write(`event: ${n}\ndata: ${JSON.stringify(d)}\n\n`);
      w('build', this.build);
      w('state', this.state());
      w('feed', this.feed());
      w('chat', { type: 'history', list: this.hub.chatLog.slice(-100).map(msg) });
      this.clients.add(res);
      req.on('close', () => this.clients.delete(res));
      return;
    }
    this.send(res, 404, 'Rien ici.');
  }
  // Les seules actions possibles depuis le téléphone. Chaque valeur est refaite ici.
  allowed(name, b) {
    const A = this.actions;
    const id = String(b.id || '').slice(0, 100);
    const list = {
      scene: () => { if (!this.hub.regie.status().rules.some((r) => r.id === b.scene)) throw new Error('Scène inconnue'); return A.regie({ scene: b.scene }); },
      auto: () => A.regie(b.on ? { enabled: true } : { enabled: false }),
      resume: () => A.regie({ resume: true }),
      clip: () => A.clipNow(),
      stats: () => A.refresh(),
      sound: () => A.audio(),
      track: () => {
        const v = Number(b.volume);
        if (typeof b.muted !== 'boolean' && (b.volume == null || !Number.isFinite(v))) throw new Error('Réglage inconnu');
        return A.audioSet({ id, ...(typeof b.muted === 'boolean' ? { muted: b.muted } : { volume: v }) });
      },
      show: () => { if (!SHOW.includes(b.module)) throw new Error('Module inconnu'); return A.showModule({ module: b.module }); },
      seen: () => A.eventDone({ id, done: b.done !== false }),
      ask: () => (b.kind === 'reward' ? A.rewardDecide({ id, ok: !!b.ok }) : A.moderate({ kind: b.kind, id, action: b.ok ? 'show' : 'drop' })),
      clear: () => A.clearShown({ kind: b.kind }),
    };
    return Object.hasOwn(list, name) ? list[name] : null;
  }
}
