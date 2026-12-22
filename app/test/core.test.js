import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gsi } from '../src/gsi.js';
import { normalizePremier, leetifyScoreboard, matchSummary } from '../src/leetify.js';
import { faceitScoreboard, sessionCount } from '../src/faceit.js';
import { parseKv, parseConvars, parseVideo } from '../src/cs2config.js';
import { parsePrivmsg } from '../src/twitch.js';
import { obsAuth } from '../src/regie/obs.js';
import { decideSituation } from '../src/regie/engine.js';
import { defaultSettings } from '../src/settings.js';
import { nightbotReply, COMMANDS } from '../shared/nightbot.js';

const ME = '76561190000000001';
const gsiPayload = (o = {}) => ({
  provider: { steamid: ME },
  map: { name: 'de_mirage', phase: o.phase || 'live', round: o.round ?? 3, team_ct: { score: 2 }, team_t: { score: 1 } },
  round: { phase: o.roundPhase || 'live' },
  player: { steamid: o.spec ? '76561190000000002' : ME, name: o.spec ? 'Kyo' : 'RAYAN', team: 'CT', activity: 'playing', state: { round_kills: o.rk ?? 0, round_killhs: 0 }, match_stats: { kills: o.k ?? 5, deaths: 2, assists: 1, mvps: 1, score: 10 } },
});

test('GSI : K/D/A du streamer gardé en spectate, kill et fin de round détectés', () => {
  const g = new Gsi();
  const ev = [];
  g.on('kill', (n) => ev.push(['kill', n]));
  g.on('roundOver', (r) => ev.push(['over', r.kills]));
  g.on('gameover', () => ev.push(['gameover']));
  g.handle(gsiPayload({ roundPhase: 'freezetime' }));
  g.handle(gsiPayload({ k: 7, rk: 2 }));
  g.handle(gsiPayload({ spec: true }));
  assert.equal(g.game.spectating, true);
  assert.equal(g.game.spectatedName, 'Kyo');
  assert.equal(g.game.me.kills, 7, 'pas le K/D/A du mate');
  g.handle(gsiPayload({ spec: true, roundPhase: 'over' }));
  g.handle(gsiPayload({ phase: 'gameover', roundPhase: 'over', round: 22 }));
  assert.deepEqual(ev, [['kill', 2], ['over', 2], ['gameover']]);
});

test('Leetify : forme sur matchmaking, ADR calculé, métriques non renommées', () => {
  const profile = {
    privacy_mode: 'public', winrate: 0.5, total_matches: 10, ranks: { premier: 18420 }, rating: { aim: 72.4, positioning: 61, utility: 55.2 },
    recent_matches: [
      { data_source: 'matchmaking', outcome: 'win', leetify_rating: 4, map_name: 'de_mirage' },
      { data_source: 'faceit', outcome: 'loss', leetify_rating: -9, map_name: 'de_nuke' },
      { data_source: 'matchmaking', outcome: 'loss', leetify_rating: 2, map_name: 'de_inferno' },
    ],
  };
  const match = { id: 'm1', data_source: 'matchmaking', map_name: 'de_mirage', team_scores: [{ score: 13 }, { score: 9 }], stats: [
    { steam64_id: ME, name: 'RAYAN', total_kills: 22, total_deaths: 14, total_assists: 4, total_damage: 2140, rounds_count: 22, rounds_won: 13, rounds_lost: 9, leetify_rating: 4.6 },
    { steam64_id: 'x', name: 'zeta', total_kills: 19, total_deaths: 17, total_assists: 2, total_damage: 1900, rounds_count: 22, rounds_won: 9, rounds_lost: 13, leetify_rating: 1.9 },
  ] };
  const p = normalizePremier(profile, [match], ME);
  assert.deepEqual(p.form, ['W', 'L']);
  assert.equal(p.leetifyAvg, 3);
  assert.equal(p.ratings.aim, 72.4);
  assert.equal(p.lastMatch.me.adr, 97.3);
  const sb = leetifyScoreboard(match, ME);
  assert.equal(sb.teams.length, 2);
  assert.ok(sb.teams[0].players[0].isMe);
  assert.deepEqual(sb.score, [13, 9]);
  assert.equal(sb.won, true);
});

test('Leetify : note en fraction affichée en points comme sur leetify.com, points gardés tels quels', () => {
  const m = (r) => ({ data_source: 'matchmaking', outcome: 'loss', map_name: 'de_mirage', leetify_rating: r });
  const p = normalizePremier({ recent_matches: [m(-0.098), m(-0.0021), m(0.0312), m(null)] }, [], ME);
  assert.deepEqual(p.recentMaps.map((x) => x.leetify), [-9.8, -0.21, 3.12, null]);
  assert.equal(p.leetifyAvg, -2.3);
  const match = { id: 'm', stats: [{ steam64_id: ME, name: 'a', leetify_rating: 0.046, rounds_won: 13 }, { steam64_id: 'x', name: 'b', leetify_rating: -0.02, rounds_won: 9 }] };
  assert.equal(matchSummary(match, ME).me.leetifyRating, 4.6);
  assert.deepEqual(leetifyScoreboard(match, ME).teams.map((t) => t.players[0].values.at(-1)), [4.6, -2]);
});

test('fiche : unités alignées sur le profil, plus bas = mieux, champ absent = pas affiché', () => {
  const m = { id: 'm9', data_source: 'matchmaking', map_name: 'de_nuke', stats: [{ steam64_id: ME, preaim: 9, reaction_time: 0.6, accuracy_head: 0.25, flashbang_thrown: 1, multi3k: 2, rounds_won: 13, rounds_lost: 3 }] };
  const f = normalizePremier({ stats: { preaim: 12, reaction_time_ms: 500, accuracy_head: 20 } }, [m], ME).fiche;
  assert.deepEqual(f.rows.map((r) => [r.label, r.value, r.usual, Math.sign(r.gap)]), [['Placement du viseur', 9, 12, 1], ['Temps de réaction', 600, 500, -1], ['Précision tête', 25, 20, 1]]);
  assert.equal(`${f.better}/${f.compared}`, '2/3');
  assert.deepEqual(f.counts, [{ n: 1, label: 'flash lancée' }]);
  assert.deepEqual(f.multi, [{ n: 3, times: 2 }]);
  const t = nightbotReply('fiche', {}, { fiche: f });
  assert.match(t, /^Fiche Nuke 13-3 · viseur 9° · réaction 600 ms · 2\/3 mieux/);
  assert.equal(normalizePremier({}, [m], ME).fiche.compared, 0); // pas de moyennes : pas de comparaison
  assert.equal(normalizePremier({}, [{ ...m, stats: [] }], ME).fiche, null);
});

test('Faceit : colonnes présentes seulement, session comptée depuis l\'ouverture', () => {
  const stats = { rounds: [{ match_id: 'f1', round_stats: { Map: 'de_mirage' }, teams: [
    { team_stats: { 'Final Score': '9' }, players: [{ player_id: 'b', nickname: 'zeta', player_stats: { Kills: '19', Deaths: '17', Assists: '2' } }] },
    { team_stats: { 'Final Score': '13' }, players: [{ player_id: 'me', nickname: 'Rayan', player_stats: { Kills: '22', Deaths: '14', Assists: '4', MVPs: '3' } }] },
  ] }] };
  const sb = faceitScoreboard(stats, 'me');
  assert.deepEqual(sb.columns, ['K', 'D', 'A', 'MVP']);
  assert.equal(sb.teams[0].players[0].name, 'Rayan');
  assert.deepEqual(sb.score, [13, 9]);
  const hist = { items: [
    { finished_at: 2000, results: { winner: 'faction1' }, teams: { faction1: { players: [{ player_id: 'me' }] }, faction2: { players: [] } } },
    { finished_at: 1500, results: { winner: 'faction2' }, teams: { faction1: { players: [{ player_id: 'me' }] }, faction2: { players: [] } } },
    { finished_at: 500, results: { winner: 'faction1' }, teams: { faction1: { players: [{ player_id: 'me' }] }, faction2: { players: [] } } },
  ] };
  assert.deepEqual(sessionCount(hist, 'me', new Date(1000 * 1000).toISOString()), { wins: 1, losses: 1 });
});

test('Config CS2 : nouveaux noms cl_crosshair_*, Hz calculé', () => {
  const conv = parseConvars(parseKv('"convars"\n{\n "cl_crosshairstyle" "4"\n "cl_crosshair_length" "8"\n "cl_crosshair_gap" "-3"\n "cl_crosshairdot" "false"\n "cl_crosshairsize" "99"\n "sensitivity" "1.1"\n "viewmodel_fov" "68"\n}'));
  assert.equal(conv.crosshair.styleName, 'Static Cross');
  assert.equal(conv.crosshair.length, 8, "l'ancien cl_crosshairsize est ignoré");
  assert.equal(conv.crosshair.gap, -3);
  assert.equal(conv.sensitivity, 1.1);
  const v = parseVideo(parseKv('"setting.defaultres" "1280"\n"setting.defaultresheight" "960"\n"setting.refreshrate_numerator" "240000"\n"setting.refreshrate_denominator" "1000"\n"setting.fullscreen" "1"'));
  assert.deepEqual(v, { width: 1280, height: 960, hz: 240, fullscreen: true });
});

test('Chat Twitch : rôle, couleur, emotes', () => {
  const m = parsePrivmsg('@badges=vip/1;color=#FF00AA;display-name=Mila;emotes=25:4-8;id=abc :mila!mila@mila.tmi.twitch.tv PRIVMSG #chan :gg  Kappa');
  assert.equal(m.role, 'vip');
  assert.equal(m.displayName, 'Mila');
  assert.deepEqual(m.emotes, [{ id: '25', code: 'Kappa' }]);
});

test('obs-websocket v5 : calcul d\'authentification (exemple de la doc)', () => {
  assert.equal(obsAuth('supersecretpassword', 'lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=', '+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY='), '1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=');
});

test('Régie : choix de la situation', () => {
  const regie = defaultSettings().regie;
  const d = (app, game, extra = {}) => decideSituation({ app, primary: true, idleSec: 0, game, regie, ...extra });
  assert.equal(d('cs2', { map: 'de_mirage', mapPhase: 'live', activity: 'playing' }), 'game');
  assert.equal(d('cs2', { map: 'de_mirage', mapPhase: 'gameover', activity: 'playing' }), 'endmap');
  assert.equal(d('cs2', { map: null, activity: 'menu' }), 'menu');
  assert.equal(d('chrome', null), 'desktop');
  assert.equal(d('discord', null), 'private');
  assert.equal(d('appinconnue', null), 'private', 'inconnue = privée');
  assert.equal(d('obs64', null), null, 'OBS ne change rien');
  assert.equal(d('chrome', null, { primary: false }), null, 'autre écran ignoré');
  assert.equal(d('chrome', null, { idleSec: 9999 }), 'desktop', 'BRB coupé par défaut');
});

test('Nightbot : toutes les réponses sont du texte < 400 caractères, même sans data', () => {
  const empty = { accounts: [{ id: 'main', label: 'Main' }], activeAccount: { id: 'main', label: 'Main' }, queue: 'premier', game: null, premier: null, premierByAccount: {}, faceit: null, config: null, manual: {}, lastScoreboard: null };
  for (const c of COMMANDS) {
    const r = nightbotReply(c, {}, empty);
    assert.equal(typeof r, 'string');
    assert.ok(r.length > 0 && r.length < 400, `${c} : ${r.length}`);
    assert.ok(!/undefined|null|NaN|\{/.test(r), `${c} : ${r}`);
  }
  assert.match(nightbotReply('hltv', {}, empty), /Pas de rating HLTV/);
  assert.match(nightbotReply('rank', { acc: 'zz' }, empty), /Compte inconnu/);
});
