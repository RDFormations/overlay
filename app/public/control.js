import { mountStreamer, setText, streamerOn } from './streamer.js';
import { watchBuild, mountUpdateBar } from './live.js';
import { mountChat } from './chatpanel.js';
import { THEMES } from '/shared/themes.js';
// Panneau streamer : lit /events?regie=1, envoie les actions en POST /api/*.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const api = (name, body = {}) => fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
const list = (v) => v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

let S = null;
let R = null;

function toast(msg) {
  const t = $('toast');
  setText(t, msg);
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}
// Ne pas écraser un champ que le streamer est en train de modifier.
const busy = (el) => el && (document.activeElement === el || el.dataset.dirty === '1');
function fill(el, v) { if (!busy(el)) el.value = v ?? ''; }
document.addEventListener('input', (e) => {
  if (e.target.matches('input, textarea, select')) e.target.dataset.dirty = '1';
  if (e.target.id === 'boardFilter') renderBoard(lastG);
  if (e.target.id === 'liveOp') $('liveOpOut').textContent = `${e.target.value} %`;
});
const clean = (...els) => els.forEach((e) => delete e.dataset.dirty);

// ---------- État ----------
function renderState(s) {
  S = s;
  const src = s.sources || {};
  const chip = (ok, label, title) => `<span class="chip ${ok ? 'ok' : ''}" title="${streamerOn() ? '' : esc(title || '')}">${label}</span>`;
  $('sources').innerHTML = [
    chip(src.gsi, 'CS2 (GSI)', src.gsi ? 'CS2 envoie son état' : 'Rien reçu depuis 60 s'),
    chip(src.chat, 'Chat Twitch'),
    chip(src.cs2Config, 'Config CS2', src.cs2Config ? '' : 'Dossier cfg introuvable ou vide'),
    chip(src.leetify, 'Leetify', src.errors?.leetify || ''),
    chip(src.faceit, 'Faceit', src.errors?.faceit || ''),
  ].join('');

  renderDelay(s.delay || {});
  for (const b of document.querySelectorAll('[data-theme-id]')) b.setAttribute('aria-pressed', String(b.dataset.themeId === s.theme));
  $('demoBar').hidden = !s.demo;
  $('setWarn').hidden = !s.settingsWarning;
  setText($('setWarn'), s.settingsWarning || '');
  for (const b of document.querySelectorAll('[data-queue]')) b.setAttribute('aria-pressed', String(b.dataset.queue === s.queue));

  const acc = $('account');
  const opts = s.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.label)}${a.steam64 ? '' : ' (Steam64 manquant)'}</option>`).join('');
  if (acc.dataset.opts !== opts) { acc.innerHTML = opts; acc.dataset.opts = opts; }
  acc.value = s.activeAccount?.id;

  const mm = s.accountCheck?.matchesActive === false;
  $('mismatch').hidden = !mm;
  if (mm) {
    const other = s.accounts.find((a) => a.steam64 === s.accountCheck.gsiSteamid);
    setText($('mismatch'), streamerOn() ? 'CS2 tourne sur un autre compte que celui affiché. L\'overlay le signale discrètement.' : `CS2 tourne sur ${other ? other.label : 'un autre compte (' + s.accountCheck.gsiSteamid + ')'}, pas sur ${s.activeAccount?.label}. L'overlay le signale discrètement.`);
  }

  const se = s.faceit?.session || {};
  $('sessionTxt').textContent = se.open
    ? `Ouverte · ${se.wins}-${se.losses}${se.eloDelta != null ? ` · ${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta} ELO` : ''}`
    : 'Fermée';
  $('sessionBtn').textContent = se.open ? 'Fermer la session' : 'Ouvrir la session';

  for (const el of document.querySelectorAll('[data-module]')) el.checked = s.modules?.[el.dataset.module] !== false;
  for (const el of document.querySelectorAll('[data-scene-text]')) fill(el, s.scenes?.[el.dataset.sceneText]);
  if (document.activeElement !== $('transition')) $('transition').value = s.transition?.style || 'bandes';
  const left = s.live?.preliveAt ? Date.parse(s.live.preliveAt) - Date.now() : 0;
  $('countTxt').textContent = left > 0 ? `Début prévu à ${new Date(s.live.preliveAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Pas de compte à rebours en cours';
  for (const el of document.querySelectorAll('[data-banner]')) {
    const v = s.banner?.[el.dataset.banner];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.tagName === 'SELECT') { if (document.activeElement !== el) el.value = String(v); }
    else fill(el, v);
  }
  if (document.activeElement !== $('spotifySeconds')) $('spotifySeconds').value = String(s.modules?.spotifySeconds || 0);
  $('songTxt').textContent = s.modules?.spotify === false ? 'Coupé' : s.spotify ? `${s.spotify.playing ? 'En lecture' : 'En pause'} : ${s.spotify.title}${s.spotify.artist ? ' · ' + s.spotify.artist : ''}` : 'Rien en lecture dans Spotify';
  if (document.activeElement !== $('chatSeconds')) $('chatSeconds').value = String(s.modules?.chatSeconds || 0);
  const op = Math.round((s.modules?.liveOpacity ?? 0.5) * 100);
  fill($('liveOp'), op);
  $('liveOpOut').textContent = `${$('liveOp').value} %`;
  $('liveOp').disabled = s.modules?.liveFade === false;

  const m = s.manual || {};
  fill($('dpi'), m.dpi);
  fill($('aspect'), m.aspectLabel);
  fill($('monitor'), m.monitor);
  fill($('shareCode'), m.crosshairShareCode);
  const c = s.config;
  $('cfgInfo').innerHTML = c
    ? `<h3>Lu dans les fichiers CS2</h3><p class="hint">Fichier écrit le ${new Date(c.readAt).toLocaleString('fr-FR')}${Date.now() - Date.parse(c.readAt) > 86400000 ? ' · plus de 24 h : tape <b>host_writeconfig</b> dans la console CS2' : ''}</p>
       <p>${c.video?.width ? `${c.video.width}x${c.video.height} · ${c.video.hz ?? '?'} Hz` : 'Résolution inconnue'} · sens ${c.sensitivity ?? '?'}${m.edpi ? ` · ${m.edpi} eDPI` : ''}<br>Viseur : ${esc(c.crosshair?.styleName || 'inconnu')}</p>`
    : `<h3>Fichiers CS2</h3><p class="hint">Pas lus. Vérifie <b>cs2CfgDir</b> dans config.json, puis tape host_writeconfig dans la console CS2.</p>`;

  renderGames(s.games || {});
  renderAccounts(s);
}

const dur = (n) => (n < 60 ? `${n} s` : `${Math.floor(n / 60)} min${n % 60 ? ` ${n % 60} s` : ''}`);
function renderDelay(d) {
  const o = d.obs || {};
  $('delayTxt').textContent = d.restarting ? 'Redémarrage du live…' : d.seconds ? `Délai : ${dur(d.seconds)}` : 'Aucun délai';
  fill($('delaySec'), d.preset || 30);
  for (const b of document.querySelectorAll('[data-delay]')) b.setAttribute('aria-pressed', String(Number(b.dataset.delay) === d.seconds));
  $('delayOn').textContent = d.seconds ? 'Changer le délai' : 'Ajouter le délai';
  $('delayOn').disabled = !!d.restarting;
  $('delayOff').disabled = !!d.restarting || !d.seconds;
  $('delayErr').hidden = !d.error;
  setText($('delayErr'), d.error || '');
  $('delayRestart').hidden = !d.needsRestart || d.restarting;
  $('delayObs').textContent = !o.enabled ? (d.streamlabs ? '' : 'OBS est coupé dans la régie : le délai ne règle que l’appli, pas la vidéo.')
    : !o.connected ? 'OBS n’est pas connecté : le délai ne règle que l’appli, pas la vidéo. Reviens cliquer quand OBS est ouvert.'
    : `OBS est réglé sur ${o.delay ? dur(o.delay) : 'aucun délai'}${o.streaming ? ' · live en cours' : ' · hors live'}.${o.delay !== d.seconds ? ' Ce n’est pas le même que l’appli : clique à nouveau pour l’envoyer.' : ''}`;
  $('delaySl').hidden = !d.streamlabs;
  $('delaySl').textContent = `Streamlabs : à régler aussi à la main, l’appli ne peut pas le faire. Paramètres → Avancé → Délai du stream : ${d.seconds ? `active-le et mets ${d.seconds} secondes` : 'désactive-le'}. Si tu es en live, coupe et relance.`;
}

$('themes').innerHTML = THEMES.map((t) => `<button data-theme-id="${t.id}"><span class="sw" aria-hidden="true">${t.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${t.label}</b><span class="hint">${t.note}</span></button>`).join('');

function renderGames(G) {
  const cfg = S?.chatGamesConfig || {};
  for (const el of document.querySelectorAll('[data-game]')) el.checked = !!cfg[el.dataset.game];
  fill($('mapPool'), (cfg.mapPool || []).join(', '));
  const q = (arr, kind) => (arr || []).map((x) => `<li><span><b>${esc(x.user)}</b> · ${esc(x.text)}</span><button data-mod="${kind}" data-id="${esc(x.id)}" data-act="show">Afficher</button><button data-mod="${kind}" data-id="${esc(x.id)}" data-act="drop">Refuser</button></li>`).join('') || '<li class="hint">Rien en attente</li>';
  $('questions').innerHTML = q(G.questions, 'q');
  $('defis').innerHTML = q(G.defis, 'defi');
  $('shownQ').innerHTML = G.question ? `<div class="shown"><span>À l'écran au menu : <b>${esc(G.question.user)}</b> · ${esc(G.question.text)}</span><button data-clear="q">Retirer</button></div>` : '';
  $('shownD').innerHTML = G.defi ? `<div class="shown"><span>Défi en cours : ${esc(G.defi.text)}</span><button data-clear="defi">Terminer</button></div>` : '';
  const R = cfg.pointsRules || {};
  for (const el of document.querySelectorAll('[data-rule]')) fill(el, R[el.dataset.rule] ?? '');
  renderBoard(G);
}

async function setDelay(n) {
  await api('setDelay', { seconds: n });
  clean($('delaySec'));
  toast(n ? `Délai : ${dur(n)}` : 'Délai retiré');
}
let lastG = {};
function renderBoard(G) {
  lastG = G;
  const board = G.board || [];
  const f = ($('boardFilter').value || '').trim().toLowerCase();
  const rows = board.filter((x) => !f || x.login.includes(f) || x.user.toLowerCase().includes(f)).map((x) => `<tr data-login="${esc(x.login)}">
    <td class="num">${x.rank}</td><td><b>${esc(x.user)}</b>${x.streak >= 2 ? ` <span class="hint">série ${x.streak}</span>` : ''}</td>
    <td class="num"><b>${x.pts}</b></td><td class="num hint">${x.played ? `${x.right}/${x.played}` : '—'}</td>
    <td class="act"><button data-pts="-1" aria-label="Retirer 1 point à ${esc(x.user)}">−1</button><button data-pts="1" aria-label="Ajouter 1 point à ${esc(x.user)}">+1</button><button data-pts="del" aria-label="Retirer ${esc(x.user)} du classement">Retirer</button></td></tr>`).join('');
  const html = rows || `<tr><td colspan="5" class="hint">${board.length ? 'Aucun pseudo ne correspond' : 'Personne pour l\'instant. Les points arrivent au premier prono réglé.'}</td></tr>`;
  if ($('board').dataset.html !== html) { $('board').innerHTML = html; $('board').dataset.html = html; }
  $('boardCount').textContent = G.players ? `${G.players} joueur${G.players > 1 ? 's' : ''}${G.players > board.length ? ` · ${board.length} premiers affichés` : ''}` : '';
}

function renderAccounts(s) {
  const tb = $('accounts');
  if (tb.contains(document.activeElement) || tb.dataset.dirty === '1') return;
  const rows = (s.accounts || []).map((a) => accRow(a.label, a.id, a.steam64 || '', a.faceitNickname || '')).join('');
  if (tb.dataset.html !== rows) { tb.innerHTML = rows; tb.dataset.html = rows; }
}
const accRow = (label, id, steam, faceit) => `<tr>
  <td><input aria-label="Nom affiché" value="${esc(label)}" data-f="label"></td>
  <td><input aria-label="Id" value="${esc(id)}" data-f="id"></td>
  <td><input aria-label="Steam64" value="${esc(steam)}" data-f="steam64" inputmode="numeric" pattern="\\d{17}"></td>
  <td><input aria-label="Pseudo Faceit" value="${esc(faceit)}" data-f="faceitNickname"></td>
  <td><button data-rm>Retirer</button></td></tr>`;

// ---------- Régie ----------
const RULE_TXT = { game: 'Jeu', endmap: 'Fin de map', menu: 'Menu CS2', desktop: 'Bureau', private: 'Privé', brb: 'BRB', prelive: 'Prélive', fin: 'Fin' };
function renderRegie(r) {
  R = r;
  $('regieOn').checked = r.enabled;
  $('primaryOnly').checked = r.primaryOnly;
  $('holdBanner').hidden = !(r.enabled && r.manualHold);
  const paused = r.pausedUntil && Date.parse(r.pausedUntil) > Date.now();
  $('pauseBtn').textContent = paused ? `En pause jusqu'à ${new Date(r.pausedUntil).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Pause 15 min';

  const target = (k, label, st) => `<span class="dot ${st.connected ? 'ok' : ''}" aria-hidden="true"></span><span class="name">${label}</span>
    <label class="tog"><input type="checkbox" data-target="${k}" ${st.enabled ? 'checked' : ''}> Piloter</label>
    <span class="st">${st.enabled ? (st.connected ? `connecté · scène : ${esc(st.current || '?')}` : esc(st.error || 'connexion…')) : 'coupé'}</span>`;
  $('t-obs').innerHTML = target('obs', 'OBS Studio', r.obsStatus);
  $('t-streamlabs').innerHTML = target('streamlabs', 'Streamlabs', r.streamlabsStatus);
  $('obsScenes').innerHTML = r.obsStatus.scenes.map((x) => `<option value="${esc(x)}">`).join('');
  $('slScenes').innerHTML = r.streamlabsStatus.scenes.map((x) => `<option value="${esc(x)}">`).join('');

  const fg = r.foreground;
  $('now').textContent = r.applied ? RULE_TXT[r.applied] : '—';
  $('nowSub').textContent = `${fg.available ? `Fenêtre au premier plan : ${fg.app || '—'}${fg.primary ? '' : ' (autre écran)'}` : 'Détection des fenêtres : Windows seulement'} · voulu : ${r.desired ? RULE_TXT[r.desired] : 'rien'} · ${r.active ? 'auto active' : 'auto en pause ou coupée'}`;

  const sb = [...r.rules.filter((x) => x.id === 'prelive'), ...r.rules.filter((x) => x.id !== 'prelive')].map((x) => `<button data-scene="${x.id}" aria-pressed="${r.applied === x.id}">${RULE_TXT[x.id]}</button>`).join('');
  if ($('sceneBtns').dataset.html !== sb) { $('sceneBtns').innerHTML = sb; $('sceneBtns').dataset.html = sb; }

  const tb = $('rules');
  if (!tb.contains(document.activeElement)) {
    const rows = r.rules.map((x) => `<tr class="${x.enabled ? '' : 'off'}" data-rule="${x.id}">
      <td>${x.manual ? '—' : `<input type="checkbox" aria-label="Activer : ${esc(x.label)}" data-k="enabled" ${x.enabled ? 'checked' : ''}>`}</td>
      <td>${esc(x.label)}</td>
      <td><input list="obsScenes" aria-label="Scène OBS pour ${esc(x.label)}" data-k="obs" value="${esc(x.obs)}"></td>
      <td><input list="slScenes" aria-label="Scène Streamlabs pour ${esc(x.label)}" data-k="streamlabs" value="${esc(x.streamlabs)}"></td>
      <td>${x.manual ? '—' : `<input type="number" min="0" step="0.5" aria-label="Délai en secondes" data-k="delayMs" value="${x.delayMs / 1000}">`}</td></tr>`).join('');
    if (tb.dataset.html !== rows) { tb.innerHTML = rows; tb.dataset.html = rows; }
  }
  fill($('whitelist'), r.whitelist.join(', '));
  fill($('privateApps'), r.privateApps.join(', '));
  fill($('ignoreApps'), (r.ignoreApps || []).join(', '));
  $('log').innerHTML = r.log.map((l) => `<li><time>${esc(l.t)}</time>${esc(l.text)}</li>`).join('') || '<li class="hint">Rien pour l\'instant</li>';
}

// ---------- Nightbot ----------
const NB = [
  ['crosshair', 15], ['res', 15], ['sens', 15], ['dpi', 15], ['viewmodel', 15], ['config', 30],
  ['rank', 10, 'acc'], ['elo', 10], ['leetify', 15, 'acc'], ['last', 15], ['fiche', 30], ['song', 10], ['form', 15, 'acc'], ['session', 10],
  ['map', 10], ['kda', 10], ['scoreboard', 30], ['queue', 10],
  ['aim', 20], ['edpi', 20], ['winrate', 30], ['mapstats', 20, 'map'],
  ['points', 5, 'user'], ['top', 30],
];
const STATIC = [
  ['hltv', '!addcom -cd=30 !hltv Pas de rating HLTV ici : Leetify et Faceit ne le donnent pas. Le rating Leetify, lui, est dans !leetify'],
  ['prono', "!addcom -cd=30 !prono Prono de map : tape !w (victoire) ou !l (défaite). Ouvert jusqu'à la fin du 1er freezetime, résultat en fin de map. Bon prono = des points : !points et !top."],
  ['pronoround', '!addcom -cd=30 !pronoround Pendant le freezetime, tape !0 !1 !2 ou !3 : combien de kills ce round ? Réponse à la fin du round. Bon prono = des points : !points.'],
  ['defi', '!addcom -cd=60 !defi Propose un défi : !defi <ton idée>. Un modo valide ou pas. Pas de défi chelou.'],
  ['q', "!addcom -cd=60 !q Pose ta question : !q <question>. Elle passe entre deux games si un modo la valide."],
];
function nbText(cmd, cd, arg, host) {
  const h = host || 'https://PUBLIC_HOST';
  const q = arg === 'user' ? '?user=$(user)&q=$(querystring)' : arg ? `?${arg}=$(querystring)` : '';
  return `!addcom -cd=${cd} !${cmd} $(urlfetch ${h}/nightbot/${cmd}${q})`;
}
// ---------- Scènes ----------
const SCENE_URLS = [
  ['Jeu', 'jeu', 'au-dessus de la capture du jeu'],
  ['Fin de map', 'finmap', 'même chose que Jeu'],
  ['Bureau', 'bureau', 'au-dessus de la capture d’écran'],
  ['Privé', 'prive', 'écran opaque, webcam dans le cadre'],
  ['BRB', 'brb', 'écran opaque, pas de webcam'],
  ['Prélive', 'prelive', 'écran opaque avec compte à rebours'],
  ['Fin', 'fin', 'écran opaque avec résumé du live et remerciements'],
];
function renderScenes() {
  const base = `${location.origin}/overlay.html`;
  $('sceneList').innerHTML = SCENE_URLS.map(([name, id, note]) => {
    const url = `${base}?scene=${id}`;
    return `<tr><td><b>${esc(name)}</b><div class="hint">${esc(note)}</div></td><td><code>${esc(url)}</code></td><td class="btns"><button data-copy="${esc(url)}">Copier</button><a href="/preview.html?scene=${id}" target="_blank" rel="noopener">Aperçu</a></td></tr>`;
  }).join('');
}
renderScenes();

let tunnelUrl = '';
function renderTunnel(t) {
  const txt = {
    aucun: 'Pas de tunnel lancé par l’appli. Expose le port 4178 toi-même, ou choisis un tunnel dans la page Configuration.',
  };
  let msg;
  if (t.mode === 'aucun') msg = txt.aucun;
  else if (t.state === 'on') msg = `Tunnel ${t.mode === 'fixe' ? 'fixe' : 'temporaire'} en ligne${t.url ? ` : ${t.url}` : ''}`;
  else if (t.state === 'starting') msg = 'Tunnel en cours de connexion…';
  else msg = `Tunnel en erreur : ${t.error || 'inconnue'}`;
  if (t.state === 'on' && t.reachable === true) msg += ' · joignable depuis Internet';
  if (t.state === 'on' && t.reachable === false) msg += t.mode === 'fixe' ? ' · PAS joignable depuis Internet : dans Cloudflare, l’adresse doit pointer vers HTTP 127.0.0.1:4178' : ' · PAS encore joignable depuis Internet (réessaie dans 30 s)';
  if (t.mode === 'rapide' && t.state === 'on') msg += ' · ATTENTION : cette adresse change à chaque lancement, il faudra recoller les commandes dans Nightbot. Pour une adresse fixe, voir le README.';
  setText($('tunnelTxt'), msg);
  $('tunnelDot').classList.toggle('ok', t.state === 'on' && t.reachable !== false);
  $('tunnelCheck').hidden = !(t.state === 'on' && t.url);
  const prev = tunnelUrl;
  tunnelUrl = t.url || '';
  $('publicHost').readOnly = !!tunnelUrl;
  if (tunnelUrl !== prev) renderNightbot();
}

// Deux façons d'ajouter une commande : la coller dans le chat, ou remplir le formulaire de nightbot.tv
const nbMessage = (text) => text.replace(/^!addcom (?:-\S+ )*!\S+ /, '');
const nbButtons = (text, name = '') => `<span class="nbBtns"><button data-copy="${esc(text)}">Pour le chat${name}</button><button data-copy="${esc(nbMessage(text))}" data-site>Pour nightbot.tv${name}</button></span>`;
async function renderNightbot() {
  const host = tunnelUrl || localStorage.getItem('publicHost') || '';
  $('publicHost').value = host;
  $('nbNoHost').hidden = !!host;
  const items = [];
  for (const [cmd, cd, arg] of NB) {
    const reply = await fetch(`/nightbot/${cmd}`).then((r) => r.text()).catch(() => '');
    const text = nbText(cmd, cd, arg, host);
    items.push(`<div class="cmd"><div class="r"><b>!${cmd}</b><span class="hint">cooldown ${cd} s</span>${nbButtons(text)}</div><code>${esc(text)}</code><div class="reply hint">Réponse actuelle : ${esc(reply)}</div></div>`);
  }
  for (const [cmd, text] of STATIC) items.push(`<div class="cmd"><div class="r"><b>!${cmd}</b><span class="hint">texte fixe</span>${nbButtons(text)}</div><code>${esc(text)}</code></div>`);
  for (const acc of ['main', 'smurf']) {
    const text = `!addcom -cd=15 !${acc} $(urlfetch ${host || 'https://PUBLIC_HOST'}/nightbot/rank?acc=${acc})`;
    items.push(`<div class="cmd"><div class="r"><b>!${acc}</b><span class="hint">cooldown 15 s</span>${nbButtons(text)}</div><code>${esc(text)}</code></div>`);
  }
  $('nbList').innerHTML = items.join('');
}

// ---------- Actions ----------
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.id === 'tunnelCheck') { toast('Test en cours…'); await api('tunnelCheck', {}); }
    else if (b.dataset.queue) await api('settings', { queue: b.dataset.queue });
    else if (b.dataset.show) { if (b.dataset.show === 'fiche' && !S?.fiche) return toast('Pas encore de fiche : Leetify n’a pas de game récente');
      await api('showModule', { module: b.dataset.show }); toast(b.dataset.show === 'banner' ? 'Bandeau affiché 8 s' : `Affiché ${b.dataset.show === 'fiche' ? 15 : 8} s (sauf en plein round)`); }
    else if (b.id === 'transTest') { if (S?.transition?.style === 'aucune') return toast('Choisis d’abord Bandes ou Volets'); await api('testTransition'); toast('Animation lancée sur l’overlay'); }
    else if (b.id === 'countStart') {
      const m = Number($('countStart').closest('section').querySelector('[data-scene-text=preliveMinutes]').value);
      if (!m) return toast('Mets d’abord un nombre de minutes');
      await api('prelive', { minutes: m }); toast(`Compte à rebours : ${m} min`);
    }
    else if (b.id === 'countAdd') { const l = S?.live?.preliveAt ? Math.max(0, Date.parse(S.live.preliveAt) - Date.now()) : 0; await api('prelive', { minutes: l / 60_000 + 5 }); toast('5 minutes de plus'); }
    else if (b.id === 'countStop') { await api('prelive', { minutes: 0 }); toast('Compte à rebours retiré'); }
    else if (b.id === 'bannerCmd') {
      const { link, command } = S?.banner || {};
      if (!link) return toast('Mets d’abord ton lien d’invitation Discord');
      await navigator.clipboard.writeText(`!addcom -cd=15 ${command} Rejoins le Discord : ${link}`);
      toast('Copié : colle-le dans ton chat Twitch');
    }
    else if (b.dataset.scene) await api('regie', { scene: b.dataset.scene });
    else if (b.dataset.mod) await api('moderate', { kind: b.dataset.mod, id: b.dataset.id, action: b.dataset.act });
    else if (b.dataset.clear) await api('clearShown', { kind: b.dataset.clear });
    else if (b.dataset.copy) {
      if (b.dataset.copy.includes('PUBLIC_HOST')) { $('nbNoHost').scrollIntoView({ block: 'center' }); return toast('Rien copié : il manque l’adresse publique'); }
      await navigator.clipboard.writeText(b.dataset.copy);
      toast(b.closest('#sceneList') ? 'Adresse copiée' : b.hasAttribute('data-site') ? 'Copié : colle-le dans « Message » sur nightbot.tv' : 'Copié : colle-le dans ton chat Twitch');
    }
    else if (b.dataset.demo) await api('demo', { screen: b.dataset.demo });
    else if (b.hasAttribute('data-rm')) { b.closest('tr').remove(); $('accounts').dataset.dirty = '1'; }
    else if (b.id === 'sessionBtn') await api(S?.faceit?.session?.open ? 'sessionClose' : 'sessionOpen');
    else if (b.id === 'refreshBtn') { await api('refresh'); toast('Stats rechargées'); }
    else if (b.id === 'showBoard') await api('showScoreboard');
    else if (b.id === 'pauseBtn') await api('regie', { pause: 15 });
    else if (b.id === 'resumeBtn') await api('regie', { resume: true });
    else if (b.dataset.themeId) await api('settings', { theme: b.dataset.themeId });
    else if (b.dataset.delay) { $('delaySec').value = b.dataset.delay; await setDelay(Number(b.dataset.delay)); }
    else if (b.id === 'delayOn') await setDelay(Number($('delaySec').value));
    else if (b.id === 'delayOff') await setDelay(0);
    else if (b.id === 'restartStream') { if (confirm('Couper et relancer le live OBS maintenant ? Les viewers verront une coupure, et Twitch peut compter un nouveau live si elle dure trop.')) await api('restartStream'); }
    else if (b.id === 'addFg') {
      const app = R?.foreground?.app;
      if (!app) return toast('Aucune fenêtre détectée');
      await api('regie', { whitelist: [...new Set([...(R.whitelist || []), app])] });
      toast(streamerOn() ? 'Fenêtre ajoutée aux apps montrées' : `${app} ajouté aux apps montrées`);
    } else if (b.id === 'saveLists') {
      await api('regie', { whitelist: list($('whitelist').value), privateApps: list($('privateApps').value), ignoreApps: list($('ignoreApps').value) });
      clean($('whitelist'), $('privateApps'), $('ignoreApps'));
      toast('Listes enregistrées');
    } else if (b.id === 'voteOpen') await api('mapVote', { open: true, seconds: 60 });
    else if (b.id === 'voteClose') await api('mapVote', { open: false });
    else if (b.id === 'resetPts') { if (confirm('Remettre tous les points des pronos à zéro ? Le classement entier sera effacé.')) { await api('resetPoints'); toast('Classement remis à zéro'); } }
    else if (b.dataset.pts) {
      const login = b.closest('tr').dataset.login;
      if (b.dataset.pts === 'del') { if (confirm(`Retirer ${login} du classement ?`)) await api('removePlayer', { user: login }); }
      else await api('adjustPoints', { user: login, delta: Number(b.dataset.pts) });
    } else if (b.id === 'giveBtn') {
      const user = $('giveUser').value.trim();
      const delta = Number($('giveDelta').value);
      if (!user || !delta) return toast('Pseudo et nombre de points, stp');
      await api('adjustPoints', { user, delta });
      $('giveUser').value = ''; clean($('giveUser'), $('giveDelta'));
      toast(`${delta > 0 ? '+' : ''}${delta} pt${Math.abs(delta) > 1 ? 's' : ''} pour ${user}`);
    }
    else if (b.id === 'addAcc') { $('accounts').insertAdjacentHTML('beforeend', accRow('Nouveau', '', '', '')); $('accounts').dataset.dirty = '1'; }
    else if (b.id === 'saveAcc') {
      const accounts = [...$('accounts').querySelectorAll('tr')].map((tr) => Object.fromEntries([...tr.querySelectorAll('input')].map((i) => [i.dataset.f, i.value.trim()])));
      const bad = accounts.find((a) => a.steam64 && !/^\d{17}$/.test(a.steam64));
      if (bad) return toast(`Steam64 de ${bad.label} : il faut 17 chiffres`);
      await api('settings', { accounts });
      delete $('accounts').dataset.dirty;
      $('accounts').dataset.html = '';
      toast('Comptes enregistrés');
    }
  } catch (err) {
    toast(`Échec : ${err.message}`);
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  try {
    if (el.id === 'account') await api('settings', { activeAccountId: el.value });
    else if (el.dataset.module) await api('settings', { modules: { [el.dataset.module]: el.checked } });
    else if (el.dataset.sceneText !== undefined) { await api('settings', { scenes: { [el.dataset.sceneText]: el.value } }); clean(el); toast('Texte mis à jour'); }
    else if (el.dataset.banner) {
      const k = el.dataset.banner;
      const bad = k === 'link' && el.value.trim() && !/^(https?:\/\/)?(www\.)?(discord\.gg|discord\.com\/invite)\/[\w-]{2,64}\/?$/i.test(el.value.trim());
      if (bad) return toast('Ce n’est pas un lien d’invitation Discord (discord.gg/…)');
      await api('settings', { banner: { [k]: el.type === 'checkbox' ? el.checked : el.value } });
      if (el.type !== 'checkbox') { clean(el); el.blur(); }
      toast('Bandeau mis à jour');
    }
    else if (el.id === 'transition') { await api('settings', { transition: el.value }); el.blur(); toast('Animation mise à jour'); }
    else if (el.id === 'spotifySeconds') { await api('settings', { modules: { spotifySeconds: Number(el.value) } }); el.blur(); toast('Affichage de la musique mis à jour'); }
    else if (el.id === 'chatSeconds') { await api('settings', { modules: { chatSeconds: Number(el.value) } }); el.blur(); toast('Durée des messages mise à jour'); }
    else if (el.id === 'liveOp') { await api('settings', { modules: { liveOpacity: Number(el.value) / 100 } }); clean(el); }
    else if (el.dataset.game) await api('settings', { chatGames: { [el.dataset.game]: el.checked } });
    else if (el.id === 'regieOn') await api('regie', { enabled: el.checked });
    else if (el.id === 'primaryOnly') await api('regie', { primaryOnly: el.checked });
    else if (el.dataset.target) await api('regie', { [el.dataset.target]: el.checked });
    else if (el.closest('#rules')) {
      const tr = el.closest('tr');
      const k = el.dataset.k;
      const v = k === 'enabled' ? el.checked : k === 'delayMs' ? Math.round(Number(el.value) * 1000) : el.value;
      await api('regie', { rules: [{ id: tr.dataset.rule, [k]: v }] });
      $('rules').dataset.html = '';
      el.blur();
    } else if (el.id === 'mapPool') { await api('settings', { chatGames: { mapPool: list(el.value) } }); clean(el); }
    else if (el.id === 'publicHost') { localStorage.setItem('publicHost', el.value.trim().replace(/\/+$/, '')); renderNightbot(); }
  } catch (err) {
    toast(`Échec : ${err.message}`);
  }
});

$('testForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('testText').value.trim();
  if (!text) return;
  await api('testMessage', { text, role: $('testRole').value, name: $('testRole').value === 'streamer' ? S?.streamerName : 'test' });
  $('testText').value = '';
  clean($('testText'));
});
$('simForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await api('regie', { simulate: $('simApp').value.trim() });
  clean($('simApp'));
});
$('manualForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('shareCode').value.trim();
  if (code && !/^CS[A-Za-z0-9]{42}$/.test(code)) return toast('Le code doit commencer par CS et faire 44 caractères');
  await api('settings', { manual: { dpi: $('dpi').value, aspectLabel: $('aspect').value, monitor: $('monitor').value, crosshairShareCode: code } });
  clean($('dpi'), $('aspect'), $('monitor'), $('shareCode'));
  toast('Enregistré');
});
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'r') {
    e.preventDefault();
    api('regie', { enabled: !R?.enabled });
  }
});

const DEMO = [['premier', 'Premier live'], ['faceit', 'Faceit live'], ['freezetime', 'Freezetime (pronos)'], ['kill', '+1 kill'], ['round3k', 'Round à 3 kills'], ['spectate', 'Mort · spectate'], ['mismatch', 'Mauvais compte'], ['gameover', 'Fin de map'], ['menu', 'Menu']];
$('demoBtns').innerHTML = DEMO.map(([k, l]) => `<button data-demo="${k}">${l}</button>`).join('');

const watchUpdate = mountUpdateBar(api);
const watchStreamer = mountStreamer(api);
function connect() {
  const es = new EventSource('/events?regie=1');
  watchBuild(es);
  watchUpdate(es);
  es.addEventListener('state', (ev) => { const s = JSON.parse(ev.data); watchStreamer(s); renderState(s); });
  es.addEventListener('regie', (ev) => renderRegie(JSON.parse(ev.data)));
  es.addEventListener('tunnel', (ev) => renderTunnel(JSON.parse(ev.data)));
  es.onerror = () => { es.close(); setTimeout(connect, 2000); };
}
connect();
renderNightbot();
setInterval(renderNightbot, 60_000);

// ---------- Onglet chat en direct (à droite) ----------
const chatUi = mountChat($('chatSide'), { onClose: () => setChat(false) });
function setChat(open) {
  document.body.classList.toggle('chat-open', open);
  $('chatTab').setAttribute('aria-expanded', String(open));
  localStorage.setItem('chatOpen', open ? '1' : '0');
  if (open) { chatUnseen = 0; $('chatTabN').textContent = ''; chatUi.scrollToBottom(); }
}
let chatUnseen = 0;
$('chatTab').addEventListener('click', () => setChat(true));
const chatSaved = localStorage.getItem('chatOpen');
// Petit écran : le chat couvre toute la page, il reste fermé au premier passage
setChat(chatSaved ? chatSaved !== '0' : innerWidth > 900);
// Compteur sur l'onglet fermé
new EventSource('/events?chat=1').addEventListener('chat', (ev) => {
  const d = JSON.parse(ev.data);
  if (d.type === 'msg' && !document.body.classList.contains('chat-open')) { chatUnseen++; $('chatTabN').textContent = chatUnseen > 99 ? '99+' : String(chatUnseen); }
});
