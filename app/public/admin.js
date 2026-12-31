// Base commune des pages Live et Réglages : appels, champs, état, actions partagées.
import { mountStreamer, setText, streamerOn } from './streamer.js';
import { watchBuild, mountNews, mountUpdateBar } from './updates.js';

export { setText, streamerOn };
export const $ = (id) => document.getElementById(id);
export const all = (sel) => document.querySelectorAll(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const api = (name, body = {}) => fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
export const hhmm = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const dur = (n) => (n < 60 ? `${n} s` : `${Math.floor(n / 60)} min${n % 60 ? ` ${n % 60} s` : ''}`);
export const RULE_TXT = { game: 'Jeu', endmap: 'Fin de map', menu: 'Menu CS2', desktop: 'Bureau', private: 'Privé', brb: 'BRB', prelive: 'Prélive', fin: 'Fin', web: 'Navigateur', cam: 'Full cam' };

// Dernier état reçu : cur.S (overlay), cur.R (régie) et cur.T (tunnel)
export const cur = { S: null, R: null, T: null };

export function toast(msg) {
  const t = $('toast');
  setText(t, msg);
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}

// ---------- Champs : ne jamais écraser celui que le streamer modifie ----------
const busy = (el) => document.activeElement === el || el.dataset.dirty === '1';
export function fill(el, v) { if (el && !busy(el)) el.value = v ?? ''; }
export const clean = (...els) => els.forEach((e) => delete e.dataset.dirty);
export function html(el, h) { if (el.dataset.html !== h) { el.innerHTML = h; el.dataset.html = h; } }
document.addEventListener('input', (e) => { if (e.target.matches('input, textarea, select')) e.target.dataset.dirty = '1'; });

// ---------- Actions : { 'sélecteur': fonction(élément) } ----------
function listen(type, map) {
  document.addEventListener(type, async (e) => {
    const el = type === 'click' ? e.target.closest('button') : e.target;
    if (!el) return;
    for (const [sel, fn] of Object.entries(map)) {
      if (!el.matches(sel)) continue;
      try { await fn(el); } catch (err) { toast(`Échec : ${err.message}`); }
      return;
    }
  });
}
export const onClick = (map) => listen('click', map);
export const onChange = (map) => listen('change', map);

onClick({
  '#clipNow': async () => { await api('clipNow'); toast('Clip demandé : il arrive dans les événements'); },
  '[data-relaunch]': async (b) => {
    const what = b.dataset.relaunch;
    if (/^(tunnel|tout)$/.test(what) && cur.T?.mode === 'rapide' && !cur.S?.nightbot?.connected && !confirm('Relancer Cloudflare ?\n\nTon adresse est temporaire : elle va changer, et il faudra recopier les commandes dans Nightbot.')) return;
    await api('relaunch', { what });
    toast('Relancé');
  },
  '[data-demo]': (b) => api('demo', { screen: b.dataset.demo }),
  '[data-show]': async (b) => {
    const m = b.dataset.show;
    if (m === 'fiche' && !cur.S?.fiche) return toast('Pas encore de fiche : Leetify n’a pas de game récente');
    await api('showModule', { module: m });
    toast(m === 'banner' ? 'Bandeau affiché 8 s' : `Affiché ${m === 'fiche' ? 15 : 8} s (sauf en plein round)`);
  },
});
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'r') { e.preventDefault(); api('regie', { enabled: !cur.R?.enabled }); }
});

// ---------- Bas de l'en-tête : état des sources, alertes, démo ----------
const DEMO = [['premier', 'Premier live'], ['faceit', 'Faceit live'], ['freezetime', 'Freezetime (pronos)'], ['kill', '+1 kill'], ['round3k', 'Round à 3 kills'], ['dead', 'Mort après 2 kills'], ['spectate', 'Mort · spectate'], ['mismatch', 'Mauvais compte'], ['gameover', 'Fin de map'], ['menu', 'Menu'], ['message', 'Message de viewer'], ['shout', 'Chaîne d’un raideur'], ['map', 'Fiche de map'], ['streak', 'Série'], ['duel', 'Duel']];
function renderCommon(s) {
  const src = s.sources || {};
  const chip = (ok, label, title) => `<span class="chip ${ok ? 'ok' : ''}" title="${streamerOn() ? '' : esc(title || '')}">${label}</span>`;
  html($('sources'), [
    chip(src.gsi, 'CS2', src.gsi ? 'CS2 envoie son état' : 'Rien reçu depuis 60 s'),
    chip(src.chat, 'Chat'),
    chip(src.cs2Config, 'Config CS2', src.cs2Config ? '' : 'Dossier cfg introuvable ou vide'),
    chip(src.leetify, 'Leetify', src.errors?.leetify),
    chip(src.faceit, 'Faceit', src.errors?.faceit),
  ].join(''));
  $('setWarn').hidden = !s.settingsWarning;
  setText($('setWarn'), s.settingsWarning || '');
  $('demoBar').hidden = !s.demo;
  if (s.demo) html($('demoBtns'), DEMO.map(([k, l]) => `<button data-demo="${k}">${l}</button>`).join(''));
}

// Ouvre le flux. on : { state, regie, tunnel, feed }
export function start(on, query = '') {
  const watchUpdate = mountUpdateBar(api);
  const watchNews = mountNews(api);
  const watchStreamer = mountStreamer(api);
  const read = (es, name, fn) => fn && es.addEventListener(name, (ev) => fn(JSON.parse(ev.data)));
  (function connect() {
    const es = new EventSource(`/events?regie=1${query}`);
    watchBuild(es);
    watchUpdate(es);
    watchNews(es);
    read(es, 'regie', (r) => { cur.R = r; on.regie?.(r); });
    read(es, 'state', (s) => { cur.S = s; watchStreamer(s); renderCommon(s); on.state?.(s); });
    read(es, 'tunnel', (t) => { cur.T = t; on.tunnel?.(t); });
    read(es, 'feed', on.feed);
    es.onerror = () => { es.close(); setTimeout(connect, 2000); };
  })();
}
