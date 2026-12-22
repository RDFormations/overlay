// Client Streamlabs Desktop (API Remote Control, JSON-RPC 2.0).
// À activer dans Streamlabs : Paramètres → Contrôle à distance → afficher les détails → copier le jeton.
//
// Streamlabs limite getScenes (« Reached the limit of calls… ») : on ne l'appelle que pour connaître les
// identifiants, une fois, puis on garde le résultat. Pour les noms seuls : getSceneNames, sans limite.
import { EventEmitter } from 'node:events';

export const LIMIT_WAIT = 65_000;
// Partagé par toutes les connexions à la même adresse : { col, list: [{ id, name }], limitedUntil, loading }
const CACHE = new Map();
const cacheOf = (url) => { if (!CACHE.has(url)) CACHE.set(url, { list: null, col: null, limitedUntil: 0, loading: null }); return CACHE.get(url); };
const sameNames = (a, b) => a.length === b.length && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

export function apiError(message = 'erreur') {
  const limited = /limit of calls/i.test(message);
  const e = new Error(limited ? 'Streamlabs a reçu trop de demandes d’un coup. Attends une minute, puis réessaie.' : message);
  e.limited = limited;
  return e;
}

export class Streamlabs extends EventEmitter {
  // light : connexion courte (test, réglage), qui ne charge pas les identifiants des scènes
  constructor({ url, token, light = false }) {
    super();
    this.light = light;
    this.url = url;
    this.token = token || '';
    this.connected = false;
    this.wanted = false;
    this.pending = new Map();
    this.n = 0;
    this.scenes = []; // { id, name } ; id null tant qu'il n'est pas connu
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
    this.scenes = [];
    this.current = null;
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
    clearTimeout(this.idsTimer);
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
      } catch (e) {
        if (this.ws !== ws) return;
        this.lastError = `Streamlabs : ${e.message} (jeton ?)`;
        this.emit('status');
        try { ws.close(); } catch {}
        return;
      }
      this.connected = true;
      this.lastError = null;
      if (this.light) return;
      // À partir d'ici, une erreur ne coupe pas la connexion : se reconnecter en boucle aggraverait la limite
      for (const ev of ['sceneSwitched', 'sceneAdded', 'sceneRemoved']) await this.call(ev, 'ScenesService', []).catch(() => {});
      await this.refresh().catch((e) => { this.lastError = `Streamlabs : ${e.message}`; });
      this.emit('status');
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
      const kind = String(msg.result.resourceId || '').split('.').pop();
      if (kind === 'sceneAdded' || kind === 'sceneRemoved') return this.sceneListEvent(kind, d);
      if (d?.id) {
        const known = d.name && this.scenes.find((s) => s.name === d.name);
        if (known) known.id = d.id;
        this.current = d.id;
        this.emit('sceneChanged', this.nameOf(d.id));
      }
      return;
    }
    const p = this.pending.get(msg.id);
    if (!p) return;
    this.pending.delete(msg.id);
    if (msg.error) p.reject(apiError(msg.error.message));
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
  // Scène ajoutée ou retirée dans Streamlabs : on corrige la liste sans la redemander
  sceneListEvent(kind, d) {
    if (!d?.id) return;
    const c = cacheOf(this.url);
    const edit = (l) => (kind === 'sceneRemoved' ? l.filter((s) => s.id !== d.id) : d.name && !l.some((s) => s.id === d.id) ? [...l, { id: d.id, name: d.name }] : l);
    if (c.list) c.list = edit(c.list);
    this.scenes = edit(this.scenes);
    this.emit('status');
  }
  async getSceneNames() {
    try { return (await this.call('getSceneNames', 'ScenesService')) || []; } catch (e) {
      if (e.limited) throw e;
      return (await this.getScenes()).map((s) => s.name); // vieux Streamlabs sans getSceneNames
    }
  }
  collectionId() {
    return this.call('activeCollection', 'SceneCollectionsService').then((c) => c?.id || c?.name || null, () => null);
  }
  // [{ id, name }] : reprend la liste connue si la collection et les noms n'ont pas changé
  async getScenes() {
    const c = cacheOf(this.url);
    const [names, col] = await Promise.all([this.call('getSceneNames', 'ScenesService').catch(() => null), this.collectionId()]);
    if (c.list && names && c.col === col && sameNames(names, c.list.map((s) => s.name))) return c.list.map((s) => ({ ...s }));
    if (Date.now() < c.limitedUntil) throw apiError('limit of calls');
    c.loading ||= this.call('getScenes', 'ScenesService').then((l) => {
      c.list = (l || []).map((s) => ({ id: s.id, name: s.name }));
      c.col = col;
      return c.list;
    }).catch((e) => { if (e.limited) c.limitedUntil = Date.now() + LIMIT_WAIT; throw e; }).finally(() => { c.loading = null; });
    return (await c.loading).map((s) => ({ ...s }));
  }
  // Après un réglage : on connaît déjà les identifiants, inutile de les redemander
  async remember(list) {
    const c = cacheOf(this.url);
    c.col = await this.collectionId();
    c.list = list.map((s) => ({ id: s.id, name: s.name }));
  }
  forget() { cacheOf(this.url).list = null; }
  async refresh() {
    const names = await this.getSceneNames();
    const old = new Map(this.scenes.map((s) => [s.name, s.id]));
    this.scenes = names.map((name) => ({ id: old.get(name) || null, name }));
    this.emit('status');
    await this.loadIds().catch((e) => {
      if (!e.limited) throw e;
      clearTimeout(this.idsTimer); // les noms suffisent en attendant : on réessaie une fois la limite passée
      this.idsTimer = setTimeout(() => { if (this.connected) this.refresh().catch(() => {}); }, LIMIT_WAIT + 1000);
      this.idsTimer.unref?.();
    });
    const active = await this.call('activeSceneId', 'ScenesService').catch(() => null);
    if (active) this.current = active;
    this.emit('status');
  }
  async loadIds() { this.scenes = await this.getScenes(); }
  get currentName() {
    return this.nameOf(this.current);
  }
  async setScene(name) {
    if (!this.connected) throw new Error('Streamlabs pas connecté');
    let s = this.scenes.find((x) => x.name === name);
    if (!s?.id) { await this.loadIds(); s = this.scenes.find((x) => x.name === name); }
    if (!s) throw new Error(`scène « ${name} » introuvable dans Streamlabs`);
    if ((await this.call('makeSceneActive', 'ScenesService', [s.id])) === false) {
      this.forget(); // identifiant périmé (scène refaite sous le même nom)
      await this.loadIds();
      s = this.scenes.find((x) => x.name === name);
      if (!s || (await this.call('makeSceneActive', 'ScenesService', [s.id])) === false) throw new Error(`Streamlabs refuse d’afficher « ${name} »`);
    }
    this.current = s.id;
  }
}
