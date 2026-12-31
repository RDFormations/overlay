import { mountStreamer, setText } from './streamer.js';
import { watchBuild, mountNews, mountUpdateBar } from './updates.js';
import { mountTabs } from './tabs.js';
mountTabs(document.getElementById('tabs'), { pager: true });
// Page Configuration : lit la config (sans les secrets), l'enregistre, lance les actions.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function api(name, body = {}) {
  const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.ok === false) throw new Error(out.error || `erreur ${r.status}`);
  return out;
}
function toast(msg) {
  const t = $('toast');
  setText(t, msg);
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2200);
}
function out(id, text, err = false) {
  setText($(id), text);
  $(id).classList.toggle('err', err);
}
// Bouton occupé pendant une action
async function busy(btn, fn) {
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'En cours…';
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = label; }
}

// ---------- chargement ----------
let C = null;
const toClear = new Set();
async function load() {
  const r = await api('configGet');
  C = r.config;
  $('twitchChannel').value = C.twitchChannel;
  $('streamerName').value = C.streamerName;
  $('cs2CfgDir').value = C.cs2CfgDir;
  $('cs2GsiDir').value = C.cs2GsiDir;
  $('obsUrl').value = C.obs.url;
  $('tUrl').value = C.tunnel.url;
  $('tExe').value = C.tunnel.exe;
  $('port').value = C.port;
  $('publicPort').value = C.publicPort;
  $('slHost').value = C.streamlabs.host;
  $('slPort').value = C.streamlabs.port;
  $('slBrowser').value = C.browser;
  showRemote();
  renderSlUrls();
  $('updRepo').value = C.update.repo;
  $('updBranch').value = C.update.branch;
  $('updAuto').checked = C.update.auto;
  for (const el of document.querySelectorAll('input[type=password]')) el.value = '';
  toClear.clear();
  const sets = { faceitApiKey: C.faceitApiKey, leetifyApiKey: C.leetifyApiKey, 'streamlabs.token': C.streamlabs.token, 'obs.password': C.obs.password, 'tunnel.token': C.tunnel.token, 'update.token': C.update.token };
  for (const el of document.querySelectorAll('[data-set]')) {
    const on = sets[el.dataset.set];
    el.textContent = on ? 'rempli' : 'vide';
    el.classList.toggle('on', on);
  }
  for (const r2 of document.querySelectorAll('input[name=tMode]')) r2.checked = r2.value === C.tunnel.mode;
  showFixe();
  setText($('cfExe'), C.tunnel.exe ? `Trouvé : ${C.tunnel.exe}` : 'Pas encore installé (nécessaire pour l’adresse fixe ou temporaire).');
  const isWin = C.platform === 'win32';
  $('detect').hidden = !isWin;
  $('cfInstall').hidden = !isWin;
  const notes = [];
  if (r.demo) notes.push('Mode démo : cette page s’affiche, mais rien ne s’enregistre. Lance « Overlay CS2 » (pas Demo.bat) pour configurer.');
  if (!r.supervised) notes.push('L’appli ne pourra pas redémarrer toute seule : après « Enregistrer », ferme la fenêtre de l’overlay et relance-la.');
  $('notice').hidden = !notes.length;
  setText($('notice'), notes.join(' '));
  $('save').disabled = !!r.demo;
  renderTunnel(r.tunnel);
  loadBackups();
}

function showFixe() {
  const mode = document.querySelector('input[name=tMode]:checked')?.value || 'aucun';
  $('fixeSteps').hidden = mode !== 'fixe';
}
document.addEventListener('change', (e) => { if (e.target.name === 'tMode') showFixe(); });

// ---------- enregistrer ----------
function collect() {
  const v = (id) => $(id).value;
  const patch = {
    twitchChannel: v('twitchChannel'),
    streamerName: v('streamerName'),
    cs2CfgDir: v('cs2CfgDir'),
    cs2GsiDir: v('cs2GsiDir'),
    faceitApiKey: v('faceitApiKey'),
    leetifyApiKey: v('leetifyApiKey'),
    obs: { url: v('obsUrl'), password: v('obsPassword') },
    streamlabs: { token: v('slToken'), host: v('slHost'), port: v('slPort') },
    port: v('port'),
    publicPort: v('publicPort'),
    update: { auto: $('updAuto').checked, repo: v('updRepo'), branch: v('updBranch'), token: v('updToken') },
    tunnel: { mode: document.querySelector('input[name=tMode]:checked')?.value || 'aucun', url: v('tUrl'), token: v('tToken'), exe: v('tExe') },
    clear: [...toClear],
  };
  return patch;
}

async function waitForRestart(origin = location.origin, page = 'setup.html') {
  setText($('saveMsg'), 'Redémarrage de l’appli…');
  await new Promise((r) => setTimeout(r, 1500));
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${origin}/state.json`, { cache: 'no-store' });
      if (r.ok) { location.href = `${origin}/${page}`; return; }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  setText($('saveMsg'), 'L’appli ne répond plus : relance « Overlay CS2 ».');
}

$('save').addEventListener('click', () => busy($('save'), async () => {
  try {
    const patch = collect();
    const r = await api('configSave', patch);
    toast('Enregistré');
    const newPort = Number(patch.port) || C.port;
    if (r.restarting) await waitForRestart(newPort !== C.port ? `http://127.0.0.1:${newPort}` : location.origin);
    else { setText($('saveMsg'), 'Enregistré. Ferme la fenêtre de l’overlay et relance-la pour appliquer.'); await load(); }
  } catch (e) {
    setText($('saveMsg'), `Échec : ${e.message}`);
  }
}));

for (const b of document.querySelectorAll('[data-clear]')) {
  b.addEventListener('click', () => {
    toClear.add(b.dataset.clear);
    const tag = document.querySelector(`[data-set="${b.dataset.clear}"]`);
    if (tag) { tag.textContent = 'sera effacé'; tag.classList.remove('on'); }
    toast('Effacé à l’enregistrement');
  });
}

// ---------- CS2 ----------
$('detect').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try {
    const r = await api('detectCs2');
    if (r.gsiDir) $('cs2GsiDir').value = r.gsiDir;
    if (r.cfgDir) $('cs2CfgDir').value = r.cfgDir;
    out('cs2Out', [`Steam : ${r.steam}`, r.gsiDir ? `CS2 : ${r.gsiDir}` : 'CS2 introuvable : remplis le dossier à la main.', r.cfgDir ? `Réglages : ${r.cfgDir}` : 'Réglages CS2 introuvables (lance CS2 une fois).', 'Clique « Enregistrer » en bas pour garder ces dossiers.'].join('\n'), !r.gsiDir);
  } catch (err) { out('cs2Out', err.message, true); }
}));
$('writeGsi').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try {
    const r = await api('writeGsi');
    out('cs2Out', `Fichier écrit : ${r.file}\nRelance CS2 pour qu’il le lise.`);
  } catch (err) { out('cs2Out', err.message, true); }
}));

// ---------- Streamlabs ----------
function showRemote() {
  const raw = $('slHost').value.trim().replace(/^[a-z]+:\/\//i, '');
  let h = '';
  try { h = new URL(`http://${(raw.match(/:/g) || []).length > 1 && !raw.startsWith('[') ? `[${raw}]` : raw}`).hostname; } catch {}
  const own = (C?.ownAddresses || []).includes(h); // l'adresse de ce PC sur le réseau (192.168…)
  $('slOwn').hidden = !own;
  $('slRemote').hidden = !h || own || ['127.0.0.1', 'localhost', '[::1]'].includes(h);
}
$('slHost').addEventListener('input', showRemote);
// Adresse complète collée (ws://hôte:port/… ou hôte:port) : on range l'hôte et le port dans leur case
$('slHost').addEventListener('change', () => {
  const m = /^(?:(?:ws|http):\/\/)?(\[[^\]\s]+\]|[^:/\s]+):(\d{1,5})(?:\/(?:api\/websocket\/?)?)?$/i.exec($('slHost').value.trim());
  if (m) { $('slHost').value = m[1]; $('slPort').value = m[2]; }
  showRemote();
});
$('slDefault').addEventListener('click', () => { $('slHost').value = '127.0.0.1'; $('slPort').value = 59650; showRemote(); toast('Pense à enregistrer'); });
$('slTest').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  out('slTestOut', 'Connexion…');
  try {
    const r = await api('slTest', { host: $('slHost').value, port: $('slPort').value, token: $('slToken').value });
    out('slTestOut', `OK  Streamlabs répond sur ${r.host}:${r.port}\nScènes : ${r.scenes.join(', ') || 'aucune'}\nPense à enregistrer si tu as changé quelque chose.`);
  } catch (err) { out('slTestOut', err.message, true); }
}));
function renderSlUrls() {
  $('slUrls').innerHTML = [['Jeu', 'jeu'], ['Fin de map', 'finmap'], ['Bureau', 'bureau'], ['Privé', 'prive'], ['BRB', 'brb'], ['Prélive', 'prelive'], ['Fin', 'fin'], ['Navigateur', 'web'], ['Full cam', 'cam'], ['Animation, dans toutes les scènes']].map(([n, id]) => {
    const url = `http://127.0.0.1:${C.port}/${id ? `overlay.html?scene=${id}` : 'transition.html'}`;
    return `<li><b>${n}</b><code>${url}</code><button type="button" data-copy-url="${url}">Copier</button></li>`;
  }).join('');
}
$('slUrls').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy-url]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copyUrl); toast('Copié'); } catch { toast('Copie impossible : sélectionne l’adresse à la main'); }
});
// Demande adresse, port et jeton, teste, et ne rend la main que si ça répond. null = annulé.
// `force` : laisse continuer sans connexion (sauvegarde des fichiers seulement)
function askStreamlabs(why, { force = false } = {}) {
  const dlg = $('slAsk');
  $('slAskWhy').textContent = why;
  $('askHost').value = $('slHost').value || '127.0.0.1';
  $('askPort').value = $('slPort').value || 59650;
  $('askToken').value = $('slToken').value;
  $('askToken').placeholder = C.streamlabs.token ? 'déjà enregistré : laisse vide pour le garder' : 'colle le jeton ici';
  out('askErr', '');
  $('askGo').textContent = 'Continuer';
  dlg.showModal();
  (C.streamlabs.token || $('askToken').value ? $('askGo') : $('askToken')).focus();
  return new Promise((resolve) => {
    let failed = false;
    const done = (v) => { dlg.close(); dlg.querySelector('form').onsubmit = null; dlg.oncancel = null; $('askCancel').onclick = null; resolve(v); };
    $('askCancel').onclick = () => done(null);
    dlg.oncancel = (e) => { e.preventDefault(); done(null); };
    dlg.querySelector('form').oninput = () => { failed = false; $('askGo').textContent = 'Continuer'; };
    dlg.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const c = { host: $('askHost').value, port: $('askPort').value, token: $('askToken').value };
      if (failed && force) return done(c);
      busy($('askGo'), async () => {
        try {
          const r = await api('slTest', c);
          $('slHost').value = r.host; $('slPort').value = r.port; showRemote();
          return c;
        } catch (err) { out('askErr', err.message, true); return null; }
      }).then((ok) => {
        if (ok) return done(ok);
        if (force) { failed = true; $('askGo').textContent = 'Copier les fichiers seulement'; }
      });
    };
  });
}
// La connexion vient d'être enregistrée par le serveur : la page doit le montrer
function connSaved(c) {
  if (!c.token && !C.streamlabs.token) return;
  C.streamlabs.token = true;
  $('slToken').value = '';
  const tag = document.querySelector('[data-set="streamlabs.token"]');
  tag.textContent = 'rempli'; tag.classList.add('on');
}
$('slRun').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const mode = document.querySelector('input[name=slMode]:checked')?.value || 'nouvelle';
  if (mode === 'ecraser' && !confirm('Écraser les scènes Jeu, Fin de map, Bureau, Privé, BRB, Prélive, Fin, Navigateur et Full cam de ta collection actuelle ?\n\nUne sauvegarde est faite juste avant, et tu peux la restaurer plus bas.')) return;
  if (mode === 'audio' && !confirm('Séparer le son par application ?\n\n« Audio du bureau » sera coupé dans Streamlabs, sinon tout s’entendrait en double. Seuls CS2, Discord, Spotify et ton navigateur passeront sur le stream, avec ton micro. À faire hors live.')) return;
  const conn = await askStreamlabs('Une sauvegarde de tes scènes est faite avant. Streamlabs doit être ouvert.');
  if (!conn) return;
  return busy(btn, async () => {
    out('slOut', mode === 'audio' ? 'Sauvegarde, puis création des pistes de son… (Streamlabs doit être ouvert)' : mode === 'eco' ? 'Sauvegarde, puis réglage des sources… (Streamlabs doit être ouvert)' : mode === 'animation' ? 'Sauvegarde, puis ajout de l’animation… (Streamlabs doit être ouvert)' : 'Sauvegarde, puis création des scènes… (Streamlabs doit être ouvert)');
    try {
      await api('options', { 'web.browser': $('slBrowser').value });
      const r = await api('setupStreamlabs', { mode, ...conn });
      out('slOut', [`Sauvegarde : ${r.backup}`, ...r.report.map((l) => `OK  ${l}`), ...r.warn.map((l) => `!!  ${l}`)].join('\n'));
      toast(mode === 'audio' ? 'Pistes de son prêtes' : mode === 'eco' ? 'Sources réglées' : mode === 'animation' ? 'Animation ajoutée' : 'Scènes Streamlabs prêtes');
    } catch (err) { out('slOut', err.message, true); }
    connSaved(conn); // testée juste avant : elle est enregistrée même si la suite échoue
    loadBackups();
  });
});
$('slBackup').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const conn = await askStreamlabs('Pour sauvegarder tes scènes. Rien n’est modifié dans Streamlabs.', { force: true });
  if (!conn) return;
  return busy(btn, async () => {
  try {
    const r = await api('slBackup', conn);
    if (!r.note) connSaved(conn);
    out('slOut', `Sauvegarde faite : ${r.name}\n(${r.contents.join(', ')})${r.note ? `\n${r.note}` : ''}`);
  } catch (err) { out('slOut', err.message, true); }
  loadBackups();
  });
});

const when = (iso) => { try { return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' }); } catch { return iso; } };
const LABELS = { manuel: 'manuelle', 'avant-nouvelle': 'avant nouvelle collection', 'avant-completer': 'avant compléter', 'avant-ecraser': 'avant écraser', 'avant-animation': 'avant animation', 'avant-eco': 'avant économie de GPU', 'avant-audio': 'avant séparation du son', 'avant-restauration': 'avant restauration' };
async function loadBackups() {
  try {
    const { backups } = await api('slBackups');
    $('backups').innerHTML = backups.length
      ? backups.slice(0, 15).map((b) => `<li><span class="when">${esc(when(b.date))}</span><span class="hint">${esc(LABELS[b.label] || b.label)} · ${esc(b.contents.join(', '))}</span>${b.restorable ? `<button type="button" data-restore="${esc(b.name)}">Restaurer</button>` : '<span class="hint" style="margin-left:auto">instantané seul, non restaurable</span>'}</li>`).join('')
      : '<li class="hint">Aucune sauvegarde pour l’instant.</li>';
  } catch {}
}
$('backups').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-restore]');
  if (!b) return;
  if (!confirm('Restaurer cette sauvegarde ?\n\nStreamlabs doit être complètement fermé. L’état actuel sera sauvegardé avant.')) return;
  await busy(b, async () => {
    try {
      const r = await api('slRestore', { name: b.dataset.restore });
      out('slOut', `Restauré : ${r.restored}\nÉtat d’avant gardé dans : ${r.safety || '—'}\nTu peux rouvrir Streamlabs.`);
    } catch (err) { out('slOut', err.message, true); }
  });
  loadBackups();
});

// ---------- Compte Twitch (clips) ----------
let twTimer = null;
function renderTwitch(t) {
  const missing = [!t.follows && 'voir tes follows', !t.subs && 'lire ton nombre de subs', !t.predictions && 'gérer les prédictions', !t.rewards && 'gérer ses récompenses en points de chaîne'].filter(Boolean);
  state('twState', t.connected, t.connected ? `connecté${t.login ? ` : ${t.login}` : ''}` : t.pending ? 'en attente de ton accord' : 'pas connecté');
  $('twSetup').hidden = t.connected && !missing.length && !t.pending;
  $('twDisconnect').hidden = !t.connected;
  $('twSet').textContent = t.clientId ? 'rempli' : 'vide';
  $('twSet').classList.toggle('on', t.clientId);
  $('twPending').hidden = !t.pending;
  if (t.pending) { $('twCode').textContent = t.pending.userCode; $('twLink').href = t.pending.url; }
  if (t.error) out('twOut', t.error, true);
  else if (t.connected && missing.length) out('twOut', `Les clips marchent. Il manque le droit de ${missing.join(', de ')} : clique « Connecter mon compte Twitch » et valide le nouveau code. Pas besoin de recoller l’ID client.`, !t.follows);
  else if (t.connected) out('twOut', 'C’est prêt. Le nombre de kills se choisit dans Réglages → Clips.');
  clearTimeout(twTimer);
  if (t.pending) twTimer = setTimeout(loadTwitch, 2000);
}
async function loadTwitch() {
  try { renderTwitch((await api('twitchStatus')).twitch); } catch { twTimer = setTimeout(loadTwitch, 4000); }
}
$('twConnect').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  out('twOut', '');
  try { renderTwitch((await api('twitchConnect', { clientId: $('twClientId').value })).twitch); $('twClientId').value = ''; } catch (err) { out('twOut', err.message, true); }
}));
$('twDisconnect').addEventListener('click', async () => {
  if (!confirm('Déconnecter ton compte Twitch ? Les clips, les alertes de follow, le nombre de viewers, les objectifs subs et follows et les prédictions s’arrêtent.')) return;
  try { const r = await api('twitchDisconnect'); out('twOut', ''); renderTwitch(r.twitch); } catch (err) { out('twOut', err.message, true); }
});
loadTwitch();

// ---------- Compte Nightbot ----------
function renderNb(n) {
  state('nbState', n.connected, n.connected ? `connecté${n.channel?.name ? ` : ${n.channel.name}` : ''}` : 'pas connecté');
  $('nbSetup').hidden = n.connected;
  $('nbDone').hidden = !n.connected;
  $('nbRedirect').textContent = n.redirect;
  for (const el of document.querySelectorAll('[data-nbset]')) { el.textContent = n.app ? 'rempli' : 'vide'; el.classList.toggle('on', n.app); }
  out('nbOut', n.error || (n.connected ? 'C’est prêt. Clique « Envoyer les commandes ».' : ''), !!n.error);
}
$('nbCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('nbRedirect').textContent); toast('Copié'); } catch { toast('Copie impossible : sélectionne l’adresse à la main'); } });
$('nbConnect').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try { location.href = (await api('nightbotConnect', { clientId: $('nbId').value, clientSecret: $('nbSecret').value })).url; } catch (err) { out('nbOut', err.message, true); }
}));
$('nbDisconnect').addEventListener('click', async () => {
  if (!confirm('Déconnecter ton compte Nightbot ? Les commandes déjà envoyées restent dans Nightbot.')) return;
  try { renderNb((await api('nightbotDisconnect')).nightbot); } catch (err) { out('nbOut', err.message, true); }
});
api('nightbotStatus', { look: true }).then((r) => renderNb(r.nightbot)).catch(() => {});

// ---------- Compte Spotify ----------
function renderSp(n) {
  state('spState', n.connected, n.connected ? 'connecté' : 'pas connecté');
  $('spSetup').hidden = n.connected;
  $('spDisconnect').hidden = !n.connected;
  $('spRedirect').textContent = n.redirect;
  $('spSet').textContent = n.clientId ? 'rempli' : 'vide';
  $('spSet').classList.toggle('on', n.clientId);
  out('spOut', n.error || (n.connected ? 'C’est prêt. Active la récompense dans Réglages → Points de chaîne.' : ''), !!n.error);
}
$('spCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('spRedirect').textContent); toast('Copié'); } catch { toast('Copie impossible : sélectionne l’adresse à la main'); } });
$('spConnect').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try { location.href = (await api('spotifyConnect', { clientId: $('spClientId').value })).url; } catch (err) { out('spOut', err.message, true); }
}));
$('spDisconnect').addEventListener('click', async () => {
  if (!confirm('Déconnecter Spotify ? Les demandes de musique seront remboursées.')) return;
  try { renderSp((await api('spotifyDisconnect')).spotify); } catch (err) { out('spOut', err.message, true); }
});
api('spotifyStatus').then((r) => renderSp(r.spotify)).catch(() => {});

// ---------- Téléphone ----------
let phone = null;
function hideCode() { $('phCode').textContent = '••••••••'; $('phShow').textContent = 'Voir le code'; $('phShow').dataset.on = ''; }
function renderPhone(p) {
  phone = p;
  state('phState', p.running, !p.on ? 'coupé' : p.running ? `prêt${p.phones ? ` · ${p.phones} connecté${p.phones > 1 ? 's' : ''}` : ''}` : 'arrêté');
  $('phToggle').textContent = p.on ? 'Couper l’accès' : 'Activer';
  $('phToggle').classList.toggle('primary', !p.on);
  $('phOn').hidden = !p.on;
  $('phUrls').innerHTML = p.addresses.map((ip) => `<code>http://${esc(ip)}:${p.port}</code>`).join('') || '<p class="hint">Ce PC n’est sur aucun réseau pour l’instant.</p>';
  if (document.activeElement !== $('phPort')) $('phPort').value = p.port;
  out('phOut', p.error, true);
}
const phoneSet = async (b) => { try { renderPhone((await api('phoneSet', b)).phone); hideCode(); return true; } catch (e) { out('phOut', e.message, true); } };
$('phToggle').addEventListener('click', (e) => busy(e.currentTarget, () => phoneSet({ on: !phone?.on })).then(() => phone && renderPhone(phone)));
$('phShow').addEventListener('click', async () => {
  if ($('phShow').dataset.on) return hideCode();
  try { $('phCode').textContent = (await api('phoneCode')).code.replace(/(\d{4})/, '$1 '); $('phShow').textContent = 'Cacher'; $('phShow').dataset.on = '1'; } catch (e) { out('phOut', e.message, true); }
});
$('phNew').addEventListener('click', async () => { if (confirm('Changer le code ? Les téléphones déjà connectés devront taper le nouveau.')) { if (await phoneSet({ code: true })) toast('Nouveau code prêt'); } });
$('phPort').addEventListener('change', async () => { if (await phoneSet({ port: $('phPort').value })) toast('Port changé'); });
const loadPhone = () => api('phoneStatus').then((r) => renderPhone(r.phone)).catch(() => {});
loadPhone();
setInterval(() => { if (!document.hidden && !$('telephone').hidden) loadPhone(); }, 5000);

// ---------- cloudflared ----------
$('cfInstall').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  out('cfOut', 'Installation avec winget… (Windows peut demander une autorisation : accepte)');
  try {
    const r = await api('installCloudflared');
    $('tExe').value = r.exe;
    out('cfOut', `Installé : ${r.exe}`);
  } catch (err) { out('cfOut', err.message, true); }
}));
$('tunnelCheck').addEventListener('click', async () => { toast('Test en cours…'); await api('tunnelCheck').catch(() => {}); });

let tunnelMode = 'aucun';
let nbOn = false; // Nightbot connecté : ses commandes suivent la nouvelle adresse
$('tunnelAgain').addEventListener('click', async () => {
  if (tunnelMode === 'rapide' && !nbOn && !confirm('Relancer Cloudflare ?\n\nTon adresse est temporaire : elle va changer, et il faudra recopier les commandes dans Nightbot.')) return;
  try { await api('relaunch', { what: 'tunnel' }); toast('Relancé'); } catch (err) { toast(err.message); }
});

// ---------- états en direct ----------
function renderTunnel(t) {
  if (!t) return;
  let msg;
  if (t.mode === 'aucun') msg = 'Pas de tunnel en marche.';
  else if (t.state === 'on') msg = `Tunnel ${t.mode === 'fixe' ? 'fixe' : 'temporaire'} en ligne${t.url ? ` : ${t.url}` : ''}`;
  else if (t.state === 'starting') msg = 'Tunnel en cours de connexion…';
  else msg = `Tunnel en erreur : ${t.error || 'inconnue'}`;
  if (t.state === 'on' && t.reachable === true) msg += ' · joignable depuis Internet ✓';
  if (t.state === 'on' && t.reachable === false) msg += ' · pas joignable depuis Internet';
  setText($('tunnelTxt'), msg);
  $('tunnelDot').classList.toggle('ok', t.state === 'on' && t.reachable !== false);
  $('tunnelCheck').hidden = !(t.state === 'on' && t.url);
  $('tunnelAgain').hidden = t.mode === 'aucun';
  tunnelMode = t.mode;
}
function state(el, ok, text) {
  setText($(el), text);
  $(el).classList.toggle('ok', ok);
}
function renderState(s) {
  nbOn = !!s.nightbot?.connected;
  const src = s.sources || {};
  const chip = (ok, label) => `<span class="chip ${ok ? 'ok' : ''}">${label}</span>`;
  $('sources').innerHTML = [chip(src.gsi, 'CS2 (GSI)'), chip(src.chat, 'Chat Twitch'), chip(src.cs2Config, 'Config CS2'), chip(src.leetify, 'Leetify'), chip(src.faceit, 'Faceit')].join('');
  state('gsiState', !!src.gsi, src.gsi ? 'CS2 connecté' : 'CS2 : rien reçu (lance CS2)');
}
function renderRegie(r) {
  const sl = r.streamlabsStatus;
  const obs = r.obsStatus;
  if (sl) state('slState', sl.connected, sl.connected ? 'connecté' : sl.enabled ? (sl.error || 'déconnecté') : 'pilotage coupé dans Réglages');
  if (obs) state('obsState', obs.connected, obs.connected ? 'connecté' : obs.enabled ? (obs.error || 'déconnecté') : 'pilotage coupé dans Réglages');
}
const watchUpdate = mountUpdateBar(api);
const watchNews = mountNews(api);
const watchStreamer = mountStreamer(api);
function connect() {
  const es = new EventSource('/events?regie=1');
  watchBuild(es);
  watchUpdate(es); watchNews(es);
  es.addEventListener('state', (ev) => { const s = JSON.parse(ev.data); watchStreamer(s); renderState(s); });
  es.addEventListener('regie', (ev) => renderRegie(JSON.parse(ev.data)));
  es.addEventListener('tunnel', (ev) => renderTunnel(JSON.parse(ev.data)));
  es.onerror = () => { es.close(); setTimeout(connect, 2000); };
}

// ---------- système et mises à jour ----------
const short = (v) => (v?.sha ? `${v.sha.slice(0, 7)}${v.date ? ' · ' + new Date(v.date).toLocaleDateString('fr-FR') : ''}` : 'inconnue');
async function loadSystem() {
  try {
    const r = await api('systemGet');
    $('autostart').checked = r.system.autostart;
    $('autostart').disabled = !r.system.windows;
    $('desktopLnk').hidden = !r.system.windows;
    $('verLocal').textContent = short(r.version);
  } catch {}
}
$('autostart').addEventListener('change', async (e) => {
  try { await api('autostart', { on: e.target.checked }); out('sysOut', e.target.checked ? 'Démarrage automatique activé.' : 'Démarrage automatique retiré.'); }
  catch (err) { e.target.checked = !e.target.checked; out('sysOut', err.message, true); }
});
$('desktopLnk').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try { await api('desktopShortcut'); out('sysOut', 'Raccourci « Overlay CS2 » créé sur le Bureau.'); } catch (err) { out('sysOut', err.message, true); }
}));
$('updCheck').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  try {
    const r = await api('updateCheck');
    $('verRemote').textContent = short(r.latest);
    out('updOut', r.upToDate ? 'Tu as la dernière version.' : `Nouvelle version disponible : ${r.latest.message || r.latest.sha.slice(0, 7)}`);
  } catch (err) { out('updOut', err.message, true); }
}));
$('updRun').addEventListener('click', (e) => {
  if (!confirm('Mettre à jour maintenant ?\n\nTa configuration et tes réglages ne sont pas touchés, une copie est faite avant. L’appli redémarre ensuite (quelques secondes).')) return;
  return busy(e.currentTarget, async () => {
    out('updOut', 'Téléchargement et installation…');
    try {
      const r = await api('updateRun');
      out('updOut', `Mise à jour faite : ${r.written} fichier(s) remplacé(s), ${r.same} déjà à jour.\nCopie de sécurité : ${r.backup}`);
      if (r.restarting) await waitForRestart(location.origin, 'nouveautes.html');
    } catch (err) { out('updOut', `La mise à jour a échoué : ${err.message}`, true); }
  });
});

loadSystem();
load().catch((e) => { $('notice').hidden = false; setText($('notice'), `Impossible de lire la configuration : ${e.message}`); });
connect();
