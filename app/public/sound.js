// Pistes audio de Streamlabs, sur les pages Live et Réglages. Streamlabs n'annonce pas les changements de son :
// on relit l'état toutes les 2 s, seulement quand la carte est visible.
import { $, api, esc, html, RULE_TXT, toast } from './admin.js';

const SCENES = ['game', 'endmap', 'desktop', 'web', 'cam', 'private', 'brb', 'prelive', 'fin'];
let A = null;
let wait = 0; // pas de relecture pendant qu'on règle un volume

const pct = (v) => `${Math.round(v * 100)} %`;
function row(t) {
  const st = t.muted ? (t.byScene ? 'coupé pour cette scène' : 'coupé') : 'allumé';
  return `<li data-track="${esc(t.id)}" class="${t.muted ? 'mute' : ''}"><b title="${esc(t.name)}">${esc(t.key === A.overlayTrack ? t.key : t.name)}</b><span class="st">${st}</span>
    <button data-mute="${t.muted ? 0 : 1}" aria-label="${t.muted ? 'Remettre' : 'Couper'} le son de ${esc(t.name)}">${t.muted ? 'Remettre' : 'Couper'}</button>
    ${t.volume == null ? '' : `<label><input type="range" min="0" max="100" value="${Math.round(t.volume * 100)}" data-vol aria-label="Volume de ${esc(t.name)}"><output>${pct(t.volume)}</output></label>`}</li>`;
}
function renderTracks() {
  const here = A.tracks.filter((t) => t.here);
  const rest = A.tracks.filter((t) => !t.here);
  const list = here.length ? here : A.tracks;
  html($('tracks'), list.map(row).join(''));
  const more = here.length ? rest : [];
  $('tracksMore').hidden = !more.length;
  html($('tracks2'), more.map(row).join(''));
  $('soundTxt').textContent = !A.connected ? 'Streamlabs n’est pas connecté. Ouvre-le et coche « Piloter » à côté de Streamlabs dans Réglages → Régie automatique.' : A.error || (A.tracks.length ? '' : 'Streamlabs ne montre aucune piste audio.');
  $('soundTxt').hidden = !$('soundTxt').textContent;
}
// Tableau : une ligne par piste, une colonne par scène. Coché = on l'entend.
function renderGrid() {
  const grid = $('soundGrid');
  if (!grid) return;
  $('soundOn').checked = A.on;
  // Pistes connues + pistes réglées quand Streamlabs était ouvert
  const keys = [...new Set([...A.tracks.map((t) => t.key), ...Object.values(A.cut).flatMap((c) => c.tracks || [])])].sort((a, b) => (a === A.overlayTrack) - (b === A.overlayTrack));
  const cell = (s, k) => {
    const c = A.cut[s] || {};
    const label = `${k || 'Toutes les pistes'}, scène ${RULE_TXT[s]}`;
    return `<td><input type="checkbox" data-scene-cut="${s}" data-key="${esc(k)}" aria-label="${esc(label)}" ${c.all || (k && c.tracks?.includes(k)) ? '' : 'checked'} ${!A.on || (k && c.all) ? 'disabled' : ''}></td>`;
  };
  html(grid, `<thead><tr><th scope="col">Piste</th>${SCENES.map((s) => `<th scope="col">${RULE_TXT[s]}</th>`).join('')}</tr></thead><tbody>
    <tr class="allRow"><th scope="row">Toutes les pistes</th>${SCENES.map((s) => cell(s, '')).join('')}</tr>
    ${keys.map((k) => `<tr><th scope="row">${esc(k)}${A.connected && !A.error && !A.tracks.some((t) => t.key === k) ? '<small>pas dans Streamlabs</small>' : ''}</th>${SCENES.map((s) => cell(s, k)).join('')}</tr>`).join('')}</tbody>`);
}
async function load(force) {
  if (document.hidden || (!force && (Date.now() < wait || !$('tracks').offsetParent))) return;
  try { A = await api('audio'); } catch { return; } // appli fermée : la page se reconnecte seule
  if (!force && Date.now() < wait) return;
  renderTracks();
  renderGrid();
}
const act = (name, body, msg) => api(name, body).then(() => msg && toast(msg)).catch((e) => toast(`Échec : ${e.message}`)).finally(() => { wait = 0; load(true); });

export function mountSound() {
  const box = document.querySelector('[data-sound]');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mute]');
    if (b) act('audioSet', { id: b.closest('[data-track]').dataset.track, muted: b.dataset.mute === '1' });
  });
  box.addEventListener('input', (e) => {
    if (!e.target.matches('[data-vol]')) return;
    wait = Date.now() + 5000;
    e.target.nextElementSibling.textContent = `${e.target.value} %`;
  });
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-vol]')) act('audioSet', { id: t.closest('[data-track]').dataset.track, volume: t.value / 100 });
    else if (t.matches('[data-scene-cut]')) act('audioCut', { scene: t.dataset.sceneCut, track: t.dataset.key, cut: !t.checked }, 'Enregistré');
    else if (t.id === 'soundOn') act('audioOn', { on: t.checked }, 'Enregistré');
  });
  document.addEventListener('visibilitychange', () => load());
  setInterval(load, 2000);
  load();
}
