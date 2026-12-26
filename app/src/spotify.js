// Titre en cours dans Spotify, et dans le navigateur (YouTube) si c'est activé, sans compte ni clé : lu par src/spotify.ps1 dans Windows.
// Ailleurs que sur Windows : rien (la démo donne un titre d'exemple).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const text = (x, n = 120) => String(x ?? '').trim().slice(0, n);
const ms = (x) => (Number.isFinite(x) && x >= 0 ? x : null);

export class Spotify extends EventEmitter {
  constructor() {
    super();
    this.available = process.platform === 'win32';
    this.open = false;
    this.track = null;
    this.cover = null; // { id, type, data }
  }
  // Une ligne envoyée par le script : base64(JSON)
  onLine(line, now = Date.now()) {
    let j;
    try { j = JSON.parse(Buffer.from(line, 'base64').toString('utf8')); } catch { return; }
    this.open = !!j.open;
    const title = text(j.title);
    const artist = text(j.artist);
    if (!title) { this.track = null; this.cover = null; return this.emit('change'); }
    const key = `${title}|${artist}`;
    const old = this.track;
    if (old?.key !== key) this.cover = null;
    if (j.cover) {
      const data = Buffer.from(j.cover, 'base64');
      const type = data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg' : null;
      if (type) this.cover = { id: createHash('sha1').update(data).digest('hex').slice(0, 12), type, data };
    }
    this.track = {
      key, title, artist, album: text(j.album), source: j.source === 'navigateur' ? 'navigateur' : 'spotify',
      playing: !!j.playing,
      since: old?.key === key ? old.since : now,
      duration: ms(j.duration), position: ms(j.position), at: ms(j.at),
    };
    this.emit('change');
  }
  snapshot() {
    if (!this.track) return null;
    const { key, ...t } = this.track;
    return { ...t, cover: this.cover?.id || null };
  }
  // Démarre ou arrête selon le réglage du panneau
  set(spotify, browser = false) {
    const on = spotify || browser;
    const mode = `${spotify}|${browser}`;
    if (!this.available || mode === this.mode || (!on && !this.wanted)) return;
    this.mode = mode;
    this.sources = { spotify, browser };
    this.wanted = on;
    this.close();
    if (on) this.spawn();
    this.open = false; this.track = null; this.cover = null;
    this.emit('change');
  }
  spawn() {
    const script = readFileSync(new URL('./spotify.ps1', import.meta.url), 'utf8').replace('__PID__', String(process.pid)).replace('__SPOTIFY__', this.sources.spotify ? '$true' : '$false').replace('__BROWSER__', this.sources.browser ? '$true' : '$false');
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true });
    this.ps = ps;
    let buf = '';
    ps.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) this.onLine(line);
      }
    });
    ps.on('error', () => {});
    ps.on('close', () => { if (this.wanted && this.ps === ps) setTimeout(() => { if (this.wanted && this.ps === ps) this.spawn(); }, 5000).unref(); });
  }
  restart() { this.close(); this.spawn(); }
  close() {
    const ps = this.ps;
    this.ps = null;
    try { ps?.kill(); } catch {}
  }
}
