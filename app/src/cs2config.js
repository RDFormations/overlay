// Fichiers de config CS2 lus sur le disque (Steam/userdata/<id>/730/local/cfg).
// Seuls les nouveaux noms cl_crosshair_* servent de source. Le DPI n'est pas dans ces fichiers.
import { readFileSync, existsSync, statSync, watch } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

export const STYLE_NAMES = [
  'Dynamic Cross', 'Dynamic Circle', 'Dynamic Cross Classic', 'Static Circle', 'Static Cross',
  'Dynamic Cross Legacy', 'Dot Only', 'Dynamic Quad', 'Static Square', 'Static Quadrant',
];

// Format KeyValues de Valve : "clé" "valeur"
export function parseKv(text) {
  const out = {};
  const re = /"([^"]+)"\s+"([^"]*)"/g;
  let m;
  while ((m = re.exec(text))) out[m[1]] = m[2];
  return out;
}

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const bool = (v) => (v == null ? null : v === 'true' || v === '1');

export function parseConvars(kv) {
  const has = (k) => k in kv;
  const crosshair = has('cl_crosshairstyle') || has('cl_crosshair_length')
    ? {
        style: num(kv.cl_crosshairstyle),
        styleName: STYLE_NAMES[num(kv.cl_crosshairstyle)] ?? null,
        length: num(kv.cl_crosshair_length),
        thickness: num(kv.cl_crosshair_thickness),
        gap: num(kv.cl_crosshair_gap),
        dot: bool(kv.cl_crosshairdot),
        tStyle: bool(kv.cl_crosshair_t),
        color: [num(kv.cl_crosshaircolor_r), num(kv.cl_crosshaircolor_g), num(kv.cl_crosshaircolor_b), num(kv.cl_crosshaircolor_a)],
        outline: num(kv.cl_crosshair_drawoutline),
        recoil: bool(kv.cl_crosshair_recoil),
      }
    : null;
  return {
    crosshair,
    sensitivity: num(kv.sensitivity),
    zoomRatio: num(kv.zoom_sensitivity_ratio),
    viewmodel: has('viewmodel_fov')
      ? { fov: num(kv.viewmodel_fov), x: num(kv.viewmodel_offset_x), y: num(kv.viewmodel_offset_y), z: num(kv.viewmodel_offset_z), preset: num(kv.viewmodel_presetpos) }
      : null,
  };
}

export function parseVideo(kv) {
  const w = num(kv['setting.defaultres']);
  const h = num(kv['setting.defaultresheight']);
  const n = num(kv['setting.refreshrate_numerator']);
  const d = num(kv['setting.refreshrate_denominator']);
  if (w == null && h == null) return null;
  return {
    width: w,
    height: h,
    hz: n && d ? Math.round(n / d) : null,
    fullscreen: kv['setting.fullscreen'] == null ? null : kv['setting.fullscreen'] === '1',
  };
}

export class Cs2Config extends EventEmitter {
  constructor(dir) {
    super();
    this.dir = dir;
    this.data = null; // bloc « config » du state.json
    this.mtimes = '';
    if (!dir) return;
    this.read();
    this.follow();
    setInterval(() => this.read(), 30_000).unref();
  }
  follow() {
    this.watcher?.close();
    try {
      this.watcher = watch(this.dir, { persistent: false }, () => this.readSoon());
      this.watcher.on('error', () => {});
    } catch {
      this.watcher = null;
      console.warn(`[cs2cfg] impossible de surveiller ${this.dir}, on relit toutes les 30 s`);
    }
  }
  // Chaque compte Steam a son dossier userdata/<id> : on lit celui du compte qui joue, s'il existe
  useAccount(steam64) {
    if (!this.dir || !/^\d{17}$/.test(steam64 || '')) return;
    const dir = this.dir.replace(/(userdata[\\/])\d+/i, `$1${BigInt(steam64) - 76561197960265728n}`);
    if (dir === this.dir || !existsSync(join(dir, 'cs2_user_convars_0_slot0.vcfg'))) return;
    this.dir = dir;
    this.mtimes = '';
    this.read();
    this.follow();
  }
  readSoon() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.read(), 500);
  }
  read() {
    const conv = join(this.dir, 'cs2_user_convars_0_slot0.vcfg');
    const vid = join(this.dir, 'cs2_video.txt');
    const stamp = [conv, vid].map((f) => (existsSync(f) ? statSync(f).mtimeMs : 0)).join('|');
    if (stamp === this.mtimes) return;
    this.mtimes = stamp;
    try {
      const c = existsSync(conv) ? parseConvars(parseKv(readFileSync(conv, 'utf8'))) : {};
      const v = existsSync(vid) ? parseVideo(parseKv(readFileSync(vid, 'utf8'))) : null;
      if (!existsSync(conv) && !existsSync(vid)) {
        this.data = null;
      } else {
        const mt = Math.max(...[conv, vid].filter(existsSync).map((f) => statSync(f).mtimeMs));
        this.data = { readAt: new Date(mt).toISOString(), crosshair: c.crosshair ?? null, sensitivity: c.sensitivity ?? null, zoomRatio: c.zoomRatio ?? null, viewmodel: c.viewmodel ?? null, video: v };
      }
      this.emit('change');
    } catch (e) {
      console.error(`[cs2cfg] lecture : ${e.message}`);
    }
  }
}
