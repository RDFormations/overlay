// Mode démo : toutes les valeurs sont FICTIVES (exemple). Aucune API n'est appelée.
// Les faux paquets GSI passent par le vrai code (gsi.handle) pour tester les transitions.

import { fakeMixer } from './regie/audio.js';
import { matchFiche } from './fiche.js';
import { examples } from './examples.js';

const ME = '76561190000000001';
const MATE = '76561190000000002';

const premierExample = {
  rating: 18420, form: ['W', 'W', 'L', 'W', 'W', 'W', 'L', 'W', 'L', 'W'], wins: 7, losses: 3, leetifyAvg: 4.6,
  privacy: 'public', winrate: 0.58, totalMatches: 420, ratings: { aim: 72.4, positioning: 61.0, utility: 55.2 },
  lastMatch: { id: 'exemple', finishedAt: new Date().toISOString(), map: 'de_mirage', score: [13, 9], outcome: 'win', me: { kills: 22, deaths: 14, assists: 4, adr: 97.3, leetifyRating: 4.6 } },
  recentMaps: [
    { map: 'de_mirage', outcome: 'W', leetify: 4.6 }, { map: 'de_ancient', outcome: 'L', leetify: -1.2 },
    { map: 'de_inferno', outcome: 'W', leetify: 6.0 }, { map: 'de_nuke', outcome: 'W', leetify: 2.1 },
  ],
  matchesForMaps: [['de_ancient', [9, 13], 'loss', [15, 17, 5], -1.2], ['de_inferno', [13, 7], 'win', [24, 12, 6], 6.0], ['de_mirage', [13, 9], 'win', [22, 14, 4], 4.6]]
    .map(([map, score, outcome, [kills, deaths, assists], leetifyRating], i) => ({ id: `exemple${i}`, finishedAt: new Date(Date.now() + 3600_000 + i).toISOString(), map, score, outcome, me: { kills, deaths, assists, leetifyRating } })),
};
// Match et moyennes FICTIFS (exemple), au format Leetify : ils passent par le vrai calcul de la fiche
premierExample.fiche = matchFiche({ stats: [{ steam64_id: ME, preaim: 8.9, reaction_time: 0.541, accuracy_enemy_spotted: 0.42, accuracy_head: 0.23, spray_accuracy: 0.45, counter_strafing_shots_good_ratio: 0.78, he_foes_damage_avg: 11.4, flashbang_hit_foe_avg_duration: 2.6, utility_on_death_avg: 118, flashbang_thrown: 12, flashbang_hit_foe: 9, flashbang_leading_to_kill: 2, smoke_thrown: 11, molotov_thrown: 7, he_thrown: 6, multi2k: 5, multi3k: 2, multi4k: 1, multi5k: 0 }] }, ME, premierExample.lastMatch,
  { preaim: 11.2, reaction_time_ms: 586, accuracy_enemy_spotted: 35, accuracy_head: 19, spray_accuracy: 37, counter_strafing_good_shots_ratio: 81, he_foes_damage_avg: 7.5, flashbang_hit_foe_avg_duration: 3, utility_on_death_avg: 153 });

const scoreboardExample = {
  source: 'leetify', matchId: 'exemple', map: 'de_mirage', score: [13, 9], won: true,
  columns: ['K', 'D', 'A', 'ADR', 'Leetify'],
  teams: [
    { score: 13, players: [['RAYAN', 22, 14, 4, 97, 4.6, true], ['Kyo', 18, 15, 6, 84, 2.1], ['Nadir', 15, 16, 3, 72, 0.4], ['Lou', 12, 15, 8, 66, -0.8], ['Sami', 9, 16, 5, 54, -2.3]].map(([name, ...v]) => ({ name, isMe: v[5] === true, values: v.slice(0, 5) })) },
    { score: 9, players: [['zeta', 19, 17, 2, 88, 1.9], ['Mkx', 17, 16, 5, 80, 0.7], ['Orel', 14, 18, 4, 69, -1.1], ['Pab', 11, 17, 6, 61, -1.9], ['Dune', 8, 19, 3, 48, -3.2]].map(([name, ...v]) => ({ name, isMe: false, values: v })) },
  ],
  readyAt: new Date().toISOString(),
};

function payload({ phase = 'live', roundPhase = 'live', round = 12, ct = 7, t = 5, kills = 14, roundKills = 0, spectate = false, activity = 'playing', menu = false }) {
  const p = { provider: { name: 'Counter-Strike: Global Offensive', appid: 730, steamid: ME, timestamp: Math.floor(Date.now() / 1000) }, auth: {} };
  if (menu) {
    p.player = { steamid: ME, name: 'RAYAN', activity: 'menu' };
    return p;
  }
  p.map = { mode: 'competitive', name: 'de_dust2', phase, round, team_ct: { score: ct }, team_t: { score: t } };
  p.round = { phase: roundPhase };
  p.player = spectate
    ? { steamid: MATE, name: 'Kyo', team: 'CT', activity }
    : { steamid: ME, name: 'RAYAN', team: 'CT', activity, state: { health: 87, armor: 100, money: 4200, round_kills: roundKills, round_killhs: Math.min(roundKills, 2) }, match_stats: { kills, deaths: 9, assists: 3, mvps: 2, score: 32 }, weapons: { weapon_1: { name: 'weapon_ak47', state: 'active' } } };
  return p;
}

// Récap FICTIF (exemple) : 22 rounds inventés
function recapExample() {
  const k = [1, 0, 2, 1, 3, 0, 1, 1, 0, 2, 1, 0, 1, 0, 2, 0, 1, 1, 3, 0, 1, 1];
  const lost = new Set([2, 6, 9, 12, 14, 16, 17, 20, 21]);
  const dead = new Set([2, 4, 6, 7, 9, 10, 12, 13, 14, 16, 17, 19, 20, 21]);
  const rounds = k.map((kills, i) => ({ n: i + 1, kills, won: !lost.has(i + 1), died: dead.has(i + 1), side: i < 12 ? 'CT' : 'T' }));
  const now = Date.now();
  return {
    id: `exemple-${now}`, map: 'de_dust2', mode: 'competitive', startedAt: new Date(now - 2400_000).toISOString(), endedAt: new Date(now).toISOString(), score: [13, 9], outcome: 'win',
    me: { kills: 22, deaths: 14, assists: 4, mvps: 4, score: 53 }, full: true, from: 1, kd: 22 / 14, hsPct: 45, perRound: 1, survived: 36, withKill: 68,
    multi: [{ n: 3, times: 2 }, { n: 2, times: 3 }], sides: { CT: { rounds: 12, won: 8, kills: 12, deaths: 7 }, T: { rounds: 10, won: 5, kills: 10, deaths: 7 } },
    best: { n: 5, kills: 3 }, weapons: [{ name: 'AK-47', kills: 9 }, { name: 'M4A1-S', kills: 7 }, { name: 'AWP', kills: 3 }], rounds,
  };
}

const CHAT = [
  ['viewer', 'theo_', '!rank'],
  ['mod', 'Nightbot', 'Premier Main · 18 420 · 7-3 sur 10 · Leetify +4.6'],
  ['vip', 'Mila', 'le spray sur porte'],
  ['sub', 'Kyo', 'la moyenne monte'],
  ['viewer', 'pab', '!w'],
  ['sub', 'Lou', 'GG le clutch'],
  ['viewer', 'dune', 'quel crosshair ?'],
  ['streamer', 'RAYAN', 'on garde le rythme'],
];

export function startDemo(hub) {
  hub.regie.audio.sl = fakeMixer();
  hub.regie.audio.scene = 'game';
  const s = hub.settings.data;
  s.accounts = [
    { id: 'main', label: 'Main', steam64: ME, faceitNickname: 'Rayan' },
    { id: 'smurf', label: 'Smurf', steam64: '76561190000000009', faceitNickname: '' },
  ];
  hub.config.streamerName = 'RAYAN';
  hub.premierByAccount = {
    main: premierExample,
    smurf: { ...premierExample, rating: 15900, form: ['W', 'L', 'W', 'W', 'L', 'W', 'L', 'W', 'W', 'L'], wins: 6, losses: 4, leetifyAvg: 1.2 },
  };
  hub.faceit = { elo: 1842, level: 8, region: 'EU', playerId: 'exemple', lastMatch: null, session: { wins: 4, losses: 2 } };
  s.faceitSession = { open: true, startedAt: new Date(Date.now() - 90 * 60_000).toISOString(), startElo: 1790 };
  s.manual = { dpi: 800, aspectLabel: '4:3 stretched', monitor: '1920x1080', crosshairShareCode: '' };
  hub.cs2.data = {
    readAt: new Date().toISOString(),
    crosshair: { style: 4, styleName: 'Static Cross', length: 8, thickness: 2, gap: 4, dot: false, tStyle: false, color: [0, 255, 0, 255], outline: 0, recoil: false },
    sensitivity: 1.1, zoomRatio: 1, viewmodel: { fov: 68, x: 2.5, y: 0, z: -1.5, preset: 0 },
    video: { width: 1280, height: 960, hz: 240, fullscreen: true },
  };
  // Classement d'exemple (pseudos inventés) pour voir les points de prono en démo.
  const cg = s.chatGames;
  if (!Object.keys(cg.points || {}).length) {
    const ex = [['Mila', 14, 6, 8, 2], ['Kyo', 11, 5, 9, 0], ['theo_', 9, 4, 7, 3], ['Lou', 6, 3, 6, 1], ['pab', 4, 2, 5, 0], ['dune', 1, 1, 4, 0]];
    cg.points = Object.fromEntries(ex.map(([n, p]) => [n.toLowerCase(), p]));
    cg.players = Object.fromEntries(ex.map(([n, , right, played, streak]) => [n.toLowerCase(), { name: n, right, played, streak, best: Math.max(streak, 2) }]));
  }
  hub.chatStatus = true;
  s.last = { follow: { name: 'Ines (exemple)', login: 'ines_exemple' }, sub: { name: 'Kyo (exemple)', login: 'kyo_exemple' } };
  s.loyalty.people = { mila: { name: 'Mila', right: 14, lives: 6, at: Date.now() }, kyo: { name: 'Kyo', right: 11, lives: 3, at: Date.now() }, lou: { name: 'Lou', right: 2, lives: 9, at: Date.now() } }; // exemple
  s.live.records = { game: { kills: 24, deaths: 12, assists: 6, map: 'de_inferno', score: [13, 7], outcome: 'win' }, round: { kills: 4, map: 'de_mirage', n: 11 } }; // exemple
  if (!hub.rewards.pending.length) hub.rewards.pending.push({ id: 'exemple', kind: 'message', user: 'Lou (exemple)', login: 'lou', text: 'Allez, on finit sur une victoire ?', done: true });
  hub.fg.available = true;
  hub.spotify.track = { key: 'x', title: 'Titre de la chanson (exemple)', artist: 'Artiste (exemple)', album: '', playing: true, since: Date.now(), duration: 214000, position: 0, at: Date.now() };
  hub.fg.app = 'cs2';
  Object.assign(hub.audience, { viewers: 24, followers: 312, subs: 18 }); // exemple
  if (!s.goals.subs.target) Object.assign(s.goals, { subs: { on: true, title: 'Subs (exemple)', target: 25, from: 0 }, follows: { on: true, title: 'Follows (exemple)', target: 400, from: 300 }, premier: { on: true, title: 'Premier (exemple)', target: 20000, from: 18000, account: '' } });

  let kills = 14;
  let i = 0;
  const say = ([role, name, text]) => hub.onChat({ id: `demo-${Date.now()}-${Math.random()}`, user: name.toLowerCase(), displayName: name, color: null, role, badges: [], text, emotes: [], isFirstMessage: false });
  CHAT.slice(0, 5).forEach(say);
  // Événements FICTIFS (exemple)
  for (const e of [
    { type: 'raid', user: 'Nina (exemple)', text: 'lance un raid avec 24 viewers' },
    { type: 'sub', user: 'Kyo (exemple)', text: 'se réabonne : 7 mois (niveau 1)', message: 'toujours là' },
    { type: 'gift', user: 'Mila (exemple)', text: 'offre 5 abonnements' },
    { type: 'bits', user: 'theo_ (exemple)', text: 'envoie 100 bits', message: 'pour le clutch' },
    { type: 'first', user: 'Ines (exemple)', text: 'écrit pour la première fois', message: 'salut, tu joues sur quelle souris ?' },
  ]) hub.live.event(e);
  hub.gsi.handle(payload({ kills }));

  const chatTimer = setInterval(() => say(CHAT[i++ % CHAT.length]), 4000);
  chatTimer.unref();

  hub.demoControl = (b) => {
    const sc = b.screen;
    if (['message', 'emote', 'music', 'shout', 'duel', 'badge', 'map', 'streak'].includes(sc)) return examples(hub, sc);
    if (sc === 'premier' || sc === 'faceit') {
      s.queue = sc;
      hub.lastScoreboard = null;
      hub.scoreboardUntil = 0;
      hub.gsi.handle(payload({ kills }));
    } else if (sc === 'freezetime') {
      hub.gsi.handle(payload({ kills, roundPhase: 'freezetime', round: 0, phase: 'warmup' }));
      hub.gsi.handle(payload({ kills, roundPhase: 'freezetime', round: 0 }));
    } else if (sc === 'kill') {
      kills++;
      hub.gsi.handle(payload({ kills, roundKills: 1 }));
    } else if (sc === 'round3k') {
      hub.gsi.handle(payload({ kills, roundPhase: 'freezetime' }));
      [['Mila', '!3'], ['Kyo', '!1'], ['theo_', '!3'], ['Lou', '!2']].forEach(([n, t]) => say(['viewer', n, t]));
      hub.gsi.handle(payload({ kills, roundPhase: 'live' }));
      kills += 3;
      hub.gsi.handle(payload({ kills, roundKills: 3 }));
      hub.gsi.handle(payload({ kills, roundKills: 3, roundPhase: 'over' }));
    } else if (sc === 'spectate') {
      hub.gsi.handle(payload({ kills, spectate: true }));
    } else if (sc === 'dead') {
      hub.gsi.handle(payload({ kills, roundPhase: 'freezetime' }));
      hub.gsi.handle(payload({ kills, roundPhase: 'live' }));
      kills += 2;
      hub.gsi.handle(payload({ kills, roundKills: 2 }));
      hub.gsi.handle(payload({ kills, spectate: true }));
    } else if (sc === 'gameover') {
      hub.gsi.handle(payload({ kills, phase: 'gameover', roundPhase: 'over', round: 22, ct: 13, t: 9 }));
      hub.pendingScoreboard = null; // en démo, pas d'API : tableau d'exemple tout de suite
      hub.lastScoreboard = scoreboardExample;
      hub.recap.last = recapExample();
      hub.recapUntil = Date.now() + 10_000;
      setTimeout(() => hub.changed(), 10_050).unref();
      hub.scoreboardUntil = Date.now() + 22_000;
      hub.games.openMvp(scoreboardExample.teams.flatMap((t) => t.players.map((p) => p.name)));
      setTimeout(() => hub.changed(), 22_100).unref();
    } else if (sc === 'menu') {
      hub.gsi.handle(payload({ menu: true }));
    } else if (sc === 'mismatch') {
      const p = payload({ kills });
      p.provider.steamid = '76561190000000009';
      p.player.steamid = '76561190000000009';
      hub.gsi.handle(p);
    }
    hub.changed();
  };
}
