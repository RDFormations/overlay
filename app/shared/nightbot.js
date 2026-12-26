// Réponses Nightbot : texte brut, < 400 caractères, jamais d'erreur technique ni de JSON.
// Fonction pure : (commande, paramètres, state.json) → texte. Utilisée par le serveur public.

import { ofMonth } from './season.js';

const MAX = 399;
export const fmtInt = (n) => (n == null ? '?' : Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' '));
const signed = (x) => { const v = x == null ? null : Math.round(x * 10) / 10; return v == null ? '?' : v ? (v > 0 ? '+' : '') + v.toFixed(1) : '0.0'; };
const fix = (x, d = 2) => (x == null ? '?' : Number(x).toFixed(d));
const mapName = (m) => (m ? m.replace(/^de_|^cs_/, '').replace(/^./, (c) => c.toUpperCase()) : '?');
const clip = (s) => (s.length > MAX ? s.slice(0, MAX - 1) + '…' : s);
const OUT = { win: 'W', loss: 'L', tie: 'N' };

function account(state, acc) {
  const q = (acc || '').trim().toLowerCase();
  if (!q) return state.activeAccount;
  return state.accounts.find((a) => a.id.toLowerCase() === q || a.label.toLowerCase() === q) || null;
}
const unknownAcc = (state) => `Compte inconnu. Dispo : ${state.accounts.map((a) => a.label.toLowerCase()).join(', ')}.`;

function crosshairText(c) {
  if (!c) return null;
  const parts = [c.styleName || `style ${c.style}`, `length ${c.length}`, `gap ${c.gap}`, `épaisseur ${c.thickness}`];
  if (c.color?.every((x) => x != null)) parts.push(`RGB ${c.color[0]} ${c.color[1]} ${c.color[2]}`);
  parts.push(c.dot ? 'dot' : 'pas de dot');
  if (c.tStyle) parts.push('T');
  return parts.join(' · ');
}
function crosshairConsole(c) {
  const kv = [
    ['cl_crosshairstyle', c.style], ['cl_crosshair_length', c.length], ['cl_crosshair_thickness', c.thickness],
    ['cl_crosshair_gap', c.gap], ['cl_crosshairdot', c.dot ? 1 : 0], ['cl_crosshair_t', c.tStyle ? 1 : 0],
    ['cl_crosshaircolor_r', c.color?.[0]], ['cl_crosshaircolor_g', c.color?.[1]], ['cl_crosshaircolor_b', c.color?.[2]],
    ['cl_crosshair_drawoutline', c.outline],
  ];
  return kv.filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}`).join('; ');
}

const recapText = (r) => {
  const t = [`${mapName(r.map)}${r.score ? ` ${r.score[0]}-${r.score[1]} ${OUT[r.outcome] || ''}` : ''}`.trim(), `${r.me.kills}/${r.me.deaths}/${r.me.assists}`];
  if (r.hsPct != null) t.push(`${r.hsPct} % HS`);
  if (r.perRound != null) t.push(`${r.perRound.toFixed(2)} kill/round`);
  const m = r.multi.filter((x) => x.n >= 3).map((x) => `${x.times > 1 ? `${x.times}× ` : ''}${x.n === 5 ? 'ACE' : `${x.n}K`}`);
  if (m.length) t.push(m.join(' '));
  if (r.me.mvps) t.push(`${r.me.mvps} MVP`);
  return `Dernière game : ${t.join(' · ')}`;
};

const H = {
  recap(s) { return s.recap ? recapText(s.recap) : 'Pas encore de récap : il arrive à la fin de la prochaine game.'; },
  crosshair(s) {
    const c = s.config?.crosshair;
    const code = s.config?.crosshair?.shareCode || s.manual?.crosshairShareCode;
    if (code && c) return `Code à importer : ${code} · ${crosshairText(c)}`;
    if (code) return `Code à importer : ${code}`;
    if (!c) return "Config pas encore lue. Le streamer doit taper host_writeconfig, on revient vite.";
    return `${crosshairText(c)}. Console : ${crosshairConsole(c)}`;
  },
  res(s) {
    const v = s.config?.video;
    if (!v?.width) return 'Résolution pas encore lue. Ça arrive.';
    const parts = [`${v.width}x${v.height}`];
    if (v.hz) parts.push(`${v.hz} Hz`);
    if (s.manual?.aspectLabel) parts.push(s.manual.aspectLabel);
    if (v.fullscreen != null) parts.push(v.fullscreen ? 'plein écran' : 'fenêtré');
    return parts.join(' · ');
  },
  sens(s) {
    const c = s.config;
    if (c?.sensitivity == null) return 'Sens pas encore lue.';
    const base = `Sens ${fix(c.sensitivity)} · zoom ${fix(c.zoomRatio)}`;
    if (s.manual?.dpi) return `${base} · ${s.manual.dpi} DPI → ${fmtInt(s.manual.edpi)} eDPI`;
    return `${base}. DPI pas renseigné, donc pas d'eDPI.`;
  },
  dpi(s) {
    if (!s.manual?.dpi) return "Le DPI n'est pas renseigné. CS2 ne le connaît pas, faut que le streamer le note.";
    return `${s.manual.dpi} DPI (saisi par le streamer, CS2 ne le stocke pas).`;
  },
  edpi(s) {
    if (!s.manual?.dpi) return "Pas de DPI saisi, donc pas d'eDPI.";
    if (s.config?.sensitivity == null) return `${s.manual.dpi} DPI, mais la sens n'est pas encore lue.`;
    return `${s.manual.dpi} DPI × ${fix(s.config.sensitivity)} = ${fmtInt(s.manual.edpi)} eDPI. DPI saisi à la main, sens lue dans la config.`;
  },
  viewmodel(s) {
    const v = s.config?.viewmodel;
    if (!v) return 'Viewmodel pas encore lu.';
    return `viewmodel_fov ${v.fov}; viewmodel_offset_x ${v.x}; viewmodel_offset_y ${v.y}; viewmodel_offset_z ${v.z}; viewmodel_presetpos ${v.preset}`;
  },
  config(s) {
    const c = s.config || {};
    const parts = [];
    if (c.video?.width) parts.push(`${c.video.width}x${c.video.height}${s.manual?.aspectLabel ? ' ' + s.manual.aspectLabel : ''}`);
    if (c.video?.hz) parts.push(`${c.video.hz} Hz`);
    if (c.sensitivity != null) parts.push(`sens ${fix(c.sensitivity)}`);
    if (s.manual?.dpi) parts.push(`${s.manual.dpi} DPI`);
    if (c.viewmodel?.fov != null) parts.push(`fov ${c.viewmodel.fov}`);
    if (c.crosshair?.styleName) parts.push(`crosshair ${c.crosshair.styleName}`);
    if (!parts.length) return 'Config pas encore lue. Essaie !crosshair dans 2 min.';
    return `${parts.join(' · ')}. Détails : !crosshair !res !sens !viewmodel`;
  },
  rank(s, q) {
    const acc = account(s, q.acc);
    if (!acc) return unknownAcc(s);
    const p = s.premierByAccount?.[acc.id];
    const premierLine = () => {
      if (!p) return null;
      if (p.privacy === 'private' && p.rating == null) return `Profil Leetify privé sur ${acc.label}, pas de rank à montrer.`;
      if (p.rating == null) return `Pas encore de CS rating cette saison sur ${acc.label}.`;
      let t = `Premier ${acc.label} · ${fmtInt(p.rating)}`;
      if (p.form.length) t += ` · ${p.wins}-${p.losses} sur ${p.form.length}`;
      if (p.leetifyAvg != null) t += ` · Leetify ${signed(p.leetifyAvg)}`;
      return t;
    };
    if (s.queue === 'faceit' && !q.acc && s.faceit?.elo != null) {
      const prem = p?.rating != null ? ` Premier ${acc.label} : ${fmtInt(p.rating)}.` : '';
      return `Faceit · lvl ${s.faceit.level} · ${fmtInt(s.faceit.elo)} ELO.${prem}`;
    }
    return premierLine() || `Le ${acc.label.toLowerCase()} n'a pas de rating visible (profil privé ou pas de Premier).`;
  },
  elo(s) {
    const f = s.faceit;
    if (!s.activeAccount?.faceitNickname) return 'Pas de Faceit sur ce compte.';
    if (f?.elo == null) return 'Faceit répond pas, retente dans une minute.';
    return `Faceit · ${fmtInt(f.elo)} ELO · lvl ${f.level}${f.region ? ' · ' + f.region : ''}`;
  },
  // Liens du premier compte (le main) seulement : jamais celui du smurf
  steam(s) {
    const id = s.accounts?.[0]?.steam64;
    return id ? `Mon profil Steam : https://steamcommunity.com/profiles/${id}` : "Le lien Steam n'est pas encore renseigné.";
  },
  faceit(s) {
    const n = s.accounts?.[0]?.faceitNickname;
    return n ? `Mon profil Faceit : https://www.faceit.com/fr/players/${encodeURIComponent(n)}` : "Le lien Faceit n'est pas encore renseigné.";
  },
  leetify(s, q) {
    const acc = account(s, q.acc);
    if (!acc) return unknownAcc(s);
    const p = s.premierByAccount?.[acc.id];
    if (!p || (p.leetifyAvg == null && p.ratings?.aim == null)) return "Leetify n'a rien sur ce compte pour l'instant (profil privé ou pas de matchs).";
    const parts = [`Leetify ${acc.label}`];
    if (p.leetifyAvg != null) parts.push(`moy. ${signed(p.leetifyAvg)} sur ${p.form.length} Premier`);
    if (p.ratings?.aim != null) parts.push(`aim ${fix(p.ratings.aim, 1)}`);
    if (p.ratings?.positioning != null) parts.push(`positioning ${fix(p.ratings.positioning, 1)}`);
    if (p.ratings?.utility != null) parts.push(`utility ${fix(p.ratings.utility, 1)}`);
    return parts.join(' · ');
  },
  aim(s) {
    const r = s.premier?.ratings;
    if (r?.aim == null) return "Leetify n'a pas encore de notes sur ce compte.";
    return `Leetify · aim ${fix(r.aim, 1)} · positioning ${fix(r.positioning, 1)} · utility ${fix(r.utility, 1)} (échelle Leetify, pas des %)`;
  },
  winrate(s) {
    const p = s.premier;
    if (p?.winrate == null) return "Leetify n'a pas de winrate sur ce compte.";
    return `${Math.round(p.winrate * 100)} % de wins sur ${fmtInt(p.totalMatches)} matchs suivis par Leetify (Premier + Faceit mélangés).`;
  },
  last(s) {
    if (s.queue === 'faceit' && s.faceit?.lastMatch) {
      const m = s.faceit.lastMatch;
      return `Dernière Faceit : ${mapName(m.map)} ${m.score?.join('-') ?? ''} ${m.outcome ?? ''}`.trim();
    }
    const m = s.premier?.lastMatch;
    if (s.recap && !(Date.parse(m?.finishedAt) >= Date.parse(s.recap.startedAt))) return recapText(s.recap); // Leetify n'a pas encore la game
    if (!m) return "Pas encore de game récente analysée. Leetify met quelques minutes après la fin.";
    let t = `Dernière Premier : ${mapName(m.map)}`;
    if (m.score) t += ` ${m.score[0]}-${m.score[1]} ${OUT[m.outcome] || ''}`.trimEnd();
    if (m.me) {
      t += ` · ${m.me.kills}/${m.me.deaths}/${m.me.assists}`;
      if (m.me.adr != null) t += ` · ADR ${Math.round(m.me.adr)}`;
      if (m.me.leetifyRating != null) t += ` · Leetify ${signed(m.me.leetifyRating)}`;
    }
    return t;
  },
  playlist(s) {
    const p = s.playlist;
    if (!p?.url) return 'Pas de playlist YouTube en ce moment.';
    const t = s.spotify?.playing && s.spotify.source === 'navigateur' ? ` · En ce moment : ${s.spotify.title}` : '';
    return `J'écoute ${p.title ? `« ${p.title} »` : 'cette playlist'} : ${p.url}${t}`;
  },
  song(s) {
    const t = s.spotify;
    if (!t?.playing) return 'Pas de musique en ce moment.';
    return `En ce moment : ${t.title}${t.artist ? ` · ${t.artist}` : ''}`;
  },
  fiche(s) {
    const f = s.fiche;
    if (!f) return "Pas encore de fiche. Leetify met quelques minutes après la fin d'une game.";
    const v = (label, short) => { const r = f.rows.find((x) => x.label === label); return r ? `${short} ${r.value}${r.unit}` : null; };
    const parts = [`Fiche ${mapName(f.map)}${f.score ? ` ${f.score[0]}-${f.score[1]}` : ''}`,
      v('Placement du viseur', 'viseur'), v('Temps de réaction', 'réaction'), v('Précision, ennemi vu', 'précision'), v('Précision en spray', 'spray'),
      v('Dégâts par HE', 'dégâts/HE'), v('Durée des flashs', 'flashs')];
    if (f.compared) parts.push(`${f.better}/${f.compared} mieux que d'habitude`);
    return parts.filter(Boolean).join(' · ');
  },
  form(s, q) {
    const acc = account(s, q.acc);
    if (!acc) return unknownAcc(s);
    const p = s.premierByAccount?.[acc.id];
    if (!p?.form?.length) return 'Pas assez de games Premier pour une forme.';
    const n = p.form.length;
    return `${n === 10 ? '10' : n} dernières Premier ${acc.label} : ${p.form.join(' ')} (${p.wins}-${p.losses})`;
  },
  session(s) {
    const se = s.faceit?.session;
    if (!se?.open) return 'Pas de session Faceit ouverte. On joue pour le fun là.';
    const hh = se.startedAt ? new Date(se.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: s.timeZone || 'Europe/Paris' }) : null;
    let t = `Session Faceit · ${se.wins}-${se.losses}`;
    if (se.eloDelta != null) t += ` · ${se.eloDelta >= 0 ? '+' : ''}${se.eloDelta} ELO`;
    if (hh) t += ` depuis ${hh}`;
    return t;
  },
  map(s) {
    const g = s.game;
    if (!g) return 'CS2 est fermé ou en pause, pas de map.';
    if (!g.map) {
      const m = s.premier?.lastMatch;
      return m ? `Pas en game. Dernière : ${mapName(m.map)} ${m.score?.join('-') ?? ''}`.trim() + '.' : 'Pas en game.';
    }
    const mine = g.playerTeam === 'CT' ? g.score?.ct : g.score?.t;
    const theirs = g.playerTeam === 'CT' ? g.score?.t : g.score?.ct;
    let t = `${mapName(g.map)}`;
    if (mine != null) t += ` · ${mine}-${theirs}`;
    if (g.mapPhase === 'warmup') t += ' · warmup';
    else if (g.roundsPlayed != null) t += ` · round ${g.roundsPlayed + 1}`;
    if (g.playerTeam) t += ` · on est ${g.playerTeam}`;
    return t;
  },
  kda(s) {
    const me = s.game?.me;
    if (!me) return 'Pas en game, pas de K/D/A. Tape !last pour la dernière.';
    const name = s.streamerName || 'Le streamer';
    return `${name} · ${me.kills}/${me.deaths}/${me.assists} · ${me.mvps} MVP sur la map`;
  },
  scoreboard(s) {
    const g = s.game;
    const sb = s.lastScoreboard;
    if (g?.map && g.mapPhase !== 'gameover') return 'Le tableau arrive en fin de map. En attendant : !kda';
    if (!sb) {
      if (g?.mapPhase === 'gameover') return 'Game finie, le tableau arrive dans quelques minutes.';
      return "Pas de tableau récent. Il s'affiche en fin de map.";
    }
    const res = sb.won === true ? 'W' : sb.won === false ? 'L' : '';
    const line = (t) => t.players.map((p) => `${p.name} ${p.values.slice(0, 3).join('/')}`).join(' · ');
    return `${mapName(sb.map)} ${sb.score?.join('-') ?? ''} ${res} · ${sb.teams.map(line).join(' | ')}`.replace(/\s+/g, ' ');
  },
  queue(s) {
    const acc = s.activeAccount;
    let t = s.queue === 'faceit'
      ? `On est en Faceit${s.faceit?.session?.open ? `, session ouverte (${s.faceit.session.wins}-${s.faceit.session.losses})` : ''}.`
      : `On est en Premier sur le ${acc.label}.`;
    if (s.accountCheck?.gsiSteamid && s.accountCheck.matchesActive === false) {
      const other = s.accounts.find((a) => a.steam64 === s.accountCheck.gsiSteamid);
      t = t.replace(/\.$/, '') + `… mais CS2 est sur ${other ? 'le ' + other.label : 'un autre compte'}, le streamer va corriger.`;
    }
    return t;
  },
  mapstats(s, q) {
    const want = (q.map || '').trim().toLowerCase().replace(/^de_/, '');
    if (!want) return 'Précise une map : !mapstats mirage';
    const ms = (s.premier?.matchesForMaps || []).filter((m) => (m.map || '').replace(/^de_/, '') === want);
    if (!ms.length) return `Pas de Premier récente sur ${mapName(want)}.`;
    const w = ms.filter((m) => m.outcome === 'win').length;
    const l = ms.filter((m) => m.outcome === 'loss').length;
    const r = ms.map((m) => m.me?.leetifyRating).filter((x) => x != null);
    const avg = r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
    return `${mapName(want)} en Premier · ${ms.length} dernières · ${w}-${l}${avg != null ? ` · Leetify moy. ${signed(avg)}` : ''}`;
  },
  hltv() {
    return 'Pas de rating HLTV ici : Leetify et Faceit ne le donnent pas. Le rating Leetify, lui, est dans !leetify';
  },
};

// Points des pronos : state.pronos = classement complet (voir ChatGames.leaderboard).
H.points = (s, q) => {
  const board = s.pronos || [];
  const who = (q.q || '').trim().replace(/^@/, '') || (q.user || '').trim();
  if (!who) return 'Tape !points pour voir tes points de prono.';
  const login = who.toLowerCase();
  const p = board.find((x) => x.login === login);
  const self = !(q.q || '').trim();
  if (!p) return self ? `${who} : 0 point de prono pour l'instant. Prono de map : !w ou !l au début de la game.` : `${who} n'a pas encore de point de prono.`;
  const parts = [`${p.user} : ${p.pts} pt${p.pts > 1 ? 's' : ''}`, `${p.rank === 1 ? '1er' : p.rank + 'e'} sur ${board.length}`];
  if (p.played) parts.push(`${p.right}/${p.played} pronos justes`);
  if (p.streak >= 2) parts.push(`série de ${p.streak}`);
  return parts.join(' · ');
};
H.top = (s) => {
  const board = (s.pronos || []).slice(0, 5);
  const month = s.games?.season?.on ? ofMonth(s.games.season.id) : '';
  if (!board.length) return "Personne n'a encore de point de prono. Prono de map : !w ou !l au début de la game.";
  return `Top pronos${month ? ` ${month}` : ''} : ` + board.map((x) => `${x.rank}. ${x.user} ${x.pts}`).join(' · ');
};

// Duels de pronos : état ou mode d'emploi
H.duels = (s) => {
  const d = s.duels || {};
  if (!d.on) return 'Les duels de pronos sont coupés.';
  const how = `Tape !duel pseudo w (victoire) ou l (défaite) pour défier quelqu'un sur la prochaine map. L'autre répond !accepte. Mise : ${d.stake} pt${d.stake > 1 ? 's' : ''}.`;
  const list = (d.list || []).slice(0, 5).map((x) => `${x.a} (${x.side === 'w' ? 'victoire' : 'défaite'}) contre ${x.b}, ${x.stake} pt${x.stake > 1 ? 's' : ''}${x.state === 'ask' ? ', attend !accepte' : ''}`);
  return list.length ? `Duels : ${list.join(' · ')}` : how;
};

export const COMMANDS = Object.keys(H);

export function nightbotReply(cmd, query, state) {
  const h = H[cmd];
  if (!h) return 'Commande inconnue.';
  try {
    return clip(h(state, query || {}));
  } catch {
    return "Pas de réponse pour l'instant, retente dans une minute.";
  }
}
