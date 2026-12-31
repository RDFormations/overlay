// Page Live : à garder ouverte pendant le stream. Chat, événements, scènes et actions rapides.
import { $, all, api, clean, cur, dur, esc, fill, hhmm, html, onChange, onClick, RULE_TXT, setText, start, streamerOn, toast } from './admin.js';
import { mountChat } from './chatpanel.js';
import { mountSound } from './sound.js';

mountChat($('chat'));
mountSound();
const mapName = (m) => String(m || '').replace(/^(de|cs)_/, '').replace(/^./, (c) => c.toUpperCase());

// ---------- En ce moment ----------
function renderStrip(s) {
  const g = s.game;
  const inGame = g?.map && g.activity !== 'menu';
  $('nowMapT').textContent = inGame ? mapName(g.map) : 'Game';
  const [a, b] = g?.playerTeam === 'T' ? [g?.score?.t, g?.score?.ct] : [g?.score?.ct, g?.score?.t];
  $('nowMap').textContent = !g ? 'CS2 fermé' : !inGame ? 'Au menu' : g.mapPhase === 'warmup' ? 'Échauffement' : `${a ?? 0} – ${b ?? 0}`;
  $('nowKda').textContent = inGame && g.me ? `${g.me.kills} / ${g.me.deaths} / ${g.me.assists}` : '—';
  $('nowView').textContent = s.audience?.viewers ?? '—';
  const p = s.playlist || {};
  $('plSum').textContent = p.url ? p.title || 'En place' : 'Aucune';
  $('plTxt').textContent = p.url ? `Donnée par !playlist : ${p.title || 'le lien seul (YouTube n’a pas donné le nom)'}` : 'Aucune playlist pour l’instant.';
  $('plClear').disabled = !p.url;
  $('nowSong').textContent = s.spotify?.playing ? `${s.spotify.title}${s.spotify.artist ? ` · ${s.spotify.artist}` : ''}` : '—';
  tick();
}
function tick() {
  const l = cur.S?.live;
  if (!l) return;
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(l.startedAt)) / 60_000));
  $('nowTimeT').textContent = l.by === 'prelive' ? 'Depuis le Prélive' : 'Appli lancée depuis';
  $('nowTime').textContent = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
  const left = l.preliveAt ? Math.ceil((Date.parse(l.preliveAt) - Date.now()) / 1000) : 0;
  $('countBox').hidden = !(left > 0 || cur.R?.applied === 'prelive');
  $('countTxt').textContent = left > 0 ? `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` : 'Aucun';
}
setInterval(tick, 1000);

// ---------- Scènes ----------
function renderRegie(r) {
  $('regieOn').checked = r.enabled;
  $('holdBanner').hidden = !(r.enabled && r.manualHold);
  const paused = r.pausedUntil && Date.parse(r.pausedUntil) > Date.now();
  $('pauseBtn').textContent = paused ? `En pause jusqu'à ${hhmm(r.pausedUntil)}` : 'Mettre l’auto en pause 15 min';
  $('pauseBtn').hidden = !r.enabled || r.manualHold;
  $('nowScene').textContent = r.applied ? RULE_TXT[r.applied] : '—';
  const order = ['prelive', 'game', 'cam', 'web', 'desktop', 'private', 'brb', 'fin', 'endmap', 'menu'];
  const list = [...r.rules].filter((x) => x.id !== 'menu').sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  html($('sceneBtns'), list.map((x) => `<button data-scene="${x.id}" aria-pressed="${r.applied === x.id || (x.id === 'game' && r.applied === 'menu')}">${RULE_TXT[x.id]}</button>`).join(''));
  const st = [r.obsStatus, r.streamlabsStatus];
  const w = !st.some((x) => x.enabled) ? 'Ni OBS ni Streamlabs n’est piloté : les boutons ne changent pas la scène. Active-le dans Réglages → Régie automatique.'
    : !st.some((x) => x.enabled && x.connected) ? 'OBS ou Streamlabs n’est pas connecté : ouvre-le, l’appli se reconnecte seule.' : '';
  $('sceneWarn').hidden = !w;
  $('sceneWarn').textContent = w;
  tick();
}

// ---------- Connexions ----------
function renderLinks() {
  const { S: s, R: r, T: t } = cur;
  if (!s || !r || !t) return;
  // [clé, nom, réglé, ok, texte]
  const target = (k, name, st) => [k, name, st.enabled, st.connected, !st.enabled ? 'Pas utilisé' : st.connected ? 'Connecté' : 'Déconnecté : vérifie qu’il est ouvert'];
  const cf = t.mode === 'aucun' ? 'Pas utilisé' : t.state === 'starting' ? 'Connexion…' : t.state !== 'on' ? t.error || 'Arrêté' : t.reachable === false ? 'Lancé, mais pas joignable depuis Internet' : t.reachable ? 'En ligne' : 'Lancé, vérification…';
  const rows = [
    ['tunnel', 'Cloudflare', t.mode !== 'aucun', t.state === 'on' && t.reachable !== false, cf],
    ['chat', 'Chat Twitch', !!s.twitchChannel, s.sources?.chat, !s.twitchChannel ? 'Chaîne pas réglée' : s.sources?.chat ? 'Connecté' : 'Déconnecté'],
    target('obs', 'OBS', r.obsStatus),
    target('streamlabs', 'Streamlabs', r.streamlabsStatus),
    ['spotify', 'Musique', s.modules?.spotify !== false || !!s.modules?.youtube, true, s.modules?.spotify === false && !s.modules?.youtube ? 'Coupé' : s.spotify ? 'Titre reçu' : 'Rien en lecture'],
  ];
  html($('links'), rows.map(([k, name, on, ok, txt]) => `<li><i class="dot ${!on ? 'off' : ok ? 'ok' : ''}" aria-hidden="true"></i><b>${name}</b><span>${esc(txt)}</span>${on ? `<button data-relaunch="${k}" aria-label="Relancer ${name}">Relancer</button>` : ''}</li>`).join(''));
  const bad = rows.filter(([, , on, ok]) => on && !ok).length;
  $('linkSum').textContent = bad ? `${bad} à vérifier` : 'OK';
  $('linkSum').classList.toggle('bad', bad > 0);
}

// ---------- Stats Leetify ----------
function renderStats(s) {
  const { waiting: w, last: l, at } = s.stats || {};
  const min = (t) => Math.max(0, Math.round((Date.now() - new Date(t)) / 60_000));
  const ago = (m) => (m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.floor(m / 60)} h` : `il y a ${Math.floor(m / 1440)} j`);
  $('statsTxt').textContent = w ? `Game sur ${mapName(w.map)} finie ${ago(min(w.since))} : ${w.queue === 'faceit' ? 'Faceit' : 'Leetify'} ne l’a pas encore.`
    : l?.map ? `Dernière Premier reçue : ${mapName(l.map)}${l.score ? ` ${l.score.join('-')}` : ''}${l.at ? `, ${ago(min(l.at))}` : ''}.${at ? ` Vérifié ${ago(min(at))}.` : ''}` : 'Aucune game Premier reçue pour l’instant.';
}

// ---------- Mode, compte, session ----------
function renderMode(s) {
  for (const b of all('[data-queue]')) b.setAttribute('aria-pressed', String(b.dataset.queue === s.queue));
  html($('account'), s.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.label)}${a.steam64 ? '' : ' (Steam64 manquant)'}</option>`).join(''));
  if (document.activeElement !== $('account')) $('account').value = s.activeAccount?.id;
  const se = s.faceit?.session || {};
  $('sessionTxt').textContent = se.open ? `Ouverte · ${se.wins}-${se.losses}${se.eloDelta != null ? ` · ${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta} ELO` : ''}` : 'Fermée';
  $('sessionBtn').textContent = se.open ? 'Fermer la session' : 'Ouvrir la session';
  $('modeSum').textContent = s.queue === 'faceit' ? 'Faceit' : 'Premier';
  const bad = s.accountCheck?.matchesActive === false;
  $('mismatch').hidden = !bad;
  if (bad) {
    const other = s.accounts.find((a) => a.steam64 === s.accountCheck.gsiSteamid);
    setText($('mismatch'), streamerOn() ? 'CS2 tourne sur un autre compte que celui affiché.' : `CS2 tourne sur ${other ? other.label : 'un autre compte'}, pas sur ${s.activeAccount?.label}.`);
  }
}

// ---------- Délai ----------
function renderDelay(d) {
  const o = d.obs || {};
  $('delayTxt').textContent = d.restarting ? 'Redémarrage…' : d.seconds ? dur(d.seconds) : 'Aucun';
  fill($('delaySec'), d.preset || 30);
  for (const b of all('[data-delay]')) b.setAttribute('aria-pressed', String(Number(b.dataset.delay) === d.seconds));
  $('delayOn').textContent = d.seconds ? 'Changer le délai' : 'Ajouter le délai';
  $('delayOn').disabled = !!d.restarting;
  $('delayOff').disabled = !!d.restarting || !d.seconds;
  $('delayErr').hidden = !d.error;
  setText($('delayErr'), d.error || '');
  $('delayRestart').hidden = !d.needsRestart || d.restarting;
  if (d.error || d.needsRestart) $('delayBox').open = true;
  $('delayObs').textContent = !o.enabled ? (d.streamlabs ? '' : 'OBS est coupé dans la régie : le délai ne règle que l’appli, pas la vidéo.')
    : !o.connected ? 'OBS n’est pas connecté : le délai ne règle que l’appli, pas la vidéo. Reviens cliquer quand OBS est ouvert.'
    : `OBS est réglé sur ${o.delay ? dur(o.delay) : 'aucun délai'}${o.streaming ? ' · live en cours' : ' · hors live'}.${o.delay !== d.seconds ? ' Ce n’est pas le même que l’appli : clique à nouveau pour l’envoyer.' : ''}`;
  $('delaySl').hidden = !d.streamlabs;
  $('delaySl').textContent = `Streamlabs : à régler aussi à la main, l’appli ne peut pas le faire. Paramètres → Avancé → Délai du stream : ${d.seconds ? `active-le et mets ${d.seconds} secondes` : 'désactive-le'}. Si tu es en live, coupe et relance.`;
}
async function setDelay(n) {
  await api('setDelay', { seconds: n });
  clean($('delaySec'));
  toast(n ? `Délai : ${dur(n)}` : 'Délai retiré');
}

// ---------- Questions, défis, vote ----------
function renderAsks(G, rw = {}) {
  const items = [...(rw.pending || []).map((x) => ({ ...x, kind: 'reward', label: { message: 'Message', emote: 'Emote', music: 'Musique' }[x.kind] })), ...(G.questions || []).map((x) => ({ ...x, kind: 'q', label: 'Question' })), ...(G.defis || []).map((x) => ({ ...x, kind: 'defi', label: 'Défi' }))];
  html($('asks'), items.map((x) => `<li><span class="kind">${x.label}</span><p><b>${esc(x.user)}</b> ${esc(x.text)}</p><div class="btns"><button class="primary" data-mod="${x.kind}" data-id="${esc(x.id)}" data-act="show">Afficher</button><button data-mod="${x.kind}" data-id="${esc(x.id)}" data-act="drop">Refuser</button></div></li>`).join('') || '<li class="empty">Rien en attente. Les questions (!q), les défis (!defi) et les demandes en points de chaîne arrivent ici.</li>');
  $('askN').hidden = !items.length;
  $('askN').textContent = items.length;
  html($('shownQ'), G.question ? `<div class="shown"><span>À l'écran au menu : <b>${esc(G.question.user)}</b> ${esc(G.question.text)}</span><button data-clear="q">Retirer</button></div>` : '');
  html($('shownD'), G.defi ? `<div class="shown"><span>Défi en cours : ${esc(G.defi.text)}</span><button data-clear="defi">Terminer</button></div>` : '');
  const v = G.vote || {};
  const top = Object.entries(v.counts || {}).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `${mapName(m)} ${n}`).join(' · ');
  $('voteTxt').textContent = v.open ? `Ouvert · ${v.total} vote${v.total > 1 ? 's' : ''}${top ? ` · ${top}` : ''}` : 'Les viewers votent avec !vote et le nom de la map.';
  $('voteSum').textContent = v.open ? `Ouvert · ${v.total}` : 'Fermé';
  $('voteOpen').disabled = !!v.open;
  $('voteClose').disabled = !v.open;
}

// ---------- Prédiction Twitch ----------
function renderPred(p) {
  const c = p.current;
  const ask = c?.result === 'ask';
  const left = c ? Math.ceil((c.closeAt - Date.now()) / 60_000) : 0;
  $('predSum').textContent = ask ? 'Ta réponse' : c ? 'En cours' : p.on ? 'Prête' : 'Coupée';
  $('predSum').classList.toggle('bad', ask);
  if (ask) $('predBox').open = true;
  $('predTxt').textContent = ask ? `« ${c.title} » : la game s’est arrêtée avant la fin. Quel est le résultat ?`
    : c?.result ? `« ${c.title} » : résultat ${c.at > Date.now() ? 'envoyé après le délai du stream' : 'en cours d’envoi'}.`
    : c ? `« ${c.title} » · ${left > 0 ? `votes ouverts, encore ${left} min environ` : 'votes fermés'}. Elle se termine toute seule à la fin de la map.`
    : p.last?.text || (!p.connected ? 'Compte Twitch pas encore connecté.' : !p.ready ? 'Il manque un droit : reconnecte ton compte Twitch.' : 'Pas de prédiction en cours.');
  $('predRun').hidden = !c;
  $('predOpen').hidden = !!c || !p.ready;
  $('predOpen').disabled = p.busy;
}

// ---------- Événements ----------
const TYPE = { sub: 'Sub', gift: 'Cadeau', raid: 'Raid', bits: 'Bits', reward: 'Points', first: 'Nouveau', streak: 'Fidèle', game: 'Game', clip: 'Clip', follow: 'Follow', prediction: 'Prédiction' };
let events = [];
let filter = localStorage.getItem('feedFilter') || 'all';
function renderFeed() {
  const todo = events.filter((e) => e.thank && !e.done).length;
  $('feedN').hidden = $('feedAll').hidden = !todo;
  $('feedN').textContent = todo;
  document.title = `${todo ? `(${todo}) ` : ''}Live · Overlay CS2`;
  for (const b of all('[data-feed]')) b.setAttribute('aria-pressed', String(b.dataset.feed === filter));
  const list = events.filter((e) => (filter === 'todo' ? e.thank && !e.done : filter === 'game' ? ['game', 'clip', 'prediction'].includes(e.type) : true)).reverse();
  html($('feed'), list.map((e) => `<li class="t-${e.type}${e.done ? ' done' : ''}">
    <span class="kind">${TYPE[e.type] || ''}</span><time>${hhmm(e.ts)}</time>
    <p>${e.user ? `<b>${esc(e.user)}</b> ` : ''}${esc(e.text)}${e.message ? `<q>${esc(e.message)}</q>` : ''}</p>
    ${e.url ? `<div class="go"><a class="btn" href="${esc(e.url)}" target="_blank" rel="noopener">Voir</a>${e.editUrl ? `<a href="${esc(e.editUrl)}" target="_blank" rel="noopener">Couper</a>` : ''}</div>` : ''}
    ${e.thank ? `<button data-seen="${esc(e.id)}" data-done="${e.done ? '' : '1'}">${e.done ? 'Remettre' : 'Vu'}</button>` : ''}</li>`).join('')
    || `<li class="empty">${filter === 'todo' ? 'Tout le monde est remercié.' : filter === 'game' ? 'Pas encore de game ni de clip pendant ce live.' : 'Rien pour l’instant. Subs, cadeaux, raids, bits et nouveaux viewers arrivent ici.'}</li>`);
}

// ---------- Actions ----------
onClick({
  '#appRestart': async () => {
    if (!confirm('Redémarrer l’appli ?\n\nL’overlay disparaît environ 3 secondes. Tes réglages et tes points sont gardés, et ton live continue.')) return;
    const r = await api('restart');
    toast(r.restarting ? 'Redémarrage…' : 'Ferme la fenêtre noire de l’overlay et relance « Overlay CS2 »');
  },
  '[data-scene]': (b) => api('regie', { scene: b.dataset.scene }),
  '#pauseBtn': () => api('regie', { pause: 15 }),
  '#resumeBtn': () => api('regie', { resume: true }),
  '#showRecap': async () => { await api('showRecap'); toast('Récap affiché 20 s'); },
  '#plSave': async () => { const v = $('plUrl').value.trim(); if (!v) return toast('Colle d’abord le lien'); await api('playlistSet', { url: v }); $('plUrl').value = ''; clean($('plUrl')); toast('!playlist est à jour'); },
  '#plClear': async () => { await api('playlistSet', { url: '' }); toast('Playlist retirée'); },
  '#showBoard': async () => { if (!cur.S?.lastScoreboard) return toast('Pas encore de tableau : il arrive après une game'); await api('showScoreboard'); toast('Tableau affiché 12 s'); },
  '#countStart': async () => { const m = cur.S?.scenes?.preliveMinutes || 10; await api('prelive', { minutes: m }); toast(`Compte à rebours : ${m} min`); },
  '#countAdd': async () => { const at = Date.parse(cur.S?.live?.preliveAt) || 0; await api('prelive', { minutes: Math.max(0, at - Date.now()) / 60_000 + 5 }); toast('5 minutes de plus'); },
  '#countStop': async () => { await api('prelive', { minutes: 0 }); toast('Compte à rebours retiré'); },
  '[data-queue]': (b) => api('settings', { queue: b.dataset.queue }),
  '#sessionBtn': () => api(cur.S?.faceit?.session?.open ? 'sessionClose' : 'sessionOpen'),
  '#refreshBtn': async (b) => {
    b.disabled = true;
    $('statsOut').textContent = 'Vérification…';
    try { $('statsOut').textContent = (await api('refresh')).text; } catch (e) { $('statsOut').textContent = e.message; } finally { b.disabled = false; }
  },
  '[data-delay]': (b) => { $('delaySec').value = b.dataset.delay; return setDelay(Number(b.dataset.delay)); },
  '#delayOn': () => setDelay(Number($('delaySec').value)),
  '#delayOff': () => setDelay(0),
  '#restartStream': async () => { if (confirm('Couper et relancer le live OBS maintenant ? Les viewers verront une coupure, et Twitch peut compter un nouveau live si elle dure trop.')) await api('restartStream'); },
  '[data-mod=reward]': (b) => api('rewardDecide', { id: b.dataset.id, ok: b.dataset.act === 'show' }),
  '[data-mod]': (b) => api('moderate', { kind: b.dataset.mod, id: b.dataset.id, action: b.dataset.act }),
  '[data-clear]': (b) => api('clearShown', { kind: b.dataset.clear }),
  '[data-pend]': async (b) => {
    const what = { win: 'Donner la victoire et distribuer les points ?', loss: 'Donner la défaite et distribuer les points ?', cancel: 'Annuler la prédiction ? Chacun récupère ses points.' }[b.dataset.pend];
    if (confirm(what)) await api('predictionEnd', { result: b.dataset.pend });
  },
  '#predOpen': async () => { const r = await api('predictionOpen'); toast(r.predictions.last?.text || 'Demande envoyée'); },
  '#voteOpen': () => api('mapVote', { open: true, seconds: 60 }),
  '#voteClose': () => api('mapVote', { open: false }),
  '[data-seen]': (b) => api('eventDone', { id: b.dataset.seen, done: !!b.dataset.done }),
  '#feedAll': () => api('eventDone', { id: 'all' }),
  '[data-feed]': (b) => { filter = b.dataset.feed; localStorage.setItem('feedFilter', filter); renderFeed(); },
});
$('shoutForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('shout', { login: $('shoutLogin').value }); $('shoutLogin').value = ''; clean($('shoutLogin')); toast('Chaîne présentée à l’écran'); } catch (err) { toast(`Échec : ${err.message}`); }
});
onChange({
  '#regieOn': (el) => api('regie', { enabled: el.checked }),
  '#account': (el) => api('settings', { activeAccountId: el.value }),
});

start({
  state: (s) => { renderStrip(s); renderStats(s); renderMode(s); renderDelay(s.delay || {}); renderAsks(s.games || {}, s.rewards); renderPred(s.predictions || {}); renderLinks(); },
  regie: (r) => { renderRegie(r); renderLinks(); },
  tunnel: renderLinks,
  feed: (list) => { events = list; renderFeed(); },
}, '&feed=1');
