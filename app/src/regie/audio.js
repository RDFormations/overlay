// Pistes audio de Streamlabs : les lire, couper ou remettre le son, régler le volume, et couper
// automatiquement certaines pistes selon la scène (BRB : toutes, au départ).
//
// Règle : l'appli ne remet que le son qu'elle a coupé elle-même. Un micro coupé par le streamer reste coupé.
// L'API ne donne ni les niveaux en direct, ni le réglage des pistes d'enregistrement 1 à 6.
import { OVERLAY_PREFIX } from './streamlabs-names.js';

export const OVERLAY_TRACK = 'Alertes de l’overlay';
// Toutes les sources de l'overlay se règlent ensemble
export const trackKey = (name) => (String(name).startsWith(OVERLAY_PREFIX) ? OVERLAY_TRACK : String(name).replace(/ \(exemple\)$/, '')); // « (exemple) » : pistes de la démo
const sceneKey = (id) => (id === 'menu' ? 'game' : id); // même scène

export class SceneAudio {
  constructor({ settings, sl, log = () => {} }) {
    Object.assign(this, { settings, sl, log });
    this.scene = null;
    this.error = '';
    this.queue = Promise.resolve();
  }
  get c() { return this.settings.data.audio; }
  // Une action à la fois : couper et remettre ne se croisent jamais
  run(fn) {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => {});
    return p;
  }
  cut(scene, name) {
    const x = this.c.cut[sceneKey(scene)];
    return !!this.c.on && !!x && (!!x.all || (x.tracks || []).includes(trackKey(name)));
  }
  async read() {
    const list = (await this.sl.call('getSources', 'AudioService')) || [];
    const here = new Set(((await this.sl.call('getSourcesForCurrentScene', 'AudioService').catch(() => null)) || []).map((x) => x.sourceId));
    return Promise.all(list.map(async (x) => {
      const res = x.resourceId || `AudioSource["${x.sourceId}"]`;
      const m = typeof x.muted === 'boolean' ? x : { ...x, ...(await this.sl.call('getModel', res)) };
      return { id: m.sourceId, name: m.name || m.sourceId, muted: !!m.muted, volume: m.fader?.deflection ?? null, hidden: !!m.mixerHidden, here: here.has(m.sourceId), res };
    }));
  }
  setMuted(t, on) { return this.sl.call('setMuted', t.res, [on]); }
  hold(id, on) {
    const held = this.c.held.filter((x) => x !== id);
    this.c.held = on ? [...held, id].slice(-100) : held;
    this.settings.save();
  }
  // Scène affichée, ou sur le point de l'être (cutOnly : on coupe avant le changement, on remet après)
  enter(scene, { cutOnly = false } = {}) {
    if (!cutOnly) this.scene = scene;
    if (!this.sl.connected) return Promise.resolve();
    return this.run(async () => {
      if (!this.c.held.length && !(this.c.on && this.c.cut[sceneKey(scene)])) return; // rien à faire
      const failed = [];
      for (const t of await this.read()) {
        const cut = this.cut(scene, t.name);
        try {
          if (cut && !t.muted) { await this.setMuted(t, true); this.hold(t.id, true); }
          else if (!cut && !cutOnly && this.c.held.includes(t.id)) { if (t.muted) await this.setMuted(t, false); this.hold(t.id, false); }
        } catch { failed.push(t.name); }
      }
      this.error = failed.length ? `Streamlabs a refusé de changer le son de : ${failed.join(', ')}. Vérifie dans son mixeur.` : '';
      if (failed.length) this.log(this.error);
    }).catch((e) => { this.error = `Son non réglé : ${e.message}`; this.log(this.error); });
  }
  // Pour les pages
  async state() {
    const base = { connected: !!this.sl.connected, on: !!this.c.on, cut: this.c.cut, scene: sceneKey(this.scene), overlayTrack: OVERLAY_TRACK };
    if (!base.connected) return { ...base, tracks: [], error: '' };
    try {
      const tracks = await this.run(() => this.read());
      return { ...base, error: this.error, tracks: tracks.filter((t) => !t.hidden).map(({ res, hidden, ...t }) => ({ ...t, key: trackKey(t.name), byScene: t.muted && this.c.held.includes(t.id) })) };
    } catch (e) { return { ...base, tracks: [], error: `Pistes illisibles : ${e.message}` }; }
  }
  set({ id, muted, volume }) {
    if (!this.sl.connected) throw new Error('Streamlabs n’est pas connecté');
    return this.run(async () => {
      const t = (await this.read()).find((x) => x.id === id);
      if (!t) throw new Error('Cette piste n’existe plus dans Streamlabs');
      if (typeof muted === 'boolean') { await this.setMuted(t, muted); this.hold(id, false); }
      if (Number.isFinite(volume)) await this.sl.call('setDeflection', t.res, [Math.max(0, Math.min(1, volume))]);
    });
  }
  // Tableau « son par scène » : track vide = toute la scène
  async setCut({ scene, track, cut }) {
    if (!this.settings.data.regie.rules.some((r) => r.id === scene) || scene === 'menu') throw new Error('Scène inconnue');
    const x = { all: false, tracks: [], ...this.c.cut[scene] };
    if (track) x.tracks = [...x.tracks.filter((n) => n !== track), ...(cut ? [String(track).slice(0, 120)] : [])].slice(-60);
    else x.all = !!cut;
    this.c.cut[scene] = x;
    await this.refresh();
  }
  async toggle(on) { this.c.on = !!on; await this.refresh(); }
  async refresh() { this.settings.save(); await this.enter(this.scene); }
}

// Démo : un petit Streamlabs fictif, pour montrer la page sans rien ouvrir
export function fakeMixer() {
  const list = [['Micro', 0.8], ['Son CS2', 0.62], ['Son Discord', 0.55], ['Son Musique', 0.35], ['Son Navigateur', 0.6], ['Audio du bureau', 0.7, true], [`${OVERLAY_PREFIX}Jeu`, 0.6]]
    .map(([name, d, muted = false], i) => ({ sourceId: `ex${i}`, resourceId: `AudioSource["ex${i}"]`, name: name.startsWith(OVERLAY_PREFIX) ? name : `${name} (exemple)`, muted, fader: { deflection: d }, mixerHidden: false }));
  return {
    connected: true,
    async call(method, resource, args = []) {
      if (method.startsWith('getSources')) return structuredClone(list);
      const t = list.find((x) => x.resourceId === resource);
      if (method === 'setMuted') t.muted = args[0];
      if (method === 'setDeflection') t.fader.deflection = args[0];
      return null;
    },
  };
}
