// Connexion au compte Nightbot du streamer (https://api-docs.nightbot.tv) : envoie les commandes de l'appli
// et corrige leur adresse quand le tunnel change. Ne supprime rien, ne modifie jamais une commande du streamer.
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { commandList } from '../shared/nightbot-commands.js';

const API = 'https://api.nightbot.tv';
const SCOPE = 'channel commands';
const RECONNECT = 'La connexion Nightbot a expiré. Reconnecte ton compte dans Configuration → Nightbot.';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); });
const EMPTY = { clientId: '', clientSecret: '', accessToken: '', refreshToken: '' };
// Adresse d'une commande de l'appli : https://…/nightbot/rank
const OURS = /https?:\/\/[^/\s)]+(?=\/nightbot\/[a-z]+)/g;
export const publicHost = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username ? x.origin : ''; } catch { return ''; } };

export class NightbotApi extends EventEmitter {
  constructor({ config = {}, port = 4177, save = async () => {}, fetchFn = fetch, wait = sleep }) {
    super();
    this.t = { ...EMPTY, ...(config.nightbot || {}) };
    this.redirect = `http://localhost:${port}/oauth/nightbot`;
    this.save = save;
    this.fetch = fetchFn;
    this.wait = wait;
    this.asked = null; // { state, clientId, clientSecret } pendant la connexion
    this.channel = null; // { name, joined }
    this.error = '';
    this.job = Promise.resolve(); // un envoi à la fois
    this.last = null;
  }
  get connected() { return !!this.t.refreshToken; }
  status() {
    return { connected: this.connected, app: !!(this.t.clientId && this.t.clientSecret), channel: this.channel, error: this.error, redirect: this.redirect, last: this.last };
  }
  async store(patch) { this.t = { ...this.t, ...patch }; await this.save(this.t); }
  async post(path, params) {
    const r = await this.fetch(`${API}/oauth2/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10_000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }

  // ---------- Connexion ----------
  connect({ clientId, clientSecret } = {}) {
    const id = String(clientId || this.t.clientId).trim();
    const secret = String(clientSecret || this.t.clientSecret).trim();
    if (!/^[\w-]{16,100}$/.test(id) || !/^[\w-]{16,100}$/.test(secret)) throw new Error('Colle l’ID client et le secret client de ton application Nightbot.');
    this.asked = { state: randomBytes(16).toString('hex'), clientId: id, clientSecret: secret };
    this.error = '';
    return { url: `${API}/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: this.redirect, scope: SCOPE, state: this.asked.state })}` };
  }
  // Retour de Nightbot dans le navigateur, après « Autoriser »
  async callback(q) {
    const a = this.asked;
    if (!a || q.state !== a.state) { this.error = 'Connexion Nightbot non reconnue. Recommence depuis cette page.'; return; }
    this.asked = null;
    if (!q.code) { this.error = 'Nightbot n’a pas reçu ton accord. Recommence.'; return; }
    try {
      const { status, body } = await this.post('token', { client_id: a.clientId, client_secret: a.clientSecret, grant_type: 'authorization_code', redirect_uri: this.redirect, code: q.code });
      if (status !== 200 || !body.refresh_token) throw new Error('Nightbot refuse la connexion. Vérifie l’ID, le secret et l’URL de redirection.');
      await this.store({ clientId: a.clientId, clientSecret: a.clientSecret, accessToken: body.access_token, refreshToken: body.refresh_token });
      this.error = '';
      await this.look();
    } catch (e) { this.error = /^Nightbot/.test(e.message) ? e.message : 'Nightbot est injoignable. Réessaie dans un moment.'; }
    this.emit('change');
  }
  async disconnect() {
    const token = this.t.refreshToken;
    this.channel = this.last = null;
    this.error = '';
    await this.store({ accessToken: '', refreshToken: '' });
    this.emit('change');
    if (token) await this.post('token/revoke', { token }).catch(() => {});
  }
  // Le jeton de renouvellement ne sert qu'une fois : un seul renouvellement à la fois, enregistré tout de suite
  refresh() {
    this._refresh ||= (async () => {
      const used = this.t.refreshToken;
      const { status, body } = await this.post('token', { client_id: this.t.clientId, client_secret: this.t.clientSecret, grant_type: 'refresh_token', redirect_uri: this.redirect, refresh_token: used });
      if (this.t.refreshToken !== used) return;
      if (status === 200 && body.access_token) return this.store({ accessToken: body.access_token, refreshToken: body.refresh_token || used });
      if (status !== 400 && status !== 401) throw new Error('Nightbot ne répond pas. Réessaie dans un moment.');
      await this.store({ accessToken: '', refreshToken: '' });
      this.error = RECONNECT;
      this.emit('change');
      throw new Error(RECONNECT);
    })().finally(() => { this._refresh = null; });
    return this._refresh;
  }

  // ---------- Appels ----------
  async call(method, path, params, tries = 2) {
    if (!this.connected) throw new Error('Compte Nightbot pas connecté : Configuration → Nightbot.');
    const r = await this.fetch(`${API}/1/${path}`, {
      method, signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${this.t.accessToken}`, ...(params && { 'Content-Type': 'application/x-www-form-urlencoded' }) },
      ...(params && { body: new URLSearchParams(params) }),
    });
    if (r.status === 401 && tries) { await this.refresh(); return this.call(method, path, params, 0); }
    if (r.status === 429 && tries) { await this.wait(6000); return this.call(method, path, params, tries - 1); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Nightbot a répondu ${r.status}${body.message ? ` : ${String(body.message).slice(0, 100)}` : ''}.`);
    return body;
  }
  async look() {
    const { channel } = await this.call('GET', 'channel');
    this.channel = channel ? { name: channel.displayName || channel.name || '', joined: !!channel.joined } : null;
    this.emit('change');
  }
  async join() { await this.call('POST', 'channel/join'); await this.look(); }

  queue(fn) { const p = this.job.then(fn); this.job = p.catch(() => {}); return p; }
  // Ajoute ce qui manque, corrige l'adresse des commandes de l'appli, laisse les autres telles quelles
  sync({ host, banners }) {
    const h = publicHost(host);
    if (!h) throw new Error('Il manque l’adresse publique : lance d’abord le tunnel (Configuration → Nightbot).');
    return this.queue(() => this.run(h, commandList(h, banners), true));
  }
  // Nouvelle adresse du tunnel : corrige seulement les commandes déjà envoyées
  moved(host) {
    const h = publicHost(host);
    if (!h || !this.connected) return;
    return this.queue(() => this.run(h, commandList(h), false)).catch((e) => { this.last = { error: e.message }; this.emit('change'); });
  }
  async run(host, wanted, add) {
    const { commands = [] } = await this.call('GET', 'commands');
    const have = new Map(commands.map((c) => [String(c.name).toLowerCase(), c]));
    const out = { added: [], updated: [], same: 0, kept: [], at: Date.now() };
    for (const w of wanted) {
      const c = have.get(w.name.toLowerCase());
      if (!c) {
        if (!add) continue;
        await this.call('POST', 'commands', { name: w.name, coolDown: w.coolDown, message: w.message, userLevel: 'everyone' });
        out.added.push(w.name);
      } else {
        const fixed = String(c.message).replace(OURS, host); // le reste du message, s'il a été personnalisé, ne bouge pas
        if (w.was && c.message === w.was && w.was !== w.message) { await this.call('PUT', `commands/${encodeURIComponent(c._id)}`, { message: w.message }); out.updated.push(w.name); }
        else if (fixed !== c.message) { await this.call('PUT', `commands/${encodeURIComponent(c._id)}`, { message: fixed }); out.updated.push(w.name); }
        else if (c.message === w.message || c.message.includes(`${host}/nightbot/`)) { out.same++; continue; }
        else { out.kept.push(w.name); continue; }
      }
      await this.wait(200);
    }
    if (add || out.updated.length) this.last = out;
    this.emit('change');
    return out;
  }
}
