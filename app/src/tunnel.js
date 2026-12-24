// Tunnel Cloudflare lancé par l'appli : rend le port Nightbot (4178, et rien d'autre)
// joignable en HTTPS depuis Internet, pour que Nightbot puisse faire $(urlfetch ...).
//
// config.tunnel.mode :
//   "aucun"  : rien (tu exposes le port toi-même, ou pas de Nightbot)
//   "fixe"   : tunnel nommé Cloudflare, adresse fixe sur ton domaine (token du tableau de bord)
//   "rapide" : adresse *.trycloudflare.com sans compte, qui change à chaque lancement (test)
//
// Le token passe par la variable d'environnement TUNNEL_TOKEN : il n'apparaît ni dans
// la liste des processus, ni dans les logs, ni dans le statut envoyé au panneau.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { EventEmitter } from 'node:events';

const WIN_PATHS = [
  'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
  'C:\\Program Files\\cloudflared\\cloudflared.exe',
];

export function findCloudflared(custom) {
  if (custom && existsSync(custom)) return custom;
  if (process.platform === 'win32') for (const p of WIN_PATHS) if (existsSync(p)) return p;
  return 'cloudflared'; // dans le PATH, sinon spawn échoue et le statut le dit
}

export const cleanUrl = (u) => {
  const s = String(u || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

// Token d'un tunnel Cloudflare : du base64 qui contient { a: compte, s: secret, t: identifiant du tunnel }
const validToken = (s) => {
  try {
    const o = JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
    return typeof o.a === 'string' && !!o.a && typeof o.s === 'string' && !!o.s && /^[0-9a-f-]{32,36}$/i.test(o.t);
  } catch { return false; }
};
// Texte collé (token seul ou commande entière) → token propre, ou '' s'il est faux ou coupé.
// Répare un token coupé par des retours à la ligne ou sans ses « = » de fin.
export function extractToken(text) {
  const s = String(text || '');
  for (let i = s.indexOf('eyJ'); i >= 0; i = s.indexOf('eyJ', i + 3)) {
    let t = '';
    for (const part of s.slice(i).split(/\s+/)) {
      const m = /^[A-Za-z0-9+/]*/.exec(part)[0];
      t += m;
      const full = t + '='.repeat((4 - (t.length % 4)) % 4);
      if (validToken(full)) return full;
      if (m !== part) break;
    }
  }
  return '';
}
export const BAD_TOKEN = 'Token Cloudflare incomplet ou faux. Dans Cloudflare, recopie toute la commande avec le bouton de copie, puis recolle-la dans Configuration, étape 6.';

export class Tunnel extends EventEmitter {
  constructor({ config, publicPort, demo = false }) {
    super();
    this.demo = demo;
    this.port = publicPort;
    this.child = null;
    this.stopped = false;
    this.begin(config.tunnel || {});
    process.on('exit', () => this.stop());
  }
  begin(t) {
    this.mode = this.demo ? 'aucun' : ['fixe', 'rapide'].includes(t.mode) ? t.mode : 'aucun';
    this.token = extractToken(t.token);
    this.exe = findCloudflared(t.exe);
    this.st = { mode: this.mode, state: 'off', url: this.mode === 'fixe' ? cleanUrl(t.url) : '', reachable: null, error: '' };
    if (this.mode === 'fixe' && !this.token) this.set({ state: 'error', error: t.token ? BAD_TOKEN : 'Token Cloudflare manquant : page Configuration, étape 6.' });
    else if (this.mode !== 'aucun') this.start();
  }
  // Bouton « Relancer » : coupe cloudflared et le redémarre avec la configuration actuelle
  restart(t) {
    this.stop();
    this.stopped = false;
    this.begin(t);
    if (this.mode === 'aucun') throw new Error(this.demo ? 'Pas de tunnel en mode démo.' : 'Aucun tunnel choisi : Configuration, étape 6.');
  }
  again() {
    clearTimeout(this.rt);
    this.rt = setTimeout(() => this.start(), 15_000);
    this.rt.unref();
  }

  status() { return { ...this.st }; }
  set(p) { Object.assign(this.st, p); this.emit('change', this.status()); }

  start() {
    if (this.stopped) return;
    const args = this.mode === 'fixe'
      ? ['tunnel', '--no-autoupdate', 'run']
      : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${this.port}`];
    const env = { ...process.env };
    if (this.mode === 'fixe') env.TUNNEL_TOKEN = this.token;
    this.set({ state: 'starting', error: '', reachable: null, ...(this.mode === 'rapide' ? { url: '' } : {}) });
    let child;
    try {
      child = spawn(this.exe, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return this.fail(e);
    }
    this.child = child;
    let buf = '';
    const onData = (d) => {
      if (this.child !== child) return; // ancien cloudflared, déjà remplacé
      buf = (buf + d.toString()).slice(-4000);
      const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (this.mode === 'rapide' && m && this.st.url !== m[0]) {
        this.set({ url: m[0] });
        console.log(`[tunnel] adresse temporaire : ${m[0]}`);
      }
      if (/Registered tunnel connection/i.test(buf) && this.st.state !== 'on') {
        this.set({ state: 'on' });
        console.log(`[tunnel] connecté${this.st.url ? ` : ${this.st.url}` : ''}`);
        // L'adresse met parfois quelques secondes à marcher : on revérifie avant de dire non
        const look = (left) => setTimeout(async () => { if (this.child === child && !(await this.check()) && left) look(left - 1); }, left === 2 ? 4000 : 10_000).unref();
        look(2);
      }
      if (/Unauthorized|invalid token|token is not valid|failed to parse token/i.test(buf)) this.set({ error: 'Cloudflare refuse le token : recolle-le dans la page Configuration.' });
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => { if (this.child === child) this.fail(e); });
    child.on('close', (code) => { // « close » et pas « exit » : son dernier message est alors bien lu
      if (this.child !== child) return;
      this.child = null;
      if (this.stopped) return;
      if (this.st.state !== 'error') this.set({ state: 'error', error: this.st.error || `cloudflared s'est arrêté${this.why(buf) || ` (code ${code})`}. Nouvel essai dans 15 s.` });
      this.again();
    });
  }

  // Dernière erreur écrite par cloudflared, sans token ni adresse IP (la page peut passer en live)
  why(buf) {
    const lines = buf.split('\n').map((l) => l.trim()).filter(Boolean);
    const l = lines.findLast((x) => /\bERR\b|error|failed/i.test(x)) || '';
    const txt = l.replace(/^\S+Z\s+(ERR|FTL)\s+/, '').replaceAll(this.token || '\0', '…').replace(/\[?(?:[0-9a-f]{0,4}:){2,}[0-9a-f.]*\]?|\d{1,3}(?:\.\d{1,3}){3}/gi, '…').slice(0, 160);
    return txt && ` : ${txt}`;
  }

  fail(e) {
    const missing = e?.code === 'ENOENT';
    this.set({ state: 'error', error: missing ? 'cloudflared introuvable : page Configuration → « Installer cloudflared ».' : `cloudflared : ${e.message}` });
    if (!missing && !this.stopped) this.again();
  }

  // Vérifie depuis Internet que Nightbot pourra joindre le relais.
  async check() {
    if (!this.st.url) return this.st.reachable;
    try {
      const r = await fetch(`${this.st.url}/nightbot/session`, { signal: AbortSignal.timeout(8000) });
      this.set({ reachable: r.ok });
    } catch {
      this.set({ reachable: false });
    }
    return this.st.reachable;
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.rt);
    if (this.child) { try { this.child.kill(); } catch {} this.child = null; }
  }
}
