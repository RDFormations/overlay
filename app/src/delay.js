// Délai du stream (anti stream-snipe).
// 1. OBS : règle « Retard du flux » par obs-websocket. OBS ne le lit qu'au DÉMARRAGE du live :
//    en plein live, il faut couper et relancer (seulement si le streamer confirme).
// 2. Streamlabs : son API de contrôle à distance ne documente pas ce réglage → à faire à la main.
// 3. L'appli : Nightbot répond avec les données d'il y a N secondes, et les votes sont acceptés plus tard.
import { EventEmitter } from 'node:events';

export const MAX_DELAY = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class StreamDelay extends EventEmitter {
  constructor({ settings, obs, capture, pollMs = 1000 }) {
    super();
    this.settings = settings;
    this.obs = obs;
    this.capture = capture; // () => objet à servir plus tard à Nightbot
    this.pollMs = pollMs;
    this.history = [];      // { at, json }
    this.previous = 0;      // délai encore réellement en cours tant que le live n'est pas relancé
    this.needsRestart = false;
    this.restarting = false;
    this.obsDelay = null;   // lu dans OBS
    this.streaming = null;
    this.error = '';
    obs.on('status', () => { this.readObs().catch(() => {}); });
    this.timers = [setInterval(() => this.record(), 1000), setInterval(() => this.readObs().catch(() => {}), 5000)];
    for (const t of this.timers) t.unref();
  }
  get seconds() { return this.settings.data.delay.seconds; }
  // Tant que le live n'est pas relancé, on garde le plus long des deux : jamais d'info en avance.
  get effective() { return this.needsRestart ? Math.max(this.previous, this.seconds) : this.seconds; }

  record(now = Date.now()) {
    if (!this.effective) { if (this.history.length) this.history = []; return; }
    const json = JSON.stringify(this.capture());
    this.history.push({ at: now, json });
    // garde une entrée plus vieille que le délai : c'est elle qu'on sert
    const limit = now - this.effective * 1000;
    while (this.history.length > 1 && this.history[1].at <= limit) this.history.shift();
  }
  // Ce que les viewers voient en ce moment
  delayedState(now = Date.now()) {
    if (!this.effective) return this.capture();
    if (!this.history.length) this.record(now);
    const limit = now - this.effective * 1000;
    let pick = this.history[0];
    for (const h of this.history) { if (h.at <= limit) pick = h; else break; }
    return JSON.parse(pick.json);
  }

  async readObs() {
    const before = JSON.stringify([this.obsDelay, this.streaming, this.needsRestart]);
    if (!this.obs.connected) { this.obsDelay = null; this.streaming = null; }
    else {
      const get = async (parameterName) => (await this.obs.request('GetProfileParameter', { parameterCategory: 'Output', parameterName })).parameterValue;
      const on = String(await get('DelayEnable')) === 'true';
      const sec = Number(await get('DelaySec')) || 0;
      this.obsDelay = on ? sec : 0;
      this.streaming = !!(await this.obs.request('GetStreamStatus')).outputActive;
      if (!this.streaming && !this.restarting) this.needsRestart = false; // le prochain live partira avec le bon délai
    }
    if (JSON.stringify([this.obsDelay, this.streaming, this.needsRestart]) !== before) this.emit('change');
  }

  async set(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 0 || n > MAX_DELAY) throw new Error(`Délai entre 0 et ${MAX_DELAY} secondes.`);
    if (this.restarting) throw new Error('Le live est en train de redémarrer, attends la fin.');
    this.error = '';
    if (this.obs.connected) {
      const put = (parameterName, parameterValue) => this.obs.request('SetProfileParameter', { parameterCategory: 'Output', parameterName, parameterValue });
      if (n) await put('DelaySec', String(n));
      await put('DelayEnable', n ? 'true' : 'false');
      const old = this.effective;
      await this.readObs();
      if (this.obsDelay !== n) throw new Error('OBS n’a pas gardé le réglage. Fais-le à la main : Paramètres → Avancé → Retard du flux.');
      if (this.streaming && n !== old) { this.previous = old; this.needsRestart = true; }
    }
    const d = this.settings.data.delay;
    d.seconds = n;
    if (n) d.preset = n;
    this.settings.save();
    this.record();
    this.emit('change');
  }

  // Coupe et relance le live OBS. Répond tout de suite, la suite se voit dans status().
  restart() {
    if (!this.obs.connected) throw new Error('OBS n’est pas connecté.');
    if (!this.streaming) throw new Error('Aucun live en cours dans OBS.');
    if (this.restarting) throw new Error('Redémarrage déjà en cours.');
    this.restarting = true;
    this.error = '';
    this.emit('change');
    this.job = this.runRestart();
  }
  async runRestart() {
    try {
      await this.obs.request('StopStream');
      // Avec un délai actif, OBS envoie d'abord ce qui reste en attente avant de couper.
      const end = Date.now() + (this.effective + 60) * 1000;
      let active = true;
      while (active) {
        if (Date.now() > end) throw new Error('OBS n’a pas fini de couper le live');
        await sleep(this.pollMs);
        active = !!(await this.obs.request('GetStreamStatus')).outputActive;
      }
      await sleep(this.pollMs);
      await this.obs.request('StartStream');
      this.needsRestart = false;
      this.previous = 0;
    } catch (e) {
      this.error = `Redémarrage raté : ${e.message}. Vérifie OBS et relance le live à la main.`;
    }
    this.restarting = false;
    await this.readObs().catch(() => {});
    this.emit('change');
  }

  status() {
    const r = this.settings.data.regie;
    return {
      seconds: this.seconds, preset: this.settings.data.delay.preset, effective: this.effective, max: MAX_DELAY,
      needsRestart: this.needsRestart, restarting: this.restarting, error: this.error,
      obs: { enabled: !!r.obs, connected: !!this.obs.connected, delay: this.obsDelay, streaming: this.streaming },
      streamlabs: !!r.streamlabs,
    };
  }
}
