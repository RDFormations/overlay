import { watchBuild } from './live.js';
// Chat en direct pour le streamer : onglet latéral du panneau et page chat.html.
// Lecture seule (connexion Twitch anonyme) : pour répondre, bouton « Répondre » → chat Twitch.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ROLE = { streamer: 'Toi', mod: 'Modo', vip: 'VIP', sub: 'Sub' };
const FILTERS = [
  ['all', 'Tout'],
  ['cmd', 'Commandes'],
  ['qd', 'Questions / défis'],
  ['team', 'Modos / VIP'],
];

// Couleur de pseudo lisible sur fond sombre
function readable(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.45) return `#${m[1]}`;
  const k = 0.45 / Math.max(lum, 0.05);
  return `rgb(${Math.min(255, Math.round(r * k + 60))},${Math.min(255, Math.round(g * k + 60))},${Math.min(255, Math.round(b * k + 60))})`;
}
function emoteHtml(m) {
  if (!m.emotes?.length) return esc(m.text);
  const codes = new Map(m.emotes.map((e) => [e.code, e.id]));
  return m.text.split(/(\s+)/).map((w) => (codes.has(w) ? `<img alt="${esc(w)}" title="${esc(w)}" src="https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(codes.get(w))}/default/dark/1.0">` : esc(w))).join('');
}
const hhmm = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function mountChat(root, { onClose } = {}) {
  root.classList.add('livechat');
  root.innerHTML = `
    <div class="lc-head">
      <span class="lc-dot" title="Connexion au chat"></span>
      <h2>Chat en direct</h2>
      <span class="lc-chan"></span>
      <a class="lc-reply" target="_blank" rel="noopener" hidden>Répondre ↗</a>
      ${onClose ? '<button type="button" class="lc-close" aria-label="Fermer le chat">✕</button>' : ''}
    </div>
    <div class="lc-filters" role="group" aria-label="Filtrer le chat">${FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>
    <ol class="lc-list" aria-live="polite" aria-label="Messages du chat"></ol>
    <button type="button" class="lc-more" hidden></button>
    <form class="lc-test">
      <input name="t" maxlength="200" placeholder="Message test (overlay seulement)" aria-label="Message test">
      <button type="submit">Tester</button>
    </form>`;
  const $ = (sel) => root.querySelector(sel);
  const list = $('.lc-list');
  const more = $('.lc-more');
  let filter = localStorage.getItem('lcFilter') || 'all';
  let unseen = 0;
  let names = [];
  const msgs = [];

  const kind = (m) => {
    const t = m.text.trim().toLowerCase();
    return { cmd: t.startsWith('!'), qd: /^!(q|defi)\b/.test(t), team: ['mod', 'vip', 'streamer'].includes(m.role) };
  };
  const visible = (m) => filter === 'all' || kind(m)[filter];
  const mentions = (m) => names.some((n) => n && new RegExp(`(^|[^\\w])@?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(m.text));

  function li(m) {
    const k = kind(m);
    const cls = ['lc-msg', `r-${m.role}`, k.cmd ? 'is-cmd' : '', k.qd ? 'is-qd' : '', m.deleted ? 'is-del' : '', mentions(m) ? 'is-mention' : '', m.isFirstMessage ? 'is-first' : ''].filter(Boolean).join(' ');
    const color = m.role === 'streamer' ? null : readable(m.color);
    return `<li class="${cls}" data-id="${esc(m.id)}"${visible(m) ? '' : ' hidden'}>
      <span class="lc-time">${hhmm(m.ts || Date.now())}</span>
      ${ROLE[m.role] ? `<span class="lc-role">${ROLE[m.role]}</span>` : ''}
      ${m.isFirstMessage ? '<span class="lc-first">1er message</span>' : ''}
      <b class="lc-name"${color ? ` style="color:${color}"` : ''}>${esc(m.displayName)}</b>
      <span class="lc-text">${emoteHtml(m)}</span>
      ${m.deleted ? '<span class="lc-delnote">supprimé par un modo</span>' : ''}
    </li>`;
  }
  const atBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  const toBottom = () => { list.scrollTop = list.scrollHeight; unseen = 0; more.hidden = true; };
  function rerender() {
    list.innerHTML = msgs.map(li).join('');
    toBottom();
  }
  function add(m) {
    const stick = atBottom();
    msgs.push(m);
    if (msgs.length > 200) { msgs.shift(); list.firstElementChild?.remove(); }
    list.insertAdjacentHTML('beforeend', li(m));
    if (!visible(m)) return;
    if (stick) toBottom();
    else { unseen++; more.hidden = false; more.textContent = `↓ ${unseen} nouveau${unseen > 1 ? 'x' : ''} message${unseen > 1 ? 's' : ''}`; }
  }
  function markDeleted(pred) {
    for (const m of msgs) if (pred(m)) m.deleted = true;
    for (const el of list.querySelectorAll('.lc-msg')) {
      const m = msgs.find((x) => x.id === el.dataset.id);
      if (m?.deleted && !el.classList.contains('is-del')) el.outerHTML = li(m);
    }
  }

  list.addEventListener('scroll', () => { if (atBottom()) { unseen = 0; more.hidden = true; } });
  more.addEventListener('click', toBottom);
  $('.lc-filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f;
    localStorage.setItem('lcFilter', filter);
    for (const x of root.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', String(x === b));
    rerender();
  });
  for (const x of root.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', String(x.dataset.f === filter));
  $('.lc-test').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = e.target.t;
    const text = input.value.trim();
    if (!text) return;
    await fetch('/api/testMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, name: 'Test', role: 'viewer' }) });
    input.value = '';
  });
  if (onClose) $('.lc-close').addEventListener('click', onClose);

  function onState(s) {
    $('.lc-dot').classList.toggle('ok', !!s.sources?.chat);
    $('.lc-dot').title = s.sources?.chat ? 'Connecté au chat Twitch' : 'Pas connecté au chat Twitch';
    const ch = s.twitchChannel || '';
    $('.lc-chan').textContent = ch ? `#${ch}` : s.demo ? 'démo' : 'chaîne non réglée';
    const reply = $('.lc-reply');
    reply.hidden = !ch;
    if (ch) reply.href = `https://www.twitch.tv/popout/${encodeURIComponent(ch)}/chat?popout=`;
    names = [ch, s.streamerName].filter(Boolean);
  }
  function onChat(ev) {
    if (ev.type === 'history') { msgs.length = 0; msgs.push(...ev.list.slice(-200)); rerender(); }
    else if (ev.type === 'msg') add(ev.m);
    else if (ev.type === 'delete') markDeleted((m) => m.id === ev.id);
    else if (ev.type === 'clear') markDeleted((m) => !ev.user || m.user.toLowerCase() === ev.user.toLowerCase());
  }
  function connect() {
    const es = new EventSource('/events?chat=1');
    watchBuild(es);
    es.addEventListener('state', (ev) => onState(JSON.parse(ev.data)));
    es.addEventListener('chat', (ev) => onChat(JSON.parse(ev.data)));
    es.onerror = () => { es.close(); setTimeout(connect, 2000); };
  }
  connect();
  return { scrollToBottom: toBottom };
}
