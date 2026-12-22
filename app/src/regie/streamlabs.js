// Client Streamlabs Desktop (API Remote Control, JSON-RPC 2.0).
// À activer dans Streamlabs : Paramètres → Contrôle à distance → afficher les détails → copier le jeton.
import { EventEmitter } from 'node:events';

export class Streamlabs extends EventEmitter {
  constructor({ url, token }) {
    super();
    this.url = url;
    this.token = token || '';
    this.connected = false;
    this.wanted = false;
    this.pending = new Map();
    this.n = 0;
    this.scenes = []; // { id, name }
    this.current = null;
  }
  // Nouvelle adresse ou nouveau jeton, sans relancer l'appli
  reconfigure({ url, token }) {
    const on = this.wanted;
    this.stop();
    this.ws = null;
    this.connected = false;
    this.url = url;
    this.token = token || '';
    this.lastError = null;
    if (on) this.start();
  }
  start() {
    if (this.wanted) return;
    this.wanted = true;
    this.connect();
  }
  stop() {
    this.wanted = false;
    clearTimeout(this.rt);
    try { this.ws?.close(); } catch {}
  }
  connect() {
    if (!this.wanted) return;
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this.lastError = e.message; return this.retry(); }
    this.ws = ws;
    ws.addEventListener('open', async () => {
      try {
        await this.call('auth', 'TcpServerService', [this.token]);
        this.connected = true;
        this.lastError = null;
        await this.refresh();
        await this.call('sceneSwitched', 'ScenesService', []); // abonnement
        this.emit('status');
      } catch (e) {
        this.lastError = `Streamlabs : ${e.message} (jeton ?)`;
        this.emit('status');
        try { ws.close(); } catch {}
      }
    });
    ws.addEventListener('message', (ev) => this.onMessage(JSON.parse(String(ev.data))));
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return; // ancienne connexion, remplacée par reconfigure()
      const was = this.connected;
      this.connected = false;
      for (const p of this.pending.values()) p.reject(new Error('Streamlabs déconnecté'));
      this.pending.clear();
      if (was) this.emit('status');
      this.retry();
    });
    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      this.lastError = this.lastError || `Streamlabs injoignable sur ${this.url}`; });
  }
  retry() {
    if (!this.wanted) return;
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.connect(), 5000);
    this.rt.unref?.();
  }
  onMessage(msg) {
    if (msg.result?._type === 'EVENT') {
      const d = msg.result.data;
      if (d?.id) {
        this.current = d.id;
        this.emit('sceneChanged', this.nameOf(d.id));
      }
      return;
    }
    const p = this.pending.get(msg.id);
    if (!p) return;
    this.pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message || 'erreur'));
    else p.resolve(msg.result);
  }
  call(method, resource, args = []) {
    const id = ++this.n;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params: { resource, args } }));
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('ne répond pas')); }, 5000).unref?.();
    });
  }
  nameOf(id) {
    return this.scenes.find((s) => s.id === id)?.name || null;
  }
  async refresh() {
    const list = await this.call('getScenes', 'ScenesService');
    this.scenes = (list || []).map((s) => ({ id: s.id, name: s.name }));
    const active = await this.call('activeSceneId', 'ScenesService').catch(() => null);
    if (active) this.current = active;
    this.emit('status');
  }
  get currentName() {
    return this.nameOf(this.current);
  }
  async setScene(name) {
    if (!this.connected) throw new Error('Streamlabs pas connecté');
    let s = this.scenes.find((x) => x.name === name);
    if (!s) { await this.refresh(); s = this.scenes.find((x) => x.name === name); }
    if (!s) throw new Error(`scène « ${name} » introuvable dans Streamlabs`);
    await this.call('makeSceneActive', 'ScenesService', [s.id]);
    this.current = s.id;
  }
}
