// Page Live sur téléphone (src/phone.js). Même réseau que le PC, avec un code d'accès.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const html = (el, h) => { if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } };
const hhmm = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());
const SCENE = { game: 'Jeu', endmap: 'Fin de map', desktop: 'Bureau', private: 'Privé', brb: 'BRB', prelive: 'Prélive', fin: 'Fin', web: 'Navigateur', cam: 'Full cam' };
const ORDER = ['game', 'brb', 'private', 'desktop', 'cam', 'web', 'prelive', 'fin', 'endmap'];
const SHOW = [['fiche', 'Fiche de la game'], ['last', 'Dernière game'], ['form', 'Forme'], ['top', 'Top pronos'], ['session', 'Session'], ['banner', 'Bandeau']];
const TYPE = { sub: 'Sub', gift: 'Cadeau', raid: 'Raid', bits: 'Bits', reward: 'Points', first: 'Nouveau', streak: 'Fidèle', game: 'Game', clip: 'Clip', follow: 'Follow', prediction: 'Prédiction' };
const ROLE = { streamer: 'Toi', mod: 'Modo', vip: 'VIP', sub: 'Sub' };

function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 2000); }
async function post(path, body = {}) {
  let r;
  try { r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(path === '/do/stats' ? 40_000 : 8000) }); } catch { throw new Error('Le PC ne répond pas'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { login(); throw new Error('Tape le code d’accès'); }
  if (!r.ok) throw new Error(j.error || 'Échec');
  return j;
}
const act = (name, body, ok) => post(`/do/${name}`, body).then(() => ok && toast(ok)).catch((e) => toast(e.message));

// ---------- Connexion ----------
let es = null;
let S = null;
let feed = [];
function login() { es?.close(); es = null; $('app').hidden = true; $('login').hidden = false; }
$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginErr').textContent = '';
  try { await post('/login', { code: $('code').value }); $('code').value = ''; $('code').blur(); open(); } catch (err) { $('loginErr').textContent = err.message; }
});
let build = '';
let retry = null;
function open() {
  es?.close();
  clearTimeout(retry);
  es = new EventSource('/events');
  const on = (n, fn) => es.addEventListener(n, (ev) => fn(JSON.parse(ev.data)));
  on('build', (b) => { if (build && build !== b) location.reload(); build = b; });
  on('state', (s) => { S = s; $('login').hidden = true; $('app').hidden = false; $('lost').hidden = true; render(); });
  on('feed', (f) => { feed = f; renderFeed(); });
  on('chat', onChat);
  es.onerror = async () => {
    es?.close();
    // Code changé, ou PC injoignable ?
    const r = await fetch('/do/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(4000) }).catch(() => null);
    if (r?.status === 401) return login();
    $('lost').hidden = false;
    clearTimeout(retry);
    retry = setTimeout(open, 2500);
  };
}
// Téléphone rallumé : on se reconnecte tout de suite
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('app').hidden) open(); });

// ---------- Affichage ----------
function render() {
  const g = S.game;
  $('mapT').textContent = g.map ? mapName(g.map) : 'Game';
  $('map').textContent = !g.open ? 'CS2 fermé' : !g.map ? 'Au menu' : g.warmup ? 'Échauf.' : g.score.join(' – ');
  $('viewers').textContent = S.viewers ?? '—';
  $('kda').textContent = g.kda ? g.kda.join(' / ') : '—';
  tick();
  const r = S.regie;
  html($('scenes'), ORDER.filter((id) => r.scenes.includes(id)).map((id) => `<button data-scene="${id}" aria-pressed="${r.applied === id || (id === 'game' && r.applied === 'menu')}">${SCENE[id]}</button>`).join(''));
  const w = !r.used ? 'Ni OBS ni Streamlabs n’est piloté : les boutons ne changent pas la scène. Active-le sur le PC, dans Réglages → Régie automatique.' : !r.connected ? 'OBS ou Streamlabs n’est pas connecté sur le PC.' : '';
  $('sceneWarn').hidden = !w;
  $('sceneWarn').textContent = w;
  $('hold').hidden = !(r.enabled && r.hold);
  $('auto').checked = r.enabled;
  $('song').textContent = S.song ? `En musique : ${S.song}` : '';
  html($('asks'), S.asks.map((x) => `<li><small>${esc(x.what)}</small><p><b>${esc(x.user)}</b> ${esc(x.text)}</p><div class="two"><button class="go" data-ask="${esc(x.kind)}" data-id="${esc(x.id)}" data-ok="1">Afficher</button><button data-ask="${esc(x.kind)}" data-id="${esc(x.id)}">Refuser</button></div></li>`).join('') || '<li class="empty">Rien à valider pour l’instant.</li>');
  html($('shown'), [S.shown.q && ['q', `Question à l’écran : ${S.shown.q.text}`, 'Retirer'], S.shown.defi && ['defi', `Défi en cours : ${S.shown.defi.text}`, 'Terminer']].filter(Boolean).map(([k, t, b]) => `<p class="note">${esc(t)} <button data-clear="${k}">${b}</button></p>`).join(''));
  $('nAsks').hidden = !S.asks.length;
  $('nAsks').textContent = S.asks.length;
}
function tick() {
  if (!S?.live?.startedAt) return;
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(S.live.startedAt)) / 60_000));
  $('timeT').textContent = S.live.by === 'prelive' ? 'Live' : 'Appli';
  $('time').textContent = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
setInterval(tick, 10_000);
function renderFeed() {
  const todo = feed.filter((e) => e.thank && !e.done).length;
  $('nFeed').hidden = !todo;
  $('nFeed').textContent = todo;
  html($('feed'), [...feed].reverse().map((e) => `<li class="${e.done ? 'done' : ''}"><small>${TYPE[e.type] || ''} · ${hhmm(e.ts)}</small><p>${e.user ? `<b>${esc(e.user)}</b> ` : ''}${esc(e.text)}${e.message ? `<q>${esc(e.message)}</q>` : ''}</p>${e.thank ? `<button data-seen="${esc(e.id)}" data-done="${e.done ? '' : '1'}">${e.done ? 'Remettre' : 'Vu'}</button>` : ''}</li>`).join('') || '<li class="empty">Rien pour l’instant.</li>');
}

// ---------- Chat ----------
let msgs = [];
const box = $('p-chat');
const readable = (c) => { const m = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!m) return ''; const n = parseInt(m[1], 16); const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255]; const k = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45 ? 0.55 : 0; const up = (x) => Math.round(x + (255 - x) * k); return `rgb(${up(r)},${up(g)},${up(b)})`; };
function words(m) {
  if (!m.emotes?.length) return esc(m.text);
  const codes = new Map(m.emotes.map((e) => [e.code, e.id]));
  return m.text.split(/(\s+)/).map((w) => (codes.has(w) ? `<img alt="${esc(w)}" src="https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(codes.get(w))}/default/dark/2.0">` : esc(w))).join('');
}
const li = (m) => `<li data-id="${esc(m.id)}" class="${m.deleted ? 'del' : ''}">${ROLE[m.role] ? `<em>${ROLE[m.role]}</em>` : ''}${m.first ? '<em>1er message</em>' : ''}<b style="color:${readable(m.color)}">${esc(m.name)}</b> ${words(m)}</li>`;
const low = () => box.scrollHeight - box.scrollTop - box.clientHeight < 80;
const bottom = () => { box.scrollTop = box.scrollHeight; $('down').hidden = true; };
function drawChat() { $('chat').innerHTML = msgs.map(li).join('') || '<li class="empty">Les messages arrivent ici.</li>'; }
function onChat(ev) {
  const stay = !low();
  if (ev.type === 'history') { msgs = ev.list; drawChat(); return bottom(); }
  if (ev.type === 'msg') {
    msgs = [...msgs, ev.m].slice(-100);
    drawChat();
    if (stay) $('down').hidden = false; else bottom();
    return;
  }
  for (const m of msgs) if (ev.type === 'delete' ? m.id === ev.id : !ev.user || m.name.toLowerCase() === ev.user) m.deleted = true;
  drawChat();
}
$('down').addEventListener('click', bottom);
box.addEventListener('scroll', () => { if (low()) $('down').hidden = true; });

// ---------- Son : relu toutes les 2 s, seulement quand la page est ouverte ----------
let hold = 0; // un volume est en train d'être réglé
async function sound(force) {
  if (document.hidden || !$('tracks').offsetParent || (!force && Date.now() < hold)) return;
  let a;
  try { a = (await post('/do/sound')).sound; } catch { return; } // PC perdu : déjà dit en haut
  if (!force && Date.now() < hold) return;
  $('sonTxt').textContent = !a.connected ? 'Streamlabs n’est pas connecté sur le PC.' : a.error || (a.tracks.length ? '' : 'Streamlabs ne montre aucune piste audio.');
  $('sonTxt').hidden = !$('sonTxt').textContent;
  html($('tracks'), a.tracks.map((t) => {
    const v = Math.round(t.volume * 100);
    return `<li data-track="${esc(t.id)}" class="${t.muted ? 'mute' : ''}"><b>${esc(t.name)}</b><small>${t.muted ? (t.byScene ? 'coupé pour cette scène' : 'coupé') : 'allumé'}</small>
      <button class="${t.muted ? 'go' : ''}" data-mute="${t.muted ? '' : '1'}" aria-label="${t.muted ? 'Remettre' : 'Couper'} le son de ${esc(t.name)}">${t.muted ? 'Remettre' : 'Couper'}</button>
      ${t.volume == null ? '' : `<label><input type="range" min="0" max="100" value="${v}" aria-label="Volume de ${esc(t.name)}"><output>${v} %</output></label>`}</li>`;
  }).join(''));
}
const track = (el, body) => act('track', { id: el.closest('[data-track]').dataset.track, ...body }).then(() => { hold = 0; delete $('tracks').dataset.h; return sound(true); });
$('tracks').addEventListener('input', (e) => { hold = Date.now() + 5000; e.target.nextElementSibling.textContent = `${e.target.value} %`; });
$('tracks').addEventListener('change', (e) => track(e.target, { volume: e.target.value / 100 }));
setInterval(sound, 2000);

// ---------- Pages et actions ----------
function page(id) {
  const wide = matchMedia('(min-width: 740px)').matches;
  if (wide && id === 'scenes') id = 'chat';
  for (const s of document.querySelectorAll('main > section')) s.classList.toggle('on', s.id === `p-${id}`);
  for (const b of document.querySelectorAll('nav button')) { if (b.dataset.p === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  page.id = id;
  if (id === 'chat') bottom();
  if (id === 'son') sound(true);
}
matchMedia('(min-width: 740px)').addEventListener('change', () => page(page.id));
$('shows').innerHTML = SHOW.map(([k, l]) => `<button data-show="${k}">${l}</button>`).join('');
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  const d = b?.dataset;
  if (!d) return;
  if (d.p) page(d.p);
  else if (d.scene) act('scene', { scene: d.scene });
  else if (d.mute !== undefined) track(b, { muted: !!d.mute });
  else if (d.show) act('show', { module: d.show }, 'Affiché, sauf en plein round');
  else if (d.seen) act('seen', { id: d.seen, done: !!d.done });
  else if (d.ask) act('ask', { kind: d.ask, id: d.id, ok: !!d.ok });
  else if (d.clear) act('clear', { kind: d.clear });
  else if (b.id === 'resume') act('resume');
  else if (b.id === 'clip') act('clip', {}, 'Clip demandé');
  else if (b.id === 'stats') { b.disabled = true; $('statsTxt').textContent = 'Vérification…'; post('/do/stats').then((r) => r.text, (x) => x.message).then((t) => { $('statsTxt').textContent = t; b.disabled = false; }); }
  else if (b.id === 'out') post('/logout').then(login).catch((x) => toast(x.message));
});
$('auto').addEventListener('change', (e) => act('auto', { on: e.target.checked }));
page('scenes');
open();
