// Client obs-websocket v5 (OBS 28+). Change la scène programme, écoute les changements manuels.
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';

const sha256b64 = (s) => createHash('sha256').update(s).digest('base64');

export function obsAuth(password, salt, challenge) {
  return sha256b64(sha256b64(password + salt) + challenge);
}

export class Obs extends EventEmitter {
  constructor({ url, password }) {
    super();
    this.url = url;
    this.password = password || '';
    this.connected = false;
    this.wanted = false;
    this.pending = new Map();
    this.n = 0;
    this.scenes = [];
    this.current = null;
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
  // Bouton « Relancer »
  restart() {
    const old = this.ws;
    this.ws = null;
    this.stop();
    this.connected = false;
    this.lastError = null;
    for (const p of this.pending.values()) p.reject(new Error('OBS déconnecté'));
    this.pending.clear();
    try { old?.close(); } catch {}
    this.emit('status');
    this.start();
  }
  connect() {
    if (!this.wanted) return;
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this.lastError = e.message; return this.retry(); }
    this.ws = ws;
    ws.addEventListener('message', (ev) => this.ws === ws && this.onMessage(JSON.parse(String(ev.data))));
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return; // ancienne connexion, remplacée par restart()
      const was = this.connected;
      this.connected = false;
      for (const p of this.pending.values()) p.reject(new Error('OBS déconnecté'));
      this.pending.clear();
      if (was) this.emit('status');
      this.retry();
    });
    ws.addEventListener('error', () => { if (this.ws === ws) this.lastError = `OBS injoignable sur ${this.url}`; });
  }
  retry() {
    if (!this.wanted) return;
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.connect(), 5000);
    this.rt.unref?.();
  }
  async onMessage(msg) {
    const { op, d } = msg;
    if (op === 0) {
      const identify = { rpcVersion: 1, eventSubscriptions: 1 << 2 }; // Scenes
      if (d.authentication) identify.authentication = obsAuth(this.password, d.authentication.salt, d.authentication.challenge);
      this.ws.send(JSON.stringify({ op: 1, d: identify }));
    } else if (op === 2) {
      this.connected = true;
      this.lastError = null;
      this.emit('status');
      this.refresh().catch(() => {});
    } else if (op === 5) {
      if (d.eventType === 'CurrentProgramSceneChanged') {
        this.current = d.eventData.sceneName;
        this.emit('sceneChanged', this.current);
      } else if (d.eventType === 'SceneListChanged') {
        this.refresh().catch(() => {});
      }
    } else if (op === 7) {
      const p = this.pending.get(d.requestId);
      if (!p) return;
      this.pending.delete(d.requestId);
      if (d.requestStatus?.result) p.resolve(d.responseData || {});
      else p.reject(new Error(d.requestStatus?.comment || `OBS code ${d.requestStatus?.code}`));
    }
  }
  request(requestType, requestData) {
    if (!this.connected) return Promise.reject(new Error('OBS pas connecté'));
    const requestId = String(++this.n);
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
      setTimeout(() => { if (this.pending.delete(requestId)) reject(new Error('OBS ne répond pas')); }, 5000).unref?.();
    });
  }
  async refresh() {
    const r = await this.request('GetSceneList');
    this.scenes = (r.scenes || []).map((s) => s.sceneName).reverse();
    this.current = r.currentProgramSceneName;
    this.emit('status');
  }
  async setScene(name) {
    await this.request('SetCurrentProgramScene', { sceneName: name });
    this.current = name;
  }
}
