import { ofMonth } from '/shared/season.js';
import { applyLook } from './look.js';
import { transition } from './trans.js';
import { openLink } from './link.js';
import { currentBanner, withGoals } from '/shared/banners.js';
import { watchBuild } from './updates.js';
// Overlay : reçoit l'état en direct (link.js) et met à jour des modules toujours présents dans le DOM.
// Rien ne bouge pendant un round, sauf le chiffre de kills.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => (n == null ? '—' : Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' '));
const signed = (x) => { const v = x == null ? null : Math.round(Number(x) * 10) / 10; return v == null ? '—' : v ? (v > 0 ? '+' : '') + v.toFixed(1) : '0.0'; };
const mapName = (m) => (m ? m.replace(/^de_|^cs_/, '').replace(/^./, (c) => c.toUpperCase()) : '—');
const params = new URLSearchParams(location.search);

// Une source Navigateur par scène : overlay.html?scene=jeu|finmap|bureau|prive|brb|prelive|fin|web|cam
// jeu et finmap : overlay de jeu. bureau : léger, sur capture d'écran.
// prive et brb : écran plein cadre opaque (rien de ce qui est dessous ne se voit, sauf la webcam en privé).
const SCENES = { web: 'web', navigateur: 'web', cam: 'cam', fullcam: 'cam', jeu: 'jeu', game: 'jeu', finmap: 'jeu', 'fin-de-map': 'jeu', bureau: 'bureau', desktop: 'bureau', prive: 'prive', private: 'prive', brb: 'brb', pause: 'brb', prelive: 'prelive', debut: 'prelive', starting: 'prelive', fin: 'fin', end: 'fin' };
const SCENE = SCENES[(params.get('scene') || 'jeu').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')] || 'jeu';
const AWAY = SCENE !== 'jeu';
const SOLO = SCENE === 'web' || SCENE === 'cam'; // navigateur seul, webcam plein écran : rien d'autre que le chat
const OPEN = ['brb', 'prelive', 'fin'].includes(SCENE); // plein cadre sans webcam : même base que BRB
document.body.classList.add(`sc-${SCENE}`);
if (OPEN) document.body.classList.add('sc-brb');
// BRB : chrono depuis l'affichage de la scène (coche « Actualiser quand la scène devient active »)
let sceneSince = Date.now();
addEventListener('obsSourceActiveChanged', (e) => { if (e.detail?.active) sceneSince = Date.now(); });

const cache = {};
function show(id, on) {
  $(id).classList.toggle('off', !on);
}
// Remplace le contenu seulement s'il a changé. swapKey change → petite animation de volet.
function put(id, html, swapKey) {
  const el = $(id);
  if (cache[id] === html) return;
  cache[id] = html;
  el.innerHTML = html;
  if (swapKey !== undefined && cache[id + ':k'] !== swapKey) {
    cache[id + ':k'] = swapKey;
    el.classList.remove('swap');
    void el.offsetWidth;
    el.classList.add('swap');
  }
}

const formHtml = (form) => `<div class="form">${form.map((x) => `<i class="${x}"></i>`).join('')}</div>`;

let prev = null;
let eco = false;
let gameoverAt = 0;

function screenOf(s) {
  const g = s.game;
  if (g?.map && g.mapPhase === 'gameover') return 'gameover';
  if (g?.map && g.activity !== 'menu') return 'live';
  return 'menu';
}

// ---------- animation entre les scènes ----------
// Jouée ici seulement si la source commune « Overlay CS2 · Animation » n'est pas installée (transition.html).
const HERE = { jeu: 'Jeu', bureau: 'Bureau', prive: 'Privé', brb: 'Pause', prelive: 'Bientôt', fin: 'Fin', web: 'Navigateur', cam: 'Cam' }[SCENE];
const trans = transition($('trans'));
let own = false; // l'animation est à nous
function onTransition(t) {
  const first = !prev;
  own = (!t?.shared || !window.obsstudio) && t?.style !== 'aucune'; // dans l'aperçu : toujours
  trans.update(own ? t : { ...t, style: 'aucune' });
  if (first && own && SCENE === 'brb' && window.obsstudio) trans.reveal(HERE); // source rechargée à l'affichage
}
// Scène changée à la main dans OBS ou Streamlabs : on découvre
addEventListener('obsSourceActiveChanged', (e) => { if (e.detail?.active && own) trans.reveal(HERE); });

function render(s) {
  onTransition(s.transition);
  const screen = screenOf(s);
  const g = s.game;
  const faceit = s.queue === 'faceit';
  const liveRound = g?.roundPhase === 'live';
  const mods = s.modules || { chat: true, cam: true, stats: true };
  eco = !!s.options?.['eco.on'] && (SCENE === 'jeu' || SCENE === 'bureau'); // en jeu : plus rien ne bouge en continu
  document.body.classList.toggle('eco', eco);
  const style = applyLook(s, params);
  if (SOLO) {
    show('demo', !!s.demo);
    const on = mods.chat && (SCENE === 'cam' || !!s.options?.['web.chat']);
    show('chat', on);
    renderChat(on ? liveMessages(s.chat || [], mods.chatSeconds) : [], 8);
    fitChat();
    prev = s;
    return;
  }
  // Transparence pendant que le streamer joue : round live, en vie, pas en spectate
  const playing = !AWAY && mods.liveFade !== false && screen === 'live' && liveRound && !g?.spectating && g?.me?.health !== 0;
  document.body.classList.toggle('playing', playing);
  document.body.style.setProperty('--live-op', String(mods.liveOpacity ?? 0.5));
  document.body.classList.toggle('menu', !AWAY && screen === 'menu');
  // ?bigcam=1 : seulement si la scène menu a sa propre webcam placée à 24,712 en 448×252
  document.body.classList.toggle('bigcam', params.get('bigcam') === '1');
  if (screen === 'gameover' && prev && screenOf(prev) !== 'gameover') gameoverAt = Date.now();

  // ----- cam
  const camOn = mods.cam && params.get('cam') !== '0' && !OPEN;
  show('cam', camOn);
  document.body.classList.toggle('nocam', !camOn);
  $('camName').textContent = s.streamerName || '';
  $('camAcc').textContent = faceit ? 'Faceit' : s.activeAccount?.label || '';

  const viewers = mods.viewers !== false ? s.audience?.viewers : null;
  $('camView').hidden = viewers == null;
  put('camView', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C6.5 5 2.6 9 1 12c1.600 3 5.500 7 11 7s9.400-4 11-7c-1.600-3-5.500-7-11-7zm0 11.500A4.500 4.500 0 1 1 12 7.500a4.500 4.500 0 0 1 0 9z"/></svg>${fmt(viewers)}`);

  renderFollow(s);
  renderBanner(s);
  renderSong(s);
  renderGoal(s);

  // ----- bandeaux discrets
  show('mismatch', !AWAY && screen === 'live' && s.accountCheck?.matchesActive === false && !g?.spectating);
  show('spec', !AWAY && screen === 'live' && !!g?.spectating);
  const rk = mods.deathKills !== false && s.game?.mode !== 'deathmatch' ? g?.me?.roundKills : null;
  $('specTxt').textContent = ['Mort', rk == null ? '' : `${rk} kill${rk > 1 ? 's' : ''}`, g?.spectatedName ? `regarde ${g.spectatedName}` : 'spectate'].filter(Boolean).join(' · ');
  show('demo', !!s.demo);

  // ----- rail
  const railOn = !AWAY && mods.stats && screen === 'live';
  show('rail', railOn);
  $('rail').classList.toggle('spec', !!g?.spectating);
  if (railOn) renderRail(s, faceit);
  // Style Compact : le bloc de stats est posé sur la cam, la musique et l'alerte montent d'autant
  const railLeft = style === 'compact';
  document.body.style.setProperty('--up', railLeft && railOn ? `${$('rail').offsetHeight + 6}px` : '0px');

  // ----- toast fin de round
  const t = s.toast;
  show('toast', !AWAY && !!t && screen === 'live');
  if (t) {
    const label = t.death ? t.kills : t.kills >= 5 ? 'ACE' : `${t.kills}K`;
    $('toast').classList.toggle('dead', !!t.death);
    put('toastIn', `<div class="tape" style="position:absolute;left:0;right:0;top:0;background:repeating-linear-gradient(-45deg,#0d0d0e 0 7px,transparent 7px 14px)"></div><span class="big">${label}</span><span class="t">${t.death ? `kill${t.kills > 1 ? 's' : ''} avant de mourir` : 'ce round'}</span><span class="t" style="margin-left:auto">${t.hs ? t.hs + ' HS' : ''}</span>`);
  }

  // ----- pronos / votes (jamais pendant un round live)
  renderProno(s, screen, liveRound);

  // ----- colonne de droite empilée : rail → toast → prono, puis le chat se réduit
  const column = AWAY ? { extra: 0, y: 0 } : stackRight(screen, railLeft);

  // ----- chat
  show('chat', mods.chat);
  const chatMax = { bureau: 4, prive: 9, brb: 11, prelive: 11, fin: 11 }[SCENE] ?? (screen === 'menu' ? 6 : column.extra > 0 ? 3 : 5);
  renderChat(liveMessages(s.chat || [], mods.chatSeconds), chatMax);
  fitChat(screen, column.y);

  // ----- fin de map
  const trig = s.games?.trigger;
  const recapOn = (SCENE === 'jeu' || SCENE === 'bureau') && !!s.recapVisible && !liveRound;
  show('recap', recapOn);
  if (recapOn) renderRecap(s.recap, s.recapAt);
  const boardOn = !recapOn && (SCENE === 'jeu' || SCENE === 'bureau') && !!s.lastScoreboard && !liveRound && (s.scoreboardVisible || trig?.module === 'scoreboard');
  show('board', boardOn);
  document.body.classList.toggle('board', (boardOn || recapOn) && screen === 'gameover');
  if (boardOn) renderBoard(s.lastScoreboard);
  show('pending', !AWAY && screen === 'gameover' && !boardOn && !recapOn && Date.now() - gameoverAt < 4000);
  if (screen === 'gameover' && !boardOn) setTimeout(() => show('pending', false), 4100);

  // ----- fiche de la dernière game (jamais en plein round, jamais par-dessus le tableau)
  const ficheOn = !['prelive', 'fin'].includes(SCENE) && trig?.module === 'fiche' && !!s.fiche && !liveRound && !boardOn && !recapOn;
  show('fiche', ficheOn);
  document.body.classList.toggle('fiche', ficheOn);
  if (ficheOn) renderFiche(s, trig.until);

  // ----- menu
  const menuOn = mods.stats && !ficheOn && (SCENE === 'prive' || SCENE === 'brb' || SCENE === 'prelive' || (SCENE === 'jeu' && screen === 'menu' && !boardOn && !recapOn));
  show('menu', menuOn);
  if (menuOn) renderMenu(s, faceit);

  // ----- badge compact (scène Bureau)
  show('badge', SCENE === 'bureau' && mods.stats);
  if (SCENE === 'bureau' && mods.stats) renderBadge(s, faceit);

  // ----- écran plein cadre (Privé, BRB)
  if (SCENE === 'prive' || OPEN) renderScene(s);
  if (SCENE === 'fin') { show('prono', false); renderCredits(s); }

  // ----- modules à la demande
  const popOn = SCENE !== 'fin' && !!trig && !['scoreboard', 'fiche', 'banner'].includes(trig.module) && !liveRound && !boardOn && !recapOn; // jamais par-dessus le tableau
  document.body.classList.toggle('pop', popOn);
  show('pop', popOn);
  if (popOn) renderPop(s, trig.module);

  // ----- pluie d'emotes
  const rain = s.games?.rain;
  if (rain && cache.rain !== rain.until && rain.emotes?.length) {
    cache.rain = rain.until;
    rainEmotes(rain.emotes);
  }

  prev = s;
}

// ---------- Alerte de follow ----------
let sourceActive = true; // OBS prévient quand la source n'est pas à l'écran : pas de son en double
addEventListener('obsSourceActiveChanged', (e) => { sourceActive = !!e.detail?.active; });
const ICONS = {
  follow: 'M12 21C5 15.500 2 12 2 8.200 2 5.300 4.300 3 7.100 3c2 0 3.800 1.100 4.900 2.900C13.100 4.100 14.900 3 16.900 3 19.700 3 22 5.300 22 8.200 22 12 19 15.500 12 21z',
  sub: 'M12 2.200l3 6.300 6.800.900-5 4.800 1.300 6.900L12 17.700l-6.100 3.400 1.300-6.900-5-4.800 6.800-.900z',
  raid: 'M3 9.500v5h3.500L15 20V4L6.500 9.500zM17 8.200v7.600c1.500-.700 2.500-2.100 2.500-3.800S18.500 8.900 17 8.200zM17 3.500v2.200c2.900.900 5 3.400 5 6.300s-2.100 5.400-5 6.300v2.200c4-.900 7-4.400 7-8.500s-3-7.600-7-8.500z',
  bits: 'M12 1.500L20.500 13 12 22.500 3.500 13zM12 6l-4.300 6.400L12 11.200l4.300 1.200z',
  message: 'M3 4h18v12.500H11.500L6 21v-4.500H3zM7 8.500v1.800h10V8.500zM7 12v1.800h7V12z',
  emote: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8.300 8a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zm7.400 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zM6.500 13.500h11a5.500 5.500 0 0 1-11 0z',
  music: 'M20 2.500v13.200a3.400 3.400 0 1 1-2.200-3.200V7.600l-8 1.700v8.600a3.400 3.400 0 1 1-2.200-3.200V5.200z',
  duel: 'M3 2.500l4 .600 6 6.500-2.400 2.400L4 6.500zM21 2.500l-.600 4L8.700 17.200l2 2-1.700 1.700-2.500-2.500L3.700 21 3 20.300l2.700-2.800-2.500-2.500 1.700-1.700 2 2L17 3.100zM15.300 13.500l2 2 2-2 1.700 1.700-2.500 2.500 2.500 2.600-.700.700-2.800-2.600-2.500 2.500-1.700-1.700 2-2-1.700-1.700z',
  shout: 'M3 9.500v5h3.500L15 20V4L6.500 9.500zM17 8.200v7.600c1.500-.700 2.500-2.100 2.500-3.800S18.500 8.900 17 8.200z',
  streak: 'M12.500 1.500c.600 4-4.700 6.200-6.300 10C4.300 16 7 22.500 12.200 22.500c4.800 0 7.800-3.400 7.800-7.400 0-3.600-2.300-5.200-3-8-1.300 1-1.900 2.300-1.900 3.900-1.700-2.500-1.300-6.400-2.600-9.500z',
  right: 'M12 1.500A10.500 10.500 0 1 0 12 22.500 10.500 10.500 0 0 0 12 1.500zm-1.600 15.300L5.800 12.200l2-2 2.600 2.600 5.900-5.900 2 2z',
  lives: 'M12 21C5 15.500 2 12 2 8.200 2 5.300 4.300 3 7.100 3c2 0 3.800 1.100 4.900 2.900C13.100 4.100 14.900 3 16.900 3 19.700 3 22 5.300 22 8.200 22 12 19 15.500 12 21z',
};
function renderFollow(s) {
  const f = s.audience?.follow;
  const a = f && (f.view || s.audience.alerts?.[f.kind]); // view : récompense, duel, badge, moment de jeu
  const on = !!a && !!f && f.until > Date.now();
  show('follow', on);
  if (!on || cache.follow === f.id) return;
  cache.follow = f.id;
  const el = $('follow');
  el.dataset.color = a.color;
  el.dataset.place = a.place;
  el.dataset.kind = f.kind;
  // Le pseudo en couleur, le reste autour
  const line = (t) => t.replaceAll('{detail}', () => f.detail || '').split('{pseudo}').map(esc).join(`<b>${esc(f.name)}</b>`);
  const emote = (id) => `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(id)}/default/dark/3.0`;
  const icon = f.kind === 'badge' ? f.badge : f.kind;
  const pic = f.img ? `<img class="av" src="${esc(f.img)}" alt="">` : ICONS[icon] ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>` : '';
  const more = [
    f.body && `<div class="bm">${esc(f.body)}</div>`,
    f.emote && `<div class="em"><img src="${emote(f.emote.id)}" alt=""></div>`,
    f.stats && `<div class="st">${f.stats.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`,
    f.count && `<div class="pips">${Array.from({ length: f.count }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`,
    f.link && `<div class="ln">${esc(f.link)}</div>`,
  ].filter(Boolean).join('');
  $('followIn').innerHTML = `<div class="tape"></div><div class="fl">${pic}<div class="ft"><div class="t">${line(a.title)}</div>${a.text ? `<div class="s">${line(a.text)}</div>` : ''}</div></div>${more}<i class="shine"></i>`;
  // Long pseudo : le texte rétrécit avant d'être coupé
  for (const [t, min] of [[el.querySelector('.t'), 20], [el.querySelector('.s'), 14]]) {
    if (t) for (let px = parseFloat(getComputedStyle(t).fontSize); px > min && t.scrollWidth > t.clientWidth; px -= 1) t.style.fontSize = `${px - 1}px`;
  }
  if (Date.now() - f.at < 2000 && sourceActive) playSound(a.sound, a.volume / 100);
}
// Sons fabriqués ici, sans fichier : [note en Hz, départ, durée]
const SOUNDS = {
  ding: ['sine', [[880, 0, 0.5], [1318, 0.12, 0.7]]],
  arcade: ['square', [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.09], [1047, 0.27, 0.25]]],
  grave: ['triangle', [[110, 0, 0.5], [82, 0.14, 0.7]]],
};
let audio = null;
function playSound(name, volume) {
  const snd = SOUNDS[name];
  if (!snd || !volume) return;
  try {
    audio ||= new AudioContext();
    audio.resume?.();
    for (const [hz, at, len] of snd[1]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      const t = audio.currentTime + at;
      o.type = snd[0];
      o.frequency.value = hz;
      g.gain.setValueAtTime(volume * (snd[0] === 'square' ? 0.15 : 0.4), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len);
    }
  } catch {}
}

// ---------- Récap de fin de game (stats lues dans CS2) ----------
function renderRecap(r, key) {
  const res = r.outcome === 'win' ? '<span class="tag res">Victoire</span>' : r.outcome === 'loss' ? '<span class="tag res loss">Défaite</span>' : r.outcome === 'tie' ? '<span class="tag ghost res">Égalité</span>' : '';
  const tile = (v, l) => (v == null ? '' : `<div class="tl"><b>${v}</b><span>${l}</span></div>`);
  const fr = (x, d) => x.toFixed(d).replace('.', ',');
  const side = (k, l) => { const x = r.sides[k]; return x ? `<div class="sd"><span class="cap">${l}</span><span class="val">${x.won}/${x.rounds} rounds</span><span class="val">${x.kills} K · ${x.deaths} M</span></div>` : ''; };
  const max = Math.max(3, ...r.rounds.map((x) => x.kills));
  const bars = r.rounds.length > 1 ? `<div><div class="cap">Kills par round</div><div class="bars">${r.rounds.map((x, i) => `<div class="rb ${x.won ? 'w' : x.won === false ? 'l' : ''}" style="--d:${i * 25}ms"><span>${x.kills || ''}</span><i style="height:${Math.round((x.kills / max) * 64) + 4}px"></i></div>`).join('')}</div><div class="lg"><span><i class="w"></i>round gagné</span><span><i class="l"></i>round perdu</span></div></div>` : '';
  const multi = r.multi.map((x) => `<span class="mk">${x.times > 1 ? `${x.times}× ` : ''}${x.n === 5 ? 'ACE' : `${x.n}K`}</span>`).join('');
  put('recapIn', `<div class="hd"><span class="tag">Fin de game</span><span class="big map">${esc(mapName(r.map))}</span><span class="big score">${r.score ? r.score.join('–') : ''}</span>${res}</div>
    <div class="tls"><div class="tl main"><b>${r.me.kills}/${r.me.deaths}/${r.me.assists}</b><span>K / D / A</span></div>${tile(r.kd == null ? null : fr(r.kd, 2), 'K/D')}${tile(r.hsPct == null ? null : `${r.hsPct} %`, 'Headshots')}${tile(r.perRound == null ? null : fr(r.perRound, 2), 'Kills par round')}${tile(r.me.mvps, 'MVP')}${tile(r.survived == null ? null : `${r.survived} %`, 'Rounds survécus')}${tile(r.withKill == null ? null : `${r.withKill} %`, 'Rounds avec kill')}${tile(r.me.score, 'Points')}</div>
    ${bars}
    <div class="mid">${side('CT', 'Côté CT')}${side('T', 'Côté T')}${r.weapons.length ? `<div class="sd"><span class="cap">Arme en main</span>${r.weapons.map((w) => `<span class="val">${esc(w.name)} <em>${w.kills}</em></span>`).join('')}</div>` : ''}${multi ? `<div class="sd"><span class="cap">Multi-kills</span><span class="mks">${multi}</span></div>` : ''}</div>
    <div class="src">${r.full ? '' : `Suivi depuis le round ${r.from} · `}Lu dans CS2 · tableau complet après l'analyse Leetify ou Faceit</div><div class="timer"><b></b></div>`, key);
}

// Bandeaux sous la cam : calés sur l'horloge, donc au même moment dans toutes les scènes
let turnGoal = null;
function renderBanner(s) {
  if (!s.banner) return;
  const now = Date.now();
  const tr = s.games?.trigger;
  const forced = tr?.module === 'banner' && tr.until > now;
  const always = SCENE === 'prelive' || SCENE === 'fin';
  const b = (forced && (s.banner.items.find((x) => x.id === tr.item) || currentBanner({ ...s.banner, on: true }, now, true))) || currentBanner(withGoals(s.banner, SCENE === 'fin' ? [] : s.goals?.list, s.last, s.streak), now, always);
  turnGoal = b?.goal || null; // c'est au tour d'un objectif : sa barre prend la place du bandeau
  if (b && !b.goal) {
    const letters = [...b.command].map((c, i) => `<i style="--i:${i}">${esc(c)}</i>`).join('');
    const low = b.command ? `<div class="c"><span>Tape</span><span class="key">${letters}<u></u></span><span>dans le chat</span></div>` : b.text ? `<div class="c"><span class="free">${esc(b.text)}</span></div>` : '';
    put('bannerIn', `<div class="t">${esc(b.title)}</div>${low}<div class="tape"></div><div class="shine"></div>`);
  }
  show('banner', !!b && !b.goal);
}
document.fonts?.addEventListener('loadingdone', () => { if (prev) render(prev); }); // la police change la hauteur des blocs
setInterval(() => { if (prev && !SOLO) { renderFollow(prev); renderBanner(prev); renderSong(prev); renderGoal(prev); } }, 1000);

// ---------- Objectif : sous la cam, et sous le bandeau quand il passe ----------
function renderGoal(s) {
  const list = (s.goals?.list || []).filter((g) => g.shown && g.place !== 'tour');
  const g = turnGoal || list[Math.floor(Date.now() / 1000 / (s.goals?.every || 15)) % (list.length || 1)];
  const banner = !$('banner').classList.contains('off');
  const big = document.body.classList.contains('bigcam') && document.body.classList.contains('menu');
  // Grande cam et Privé : pas la place pour les deux, l'objectif revient quand le bandeau part
  const on = !!g && SCENE !== 'fin' && !((big || SCENE === 'prive') && banner);
  show('goal', on);
  if (!on) return;
  put('goalIn', `<div class="gt"><span>${esc(g.title)}</span><b>${g.done ? 'Atteint' : `${g.pct} %`}</b></div><div class="gv"><b>${fmt(g.value)}</b><span>/ ${fmt(g.target)}</span></div><div class="gb"><i data-pct="${g.pct}"></i></div>`, g.id);
  $('goal').classList.toggle('done', g.done);
  const bar = $('goalIn').querySelector('i');
  if (bar.style.transform !== `scaleX(${g.pct / 100})`) requestAnimationFrame(() => { bar.style.transform = `scaleX(${g.pct / 100})`; });
  // Empilé sous ce qui est déjà là : bandeau, puis badge du rating (Bureau)
  const el = $('goal');
  el.style.top = '';
  if (OPEN || big) return;
  let top = el.offsetTop;
  if (banner) top = $('banner').offsetTop + $('banner').offsetHeight + 8;
  const badge = $('badge');
  if (!badge.classList.contains('off') && top + el.offsetHeight > badge.offsetTop - 4) top = badge.offsetTop + badge.offsetHeight + 8;
  el.style.top = `${top}px`;
}
// ---------- Spotify : au-dessus de la cam, seulement pendant la lecture ----------
function renderSong(s) {
  const t = s.spotify;
  const sec = s.modules?.spotifySeconds || 0;
  const on = !!t?.playing && (!sec || Date.now() - t.since < sec * 1000);
  show('song', on);
  if (!on) return;
  const key = `${t.title}|${t.artist}`;
  if (cache.song !== key) {
    cache.song = key;
    cache.cover = undefined;
    put('songIn', `<div class="art"><canvas id="art" width="104" height="104" hidden></canvas><span class="eq"><i></i><i></i><i></i><i></i></span></div>
      <div class="tx"><div class="ti"><span>${esc(t.title)}</span></div><div class="ar">${esc(t.artist)}</div></div><div class="pr"><b id="songBar"></b></div>`, key);
    // Titre trop long : il défile
    const box = $('songIn').querySelector('.ti');
    const over = box.firstChild.offsetWidth - box.clientWidth;
    if (over > 2) { box.classList.add('long'); box.style.setProperty('--shift', `${-over}px`); box.style.setProperty('--t', `${6 + over / 25}s`); }
  }
  if (cache.cover !== t.cover) { cache.cover = t.cover; drawCover(t.cover); }
  // Position connue seulement si Spotify la donne à Windows
  const known = t.duration && t.position != null && t.at;
  $('songBar').parentElement.hidden = !known;
  if (!known) return;
  // Économie : la barre avance par pas d'un pour cent, au lieu de glisser sans arrêt
  const p = Math.max(0, Math.min(1, (t.position + Date.now() - t.at) / t.duration));
  $('songBar').style.transform = `scaleX(${eco ? Math.floor(p * 100) / 100 : p})`;
}
// Windows reçoit parfois la pochette posée sur une image plus grande, avec le logo Spotify dessous :
// si les bords gauche et droit sont unis, on garde seulement la pochette.
function drawCover(id) {
  const cv = $('art');
  cv.hidden = true;
  if (!id) return;
  const img = new Image();
  img.onload = () => {
    if (cache.cover !== id) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    let crop = w > h ? [(w - h) / 2, 0, h, h] : [0, 0, w, h]; // vignette YouTube : le centre
    if (w === h && w >= 100) {
      const tmp = document.createElement('canvas');
      tmp.width = w; tmp.height = h;
      const x = tmp.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const plain = (px) => { const d = x.getImageData(px, 0, 1, h).data; for (let i = 4; i < d.length; i++) if (Math.abs(d[i] - d[i % 4]) > 6) return false; return true; };
      if (plain(Math.round(w * 0.03)) && plain(Math.round(w * 0.97)) && plain(Math.round(w * 0.09)) && plain(Math.round(w * 0.91))) crop = [w * 0.11, 0, w * 0.78, h * 0.78];
    }
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 104, 104);
    g.drawImage(img, ...crop, 0, 0, 104, 104);
    cv.hidden = false;
  };
  img.src = `/spotify/cover?v=${encodeURIComponent(id)}`;
}

function renderBadge(s, faceit) {
  let html;
  if (faceit) {
    const f = s.faceit || {};
    const se = f.session || {};
    html = `<span class="tag">Faceit</span><span class="v">${fmt(f.elo)}</span><span class="u">ELO</span>${se.open ? `<span class="cap">Session ${se.wins}-${se.losses}</span>` : ''}`;
  } else {
    const p = s.premier;
    html = `<span class="tag">Premier</span><span class="v">${fmt(p?.rating)}</span>${p?.form?.length ? `${formHtml(p.form.slice(0, 5))}<span class="cap">${p.wins}-${p.losses}</span>` : ''}`;
  }
  put('badgeIn', html, faceit ? 'f' : 'p');
}

const clock = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
function renderScene(s) {
  const sc = s.scenes || {};
  live = s.live;
  const title = sc[`${SCENE}Title`] ?? '';
  const sub = sc[`${SCENE}Sub`] ?? '';
  const tag = { prive: 'Privé', brb: 'Pause', prelive: 'Bientôt en live', fin: 'Fin du live' }[SCENE];
  const body = {
    prive: () => '',
    brb: () => '<div class="away"><span class="cap">Parti depuis</span><span class="clock" id="clock"></span></div>',
    prelive: () => '<div class="count"><span class="cap" id="countCap"></span><span class="clock" id="clock"></span><div class="track"><b id="countBar"></b></div></div>',
    fin: () => recapHtml(s),
  }[SCENE]();
  put('sceneIn', `<div class="head"><span class="tag">${tag}</span>${s.streamerName ? `<span class="tag ghost">${esc(s.streamerName)}</span>` : ''}</div>
    <div class="title">${esc(title)}</div>
    ${sub ? `<div class="sub">${esc(sub)}</div>` : ''}
    ${body}
    ${SCENE === 'fin' ? '' : '<div class="cmds"><span class="cap">Dans le chat</span> !rank · !last · !points · !q ta question</div>'}`);
  // Écran de fin : les plus vieilles games sautent si tout ne tient pas en hauteur
  if (SCENE === 'fin') for (const row of $('sceneIn').querySelectorAll('.g:not(.hd)')) { row.hidden = false; }
  if (SCENE === 'fin') for (const row of $('sceneIn').querySelectorAll('.g:not(.hd)')) { if ($('sceneIn').offsetTop + $('sceneIn').offsetHeight <= 1030) break; row.hidden = true; }
  tick();
}
// Écran de fin : ce qui s'est passé depuis le début du live
function recapHtml(s) {
  const l = s.live || {};
  const p = l.premier || { games: [] };
  const fc = l.faceit || {};
  const cards = [];
  if (p.wins || p.losses) cards.push(`<div><span class="cap">Premier</span><span class="n">${p.wins}-${p.losses}</span>${p.leetifyAvg != null ? `<span class="x">Leetify moy. ${signed(p.leetifyAvg)}</span>` : ''}</div>`);
  if (fc.wins || fc.losses) cards.push(`<div><span class="cap">Faceit</span><span class="n">${fc.wins}-${fc.losses}</span>${s.faceit?.elo != null ? `<span class="x">${fmt(s.faceit.elo)} ELO</span>` : ''}</div>`);
  // Podium des pronos : 2e, 1er, 3e
  const pod = s.games?.podium;
  const month = pod?.id ? ofMonth(pod.id) : '';
  const podium = pod?.top.length ? `<div class="podium"><span class="cap">Podium des pronos${month ? ` ${month}` : ''}</span><div class="steps">${[1, 0, 2].filter((i) => pod.top[i]).map((i) => `<div class="p${i + 1}"><b>${esc(pod.top[i].user)}</b><span>${pod.top[i].pts} pt${pod.top[i].pts > 1 ? 's' : ''}</span><i>${i + 1}</i></div>`).join('')}</div></div>` : '';
  const R = s.options?.['moments.records'] === false ? {} : l.records || {};
  const recs = [
    R.game && `<div><span class="cap">Meilleure game</span><span class="n">${R.game.kills}/${R.game.deaths}/${R.game.assists}</span><span class="x">${esc(mapName(R.game.map))}${R.game.score ? ` ${R.game.score.join('–')}` : ''}</span></div>`,
    R.round && `<div><span class="cap">Plus gros round</span><span class="n">${R.round.kills >= 5 ? 'ACE' : `${R.round.kills}K`}</span><span class="x">${esc(mapName(R.round.map))}${R.round.n ? `, round ${R.round.n}` : ''}</span></div>`,
  ].filter(Boolean).join('');
  const nRecs = !!R.game + !!R.round;
  const next = s.scenes?.finNext;
  const rows = p.games.slice(podium ? -4 : -6).map((m, i) => `<div class="g ${m.outcome === 'win' ? 'w' : m.outcome === 'loss' ? 'l' : ''}" style="--d:${i * 90 + 300}ms"><b>${m.outcome === 'win' ? 'W' : m.outcome === 'loss' ? 'L' : 'N'}</b><span class="m">${esc(mapName(m.map))}</span><span>${m.score ? m.score.join('–') : ''}</span><span>${m.kda ? m.kda.join('/') : ''}</span><span>${m.leetify != null ? signed(m.leetify) : ''}</span></div>`).join('');
  return `${next ? `<div class="next"><span class="cap">Prochain live</span><b>${esc(next)}</b></div>` : ''}
    <div class="recap">${cards.length || recs ? `<div class="cards${cards.length + nRecs > 2 ? ' many' : ''}">${cards.join('')}${recs}</div>` : ''}${podium}${rows ? `<div class="gs"><div class="g hd"><b></b><span class="m">${l.by === 'prelive' ? 'Pendant ce live' : 'Cette session'}</span><span>Score</span><span>K/D/A</span><span>Leetify</span></div>${rows}</div>` : ''}</div>`;
}
// Générique des viewers. Redessiné seulement en fin de boucle pour ne pas sauter.
let credits = null;
function renderCredits(s) {
  const names = s.live?.chatters || [];
  show('credits', names.length > 0);
  if (credits?.length) { credits = names; return; }
  credits = names;
  drawCredits();
}
function drawCredits() {
  const list = credits.map((n) => `<li>${esc(n)}</li>`).join('');
  const roll = credits.length > 14; // moins : tout tient à l'écran, pas de défilement
  $('creditsIn').innerHTML = `<ul>${list}</ul>${roll ? `<ul aria-hidden="true">${list}</ul>` : ''}`;
  $('creditsIn').classList.toggle('roll', roll);
  $('creditsIn').style.setProperty('--t', `${credits.length * 1.4}s`);
  $('creditsIn').dataset.n = credits.join('|');
}
const refreshCredits = () => { if (credits && $('creditsIn').dataset.n !== credits.join('|')) drawCredits(); };
if (SCENE === 'fin') {
  $('creditsIn').addEventListener('animationiteration', refreshCredits);
  setInterval(() => { if (!$('creditsIn').classList.contains('roll')) refreshCredits(); }, 5000);
}

let live = null;
function tickPrelive() {
  const c = document.getElementById('clock');
  const l = live;
  if (!c || !l) return;
  const left = l.preliveAt ? Date.parse(l.preliveAt) - Date.now() : null;
  const mode = left == null ? 'none' : left > 0 ? 'run' : 'go';
  document.getElementById('countCap').textContent = mode === 'run' ? 'Début dans' : '';
  const html = mode === 'run' ? clock(Math.ceil(left / 1000) * 1000) : mode === 'go' ? 'On arrive' : '<i></i><i></i><i></i>';
  if (c.dataset.h !== html) { c.innerHTML = html; c.dataset.h = html; }
  c.parentElement.dataset.mode = mode;
  document.getElementById('countBar').style.transform = `scaleX(${mode === 'run' && l.preliveMs ? Math.min(1, 1 - left / l.preliveMs) : mode === 'go' ? 1 : 0})`;
}
function tick() {
  if (SCENE === 'prelive') return tickPrelive();
  const c = document.getElementById('clock');
  if (c) c.textContent = clock(Date.now() - sceneSince);
}
if (SCENE === 'brb' || SCENE === 'prelive') setInterval(tick, SCENE === 'brb' ? 1000 : 250);

function renderRail(s, faceit) {
  const g = s.game;
  let html;
  let key;
  if (faceit) {
    const f = s.faceit || {};
    const se = f.session || {};
    key = 'faceit';
    html = `<div class="head"><span class="tag">Faceit</span><span class="tag ghost">${f.level != null ? 'Lvl ' + f.level : '—'}</span></div>
      <div><span class="big num">${fmt(f.elo)}</span><span class="unit">ELO</span></div>
      ${se.open
        ? `<div class="row r-form"><span class="cap">Session</span><span class="val">${se.wins}-${se.losses}${se.eloDelta != null ? ` <span style="color:var(--acc)">${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta}</span>` : ''}</span></div>`
        : `<div class="row r-form"><span class="cap">Session</span><span class="val" style="color:var(--dim)">fermée</span></div>`}
      ${f.elo == null ? '<div class="note">Faceit pas encore chargé</div>' : ''}`;
  } else {
    const p = s.premier;
    key = 'premier:' + (s.activeAccount?.id || '');
    const head = `<div class="head"><span class="tag">Premier</span><span class="tag ghost">${esc(s.activeAccount?.label || '')}</span></div>`;
    if (!p) html = `${head}<div><span class="big num">—</span></div><div class="note">Leetify pas encore chargé</div>`;
    else if (p.privacy === 'private' && !p.form?.length) html = `${head}<div><span class="big num">${fmt(p.rating)}</span><span class="unit">CS</span></div><div class="note">Profil Leetify privé</div>`;
    else {
      html = `${head}<div><span class="big num">${fmt(p.rating)}</span><span class="unit">CS</span></div>
        ${p.form?.length ? `<div class="row r-form">${formHtml(p.form)}<span class="val">${p.wins}-${p.losses}</span></div>` : '<div class="note">Pas encore de forme</div>'}
        ${p.leetifyAvg != null ? `<div class="row r-avg"><span class="cap">Leetify moy.</span><span class="val">${signed(p.leetifyAvg)}</span></div>` : ''}
        ${p.lastMatch ? `<div class="row r-last"><span class="cap">Dernière</span><span class="val">${esc(mapName(p.lastMatch.map))} ${p.lastMatch.score ? p.lastMatch.score.join('-') : ''}</span></div>` : ''}`;
    }
  }
  if (s.games?.defi) html += `<div class="defi">Défi · ${esc(s.games.defi.text)}</div>`;
  const me = g?.me;
  if (me) html += `<div class="kda"><span class="cap">K / D / A</span><span><span class="k" id="kk">${me.kills}</span><span class="val"> / ${me.deaths} / ${me.assists}</span></span></div>`;
  put('railIn', html, key);
  if (me && prev?.game?.me && me.kills > prev.game.me.kills) {
    const k = $('kk');
    k.classList.remove('bump');
    void k.offsetWidth;
    k.classList.add('bump');
  }
}

// Place toast et prono sous le rail. Renvoie le nombre de modules ajoutés et le premier pixel libre dessous.
function stackRight(screen, railLeft) {
  let y = 300;
  let extra = 0;
  if (!railLeft && !$('rail').classList.contains('off')) y += $('rail').offsetHeight + 10;
  for (const id of ['toast', 'prono']) {
    const el = $(id);
    if (el.classList.contains('off')) continue;
    el.style.top = `${y}px`;
    y += el.offsetHeight + 10;
    extra++;
  }
  return { extra: screen === 'live' ? extra : 0, y };
}

function bars(entries, total) {
  return entries.map(([label, n]) => {
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<div class="bar"><b style="width:${pct}%"></b><span>${esc(label)}</span><span>${pct} %</span></div>`;
  }).join('');
}

// Ligne de gains sous un résultat de prono : « +3 pts · 2 séries »
function gain(r) {
  if (!r.winners || !r.pts) return '';
  return `<div class="row"><span class="cap">Gagné</span><span class="val" style="color:var(--acc)">+${r.pts} pt${r.pts > 1 ? 's' : ''}${r.streaks ? ` · ${r.streaks} série${r.streaks > 1 ? 's' : ''} bonus` : ''}</span></div>`;
}
function renderProno(s, screen, liveRound) {
  const G = s.games || {};
  let html = '';
  let key = '';
  if (!liveRound) {
    if (G.mapProno?.result) {
      const r = G.mapProno.result;
      key = 'mapres';
      html = `<div class="row"><span class="tag">Prono de map</span></div><div class="val">${r.outcome === 'win' ? 'Victoire' : 'Défaite'} · ${r.winners}/${r.total} ont vu juste</div>${gain(r)}`;
    } else if (G.roundProno?.result) {
      const r = G.roundProno.result;
      key = 'roundres';
      html = `<div class="row"><span class="tag">Prono round</span></div><div class="val">${r.kills === 3 ? '3+' : r.kills} kill${r.kills > 1 ? 's' : ''} · ${r.winners}/${r.total} ont vu juste</div>${gain(r)}`;
    } else if (G.mvp?.open) {
      key = 'mvp';
      const entries = Object.entries(G.mvp.counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const tot = Object.values(G.mvp.counts).reduce((a, b) => a + b, 0);
      html = `<div class="row"><span class="tag">MVP du chat</span><span class="cap">!mvp pseudo</span></div>${tot ? bars(entries, tot) : '<div class="cap">Vote ouvert 30 s</div>'}`;
    } else if (G.vote?.open) {
      key = 'vote';
      const entries = Object.entries(G.vote.counts).sort((a, b) => b[1] - a[1]).slice(0, 4);
      html = `<div class="row"><span class="tag">Prochaine map ?</span><span class="cap">!vote map</span></div>${bars(entries, G.vote.total)}`;
    } else if (G.mapProno?.open) {
      key = 'map';
      const c = G.mapProno.counts;
      html = `<div class="row"><span class="tag">Prono de map</span><span class="cap">!w · !l</span></div>${bars([['Victoire', c.w], ['Défaite', c.l]], G.mapProno.total)}<div class="cap">${G.mapProno.total} vote${G.mapProno.total > 1 ? 's' : ''}</div>`;
    } else if (G.roundProno?.open && G.roundProno.total) {
      key = 'round';
      const c = G.roundProno.counts;
      html = `<div class="row"><span class="tag">Kills ce round ?</span><span class="cap">!0 !1 !2 !3</span></div>${bars([['0', c[0]], ['1', c[1]], ['2', c[2]], ['3+', c[3]]], G.roundProno.total)}`;
    }
  }
  show('prono', !!html);
  if (html) put('pronoIn', html, key);
}

const shown = [];
function emoteHtml(m) {
  if (!m.emotes?.length) return esc(m.text);
  const codes = new Map(m.emotes.map((e) => [e.code, e.id]));
  return m.text.split(/(\s+)/).map((w) => (codes.has(w) ? `<img alt="${esc(w)}" src="https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(codes.get(w))}/default/dark/2.0">` : esc(w))).join('');
}
// Durée des messages : 0 = ils restent jusqu'à ce que d'autres les remplacent
const BYE = 400; // fondu de sortie
let chatTimer = null;
function liveMessages(list, seconds) {
  clearTimeout(chatTimer);
  const ms = (Number(seconds) || 0) * 1000;
  if (!ms) return list;
  const now = Date.now();
  const left = list.filter((m) => !m.ts || now - m.ts < ms + BYE);
  const next = Math.min(...left.filter((m) => m.ts).map((m) => m.ts + ms - now));
  if (Number.isFinite(next)) {
    chatTimer = setTimeout(() => {
      const t = Date.now();
      for (const m of left) if (m.ts && t - m.ts >= ms) $('chat').querySelector(`[data-id="${CSS.escape(m.id)}"]`)?.classList.add('bye');
      chatTimer = setTimeout(() => { if (prev) render(prev); }, BYE + 20);
    }, Math.max(0, next));
  }
  return left;
}
function renderChat(list, max) {
  const box = $('chat');
  const want = list.slice(-max);
  const ids = want.map((m) => m.id);
  if (ids.join('|') === shown.join('|')) return;
  const fresh = new Set(ids.filter((id) => !shown.includes(id)));
  box.innerHTML = want.map((m) => {
    const color = m.color && m.role !== 'streamer' ? ` style="color:${esc(m.color)}"` : '';
    return `<div class="msg fade-t cut-r r-${esc(m.role)}${fresh.has(m.id) ? ' new' : ''}" data-id="${esc(m.id)}"><span class="who"${color}><span>${esc(m.displayName)}</span>${(m.badges || []).map((b) => `<svg class="bd ${b}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[b]}"/></svg>`).join('')}</span><span class="txt">${emoteHtml(m)}</span></div>`;
  }).join('');
  if (fresh.size && shown.length) {
    let h = 0;
    for (const el of box.querySelectorAll('.msg.new')) h += el.offsetHeight + 4;
    for (const el of box.querySelectorAll('.msg:not(.new)')) { el.style.setProperty('--push', h + 'px'); el.classList.add('old'); }
  }
  shown.length = 0;
  shown.push(...ids);
}

// Le chat grandit vers le haut : on cache les plus vieux messages dès qu'ils toucheraient
// le rail, les pronos ou le haut de l'écran. Hauteurs = `bottom` de #chat dans overlay.css.
function fitChat(screen, columnY) {
  const bottom = { bureau: 72, prive: 96, brb: 96, prelive: 96, fin: 96, web: 72, cam: 72 }[SCENE] ?? (screen === 'menu' ? 120 : 262);
  let top = columnY;
  if (SCENE === 'bureau') top = $('prono').classList.contains('off') ? 40 : 96 + $('prono').offsetHeight + 10;
  else if (AWAY) top = SCENE === 'prive' && !$('prono').classList.contains('off') ? 80 + $('prono').offsetHeight + 10 : OPEN && !$('banner').classList.contains('off') ? 190 : 80;
  let room = 1080 - bottom - top;
  const msgs = [...$('chat').querySelectorAll('.msg')].reverse();
  for (const el of msgs) el.hidden = false;
  let full = false;
  for (const el of msgs) {
    room -= el.offsetHeight + 4;
    if (room < 0) full = true;
    el.hidden = full;
  }
}

function renderBoard(sb) {
  const res = sb.won === true ? '<span class="tag res">Victoire</span>' : sb.won === false ? '<span class="tag res loss">Défaite</span>' : '';
  const cols = sb.columns;
  const fmtV = (v, c) => (v == null ? '—' : c === 'Leetify' ? signed(v) : c === 'K/D' ? Number(v).toFixed(2) : v);
  let rows = '';
  let delay = 0;
  sb.teams.forEach((t, i) => {
    if (i > 0) rows += '<tr class="sep"><td colspan="99"></td></tr>';
    rows += `<tr class="team"><th colspan="99">${i === 0 ? 'Équipe' : 'Adversaires'}${t.score != null ? ' · ' + t.score : ''}</th></tr>`;
    for (const p of t.players) {
      rows += `<tr class="${p.isMe ? 'me' : ''}" style="animation-delay:${(delay += 30)}ms"><td>${esc(p.name)}</td>${p.values.map((v, j) => `<td>${fmtV(v, cols[j])}</td>`).join('')}</tr>`;
    }
  });
  put('boardIn', `<div class="hd"><span class="tag">Fin de map</span><span class="big map">${esc(mapName(sb.map))}</span><span class="big score">${sb.score ? sb.score.join('–') : ''}</span>${res}</div>
    <table><thead><tr><th></th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <div class="row"><span class="src">${sb.source === 'faceit' ? 'Faceit · stats du match' : 'Leetify · match traité'}</span></div>
    <div class="timer"><b></b></div>`, sb.matchId);
}

const dec = (v, d) => Number(v).toFixed(d).replace('.', ',');
function renderFiche(s, key) {
  const f = s.fiche;
  const res = f.outcome === 'win' ? '<span class="tag res">Victoire</span>' : f.outcome === 'loss' ? '<span class="tag res loss">Défaite</span>' : '';
  let i = 0;
  const row = (r) => {
    const better = r.gap > 0.01;
    const worse = r.gap < -0.01;
    // 40 % d'écart = barre pleine
    const w = r.gap == null ? 0 : Math.min(50, Math.abs(r.gap) * 125);
    return `<div class="fr ${better ? 'up' : worse ? 'down' : ''}" style="--d:${(i += 1) * 70}ms"><span class="l">${esc(r.label)}</span><span class="v">${dec(r.value, r.dec)}${esc(r.unit)}</span>
      <span class="gauge"><b style="width:${w}%"></b></span><span class="u">${r.usual == null ? '' : `${better ? '▲' : worse ? '▼' : '='} hab. ${dec(r.usual, r.dec)}`}</span></div>`;
  };
  const group = (g, title) => { const rows = f.rows.filter((r) => r.group === g); return rows.length ? `<div class="grp"><div class="gt">${title}</div>${rows.map(row).join('')}</div>` : ''; };
  const me = f.me || {};
  const R = s.premier?.ratings || {};
  const notes = [['Aim', R.aim], ['Positioning', R.positioning], ['Utility', R.utility]].filter(([, v]) => v != null);
  const counts = f.counts.length ? `<div class="cnt">${f.counts.map((c) => `<span><b>${c.n}</b> ${esc(c.label)}</span>`).join('')}</div>` : '';
  put('ficheIn', `<div class="hd"><span class="tag">Dernière game</span><span class="big map">${esc(mapName(f.map))}</span><span class="big score">${f.score ? f.score.join('–') : ''}</span>${res}</div>
    <div class="sum">${me.kills != null ? `<span class="val">${me.kills}/${me.deaths}/${me.assists}</span>` : ''}${me.adr != null ? `<span class="val"><i>ADR</i> ${Math.round(me.adr)}</span>` : ''}${me.leetifyRating != null ? `<span class="val"><i>Leetify</i> ${signed(me.leetifyRating)}</span>` : ''}${f.multi.filter((x) => x.n >= 3).map((x) => `<span class="mk">${x.times > 1 ? x.times + '× ' : ''}${x.n === 5 ? 'ACE' : x.n + 'K'}</span>`).join('')}</div>
    <div class="cols">${group('aim', 'Aim')}<div class="grp2">${group('utility', 'Utility')}${counts}</div></div>
    <div class="ft">${f.compared ? `<span class="verdict"><b>${f.better}/${f.compared}</b> mieux que d'habitude${f.best ? ` · point fort : ${esc(f.best)}` : ''}</span>` : ''}
      ${notes.length ? `<span class="notes"><span class="cap">Notes du profil</span>${notes.map(([l, v]) => `<span>${l} <b>${Math.round(v)}</b></span>`).join('')}</span>` : ''}</div>
    <div class="src">Leetify · hab. = moyenne du profil Leetify</div><div class="timer"><b></b></div>`, key);
}

function renderMenu(s, faceit) {
  let left;
  let right;
  let key;
  if (faceit) {
    const f = s.faceit || {};
    const se = f.session || {};
    key = 'faceit';
    left = `<div class="row" style="justify-content:flex-start;gap:0"><span class="tag">Faceit</span><span class="tag ghost">${f.level != null ? 'Lvl ' + f.level : ''}</span></div>
      <div><span class="big num">${fmt(f.elo)}</span><span class="unit" style="font-weight:800;font-size:24px;color:var(--acc);margin-left:8px">ELO</span></div>`;
    right = se.open
      ? `<span class="cap">Session</span><span class="big" style="font-size:96px">${se.wins}-${se.losses}</span>${se.eloDelta != null ? `<span class="val" style="color:var(--acc)">${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta} ELO depuis l'ouverture</span>` : ''}`
      : `<span class="cap">Session</span><span class="val" style="color:var(--dim)">fermée</span>`;
  } else {
    const p = s.premier;
    key = 'premier:' + (s.activeAccount?.id || '');
    left = `<div class="row" style="justify-content:flex-start;gap:0"><span class="tag">Premier</span><span class="tag ghost">${esc(s.activeAccount?.label || '')}</span></div>
      <div><span class="big num">${fmt(p?.rating)}</span></div>
      ${p?.form?.length ? formHtml(p.form) : `<div class="cap">${p?.privacy === 'private' ? 'Profil Leetify privé' : 'Pas encore de forme'}</div>`}
      ${p?.form?.length ? `<div class="row" style="justify-content:flex-start;gap:24px"><span><span class="cap">10 dern.</span> <span class="val">${p.wins}-${p.losses}</span></span>${p.leetifyAvg != null ? `<span><span class="cap">Leetify moy.</span> <span class="val">${signed(p.leetifyAvg)}</span></span>` : ''}</div>` : ''}`;
    const maps = (p?.recentMaps || []).slice(0, 5);
    right = `<span class="cap">Dernières Premier</span><div class="last">${maps.length ? maps.map((m) => `<div class="row"><span><span style="color:${m.outcome === 'W' ? 'var(--acc)' : 'var(--dim)'};margin-right:12px">${m.outcome}</span>${esc(mapName(m.map))}</span><span>${signed(m.leetify)}</span></div>`).join('') : '<div class="cap">Rien pour l\'instant</div>'}</div>`;
  }
  const G = s.games || {};
  let extra = '';
  if (G.question) extra += `<div class="q"><span class="cap">Question de ${esc(G.question.user)}</span>${esc(G.question.text)}</div>`;
  else if (G.top?.length) extra += `<div class="q"><span class="cap">Meilleurs pronos</span>${G.top.slice(0, 3).map((x, i) => `${i + 1}. ${esc(x.user)} <span style="color:var(--acc)">${x.pts}</span>`).join('&nbsp;&nbsp;&nbsp;')}</div>`;
  put('menuIn', `<div style="display:flex;flex-direction:column;gap:12px">${left}</div><div style="display:flex;flex-direction:column;gap:6px">${right}</div>${extra}`, key);
}

function renderPop(s, module) {
  let html = '';
  if (module === 'crosshair') {
    const c = s.config?.crosshair;
    if (!c) html = `<span class="tag">!crosshair</span><div class="val">Config pas encore lue</div>`;
    else {
      html = `<div class="row"><span class="tag">!crosshair</span><span class="cap">${esc(c.styleName || '')}</span></div>
        <canvas id="xh" width="180" height="120"></canvas>
        <div class="val">length ${c.length} · gap ${c.gap} · épaisseur ${c.thickness} · ${c.dot ? 'dot' : 'pas de dot'}</div>
        ${s.manual?.crosshairShareCode ? `<div class="code">${esc(s.manual.crosshairShareCode)}</div>` : '<div class="cap">Aperçu approximatif · valeurs exactes : !crosshair</div>'}`;
    }
  } else if (module === 'form') {
    const p = s.premier;
    html = `<div class="row"><span class="tag">!form</span><span class="cap">${p?.form?.length || 0} dernières Premier</span></div>${p?.form?.length ? formHtml(p.form) + `<div class="val">${p.wins}-${p.losses}${p.leetifyAvg != null ? ' · Leetify moy. ' + signed(p.leetifyAvg) : ''}</div>` : '<div class="val">Pas assez de games</div>'}`;
  } else if (module === 'session') {
    const se = s.faceit?.session || {};
    html = `<div class="row"><span class="tag">Session Faceit</span></div><div><span class="big" style="font-size:72px">${se.wins ?? 0}-${se.losses ?? 0}</span>${se.eloDelta != null ? `<span class="val" style="color:var(--acc);margin-left:12px">${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta} ELO</span>` : ''}</div>`;
  } else if (module === 'last') {
    const m = s.premier?.lastMatch;
    html = m
      ? `<div class="row"><span class="tag">!last</span><span class="cap">Dernière Premier</span></div><div><span class="big" style="font-size:56px;text-transform:uppercase">${esc(mapName(m.map))}</span> <span class="big" style="font-size:56px;color:var(--acc)">${m.score ? m.score.join('–') : ''}</span></div>${m.me ? `<div class="val">${m.me.kills}/${m.me.deaths}/${m.me.assists}${m.me.adr != null ? ' · ADR ' + Math.round(m.me.adr) : ''}${m.me.leetifyRating != null ? ' · Leetify ' + signed(m.me.leetifyRating) : ''}</div>` : ''}`
      : `<span class="tag">!last</span><div class="val">Pas encore de game analysée</div>`;
  } else if (module === 'top') {
    const top = s.games?.top || [];
    html = `<div class="row"><span class="tag">Meilleurs pronos</span></div>${top.length ? top.map((x, i) => `<div class="row"><span class="val">${i + 1}. ${esc(x.user)}</span><span class="val" style="color:var(--acc)">${x.pts}</span></div>`).join('') : '<div class="val">Personne pour l\'instant</div>'}`;
  }
  put('popIn', html, module);
  if (module === 'crosshair' && s.config?.crosshair) drawCrosshair($('xh'), s.config.crosshair);
}

// Dessin approximatif d'un viseur à partir des convars cl_crosshair_* (échelle ×3).
function drawCrosshair(cv, c) {
  if (!cv) return;
  const x = cv.getContext('2d');
  const k = 3;
  const W = cv.width;
  const H = cv.height;
  x.clearRect(0, 0, W, H);
  const [r, g, b, a] = c.color || [0, 255, 0, 255];
  x.fillStyle = `rgba(${r ?? 0},${g ?? 255},${b ?? 0},${(a ?? 255) / 255})`;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);
  const len = Math.max(0, (c.length ?? 5) * k / 2);
  const th = Math.max(1, (c.thickness ?? 1) * k / 2);
  const gap = Math.max(0, ((c.gap ?? 0) + 4) * k / 2);
  const rect = (rx, ry, rw, rh) => x.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), Math.round(rh));
  if (c.style !== 6) {
    rect(cx + gap, cy - th / 2, len, th);
    rect(cx - gap - len, cy - th / 2, len, th);
    rect(cx - th / 2, cy + gap, th, len);
    if (!c.tStyle) rect(cx - th / 2, cy - gap - len, th, len);
  }
  if (c.dot || c.style === 6) rect(cx - th / 2, cy - th / 2, th, th);
}

function rainEmotes(emotes) {
  const box = $('rain');
  const n = Math.min(40, Math.max(12, emotes.length));
  for (let i = 0; i < n; i++) {
    const e = emotes[i % emotes.length];
    const img = document.createElement('img');
    img.src = `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(e.id)}/default/dark/2.0`;
    img.alt = '';
    img.style.left = `${420 + Math.random() * 1080}px`;
    img.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
    img.style.animationDelay = `${Math.random() * 0.8}s`;
    img.style.setProperty('--rot', `${Math.random() * 120 - 60}deg`);
    box.appendChild(img);
    setTimeout(() => img.remove(), 3200);
  }
}

// ----- connexion
function connect() {
  const es = openLink();
  watchBuild(es);
  es.addEventListener('state', (ev) => render(JSON.parse(ev.data)));
  es.onerror = () => { es.close(); setTimeout(connect, 2000); };
}
// ?src=message : l'état arrive par postMessage (démo rejouée, sans serveur)
if (params.get('src') === 'message') {
  addEventListener('message', (e) => { if (e.source === parent && e.data?.type === 'overlay-state') render(e.data.state); });
  parent.postMessage({ type: 'overlay-ready' }, '*');
} else {
  connect();
}
