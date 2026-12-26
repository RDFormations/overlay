// Connexion au compte Twitch du streamer : clips (« clips:edit »), nouveaux follows (« moderator:read:followers »),
// nombre de subs (« channel:read:subscriptions »), prédictions (« channel:manage:predictions »)
// et récompenses en points de chaîne (« channel:manage:redemptions »).
// Méthode « code » : le streamer valide sur twitch.tv, l'appli ne voit jamais son mot de passe.
// Les jetons restent dans config.json. Le jeton de renouvellement change à chaque fois : on l'enregistre avant de s'en servir.
import { EventEmitter } from 'node:events';

const ID = 'https://id.twitch.tv/oauth2';
const HELIX = 'https://api.twitch.tv/helix';
const SCOPE = 'clips:edit';
const FOLLOWS = 'moderator:read:followers';
const SUBS = 'channel:read:subscriptions';
const PREDICT = 'channel:manage:predictions';
const REWARDS = 'channel:manage:redemptions';
const SCOPES = [SCOPE, FOLLOWS, SUBS, PREDICT, REWARDS].join(' ');
const RECONNECT = 'La connexion Twitch a expiré. Reconnecte ton compte dans Configuration → Twitch.';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); });
export class TwitchError extends Error { constructor(status, msg, detail = '') { super(msg); this.status = status; this.detail = detail; } }

export class TwitchApi extends EventEmitter {
  constructor({ config, save = async () => {}, fetchFn = fetch, wait = sleep }) {
    super();
    this.t = { clientId: '', accessToken: '', refreshToken: '', ...(config.twitch || {}) };
    this.channel = config.twitchChannel || '';
    this.save = save;
    this.fetch = fetchFn;
    this.wait = wait;
    this.login = '';
    this.userId = '';
    // Droits donnés par le streamer. Ceux ajoutés par une mise à jour manquent tant qu'il ne se reconnecte pas : le reste marche quand même.
    this.canFollows = this.canSubs = this.canPredict = this.canRewards = false;
    this.pending = null; // { userCode, url } pendant la connexion
    this.error = '';
    this.ids = new Map();
  }
  get connected() { return !!this.t.refreshToken; }
  status() {
    return { connected: this.connected, login: this.login, follows: this.canFollows, subs: this.canSubs, predictions: this.canPredict, rewards: this.canRewards, clientId: !!this.t.clientId, pending: this.pending && { userCode: this.pending.userCode, url: this.pending.url }, error: this.error };
  }
  // Vérifie le jeton au lancement puis toutes les heures (Twitch le demande)
  start() {
    const check = () => this.connected && this.validate().catch(() => {});
    check();
    setInterval(check, 3600_000).unref();
  }

  async post(path, params) {
    const r = await this.fetch(`${ID}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10_000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }
  async store(patch) {
    this.t = { ...this.t, ...patch };
    await this.save(this.t);
  }

  // ---------- Connexion ----------
  async connect(clientId) {
    const id = String(clientId || this.t.clientId).trim();
    if (!/^[a-z0-9]{20,40}$/i.test(id)) throw new Error('Colle d’abord l’ID client de ton application Twitch (30 lettres et chiffres).');
    const { status, body } = await this.post('device', { client_id: id, scopes: SCOPES });
    if (status !== 200 || !body.device_code) throw new Error('Twitch refuse cet ID client. Vérifie que tu as tout copié, et que le type de client est « Public ».');
    let url = 'https://www.twitch.tv/activate';
    try { const u = new URL(body.verification_uri); if (u.protocol === 'https:' && /(^|\.)twitch\.tv$/.test(u.hostname)) url = u.href; } catch {}
    const p = { userCode: String(body.user_code), url, device: body.device_code, id, interval: Math.max(2, Number(body.interval) || 5), until: Date.now() + (Number(body.expires_in) || 1800) * 1000 };
    this.pending = p;
    this.error = '';
    this.emit('change');
    this.job = this.poll(p);
    return this.status();
  }
  async poll(p) {
    try {
      while (this.pending === p) {
        await this.wait(p.interval * 1000);
        if (this.pending !== p) return;
        if (Date.now() > p.until) throw new Error('Le code a expiré. Recommence la connexion.');
        let r;
        try { r = await this.post('token', { client_id: p.id, scopes: SCOPES, device_code: p.device, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }); } catch { continue; } // coupure réseau : on réessaie
        if (r.status === 200 && r.body.access_token) {
          if (this.pending !== p) return;
          await this.store({ clientId: p.id, accessToken: r.body.access_token, refreshToken: r.body.refresh_token });
          await this.validate();
          break;
        }
        if (r.status < 500 && !/authorization_pending|slow_down/i.test(r.body.message || '')) throw new Error('Twitch a refusé la connexion. Recommence.');
      }
    } catch (e) { this.error = e.message; }
    if (this.pending === p) this.pending = null;
    this.emit('change');
  }
  async disconnect() {
    const { clientId, accessToken } = this.t;
    this.pending = null;
    this.login = this.userId = this.error = '';
    this.canFollows = this.canSubs = this.canPredict = this.canRewards = false;
    await this.store({ accessToken: '', refreshToken: '' });
    this.emit('change');
    if (accessToken) await this.post('revoke', { client_id: clientId, token: accessToken }).catch(() => {});
  }

  // Un seul renouvellement à la fois : le jeton ne sert qu'une fois
  refresh() {
    this._refresh ||= (async () => {
      const used = this.t.refreshToken;
      const { status, body } = await this.post('token', { client_id: this.t.clientId, grant_type: 'refresh_token', refresh_token: used });
      if (this.t.refreshToken !== used) return; // reconnecté ou déconnecté entre-temps
      if (status === 200 && body.access_token) return this.store({ accessToken: body.access_token, refreshToken: body.refresh_token || used });
      if (status !== 400 && status !== 401) throw new TwitchError(status, 'Twitch ne répond pas.');
      await this.store({ accessToken: '', refreshToken: '' });
      this.error = RECONNECT;
      this.emit('change');
      throw new TwitchError(401, RECONNECT);
    })().finally(() => { this._refresh = null; });
    return this._refresh;
  }
  async validate(again = true) {
    const r = await this.fetch(`${ID}/validate`, { headers: { Authorization: `OAuth ${this.t.accessToken}` }, signal: AbortSignal.timeout(10_000) });
    if (r.status === 401 && again) { await this.refresh(); return this.validate(false); }
    if (r.status !== 200) return;
    const b = await r.json();
    this.login = b.login || '';
    this.userId = b.user_id || '';
    const has = (x) => (b.scopes || []).includes(x);
    this.canFollows = has(FOLLOWS);
    this.canSubs = has(SUBS);
    this.canPredict = has(PREDICT);
    this.canRewards = has(REWARDS);
    this.error = (b.scopes || []).includes(SCOPE) ? '' : 'Le droit de créer des clips manque. Reconnecte ton compte.';
    this.emit('change');
  }

  // ---------- Appels ----------
  async helix(...a) { return (await this.helixBody(...a)).data || []; }
  async helixBody(method, path, params, json = null, again = true) {
    if (!this.connected) throw new TwitchError(401, 'Compte Twitch pas connecté. Va dans Configuration → Twitch.');
    const r = await this.fetch(`${HELIX}/${path}?${new URLSearchParams(params)}`, { method, headers: { Authorization: `Bearer ${this.t.accessToken}`, 'Client-Id': this.t.clientId, ...(json && { 'Content-Type': 'application/json' }) }, ...(json && { body: JSON.stringify(json) }), signal: AbortSignal.timeout(10_000) });
    if (r.status === 401 && again) { await this.refresh(); return this.helixBody(method, path, params, json, false); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new TwitchError(r.status, `Twitch a répondu ${r.status}.`, String(body.message || ''));
    return body;
  }
  // La chaîne où faire le clip : celle réglée dans l'appli, sinon celle du compte connecté
  async broadcaster() {
    if (!this.channel || this.channel === this.login) {
      if (!this.userId) await this.validate();
      if (this.userId && (!this.channel || this.channel === this.login)) return this.userId;
    }
    if (!this.ids.has(this.channel)) {
      const [u] = await this.helix('GET', 'users', { login: this.channel });
      if (!u) throw new TwitchError(400, `La chaîne ${this.channel} est introuvable sur Twitch.`);
      this.ids.set(this.channel, u.id);
    }
    return this.ids.get(this.channel);
  }
  // Nombre de viewers, null si la chaîne n'est pas en live
  async viewers() {
    const [s] = await this.helix('GET', 'streams', { user_id: await this.broadcaster() });
    return s ? Number(s.viewer_count) || 0 : null;
  }
  async followers() {
    const b = await this.helixBody('GET', 'channels/followers', { broadcaster_id: await this.broadcaster(), first: 100 });
    return { total: Number(b.total) || 0, list: b.data || [] };
  }
  // Subs et prédictions : Twitch ne les donne qu'au propriétaire de la chaîne
  async own() {
    if (!this.userId) await this.validate();
    const id = await this.broadcaster();
    if (id !== this.userId) throw new TwitchError(403, 'Ce n’est pas le compte de la chaîne.');
    return id;
  }
  async subs() {
    const b = await this.helixBody('GET', 'subscriptions', { broadcaster_id: await this.own(), first: 1 });
    return Number.isFinite(b.total) ? b.total : null;
  }
  async createPrediction({ title, outcomes, seconds }) {
    const [p] = await this.helix('POST', 'predictions', {}, { broadcaster_id: await this.own(), title, outcomes: outcomes.map((t) => ({ title: t })), prediction_window: seconds });
    if (!p?.id) throw new TwitchError(502, 'Twitch n’a pas créé la prédiction.');
    return p;
  }
  // Sans gagnant : annulée, Twitch rend les points
  async endPrediction({ id, outcome }) {
    await this.helix('PATCH', 'predictions', {}, { broadcaster_id: await this.own(), id, status: outcome ? 'RESOLVED' : 'CANCELED', ...(outcome && { winning_outcome_id: outcome }) });
  }
  // La plus récente, ou celle demandée. null = aucune.
  async lastPrediction(id) {
    const [p] = await this.helix('GET', 'predictions', { broadcaster_id: await this.own(), ...(id ? { id } : { first: 1 }) });
    return p || null;
  }
  // ---------- Récompenses en points de chaîne ----------
  // Twitch ne donne ici que celles créées par cette appli
  async rewards() { return this.helix('GET', 'channel_points/custom_rewards', { broadcaster_id: await this.own(), only_manageable_rewards: 'true' }); }
  async createReward(body) {
    const [r] = await this.helix('POST', 'channel_points/custom_rewards', { broadcaster_id: await this.own() }, body);
    if (!r?.id) throw new TwitchError(502, 'Twitch n’a pas créé la récompense.');
    return r;
  }
  async updateReward(id, body) { await this.helix('PATCH', 'channel_points/custom_rewards', { broadcaster_id: await this.own(), id }, body); }
  async redemptions(reward_id) { return this.helix('GET', 'channel_points/custom_rewards/redemptions', { broadcaster_id: await this.own(), reward_id, status: 'UNFULFILLED', sort: 'OLDEST', first: 50 }); }
  // ok : points gardés. Sinon Twitch les rend au viewer.
  async answerRedemption({ rewardId, id, ok }) {
    await this.helix('PATCH', 'channel_points/custom_rewards/redemptions', { broadcaster_id: await this.own(), reward_id: rewardId, id }, { status: ok ? 'FULFILLED' : 'CANCELED' });
  }
  // Nom, image et dernière catégorie d'une chaîne. null = elle n'existe pas
  async channelCard(login) {
    const [u] = await this.helix('GET', 'users', { login });
    if (!u) return null;
    const [c] = await this.helix('GET', 'channels', { broadcaster_id: u.id }).catch(() => []);
    const img = /^https:\/\/static-cdn\.jtvnw\.net\//.test(u.profile_image_url || '') ? u.profile_image_url : '';
    return { name: u.display_name || login, img, game: c?.game_name || '' };
  }
  async createClip({ title, duration }) {
    const broadcaster_id = await this.broadcaster();
    const [c] = await this.helix('POST', 'clips', { broadcaster_id, title, duration: duration.toFixed(1) });
    if (!c?.id) throw new TwitchError(502, 'Twitch n’a pas créé le clip.');
    return { id: c.id, editUrl: c.edit_url };
  }
  // Le clip met quelques secondes à exister. null = Twitch ne l'a pas fait.
  async clipUrl(id) {
    for (let i = 0; i < 6; i++) {
      await this.wait(4000);
      const [c] = await this.helix('GET', 'clips', { id }).catch(() => []);
      if (c?.url) return c.url;
    }
    return null;
  }
}
