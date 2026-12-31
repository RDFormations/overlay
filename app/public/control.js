// Page Réglages : ce qu'on change entre deux lives. Les actions du live sont dans live.js.
import { ofMonth } from '/shared/season.js';
import { $, all, api, clean, cur, esc, fill, html, onChange, onClick, RULE_TXT, setText, start, streamerOn, toast } from './admin.js';
import { mountSound } from './sound.js';
import { withGoals } from '/shared/banners.js';
import { mountTabs } from './tabs.js';
import { STYLES, PALETTES, colorWarnings } from '/shared/themes.js';
import { NB, STATIC, nbText, nbMessage } from '/shared/nightbot-commands.js';

mountTabs($('tabs'));
const list = (v) => v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const pick = (el, v) => { if (document.activeElement !== el) el.value = String(v); };

// ---------- Écran, thème, bandeau, musique ----------
$('styles').innerHTML = STYLES.map((t) => `<button data-style-id="${t.id}"><img src="styles/${t.id}.jpg" alt="" width="480" height="270"><span>${t.label}</span><span class="hint">${t.note}</span></button>`).join('');
let palFor = null;
function renderPalettes(s) {
  if (palFor !== s.style) {
    palFor = s.style;
    $('palTitle').textContent = `Couleurs du style ${STYLES.find((t) => t.id === s.style).label}`;
    $('themes').innerHTML = [...PALETTES[s.style], { id: 'perso', label: 'Mes couleurs', note: 'Tu les choisis', colors: [] }].map((t) => `<button data-palette-id="${t.id}"><span class="sw" aria-hidden="true">${t.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${t.label}</b><span class="hint">${t.note}</span></button>`).join('');
  }
  for (const b of all('[data-palette-id]')) b.setAttribute('aria-pressed', String(b.dataset.paletteId === s.palette));
  const c = s.customColors;
  $('themes').querySelector('[data-palette-id=perso] .sw').innerHTML = [c.bg, c.accent, c.faceit, c.text].map((x) => `<i style="background:${x}"></i>`).join('');
  $('ownColors').hidden = s.palette !== 'perso';
  for (const el of all('[data-color]')) if (document.activeElement !== el) el.value = c[el.dataset.color];
  $('colorWarn').textContent = colorWarnings(s.style, c).join(' ') || 'Les couleurs se lisent bien. Les teintes intermédiaires se calculent toutes seules.';
}
// Le sélecteur de couleur envoie beaucoup de valeurs : on garde la dernière, l'overlay suit en direct
let colorT = null;
document.addEventListener('input', (e) => {
  const el = e.target.closest?.('[data-color]');
  if (!el) return;
  clearTimeout(colorT);
  colorT = setTimeout(() => api('settings', { customColors: { [el.dataset.color]: el.value } }).catch((x) => toast(x.message)), 120);
});
function renderScreen(s) {
  for (const b of all('[data-style-id]')) b.setAttribute('aria-pressed', String(b.dataset.styleId === s.style));
  renderPalettes(s);
  for (const el of all('[data-module]')) el.checked = s.modules?.[el.dataset.module] !== false;
  for (const el of all('[data-scene-text]')) fill(el, s.scenes?.[el.dataset.sceneText]);
  for (const el of all('[data-banner]')) {
    const v = s.banner?.[el.dataset.banner];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.tagName === 'SELECT') pick(el, v);
  }
  renderBanners(s.banner, s.goals.list, s.last, s.streak);
  renderOptions(s); renderAlert(s.audience); renderGoals(s); renderPredictions(s.predictions); renderSeason(s.games); renderAnim(s.transition);
  $('autoAccount').checked = s.autoAccount;
  $('mergeAccounts').checked = s.mergeAccounts;
  pick($('transition'), s.transition?.style || 'bandes');
  pick($('spotifySeconds'), s.modules?.spotifySeconds || 0);
  pick($('firstDelay'), s.modules?.firstDelay ?? 3);
  pick($('chatSeconds'), s.modules?.chatSeconds || 0);
  const t = s.spotify;
  $('songTxt').textContent = s.modules?.spotify === false && !s.modules?.youtube ? 'Coupé' : t ? `${t.playing ? 'En lecture' : 'En pause'} : ${t.title}${t.artist ? ` · ${t.artist}` : ''}` : 'Rien en lecture';
  fill($('liveOp'), Math.round((s.modules?.liveOpacity ?? 0.5) * 100));
  $('liveOpOut').textContent = `${$('liveOp').value} %`;
  $('liveOp').disabled = s.modules?.liveFade === false;
}
// Réglages simples : data-opt="chemin" (shared/options.js)
function renderOptions(s) {
  for (const el of all('[data-opt]')) { const v = s.options[el.dataset.opt]; if (el.type === 'checkbox') el.checked = !!v; else fill(el, v); }
  const L = s.last || {};
  $('lastTxt').textContent = `Dernier follow : ${L.follow?.name || 'pas encore connu (compte Twitch à connecter)'} · Dernier sub : ${L.sub?.name || 'pas encore vu, il arrive par le chat'}`;
  const y = s.loyalty;
  $('loyTxt').textContent = y.right || y.lives ? `${y.right} badge${y.right > 1 ? 's' : ''} de pronos · ${y.lives} badge${y.lives > 1 ? 's' : ''} de présence` : 'Aucun badge gagné pour l’instant';
  const r = s.rewards;
  const on = ['message', 'emote', 'music'].filter((k) => s.options[`rewards.${k}.on`]);
  $('rewTxt').textContent = !r.connected ? 'Compte Twitch pas encore connecté' : !r.ready ? 'Il manque un droit' : !on.length ? 'Prêt : active une récompense' : `${on.length} récompense${on.length > 1 ? 's' : ''} active${on.length > 1 ? 's' : ''}`;
  $('rewHint').textContent = !r.connected || !r.ready ? 'Connecte (ou reconnecte) ton compte Twitch une fois. Ta chaîne doit être affiliée ou partenaire.' : 'Les demandes à valider sont sur la page Live, et sur ton téléphone.';
  for (const el of all('[data-rerr]')) {
    const k = el.dataset.rerr;
    const t = !s.options[`rewards.${k}.on`] ? '' : k === 'music' && !r.spotify ? 'Connecte d’abord ton compte Spotify : sans lui, chaque demande est remboursée.' : r.errors[k] || '';
    el.hidden = !t; el.textContent = t;
  }
}
const ALERT_KEYS = { follow: 'follow', sub: 'subAlert', raid: 'raidAlert', bits: 'bitsAlert' };
const alertKind = (el) => el.closest('[data-kind]').dataset.kind;
function renderAlert(a) {
  for (const el of all('[data-alert]')) {
    const v = a.alerts[alertKind(el)][el.dataset.alert];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.tagName === 'SELECT') pick(el, v);
    else fill(el, v);
  }
  $('followTxt').textContent = !a.connected ? 'Compte pas encore connecté' : !a.canFollows ? 'Il manque un droit' : 'Prêt';
  $('followHint').textContent = !a.connected ? 'Connecte ton compte pour voir les follows et le nombre de viewers.' : !a.canFollows ? 'Reconnecte ton compte Twitch une fois : l’appli a besoin d’un nouveau droit pour voir tes follows.' : a.error || (a.followers != null ? `${a.followers} follows sur ta chaîne` : '');
}
// ---------- Objectifs, prédictions, saison, animation ----------
function renderGoals(s) {
  const c = s.goalsConfig;
  const a = s.audience || {};
  html($('goalAcc'), s.accounts.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join(''));
  for (const g of s.goals.list) {
    const card = document.querySelector(`[data-goal-id="${g.id}"]`);
    for (const el of card.querySelectorAll('[data-goal]')) {
      const v = c[g.id][el.dataset.goal];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.tagName === 'SELECT') { if (document.activeElement !== el) el.value = v || (el.dataset.goal === 'place' ? 'plus' : s.accounts[0]?.id); }
      else fill(el, el.type === 'number' ? v || '' : v);
    }
    const why = g.id === 'premier' ? 'Rang pas encore reçu de Leetify'
      : !a.connected ? 'Compte Twitch pas encore connecté'
      : g.id === 'subs' ? (!a.canSubs ? 'Il manque un droit : reconnecte ton compte Twitch' : a.subsError || 'En attente de Twitch')
      : !a.canFollows ? 'Il manque un droit : reconnecte ton compte Twitch' : a.error || 'En attente de Twitch';
    card.querySelector('[data-goal-now]').textContent = g.value == null ? why : `${g.value.toLocaleString('fr-FR')}${g.target ? ` sur ${g.target.toLocaleString('fr-FR')} · ${g.pct} %` : ' en ce moment'}`;
    card.querySelector('[data-goal-from]').disabled = g.value == null;
  }
  pick($('goalEvery'), s.goals.every);
}
function renderPredictions(p) {
  for (const el of all('[data-pred]')) {
    const v = p[el.dataset.pred];
    if (el.type === 'checkbox') el.checked = !!v; else if (el.tagName === 'SELECT') pick(el, v); else fill(el, v);
  }
  $('predTxt').textContent = !p.connected ? 'Compte Twitch pas encore connecté' : !p.ready ? 'Il manque un droit' : p.current ? `En cours : ${p.current.title}` : p.on ? 'Prêt pour la prochaine map' : 'Coupées';
  $('predHint').textContent = !p.connected || !p.ready ? 'Connecte (ou reconnecte) ton compte Twitch une fois. Ta chaîne doit être affiliée ou partenaire.' : p.last?.text || 'Ta chaîne doit être affiliée ou partenaire.';
}
function renderSeason(G) {
  const se = G.season || {};
  $('seasonOn').checked = !!se.on;
  $('seasonTxt').textContent = se.on ? `Saison ${ofMonth(se.id) || 'en cours'}` : 'Coupée : les points restent pour toujours';
  $('seasonLast').textContent = se.last ? `Podium ${ofMonth(se.last.id)} : ${se.last.top.map((x, i) => `${i + 1}. ${x.user} ${x.pts}`).join(' · ')}` : '';
}
function renderAnim(t) {
  $('animTxt').textContent = t?.shared ? 'Animation fluide en place : la source commune est ouverte dans ton logiciel.' : 'La source commune n’est pas installée : l’animation est coupée en deux quand la scène change. Le bouton l’ajoute à tes scènes en un clic.';
  $('animLink').hidden = !!t?.shared;
}
function renderBanners(b, goals, last, streak) {
  const box = $('bannerList');
  const ids = b.items.map((x) => x.id).join();
  if (box.dataset.ids !== ids) {
    box.dataset.ids = ids;
    box.innerHTML = b.items.map((x, i) => `<fieldset class="bn" data-id="${esc(x.id)}"><legend>Bandeau ${i + 1}</legend>
      <label class="tog"><input type="checkbox" data-bk="on"> Dans la rotation</label>
      <div class="row2">
        <label class="field">Texte du haut<input data-bk="title" maxlength="28" placeholder="exemple : Suis-moi sur Insta"></label>
        <label class="field">Commande à taper (vide = aucune)<input data-bk="command" maxlength="17" placeholder="exemple : !insta"></label>
        <label class="field">Ligne du bas, sans commande<input data-bk="text" maxlength="36" placeholder="exemple : Live tous les soirs à 21 h"></label>
        <label class="field">Réponse de Nightbot<input data-bk="reply" maxlength="380" autocomplete="off" placeholder="exemple : Mon Insta : https://…"></label>
      </div>
      <div class="btns"><button data-bshow="${esc(x.id)}">Voir</button><button data-bcopy="${esc(x.id)}">Copier pour le chat</button><button data-bdel="${esc(x.id)}" class="danger">Supprimer</button></div></fieldset>`).join('');
  }
  for (const x of b.items) {
    const f = box.querySelector(`[data-id="${CSS.escape(x.id)}"]`);
    for (const el of f.querySelectorAll('[data-bk]')) if (el.type === 'checkbox') el.checked = x.on; else fill(el, x[el.dataset.bk]);
    f.querySelector('[data-bk=text]').disabled = !!x.command;
    f.querySelector('[data-bk=reply]').disabled = !x.command;
    f.querySelector('[data-bshow]').disabled = !x.title;
    f.querySelector('[data-bcopy]').disabled = !x.command || !x.reply;
  }
  const tour = withGoals(b, goals, last, streak);
  const n = tour.items.filter((x) => x.on && x.title).length;
  $('bannerTxt').textContent = !tour.on ? 'Coupés' : !n ? 'Aucun bandeau dans la rotation : écris au moins un texte du haut.' : n === 1 ? 'Un seul bandeau dans la rotation.'
    : b.every ? `${n} bandeaux tournent : un à chaque passage, puis le suivant. Chacun revient toutes les ${n * b.every} minutes.` : `${n} bandeaux tournent, un nouveau toutes les ${b.seconds} secondes.`;
  $('bannerAdd').disabled = b.items.length >= 8;
}
$('liveOp').addEventListener('input', (e) => { $('liveOpOut').textContent = `${e.target.value} %`; });

// ---------- Comptes et saisies ----------
function renderManual(s) {
  const m = s.manual || {};
  fill($('dpi'), m.dpi);
  fill($('aspect'), m.aspectLabel);
  fill($('monitor'), m.monitor);
  fill($('shareCode'), m.crosshairShareCode);
  const c = s.config;
  html($('cfgInfo'), c
    ? `<h3>Lu dans les fichiers CS2</h3><p class="hint">Fichier écrit le ${new Date(c.readAt).toLocaleString('fr-FR')}${Date.now() - Date.parse(c.readAt) > 86400000 ? ' · plus de 24 h : tape <b>host_writeconfig</b> dans la console CS2' : ''}</p>
       <p>${c.video?.width ? `${c.video.width}x${c.video.height} · ${c.video.hz ?? '?'} Hz` : 'Résolution inconnue'} · sens ${c.sensitivity ?? '?'}${m.edpi ? ` · ${m.edpi} eDPI` : ''}<br>Viseur : ${esc(c.crosshair?.styleName || 'inconnu')}</p>`
    : '<h3>Fichiers CS2</h3><p class="hint">Pas lus. Vérifie le dossier dans Configuration → CS2, puis tape host_writeconfig dans la console CS2.</p>');
}

// ---------- Clips ----------
function renderClips(c) {
  $('clipsOn').checked = c.on;
  pick($('clipsMin'), c.min);
  $('clipsMin').disabled = !c.on;
  $('clipsTxt').textContent = c.connected ? 'Compte connecté' : 'Compte pas encore connecté';
  $('clipsLast').textContent = c.busy ? 'Clip en cours…' : c.error || c.last?.text || '';
}

// ---------- Jeux et points ----------
function renderGames(G) {
  const cfg = cur.S?.chatGamesConfig || {};
  for (const el of all('[data-game]')) el.checked = !!cfg[el.dataset.game];
  fill($('mapPool'), (cfg.mapPool || []).join(', '));
  for (const el of all('[data-rule]')) if (el.matches('input')) fill(el, cfg.pointsRules?.[el.dataset.rule] ?? '');
  renderBoard(G);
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
  const body = rows || `<tr><td colspan="5" class="hint">${board.length ? 'Aucun pseudo ne correspond' : 'Personne pour l\'instant. Les points arrivent au premier prono réglé.'}</td></tr>`;
  html($('board'), body);
  $('boardCount').textContent = G.players ? `${G.players} joueur${G.players > 1 ? 's' : ''}${G.players > board.length ? ` · ${board.length} premiers affichés` : ''}` : '';
}

$('boardFilter').addEventListener('input', () => renderBoard(lastG));

function renderAccounts(s) {
  const tb = $('accounts');
  if (tb.contains(document.activeElement) || tb.dataset.dirty === '1') return;
  const rows = (s.accounts || []).map((a) => accRow(a.label, a.id, a.steam64 || '', a.faceitNickname || '')).join('');
  html(tb, rows);
}
const accRow = (label, id, steam, faceit) => `<tr>
  <td><input aria-label="Nom affiché" value="${esc(label)}" data-f="label"></td>
  <td><input aria-label="Id" value="${esc(id)}" data-f="id"></td>
  <td><input aria-label="Steam64" value="${esc(steam)}" data-f="steam64" inputmode="numeric" pattern="\\d{17}"></td>
  <td><input aria-label="Pseudo Faceit" value="${esc(faceit)}" data-f="faceitNickname"></td>
  <td><button data-rm>Retirer</button></td></tr>`;

// ---------- Régie ----------
function renderRegie(r) {
  $('regieOn').checked = r.enabled;
  $('primaryOnly').checked = r.primaryOnly;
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

  const tb = $('rules');
  if (!tb.contains(document.activeElement)) {
    const rows = r.rules.map((x) => `<tr class="${x.enabled ? '' : 'off'}" data-rule="${x.id}">
      <td>${x.manual ? '—' : `<input type="checkbox" aria-label="Activer : ${esc(x.label)}" data-k="enabled" ${x.enabled ? 'checked' : ''}>`}</td>
      <td>${esc(x.label)}</td>
      <td><input list="obsScenes" aria-label="Scène OBS pour ${esc(x.label)}" data-k="obs" value="${esc(x.obs)}"></td>
      <td><input list="slScenes" aria-label="Scène Streamlabs pour ${esc(x.label)}" data-k="streamlabs" value="${esc(x.streamlabs)}"></td>
      <td>${x.manual ? '—' : `<input type="number" min="0" step="0.5" aria-label="Délai en secondes" data-k="delayMs" value="${x.delayMs / 1000}">`}</td></tr>`).join('');
    html(tb, rows);
  }
  fill($('whitelist'), r.whitelist.join(', '));
  fill($('privateApps'), r.privateApps.join(', '));
  fill($('ignoreApps'), (r.ignoreApps || []).join(', '));
  $('log').innerHTML = r.log.map((l) => `<li><time>${esc(l.t)}</time>${esc(l.text)}</li>`).join('') || '<li class="hint">Rien pour l\'instant</li>';
}

// ---------- Nightbot ----------
// ---------- Scènes ----------
const SCENE_URLS = [
  ['Jeu', 'jeu', 'au-dessus de la capture du jeu'],
  ['Fin de map', 'finmap', 'même chose que Jeu'],
  ['Bureau', 'bureau', 'au-dessus de la capture d’écran'],
  ['Privé', 'prive', 'écran opaque, webcam dans le cadre'],
  ['BRB', 'brb', 'écran opaque, pas de webcam'],
  ['Navigateur', 'web', 'au-dessus de la capture de fenêtre du navigateur'],
  ['Full cam', 'cam', 'au-dessus de la webcam en 1920 × 1080'],
  ['Prélive', 'prelive', 'écran opaque avec compte à rebours'],
  ['Fin', 'fin', 'écran opaque avec résumé du live et remerciements'],
];
function renderScenes() {
  const base = `${location.origin}/overlay.html`;
  $('sceneList').innerHTML = SCENE_URLS.map(([name, id, note]) => {
    const url = `${base}?scene=${id}`;
    return `<tr><td><b>${esc(name)}</b><div class="hint">${esc(note)}</div></td><td><code>${esc(url)}</code></td><td class="btns"><button data-copy="${esc(url)}">Copier</button><a href="/preview.html?scene=${id}" target="_blank" rel="noopener">Aperçu</a></td></tr>`;
  }).join('') + (() => {
    const url = `${location.origin}/transition.html`;
    return `<tr><td><b>Animation</b><div class="hint">la même source dans toutes les scènes, tout en haut</div></td><td><code>${esc(url)}</code></td><td class="btns"><button data-copy="${esc(url)}">Copier</button></td></tr>`;
  })();
}
renderScenes();
mountSound();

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
  if (t.mode === 'rapide' && t.state === 'on') msg += ' · ATTENTION : cette adresse change à chaque lancement, il faudra recoller les commandes dans Nightbot (sauf si ton compte Nightbot est connecté). Pour une adresse fixe, voir le README.';
  setText($('tunnelTxt'), msg);
  $('tunnelDot').classList.toggle('ok', t.state === 'on' && t.reachable !== false);
  $('tunnelCheck').hidden = !(t.state === 'on' && t.url);
  $('tunnelAgain').hidden = t.mode === 'aucun';
  const prev = tunnelUrl;
  tunnelUrl = t.url || '';
  $('publicHost').readOnly = !!tunnelUrl;
  if (tunnelUrl !== prev) renderNightbot();
}

// Deux façons d'ajouter une commande : la coller dans le chat, ou remplir le formulaire de nightbot.tv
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

// ---------- Compte Nightbot ----------
const names = (l) => `${l.length} (${l.join(', ')})`;
function renderNbAccount(n) {
  $('nbAccTxt').textContent = n.connected ? `Compte connecté${n.channel?.name ? ` : ${n.channel.name}` : ''}` : 'Compte pas encore connecté';
  $('nbSync').hidden = !n.connected;
  $('nbLink').textContent = n.connected ? 'Connexion Nightbot' : 'Connecter Nightbot';
  $('nbJoinTxt').hidden = !n.connected || n.channel?.joined !== false;
  const l = n.last;
  setText($('nbLast'), n.error || (!l ? '' : l.error ? l.error : [
    l.added.length && `Ajoutées : ${names(l.added)}`,
    l.updated.length && `Mises à jour : ${names(l.updated)}`,
    l.same && `Déjà bonnes : ${l.same}`,
    l.kept.length && `Pas touchées, car tu as déjà ton propre texte : ${names(l.kept)}`,
  ].filter(Boolean).join(' · ')));
}
const nbAction = async (b, name, body, wait) => {
  b.disabled = true;
  if (wait) $('nbLast').textContent = wait;
  try { renderNbAccount((await api(name, body)).nightbot); } catch (e) { $('nbLast').textContent = `Échec : ${e.message}`; } finally { b.disabled = false; }
};
api('nightbotStatus', { look: true }).then((r) => renderNbAccount(r.nightbot)).catch(() => {});

// ---------- Actions ----------
onClick({
  '#nbSync': (b) => nbAction(b, 'nightbotSync', { host: localStorage.getItem('publicHost') || '' }, 'Envoi en cours, environ 20 secondes…'),
  '#nbJoin': (b) => nbAction(b, 'nightbotJoin'),
  '#tunnelCheck': async () => { toast('Test en cours…'); await api('tunnelCheck', {}); },
  '#transTest': async () => { if (cur.S?.transition?.style === 'aucune') return toast('Choisis d’abord Bandes ou Volets'); await api('testTransition'); toast('Animation lancée sur l’overlay'); },
  '[data-atest]': async (b) => { await api('alertTest', { kind: b.dataset.atest }); toast('Alerte envoyée sur l’overlay'); },
  '[data-mtest]': async (b) => { await api('momentTest', { kind: b.dataset.mtest }); toast('Envoyé sur l’overlay'); },
  '[data-goal-from]': async (b) => { await api('settings', { goals: { fromNow: b.dataset.goalFrom } }); toast('La barre part de maintenant'); },
  '#colorReset': async () => { await api('settings', { customColors: { reset: true } }); toast('Couleurs de départ remises'); },
  '#bannerAdd': async () => {
    await api('settings', { banner: { add: true } });
    setTimeout(() => $('bannerList').querySelector('.bn:last-child [data-bk=title]')?.focus(), 300);
  },
  '[data-bshow]': async (b) => { await api('showModule', { module: 'banner', item: b.dataset.bshow }); toast('Bandeau affiché 8 s'); },
  '[data-bcopy]': async (b) => {
    const x = cur.S.banner.items.find((i) => i.id === b.dataset.bcopy);
    if (!x?.command || !x.reply) return toast('Il faut une commande et une réponse');
    await navigator.clipboard.writeText(`!addcom -cd=15 ${x.command} ${x.reply}`);
    toast('Copié : colle-le dans ton chat Twitch');
  },
  '[data-bdel]': async (b) => { if (confirm('Supprimer ce bandeau ?')) await api('settings', { banner: { remove: b.dataset.bdel } }); },
  '[data-copy]': async (b) => {
    if (b.dataset.copy.includes('PUBLIC_HOST')) { $('nbNoHost').scrollIntoView({ block: 'center' }); return toast('Rien copié : il manque l’adresse publique'); }
    await navigator.clipboard.writeText(b.dataset.copy);
    toast(b.closest('#sceneList') ? 'Adresse copiée' : b.hasAttribute('data-site') ? 'Copié : colle-le dans « Message » sur nightbot.tv' : 'Copié : colle-le dans ton chat Twitch');
  },
  '[data-style-id]': (b) => api('settings', { style: b.dataset.styleId }),
  '[data-palette-id]': (b) => api('settings', { palette: b.dataset.paletteId }),
  '#addFg': async () => {
    const app = cur.R?.foreground?.app;
    if (!app) return toast('Aucune fenêtre détectée');
    await api('regie', { whitelist: [...new Set([...(cur.R.whitelist || []), app])] });
    toast(streamerOn() ? 'Fenêtre ajoutée aux apps montrées' : `${app} ajouté aux apps montrées`);
  },
  '#saveLists': async () => {
    await api('regie', { whitelist: list($('whitelist').value), privateApps: list($('privateApps').value), ignoreApps: list($('ignoreApps').value) });
    clean($('whitelist'), $('privateApps'), $('ignoreApps'));
    toast('Listes enregistrées');
  },
  '#resetPts': async () => { if (confirm('Remettre tous les points des pronos à zéro ? Le classement entier sera effacé.')) { await api('resetPoints'); toast('Classement remis à zéro'); } },
  '[data-pts]': async (b) => {
    const login = b.closest('tr').dataset.login;
    if (b.dataset.pts !== 'del') return api('adjustPoints', { user: login, delta: Number(b.dataset.pts) });
    if (confirm(`Retirer ${login} du classement ?`)) await api('removePlayer', { user: login });
  },
  '#giveBtn': async () => {
    const user = $('giveUser').value.trim();
    const delta = Number($('giveDelta').value);
    if (!user || !delta) return toast('Il faut un pseudo et un nombre de points');
    await api('adjustPoints', { user, delta });
    $('giveUser').value = '';
    clean($('giveUser'), $('giveDelta'));
    toast(`${delta > 0 ? '+' : ''}${delta} pt${Math.abs(delta) > 1 ? 's' : ''} pour ${user}`);
  },
  '[data-rm]': (b) => { b.closest('tr').remove(); $('accounts').dataset.dirty = '1'; },
  '#addAcc': () => { $('accounts').insertAdjacentHTML('beforeend', accRow('Nouveau', '', '', '')); $('accounts').dataset.dirty = '1'; },
  '#saveAcc': async () => {
    const accounts = [...$('accounts').querySelectorAll('tr')].map((tr) => Object.fromEntries([...tr.querySelectorAll('input')].map((i) => [i.dataset.f, i.value.trim()])));
    const bad = accounts.find((a) => a.steam64 && !/^\d{17}$/.test(a.steam64));
    if (bad) return toast(`Steam64 de ${bad.label} : il faut 17 chiffres`);
    await api('settings', { accounts });
    delete $('accounts').dataset.dirty;
    $('accounts').dataset.html = '';
    toast('Comptes enregistrés');
  },
});

const save = async (el, body, msg) => { await api('settings', body); clean(el); if (el.type !== 'checkbox') el.blur(); if (msg) toast(msg); };
onChange({
  '[data-module]': (el) => save(el, { modules: { [el.dataset.module]: el.checked } }),
  '[data-scene-text]': (el) => save(el, { scenes: { [el.dataset.sceneText]: el.value } }, 'Texte mis à jour'),
  '[data-alert]': (el) => save(el, { [ALERT_KEYS[alertKind(el)]]: { [el.dataset.alert]: el.type === 'checkbox' ? el.checked : el.value } }, 'Alerte mise à jour'),
  '[data-goal]': (el) => save(el, { goals: { [el.closest('[data-goal-id]').dataset.goalId]: { [el.dataset.goal]: el.type === 'checkbox' ? el.checked : el.value } } }, 'Objectif mis à jour'),
  '[data-opt]': async (el) => { await api('options', { [el.dataset.opt]: el.type === 'checkbox' ? el.checked : el.value }); clean(el); if (el.type !== 'checkbox') el.blur(); toast('Enregistré'); },
  '#goalEvery': (el) => save(el, { goals: { every: Number(el.value) } }, 'Rotation mise à jour'),
  '[data-pred]': (el) => save(el, { predictions: { [el.dataset.pred]: el.type === 'checkbox' ? el.checked : el.value } }, 'Prédictions mises à jour'),
  '#seasonOn': (el) => save(el, { chatGames: { season: el.checked } }, el.checked ? 'Saisons activées' : 'Saisons coupées : les points restent'),
  '#autoAccount': (el) => save(el, { autoAccount: el.checked }),
  '#mergeAccounts': (el) => save(el, { mergeAccounts: el.checked }, 'Stats recalculées'),
  '[data-banner]': (el) => save(el, { banner: { [el.dataset.banner]: el.type === 'checkbox' ? el.checked : el.value } }, 'Bandeaux mis à jour'),
  '[data-bk]': (el) => save(el, { banner: { item: { id: el.closest('.bn').dataset.id, [el.dataset.bk]: el.type === 'checkbox' ? el.checked : el.value } } }, 'Bandeau mis à jour'),
  '#transition': (el) => save(el, { transition: el.value }, 'Animation mise à jour'),
  '#spotifySeconds': (el) => save(el, { modules: { spotifySeconds: Number(el.value) } }, 'Affichage de la musique mis à jour'),
  '#firstDelay': (el) => save(el, { modules: { firstDelay: Number(el.value) } }),
  '#chatSeconds': (el) => save(el, { modules: { chatSeconds: Number(el.value) } }, 'Durée des messages mise à jour'),
  '#liveOp': (el) => save(el, { modules: { liveOpacity: Number(el.value) / 100 } }),
  '#clipsOn': (el) => save(el, { clips: { on: el.checked } }),
  '#clipsMin': (el) => save(el, { clips: { min: Number(el.value) } }, 'Clips mis à jour'),
  '[data-game]': (el) => save(el, { chatGames: { [el.dataset.game]: el.checked } }),
  '#mapPool': (el) => save(el, { chatGames: { mapPool: list(el.value) } }, 'Maps mises à jour'),
  'input[data-rule]': (el) => save(el, { chatGames: { pointsRules: { [el.dataset.rule]: el.value } } }, 'Barème mis à jour'),
  '#regieOn': (el) => api('regie', { enabled: el.checked }),
  '#primaryOnly': (el) => api('regie', { primaryOnly: el.checked }),
  '[data-target]': (el) => api('regie', { [el.dataset.target]: el.checked }),
  '#rules [data-k]': async (el) => {
    const k = el.dataset.k;
    const v = k === 'enabled' ? el.checked : k === 'delayMs' ? Math.round(Number(el.value) * 1000) : el.value;
    await api('regie', { rules: [{ id: el.closest('tr').dataset.rule, [k]: v }] });
    $('rules').dataset.html = '';
    el.blur();
  },
  '#publicHost': (el) => { localStorage.setItem('publicHost', el.value.trim().replace(/\/+$/, '')); clean(el); return renderNightbot(); },
});

const onSubmit = (id, fn) => $(id).addEventListener('submit', async (e) => { e.preventDefault(); try { await fn(); } catch (err) { toast(`Échec : ${err.message}`); } });
onSubmit('testForm', async () => {
  const text = $('testText').value.trim();
  if (!text) return;
  const role = $('testRole').value;
  await api('testMessage', { text, role, name: role === 'streamer' ? cur.S?.streamerName : 'test' });
  $('testText').value = '';
  clean($('testText'));
});
onSubmit('simForm', async () => { await api('regie', { simulate: $('simApp').value.trim() }); clean($('simApp')); });
onSubmit('manualForm', async () => {
  const code = $('shareCode').value.trim();
  if (code && !/^CS[A-Za-z0-9]{42}$/.test(code)) return toast('Le code doit commencer par CS et faire 44 caractères');
  await api('settings', { manual: { dpi: $('dpi').value, aspectLabel: $('aspect').value, monitor: $('monitor').value, crosshairShareCode: code } });
  clean($('dpi'), $('aspect'), $('monitor'), $('shareCode'));
  toast('Enregistré');
});

start({
  state: (s) => { renderScreen(s); renderClips(s.clips); renderManual(s); renderGames(s.games || {}); renderAccounts(s); },
  regie: renderRegie,
  tunnel: renderTunnel,
});
renderNightbot();
setInterval(renderNightbot, 60_000);
