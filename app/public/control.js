// Page Réglages : ce qu'on change entre deux lives. Les actions du live sont dans live.js.
import { $, all, api, clean, cur, esc, fill, html, onChange, onClick, RULE_TXT, setText, start, streamerOn, toast } from './admin.js';
import { mountTabs } from './tabs.js';
import { THEMES } from '/shared/themes.js';

mountTabs($('tabs'));
const list = (v) => v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const pick = (el, v) => { if (document.activeElement !== el) el.value = String(v); };

// ---------- Écran, thème, bandeau, musique ----------
$('themes').innerHTML = THEMES.map((t) => `<button data-theme-id="${t.id}"><span class="sw" aria-hidden="true">${t.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${t.label}</b><span class="hint">${t.note}</span></button>`).join('');
function renderScreen(s) {
  for (const b of all('[data-theme-id]')) b.setAttribute('aria-pressed', String(b.dataset.themeId === s.theme));
  for (const el of all('[data-module]')) el.checked = s.modules?.[el.dataset.module] !== false;
  for (const el of all('[data-scene-text]')) fill(el, s.scenes?.[el.dataset.sceneText]);
  for (const el of all('[data-banner]')) {
    const v = s.banner?.[el.dataset.banner];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.tagName === 'SELECT') pick(el, v);
    else fill(el, v);
  }
  pick($('transition'), s.transition?.style || 'bandes');
  pick($('spotifySeconds'), s.modules?.spotifySeconds || 0);
  pick($('chatSeconds'), s.modules?.chatSeconds || 0);
  const t = s.spotify;
  $('songTxt').textContent = s.modules?.spotify === false ? 'Coupé' : t ? `${t.playing ? 'En lecture' : 'En pause'} : ${t.title}${t.artist ? ` · ${t.artist}` : ''}` : 'Rien en lecture dans Spotify';
  fill($('liveOp'), Math.round((s.modules?.liveOpacity ?? 0.5) * 100));
  $('liveOpOut').textContent = `${$('liveOp').value} %`;
  $('liveOp').disabled = s.modules?.liveFade === false;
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
  $('tunnelAgain').hidden = t.mode === 'aucun';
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
onClick({
  '#tunnelCheck': async () => { toast('Test en cours…'); await api('tunnelCheck', {}); },
  '#transTest': async () => { if (cur.S?.transition?.style === 'aucune') return toast('Choisis d’abord Bandes ou Volets'); await api('testTransition'); toast('Animation lancée sur l’overlay'); },
  '#bannerCmd': async () => {
    const { link, command } = cur.S?.banner || {};
    if (!link) return toast('Mets d’abord ton lien d’invitation Discord');
    await navigator.clipboard.writeText(`!addcom -cd=15 ${command} Rejoins le Discord : ${link}`);
    toast('Copié : colle-le dans ton chat Twitch');
  },
  '[data-copy]': async (b) => {
    if (b.dataset.copy.includes('PUBLIC_HOST')) { $('nbNoHost').scrollIntoView({ block: 'center' }); return toast('Rien copié : il manque l’adresse publique'); }
    await navigator.clipboard.writeText(b.dataset.copy);
    toast(b.closest('#sceneList') ? 'Adresse copiée' : b.hasAttribute('data-site') ? 'Copié : colle-le dans « Message » sur nightbot.tv' : 'Copié : colle-le dans ton chat Twitch');
  },
  '[data-theme-id]': (b) => api('settings', { theme: b.dataset.themeId }),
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

const DISCORD = /^(https?:\/\/)?(www\.)?(discord\.gg|discord\.com\/invite)\/[\w-]{2,64}\/?$/i;
const save = async (el, body, msg) => { await api('settings', body); clean(el); if (el.type !== 'checkbox') el.blur(); if (msg) toast(msg); };
onChange({
  '[data-module]': (el) => save(el, { modules: { [el.dataset.module]: el.checked } }),
  '[data-scene-text]': (el) => save(el, { scenes: { [el.dataset.sceneText]: el.value } }, 'Texte mis à jour'),
  '[data-banner]': (el) => {
    const v = el.value.trim();
    if (el.dataset.banner === 'link' && v && !DISCORD.test(v)) return toast('Ce n’est pas un lien d’invitation Discord (discord.gg/…)');
    return save(el, { banner: { [el.dataset.banner]: el.type === 'checkbox' ? el.checked : el.value } }, 'Bandeau mis à jour');
  },
  '#transition': (el) => save(el, { transition: el.value }, 'Animation mise à jour'),
  '#spotifySeconds': (el) => save(el, { modules: { spotifySeconds: Number(el.value) } }, 'Affichage de la musique mis à jour'),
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
