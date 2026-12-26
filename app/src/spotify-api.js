// Compte Spotify du streamer : met une musique dans la file d'attente (récompense « Choisir une musique »).
// Connexion avec PKCE : pas de secret à copier. Les jetons restent dans config.json.
// Spotify demande un compte Premium. Le titre affiché à l'écran, lui, vient toujours de Windows (src/spotify.js).
import { createHash, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';

const ID = 'https://accounts.spotify.com';
const API = 'https://api.spotify.com/v1';
const SCOPE = 'user-modify-playback-state';
const RECONNECT = 'La connexion Spotify a expiré. Reconnecte ton compte dans Configuration → Spotify.';
export class SpotifyError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// Lien ou adresse d'un morceau → identifiant. null = ce n'est pas un morceau Spotify
export function trackId(text) {
  const m = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(String(text));
  return m ? m[1] : null;
}

export class SpotifyApi extends EventEmitter {
  constructor({ config = {}, port = 4177, save = async () => {}, fetchFn = fetch }) {
    super();
    this.t = { clientId: '', accessToken: '', refreshToken: '', ...(config.spotify || {}) };
    this.redirect = `http://127.0.0.1:${port}/oauth/spotify`; // Spotify refuse « localhost »
    this.save = save;
    this.fetch = fetchFn;
    this.asked = null;
    this.error = '';
  }
  get connected() { return !!this.t.refreshToken; }
  status() { return { connected: this.connected, clientId: !!this.t.clientId, redirect: this.redirect, error: this.error }; }
  async store(patch) { this.t = { ...this.t, ...patch }; await this.save(this.t); this.emit('change'); }
  async post(params) {
    const r = await this.fetch(`${ID}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10_000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }

  // ---------- Connexion ----------
  connect({ clientId } = {}) {
    const id = String(clientId || this.t.clientId).trim();
    if (!/^[a-f0-9]{32}$/i.test(id)) throw new Error('Colle d’abord l’ID client de ton application Spotify (32 caractères).');
    const verifier = randomBytes(48).toString('base64url');
    this.asked = { state: randomBytes(16).toString('hex'), clientId: id, verifier };
    this.error = '';
    return { url: `${ID}/authorize?${new URLSearchParams({ response_type: 'code', client_id: id, scope: SCOPE, redirect_uri: this.redirect, state: this.asked.state, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url') })}` };
  }
  async callback(q) {
    const a = this.asked;
    if (!a || q.state !== a.state) { this.error = 'Connexion Spotify non reconnue. Recommence depuis cette page.'; return; }
    this.asked = null;
    if (!q.code) { this.error = 'Spotify n’a pas reçu ton accord. Recommence.'; return; }
    try {
      const { status, body } = await this.post({ grant_type: 'authorization_code', code: q.code, redirect_uri: this.redirect, client_id: a.clientId, code_verifier: a.verifier });
      if (status !== 200 || !body.refresh_token) throw new Error('refus');
      this.error = '';
      await this.store({ clientId: a.clientId, accessToken: body.access_token, refreshToken: body.refresh_token });
    } catch { this.error = 'Spotify refuse la connexion. Vérifie l’ID client et l’adresse de redirection.'; this.emit('change'); }
  }
  async disconnect() { this.error = ''; await this.store({ accessToken: '', refreshToken: '' }); }
  // Un seul renouvellement à la fois : Spotify peut changer le jeton à chaque fois
  refresh() {
    this._refresh ||= (async () => {
      const used = this.t.refreshToken;
      const { status, body } = await this.post({ grant_type: 'refresh_token', refresh_token: used, client_id: this.t.clientId });
      if (this.t.refreshToken !== used) return;
      if (status === 200 && body.access_token) return this.store({ accessToken: body.access_token, refreshToken: body.refresh_token || used });
      if (status !== 400 && status !== 401) throw new SpotifyError(status, 'Spotify ne répond pas.');
      this.error = RECONNECT;
      await this.store({ accessToken: '', refreshToken: '' });
      throw new SpotifyError(401, RECONNECT);
    })().finally(() => { this._refresh = null; });
    return this._refresh;
  }

  // ---------- Appels ----------
  async call(method, path, again = true) {
    if (!this.connected) throw new SpotifyError(401, 'Compte Spotify pas connecté : Configuration → Spotify.');
    const r = await this.fetch(`${API}/${path}`, { method, headers: { Authorization: `Bearer ${this.t.accessToken}` }, signal: AbortSignal.timeout(10_000) });
    if (r.status === 401 && again) { await this.refresh(); return this.call(method, path, false); }
    const text = await r.text().catch(() => '');
    if (!r.ok) {
      throw new SpotifyError(r.status, r.status === 404 && method === 'POST' ? 'Spotify n’est ouvert sur aucun appareil : lance un morceau, puis réessaie.'
        : r.status === 404 || r.status === 400 ? 'Morceau introuvable.'
        : r.status === 403 ? 'Spotify refuse : il faut un compte Premium, et ton compte ajouté dans ton application Spotify.'
        : r.status === 429 ? 'Spotify demande d’attendre un peu.' : `Spotify a répondu ${r.status}.`);
    }
    try { return JSON.parse(text); } catch { return {}; }
  }
  // Lien Spotify, ou titre écrit à la main. null = rien trouvé
  async find(text) {
    const id = trackId(text);
    if (!id && /https?:|spotify:/i.test(text)) return null; // autre lien : on ne devine pas
    const t = id ? await this.call('GET', `tracks/${id}`) : (await this.call('GET', `search?${new URLSearchParams({ q: String(text).slice(0, 100), type: 'track', limit: '1' })}`)).tracks?.items?.[0];
    if (!t?.uri) return null;
    return { uri: t.uri, title: t.name || '', artist: (t.artists || []).map((a) => a.name).join(', '), minutes: (t.duration_ms || 0) / 60_000, explicit: !!t.explicit };
  }
  async queue(uri) { await this.call('POST', `me/player/queue?${new URLSearchParams({ uri })}`); }
}
